/**
 * Groq client: single place for key resolution, automatic /models discovery,
 * 404 fallback retry, and every HTTP call.
 */

// NOTE (security): any VITE_* variable is inlined into the public JS bundle at build time.
// For production, prefer a server-side proxy; a key entered by the user is kept in localStorage only.
export const DEFAULT_GROQ_KEY = import.meta.env?.VITE_GROQ_API_KEY || '';

export const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_MODELS_ENDPOINT = 'https://api.groq.com/openai/v1/models';
export const GROQ_TRANSCRIBE_ENDPOINT = 'https://api.groq.com/openai/v1/audio/transcriptions';

export const GROQ_TEXT_MODEL = 'llama-3.3-70b-versatile';
export const GROQ_VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';
export const GROQ_WHISPER_MODEL = 'whisper-large-v3-turbo';

const NON_CHAT_MODEL_RE = /whisper|tts|playai|guard|safeguard|orpheus|distil-whisper|embed/i;

const TEXT_PRIORITY_MATCHERS = [
  (id) => /^qwen\/qwen3-32b$/i.test(id),
  (id) => /^qwen-2\.5-32b$/i.test(id),
  (id) => /^qwen-qwq-32b$/i.test(id),
  (id) => /qwen/i.test(id),
  (id) => /llama-3\.3/i.test(id),
  (id) => /llama-4/i.test(id),
  (id) => /llama-3\.1-8b-instant/i.test(id),
  (id) => /gpt-oss/i.test(id),
  (id) => /gemma/i.test(id),
];

const VISION_PRIORITY_MATCHERS = [
  (id) => /qwen.*vl/i.test(id),
  (id) => /llama-4-scout/i.test(id),
  (id) => /llama-4-maverick/i.test(id),
  (id) => /vision|pixtral|llava|\bvl\b|-vl-/i.test(id),
];

const WHISPER_PRIORITY_MATCHERS = [
  (id) => /whisper-large-v3-turbo/i.test(id),
  (id) => /whisper-large-v3/i.test(id),
  (id) => /whisper/i.test(id),
];

const OVERRIDE_KEYS = {
  text: 'cirta_groq_text_model',
  vision: 'cirta_groq_vision_model',
  whisper: 'cirta_groq_whisper_model',
};

export function getModelOverrides() {
  const out = { text: '', vision: '', whisper: '' };
  try {
    for (const k of ['text', 'vision', 'whisper']) {
      out[k] = globalThis.localStorage?.getItem(OVERRIDE_KEYS[k])?.trim() || '';
    }
  } catch {
    // ignore storage errors
  }
  return out;
}

