/**
 * Multilingual Web Speech API helper with async voice loading,
 * Arabic-voice fallback + toast notice, and shared active-playback state.
 */

let activeSpeechId = null;
let playSeq = 0;
const listeners = new Set();

function notifyState() {
  for (const cb of listeners) {
    try {
      cb(activeSpeechId);
    } catch {
      // ignore listener errors
    }
  }
}

export function getActiveSpeechId() {
  return activeSpeechId;
}

export function subscribeSpeech(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function emitTtsNotice(message) {
  if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    window.dispatchEvent(new CustomEvent('cirta:tts-notice', { detail: message }));
  }
}

function cleanSpeechText(text = '') {
  return String(text)
    .replace(/\*\*/g, '')
    .replace(/[#*_`>]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .trim();
}

export function resolveSpeechTarget(langCode = 'fr', text = '') {
  const hasArabicScript = /[\u0600-\u06FF]/.test(text);
  if (langCode === 'ar') return { lang: 'ar-SA', prefix: 'ar' };
  if (langCode === 'en') return { lang: 'en-US', prefix: 'en' };
  if (langCode === 'darija') {
    return hasArabicScript ? { lang: 'ar-SA', prefix: 'ar' } : { lang: 'fr-FR', prefix: 'fr' };
  }
  return { lang: 'fr-FR', prefix: 'fr' };
}

function loadVoices(timeoutMs = 350) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const existing = synth.getVoices();
  if (existing && existing.length > 0) return Promise.resolve(existing);

  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      synth.removeEventListener?.('voiceschanged', onChanged);
      resolve(synth.getVoices() || []);
    };
    const onChanged = () => {
      if ((synth.getVoices() || []).length > 0) finish();
    };
    synth.addEventListener?.('voiceschanged', onChanged);
    setTimeout(finish, timeoutMs);
  });
}

function pickVoice(voices, targetLang, targetPrefix) {
  if (!voices || !voices.length) return null;
  const exact = voices.find((v) => v.lang?.toLowerCase() === targetLang.toLowerCase());
  if (exact) return exact;
  return voices.find((v) => v.lang?.toLowerCase().startsWith(targetPrefix.toLowerCase())) || null;
}

export function stopSpeaking() {
  playSeq += 1;
  activeSpeechId = null;
  notifyState();
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

/**
 * Speak text in 'fr' | 'en' | 'ar' | 'darija'.
 * Options:
 *   id: string (for toggle "Écouter" / "Arrêter" across components)
 *   fallbackText: string (FR/EN equivalent when local ar-* voice is missing)
 *   fallbackLang: 'fr' | 'en'
 *   onEnd: () => void
 *   onNotice: (msg: string) => void
 */
export async function speakText(text, langCode = 'fr', options = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    emitTtsNotice('Synthèse vocale non supportée sur ce navigateur.');
    return false;
  }

  const clean = cleanSpeechText(text);
  if (!clean) return false;

  const speechId = options.id || `tts_${Date.now()}`;
  // Toggle off if clicking the currently playing button
  if (options.id && activeSpeechId === options.id) {
    stopSpeaking();
    return false;
  }

  const mySeq = ++playSeq;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  activeSpeechId = speechId;
  notifyState();

  const voices = await loadVoices();
  if (mySeq !== playSeq) return false; // cancelled or superseded while waiting

  let { lang: targetLang, prefix: targetPrefix } = resolveSpeechTarget(langCode, clean);
  let textToSpeak = clean;
  let matchedVoice = pickVoice(voices, targetLang, targetPrefix);

  const fallbackMsg = 'Voix arabe non installée sur ce navigateur — lecture en FR/EN';
  let usedFallback = false;

  // If Arabic requested and browser has loaded voices with NO ar-* voice available
  if (targetPrefix === 'ar' && voices.length > 0 && !matchedVoice) {
    usedFallback = true;
    emitTtsNotice(fallbackMsg);
    options.onNotice?.(fallbackMsg);

    const fbClean = cleanSpeechText(options.fallbackText || '');
    if (fbClean) {
      const fbLang = options.fallbackLang === 'en' ? 'en' : 'fr';
      const resolvedFb = resolveSpeechTarget(fbLang, fbClean);
      targetLang = resolvedFb.lang;
      targetPrefix = resolvedFb.prefix;
      textToSpeak = fbClean;
      matchedVoice = pickVoice(voices, targetLang, targetPrefix);
    } else {
      // No alternate text supplied — still try en-US/fr-FR notice instead of silent failure
      targetLang = 'fr-FR';
      targetPrefix = 'fr';
      textToSpeak = fallbackMsg;
      matchedVoice = pickVoice(voices, targetLang, targetPrefix);
    }
  }

  const speakOnce = (str, langTag, voiceObj, allowFallbackOnError) => {
    try {
      const utterance = new SpeechSynthesisUtterance(str);
      utterance.lang = langTag;
      if (voiceObj) utterance.voice = voiceObj;
      utterance.rate = 0.96;

      utterance.onend = () => {
        if (mySeq !== playSeq) return;
        activeSpeechId = null;
        notifyState();
        options.onEnd?.();
      };

      utterance.onerror = (ev) => {
        if (mySeq !== playSeq) return;
        const errCode = ev?.error || '';
        if (errCode === 'interrupted' || errCode === 'canceled') {
          return;
        }
        // Runtime error fallback for missing Arabic voice
        if (allowFallbackOnError && !usedFallback && targetPrefix === 'ar') {
          usedFallback = true;
          emitTtsNotice(fallbackMsg);
          options.onNotice?.(fallbackMsg);
          const fbClean = cleanSpeechText(options.fallbackText || '') || fallbackMsg;
          const fbLang = options.fallbackText && options.fallbackLang === 'en' ? 'en' : 'fr';
          const resolvedFb = resolveSpeechTarget(fbLang, fbClean);
          const fbVoice = pickVoice(voices, resolvedFb.lang, resolvedFb.prefix);
          speakOnce(fbClean, resolvedFb.lang, fbVoice, false);
          return;
        }
        activeSpeechId = null;
        notifyState();
        options.onEnd?.();
      };

      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      if (mySeq === playSeq) {
        activeSpeechId = null;
        notifyState();
        options.onEnd?.();
      }
      return false;
    }
  };

  return speakOnce(textToSpeak, targetLang, matchedVoice, true);
}
