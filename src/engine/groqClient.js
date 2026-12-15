/**
 * Groq client: single place for key resolution + every HTTP call.
 * No silent failures: every call returns { ok, content, status, error, ms } and logs failures.
 */

// NOTE (security): any VITE_* variable is inlined into the public JS bundle at build time.
// For production, prefer a server-side proxy; a key entered by the user is kept in localStorage only.
export const DEFAULT_GROQ_KEY = import.meta.env?.VITE_GROQ_API_KEY || '';

export const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const GROQ_TRANSCRIBE_ENDPOINT = 'https://api.groq.com/openai/v1/audio/transcriptions';
export const GROQ_TEXT_MODEL = 'llama-3.3-70b-versatile';
export const GROQ_VISION_MODEL = 'meta-llama/llama-4-scout-17b-16e-instruct';
export const GROQ_WHISPER_MODEL = 'whisper-large-v3-turbo';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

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

/**
 * POST /chat/completions. Never throws.
 * @returns {Promise<{ok:boolean, content:string, status:number|null, error:string|null, ms:number, model:string}>}
 */
export async function groqChat({ model = GROQ_TEXT_MODEL, messages, temperature = 0.3, max_tokens = 400, json = false, timeoutMs = 20000 }) {
  const t0 = now();
  const unavailable = groqUnavailableReason();
  if (unavailable) return { ok: false, content: '', status: null, error: unavailable, ms: 0, model };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const body = { model, messages, temperature, max_tokens };
    if (json) body.response_format = { type: 'json_object' };
    const res = await fetch(GROQ_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getActiveGroqKey()}` },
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
    const content = data?.choices?.[0]?.message?.content?.trim() || '';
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