export function saveModelOverrides(overrides = {}) {
  try {
    for (const k of ['text', 'vision', 'whisper']) {
      if (overrides[k] === undefined) continue;
      const val = String(overrides[k] || '').trim();
      if (!val) globalThis.localStorage?.removeItem(OVERRIDE_KEYS[k]);
      else globalThis.localStorage?.setItem(OVERRIDE_KEYS[k], val);
    }
  } catch {
    // ignore storage errors
  }
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// Keyed by API key: { text: string[], vision: string[], whisper: string[], raw: object[] }
const modelCache = new Map();
const inflightModelDiscovery = new Map();

export function getActiveGroqKey() {
  try {
    const saved = globalThis.localStorage?.getItem('cirta_groq_api_key');
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // storage unavailable (private mode / SSR)
  }
  return DEFAULT_GROQ_KEY;
}

export function saveGroqKey(key) {
  try {
    if (!key || !key.trim()) globalThis.localStorage?.removeItem('cirta_groq_api_key');
    else globalThis.localStorage?.setItem('cirta_groq_api_key', key.trim());
  } catch {
    // ignore storage errors
  }
}

export function isOnline() {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

/** Why Groq can't be used right now (null when it can). */
export function groqUnavailableReason() {
  if (!getActiveGroqKey()) return 'NO_API_KEY';
  if (!isOnline()) return 'BROWSER_OFFLINE';
  return null;
}

function rankByPriority(ids, matchers) {
  const rank = (id) => {
    const idx = matchers.findIndex((fn) => fn(id));
    return idx === -1 ? matchers.length : idx;
  };
  return [...ids].sort((a, b) => rank(a) - rank(b));
}

export function classifyGroqModels(modelsData = []) {
  const activeIds = modelsData
    .filter((m) => m && typeof m.id === 'string' && m.active !== false)
    .map((m) => m.id);

  const chatIds = activeIds.filter((id) => !NON_CHAT_MODEL_RE.test(id));
  const text = rankByPriority(chatIds, TEXT_PRIORITY_MATCHERS);

  const visionMatched = chatIds.filter((id) => VISION_PRIORITY_MATCHERS.some((fn) => fn(id)));
  const vision = rankByPriority(visionMatched, VISION_PRIORITY_MATCHERS);

  const whisperMatched = activeIds.filter((id) => /whisper/i.test(id) && !/embedding|guard/i.test(id));
  const whisper = rankByPriority(whisperMatched, WHISPER_PRIORITY_MATCHERS);

  return { text, vision, whisper, activeIds };
}

export async function discoverGroqModels(explicitKey = null, forceRefresh = false) {
  const apiKey = (explicitKey ?? getActiveGroqKey() ?? '').trim();
  if (!apiKey) {
    return {
      ok: false,
      status: null,
      error: 'NO_API_KEY',
      textModels: [],
      visionModels: [],
      whisperModels: [],
      allActiveIds: [],
      selectedText: '',
      selectedVision: '',
      selectedWhisper: '',
    };
  }
  if (!isOnline()) {
    return {
      ok: false,
      status: null,
      error: 'BROWSER_OFFLINE',
      textModels: [],
      visionModels: [],
      whisperModels: [],
      allActiveIds: [],
      selectedText: '',
      selectedVision: '',
      selectedWhisper: '',
    };
  }

  if (!forceRefresh && modelCache.has(apiKey)) {
    const cached = modelCache.get(apiKey);
    if (cached?.diagnostic) return cached.diagnostic;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
  try {
    const res = await fetch(GROQ_MODELS_ENDPOINT, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller?.signal,
    });
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || '';
      } catch {
        // ignore
      }
      return {
        ok: false,
        status: res.status,
        error: `HTTP_${res.status}${detail ? `: ${detail.slice(0, 140)}` : ''}`,
        textModels: [],
        visionModels: [],
        whisperModels: [],
        allActiveIds: [],
        selectedText: '',
        selectedVision: '',
        selectedWhisper: '',
      };
    }

    const json = await res.json();
    const classified = classifyGroqModels(Array.isArray(json?.data) ? json.data : []);
    const overrides = getModelOverrides();
    const pick = (list, override) =>
      override && list.includes(override) ? override : list[0] || '';

    const diagnostic = {
      ok: true,
      status: res.status,
      error: classified.activeIds.length ? null : 'NO_MODELS_ENABLED',
      textModels: classified.text,
      visionModels: classified.vision,
      whisperModels: classified.whisper,
      allActiveIds: classified.activeIds,
      selectedText: pick(classified.text, overrides.text),
      selectedVision: pick(classified.vision, overrides.vision),
      selectedWhisper: pick(classified.whisper, overrides.whisper),
    };

    modelCache.set(apiKey, {
      text: classified.text.length ? classified.text : [GROQ_TEXT_MODEL, 'llama-3.1-8b-instant'],
      vision: classified.vision,
      whisper: classified.whisper.length ? classified.whisper : [GROQ_WHISPER_MODEL, 'whisper-large-v3'],
      discovered: classified.activeIds.length > 0,
      diagnostic,
    });

    return diagnostic;
  } catch (e) {
    return {
      ok: false,
      status: null,
      error: e?.name === 'AbortError' ? 'TIMEOUT' : `NETWORK: ${e?.message || e}`,
      textModels: [],
      visionModels: [],
      whisperModels: [],
      allActiveIds: [],
      selectedText: '',
      selectedVision: '',
      selectedWhisper: '',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Fetch and cache active Groq models for the current API key.
 * Falls back safely to default static lists if /models itself fails.
 */
export async function fetchAvailableGroqModels(forceRefresh = false) {
  const apiKey = getActiveGroqKey();
  if (!apiKey || !isOnline()) {
    return {
      text: [GROQ_TEXT_MODEL, 'llama-3.1-8b-instant'],
      vision: [GROQ_VISION_MODEL, 'meta-llama/llama-4-maverick-17b-16e-instruct'],
      whisper: [GROQ_WHISPER_MODEL, 'whisper-large-v3'],
      discovered: false,
    };
  }

  if (!forceRefresh && modelCache.has(apiKey)) {
    return modelCache.get(apiKey);
  }
  if (!forceRefresh && inflightModelDiscovery.has(apiKey)) {
    return inflightModelDiscovery.get(apiKey);
  }

  const task = (async () => {
    const diag = await discoverGroqModels(apiKey, forceRefresh);
    if (diag.ok) {
      return modelCache.get(apiKey);
    }
    return null;
  })();

  inflightModelDiscovery.set(apiKey, task);
  const resolved = await task;
  inflightModelDiscovery.delete(apiKey);
  if (resolved) return resolved;

  return {
    text: [GROQ_TEXT_MODEL, 'llama-3.1-8b-instant', 'meta-llama/llama-4-scout-17b-16e-instruct'],
    vision: [GROQ_VISION_MODEL, 'meta-llama/llama-4-maverick-17b-16e-instruct'],
    whisper: [GROQ_WHISPER_MODEL, 'whisper-large-v3'],
    discovered: false,
  };
}

export async function resolveGroqCandidates(kind = 'text', preferredModel = null) {
  const catalog = await fetchAvailableGroqModels();
  const list = catalog[kind] || catalog.text;
  const overrides = getModelOverrides();
  const chosen = preferredModel || overrides[kind] || null;
  if (!chosen) return list;
  // Put chosen model first only if discovered catalog includes it (or discovery didn't run)
  if (!catalog.discovered || list.includes(chosen)) {
    return [chosen, ...list.filter((m) => m !== chosen)];
  }
  return list;
}

async function postChatOnce({ apiKey, model, messages, temperature, max_tokens, json, timeoutMs }) {
  const t0 = now();
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const body = { model, messages, temperature, max_tokens };
    if (json) body.response_format = { type: 'json_object' };
    const res = await fetch(GROQ_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
    const ms = Math.round(now() - t0);
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || '';
      } catch {
        // non-JSON error body
      }
      const error = `HTTP_${res.status}${detail ? `: ${detail.slice(0, 160)}` : ''}`;
      console.warn('[CirtaAI] Groq call failed', model, error);
      return { ok: false, content: '', status: res.status, error, ms, model };
    }
    const data = await res.json();
    let content = data?.choices?.[0]?.message?.content?.trim() || '';
    // Strip reasoning tags (e.g. Qwen3 <think>...</think>) if emitted
    content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/<think>[\s\S]*$/gi, '').trim();
    if (!content) return { ok: false, content: '', status: res.status, error: 'EMPTY_COMPLETION', ms, model };
    return { ok: true, content, status: res.status, error: null, ms, model };
  } catch (e) {
    const error = e?.name === 'AbortError' ? 'TIMEOUT' : `NETWORK: ${e?.message || e}`;
    console.warn('[CirtaAI] Groq call failed', model, error);
    return { ok: false, content: '', status: null, error, ms: Math.round(now() - t0), model };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * POST /chat/completions with /models auto-discovery and automatic retry on 404 / unavailable model.
 * Never throws.
 * @returns {Promise<{ok:boolean, content:string, status:number|null, error:string|null, ms:number, model:string}>}
 */
export async function groqChat({
  kind = 'text',
  model = null,
  messages,
  temperature = 0.3,
  max_tokens = 400,
  json = false,
  timeoutMs = 20000,
}) {
  const unavailable = groqUnavailableReason();
  if (unavailable) {
    return { ok: false, content: '', status: null, error: unavailable, ms: 0, model: model || GROQ_TEXT_MODEL };
  }

  const apiKey = getActiveGroqKey();
  const candidates = await resolveGroqCandidates(kind, model);
  if (kind === 'vision' && candidates.length === 0) {
    return { ok: false, content: '', status: null, error: 'NO_VISION_MODEL', ms: 0, model: '' };
  }
  let totalMs = 0;
  let lastResult = null;

  for (const candidateModel of candidates) {
    let res = await postChatOnce({ apiKey, model: candidateModel, messages, temperature, max_tokens, json, timeoutMs });
    totalMs += res.ms;

    // If a fallback model rejects response_format, retry the same model without strict json flag
    if (!res.ok && json && res.status === 400 && /response_format|json/i.test(res.error || '')) {
      res = await postChatOnce({ apiKey, model: candidateModel, messages, temperature, max_tokens, json: false, timeoutMs });
      totalMs += res.ms;
    }

    if (res.ok) {
      return { ...res, ms: totalMs };
    }

    lastResult = res;
    // Retry next candidate on 404 (missing/inaccessible model) or model deprecation/not-supported 400
    const retryableModelError =
      res.status === 404 ||
      (res.status === 400 && /model|decommission|not found|access|vision|image/i.test(res.error || ''));
    if (!retryableModelError) {
      return { ...res, ms: totalMs };
    }
  }

  return lastResult ? { ...lastResult, ms: totalMs } : { ok: false, content: '', status: null, error: 'NO_MODEL_AVAILABLE', ms: totalMs, model: '' };
}

/**
 * POST /audio/transcriptions using dynamically discovered Whisper models (with 404 retry).
 */
export async function groqTranscribe(blob) {
  const apiKey = getActiveGroqKey();
  if (!apiKey) throw new Error('NO_KEY');

  const candidates = await resolveGroqCandidates('whisper');
  const ext = (blob.type || '').includes('mp4') ? 'mp4' : (blob.type || '').includes('ogg') ? 'ogg' : 'webm';
  let lastStatus = 0;

  for (const model of candidates) {
    const form = new FormData();
    form.append('file', blob, `voice.${ext}`);
    form.append('model', model);
    form.append('response_format', 'json');

    const res = await fetch(GROQ_TRANSCRIBE_ENDPOINT, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });

    if (res.ok) {
      const data = await res.json();
      return { text: (data?.text || '').trim(), model };
    }

    lastStatus = res.status;
    if (res.status !== 404) {
      throw new Error(`TRANSCRIBE_${res.status}`);
    }
  }

  throw new Error(`TRANSCRIBE_${lastStatus || 404}`);
}

/** Extract the first JSON object from a completion (handles ```json fences). Returns null on failure. */
export function parseJsonLoose(raw = '') {
  const match = String(raw).match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}
