import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  Mic,
  Square,
  ImagePlus,
  X,
  Volume2,
  VolumeX,
  Trash2,
  Loader2,
  MapPin,
  Sparkles,
  Cpu,
  Ticket,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import {
  getActiveGroqKey,
  getCurrentDayCode,
  runChatTurn,
  runImageChat,
  transcribeAudio,
  speakText,
  stopSpeaking,
  subscribeSpeech,
  getActiveSpeechId,
  resizeImageToJpegDataUrl,
  isPassEligible,
} from '../engine/rcrEngine';
import RcrInspector from './RcrInspector';

const HERO_IMG =
  'https://lh3.googleusercontent.com/aida/ALJJyrByH-mJHQ3NaI1B5Slgc5TcQM3labYR3Drym2s0H5gWgQxIieJ4xmNbuHm0kF7mnaByQOhggYhYrMsxzkQblIYM0sVeUFuh1_27ij05rcRcGAILdX3goFAVJnXCFv6SSq7960P-4nJ-nRl9knTPz9WOnRnGzMpmI1NXJxU61qvVlrHQwCjVg3-5cNF9meIhJf7dDIvUyrGD2oTBz7_UVgNFI_dCeOs1n_YXks5zbjg-MXVFGpVUVbIY5I0x110jNI0';

const HIGHLIGHT_IMAGES = {
  palais_ahmed_bey:
    'https://lh3.googleusercontent.com/aida/ALJJyrAAW3IKnkkanc-QaEw0YEUgSSBb1I-MqNJs6mysoJt84V7XUnmStR9YI1Xd6nnVbkGcIqcr5xOKN1vuMfME-9rPS4eHoeFeadvrZSIwI0zKkDmh24-p_u48OR6F8QKskKMnfxlztHe9VeaDCo01gKsHt3mL-6qaUzS9LirZOVgVysq6IaTOfZNYPshUi-H8nMzXucq6jehfWVeSwx8yIJWZaSnm2UNt_m-gnqonXWO49pBfLGGwllUF74M',
  pont_sidi_mcid:
    'https://lh3.googleusercontent.com/aida/ALJJyrAsDx6xdh6KLtoF185Jivd-S8HMf2ccWkTsxNe2dBou_k0Go6Qw1Rk9cSQBj06KWJT9Cges9CyODwPEKQ0UNPwYLZP8Q8-vyDcSLEwvFYajvGNxDlWiKCXZl-eZEs2vv1RaAWsU5w4-6JBVG06uVZrNfQho5FdgdfErTX8Iow7vbHGZpSpspPG9IkMD8Xf3usiv-LavUqii9JNOnpy5xAjv0GCIVoy38BgraP4w9ooqWJjLS5RzJOSsvQ4',
  patisserie_jawzia_breche:
    'https://lh3.googleusercontent.com/aida/ALJJyrAx1RY2MQbwIAMcCrLbBSDyaykgQsGh1qr5X7uN4ER7Utl4E0ZtCrMhT7Xbz0QrXHWMgfzcqYL9R_Q178sg_wAZT_GZTP2fFZR1pMTe_jywRbAmuTt7XRfWfrE1r3x_Y59UeLBpjpZRVl6BVA-t9j39XgZub2R8PiAUD5XQ6xdCTi3USb-I0MB3NyNUuGD6losLLizUcfSZfWvvSZZazdoPds9UTgiC-Tnetg7Iz1h78bCeNV7W-Q',
};

const LANG_OPTIONS = [
  { id: 'en', label: 'English', speech: 'en-US' },
  { id: 'fr', label: 'Français', speech: 'fr-FR' },
  { id: 'ar', label: 'العربية', speech: 'ar-DZ' },
  { id: 'dz', label: 'Darija', speech: 'fr-FR' },
];

const VIBES = ['2h Quick Escapade', 'Food + Historique', 'Calm & Low-Stairs'];

const WELCOME_BY_LANG = {
  en: "Salam! 👋 I'm **CirtaAI**, your Constantine guide.\nChat with me by text ✍️, send me a **photo** 📷 of any place, or talk by **voice** 🎤!",
  fr: "Salam ! 👋 Je suis **CirtaAI**, votre guide à Constantine.\nÉcrivez-moi ✍️, envoyez-moi une **photo** 📷 d'un lieu, ou parlez au **micro** 🎤 !",
  ar: 'سلام! 👋 أنا **CirtaAI**، دليلك في قسنطينة.\nراسلني كتابةً ✍️، أرسل لي **صورة** 📷 لأي مكان، أو تحدث بالصوت 🎤!',
  dz: "Salam! 👋 Ana **CirtaAI**, el guide ta3ek f Qacentina.\nAhder m3aya b'el ktiba ✍️, ab3athli **taswira** 📷 ta3 blassa, wla ahder m3aya b'el **sout** 🎤!",
};

const PROMPT_PRESETS = [
  {
    id: 'chakhchoukha',
    label: 'Chakhchoukha near here & its history',
    query: 'Tell me about Chakhchoukha near {spot} and where to eat it.',
  },
  {
    id: 'walk',
    label: '2-hour walk from my hotel',
    query: 'Plan a 2-hour walk starting from {spot} ({vibe}).',
  },
  {
    id: 'palais',
    label: "Is Palais d'Ahmed Bey open today?",
    query: "Je veux visiter Palais d'Ahmed Bey aujourd'hui depuis {spot}, c'est ouvert ?",
  },
];

let msgCounter = 0;
const newId = () => `m_${Date.now()}_${msgCounter++}`;

function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function walkMinutes(anchor, item) {
  if (!anchor || !item) return 8;
  const km = haversineKm(anchor, item);
  return Math.max(2, Math.round((km / 4.5) * 60));
}

function RichText({ text }) {
  const parts = (text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? (
      <strong key={i} className="font-bold text-light-on-surface">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{p}</React.Fragment>
    )
  );
}

function makeWelcomeMsg(langId) {
  return {
    id: 'welcome',
    role: 'bot',
    kind: 'chat',
    text: WELCOME_BY_LANG[langId] || WELCOME_BY_LANG.dz,
    engineMode: 'CirtaAI',
    lang: langId === 'dz' ? 'darija' : langId,
  };
}

export default function HomeView({
  kgData,
  anchorId,
  onAnchorChange,
  onNavigate,
  onOpenPass,
}) {
  const [vibe, setVibe] = useState(VIBES[0]);
  const [lang, setLang] = useState('dz');
  const [messages, setMessages] = useState(() => [makeWelcomeMsg('dz')]);
  const [queryInput, setQueryInput] = useState('');
  const [pendingImage, setPendingImage] = useState(null); // { dataUrl, name }
  const [loading, setLoading] = useState(false);
  const [voiceState, setVoiceState] = useState('idle'); // idle | recording | transcribing
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingId, setSpeakingId] = useState(() => getActiveSpeechId());

  const messagesRef = useRef(messages);
  const scrollRef = useRef(null);
  const imageInputRef = useRef(null);
  const recorderRef = useRef(null);
  const recognitionRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);

  const anchorOptions = useMemo(
    () =>
      kgData.filter(
        (item) => item.category === 'hotel' || ['place_breche', 'pont_sidi_mcid', 'gare_constantine'].includes(item.id)
      ),
    [kgData]
  );

  const activeAnchor = useMemo(
    () => kgData.find((item) => item.id === anchorId) || anchorOptions[0] || kgData[0],
    [kgData, anchorId, anchorOptions]
  );

  const formatTpl = (tpl) =>
    (tpl || '')
      .replace(/\{spot\}/g, activeAnchor?.name || 'Hôtel Cirta')
      .replace(/\{vibe\}/g, vibe);

  const highlights = useMemo(() => {
    const ids = ['palais_ahmed_bey', 'pont_sidi_mcid', 'patisserie_jawzia_breche'];
    return ids
      .map((id) => kgData.find((item) => item.id === id))
      .filter(Boolean)
      .map((item) => ({
        ...item,
        img: HIGHLIGHT_IMAGES[item.id] || HERO_IMG,
        walkMin: walkMinutes(activeAnchor, item),
        openFriday: (item.open_days || []).includes('Ven'),
        targetView: item.id === 'pont_sidi_mcid' ? 'vision' : 'food',
      }));
  }, [kgData, activeAnchor]);

  useEffect(() => {
    messagesRef.current = messages;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => subscribeSpeech(setSpeakingId), []);

  useEffect(
    () => () => {
      stopSpeaking();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      recognitionRef.current?.abort?.();
    },
    []
  );

  const pushMessage = (msg) => setMessages((prev) => [...prev, { id: newId(), ...msg }]);

  const handleLangChange = (nextLang) => {
    setLang(nextLang);
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'welcome' ? [makeWelcomeMsg(nextLang)] : prev
    );
  };

  const speakMsg = (msg) => {
    if (speakingId === msg.id) {
      stopSpeaking();
      return;
    }
    speakText(msg.text, msg.lang, { id: msg.id });
  };

  const sendMessage = async (rawText, opts = {}) => {
    const text = (rawText ?? queryInput).trim();
    const image = opts.image !== undefined ? opts.image : pendingImage;
    if ((!text && !image) || loading) return;

    const history = messagesRef.current.filter((m) => m.id !== 'welcome');
    pushMessage({
      role: 'user',
      text,
      image: image?.dataUrl || null,
      viaVoice: Boolean(opts.viaVoice),
    });
    setQueryInput('');
    setPendingImage(null);
    setLoading(true);

    let reply;
    try {
      if (image) {
        reply = await runImageChat({
          dataUrl: image.dataUrl,
          fileName: image.name,
          question: text,
          history,
        });
      } else {
        reply = await runChatTurn(text, {
          history,
          startNodeId: opts.startNodeId || activeAnchor?.id || 'hotel_cirta',
          dayCode: getCurrentDayCode(),
          forcePlan: opts.forcePlan,
        });
      }
    } catch {
      reply = {
        kind: 'chat',
        text: 'Smahli, kayen mochkil. Jarreb marra okhra 🙏',
        engineMode: 'Erreur',
        lang: 'darija',
      };
    }

    const botMsg = { id: newId(), role: 'bot', ...reply };
    setMessages((prev) => [...prev, botMsg]);
    setLoading(false);

    if (reply.matchedNode && typeof onAnchorChange === 'function') {
      onAnchorChange(reply.matchedNode.id);
    }

    if (opts.viaVoice || autoSpeak) {
      speakText(botMsg.text, botMsg.lang, { id: botMsg.id });
    }
  };

  /* ---------------- Photo ---------------- */
  const handlePickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToJpegDataUrl(file, 800, 0.75);
      setPendingImage({ dataUrl, name: file.name });
    } catch {
      pushMessage({
        role: 'bot',
        kind: 'chat',
        text: 'Ma qdertch nqra had taswira 😕. Jarreb wahda okhra.',
        lang: 'darija',
      });
    }
  };

  /* ---------------- Voice ---------------- */
  const SpeechRecognitionCtor =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

  const startBrowserRecognition = () => {
    const rec = new SpeechRecognitionCtor();
    const activeSpeechLang = LANG_OPTIONS.find((l) => l.id === lang)?.speech || 'fr-FR';
    rec.lang = activeSpeechLang;
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = '';
    rec.onresult = (ev) => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalText = t;
        else interim += t;
      }
      setQueryInput(finalText || interim);
    };
    rec.onerror = (ev) => {
      setVoiceState('idle');
      if (ev.error === 'not-allowed') {
        pushMessage({
          role: 'bot',
          kind: 'chat',
          text: '🎤 Accès au micro refusé. Autorisez le micro dans votre navigateur.',
          lang: 'fr',
        });
      }
    };
    rec.onend = () => {
      setVoiceState('idle');
      recognitionRef.current = null;
      if (finalText.trim()) sendMessage(finalText, { viaVoice: true, image: null });
    };
    recognitionRef.current = rec;
    setVoiceState('recording');
    rec.start();
  };

  const startWhisperRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    const recorder = new MediaRecorder(stream);
    chunksRef.current = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
      if (blob.size < 1000) {
        setVoiceState('idle');
        return;
      }
      setVoiceState('transcribing');
      try {
        const text = await transcribeAudio(blob);
        setVoiceState('idle');
        if (text) sendMessage(text, { viaVoice: true, image: null });
      } catch {
        setVoiceState('idle');
        pushMessage({
          role: 'bot',
          kind: 'chat',
          text: '🎤 Ma qdertch nfhem el vocal. Jarreb marra okhra.',
          lang: 'darija',
        });
      }
    };
    recorderRef.current = recorder;
    recorder.start();
    setVoiceState('recording');
  };

  const toggleVoice = async () => {
    if (voiceState === 'transcribing') return;
    if (voiceState === 'recording') {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      if (recognitionRef.current) recognitionRef.current.stop();
      if (!recorderRef.current && !recognitionRef.current) setVoiceState('idle');
      recorderRef.current = null;
      return;
    }
    stopSpeaking();
    try {
      const canWhisper =
        getActiveGroqKey() && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
      if (canWhisper) {
        await startWhisperRecording();
      } else if (SpeechRecognitionCtor) {
        startBrowserRecognition();
      } else {
        pushMessage({
          role: 'bot',
          kind: 'chat',
          text: '🎤 Votre navigateur ne supporte pas la reconnaissance vocale. Utilisez Chrome/Edge ou ajoutez une clé Groq (🔑).',
          lang: 'fr',
        });
      }
    } catch {
      setVoiceState('idle');
      pushMessage({
        role: 'bot',
        kind: 'chat',
        text: '🎤 Accès au micro refusé. Autorisez le micro dans votre navigateur.',
        lang: 'fr',
      });
    }
  };

  const clearChat = () => {
    stopSpeaking();
    setMessages([makeWelcomeMsg(lang)]);
  };

  return (
    <div className="flex-1">
      {/* Hero + Floating Anchor Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8">
        <div className="relative rounded-xl overflow-hidden bg-light-primary shadow-md">
          <img
            src={HERO_IMG}
            alt="Constantine canyon suspension bridges and historic sandstone buildings above the Rhumel gorge"
            className="w-full h-[360px] sm:h-[420px] object-cover opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-heritage/90 via-emerald-heritage/65 to-transparent flex items-center">
            <div className="p-6 sm:p-10 lg:p-12 max-w-2xl flex flex-col gap-4">
              <div className="inline-flex items-center gap-2 self-start rounded-full bg-warm-gold-soft text-warm-gold-ink px-3.5 py-1">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  explore
                </span>
                <span className="font-body text-label-md">City of Bridges • Zero-Account Guide</span>
              </div>
              <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-primary">
                Discover Constantine Without Getting Lost
              </h1>
              <p className="font-body text-body-lg text-light-on-primary-container max-w-prose">
                Smart local guide for historic stays, authentic food, stories &amp; 2–4h escapes — no account or payment needed.
              </p>
            </div>
          </div>
        </div>

        {/* Static "Where Am I?" Anchor Strip */}
        <div className="relative z-20 -mt-10 mx-2 sm:mx-6 lg:mx-10 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-md p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(
                `Je suis à ${activeAnchor?.name || 'Hôtel Cirta'} (${vibe}), propose-moi un itinéraire adapté.`,
                { image: null, forcePlan: true }
              );
            }}
            className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
          >
            <div className="md:col-span-5 flex flex-col gap-1.5">
              <label
                htmlFor="anchor-spot"
                className="font-body text-label-md text-light-on-surface-variant flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
                  location_on
                </span>
                I am at / Starting from
              </label>
              <select
                id="anchor-spot"
                value={activeAnchor?.id || ''}
                onChange={(e) => onAnchorChange(e.target.value)}
                className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-body text-body-md py-3 px-4 focus:border-light-primary focus:outline-none"
              >
                {anchorOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 flex flex-col gap-1.5">
              <label
                htmlFor="anchor-vibe"
                className="font-body text-label-md text-light-on-surface-variant flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px] text-warm-gold" aria-hidden="true">
                  schedule
                </span>
                Free Time / Vibe
              </label>
              <select
                id="anchor-vibe"
                value={vibe}
                onChange={(e) => setVibe(e.target.value)}
                className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-body text-body-md py-3 px-4 focus:border-light-primary focus:outline-none"
              >
                {VIBES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-light-primary text-light-on-primary px-6 py-3 min-h-[48px] shadow-sm hover:bg-light-primary-container transition-colors duration-state-change disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  auto_awesome
                </span>
                <span className="font-body text-label-lg">{loading ? 'Thinking...' : 'Ask CirtaAI'}</span>
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Main Split: Real Concierge Chat (Text + Photo + Voice) + Highlights */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Real Multi-Turn Concierge Chat */}
          <div className="lg:col-span-6">
            <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-5 sm:p-6 flex flex-col gap-4">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant/40 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      forum
                    </span>
                  </div>
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">CirtaAI Concierge</h2>
                    <p className="font-body text-label-md text-light-on-surface-variant">
                      Chat, Photo 📷 &amp; Vocal 🎤 • Qwen on Groq
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <div
                    role="tablist"
                    aria-label="Concierge language"
                    className="inline-flex flex-wrap gap-1 rounded-full bg-light-surface-container-low p-1 border border-light-outline-variant/60"
                  >
                    {LANG_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleLangChange(opt.id)}
                        className={
                          lang === opt.id
                            ? 'rounded-full bg-light-primary text-light-on-primary px-2.5 py-1 text-label-md font-body'
                            : 'rounded-full text-light-on-surface-variant hover:text-light-on-surface px-2.5 py-1 text-label-md font-body'
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAutoSpeak((v) => !v)}
                    title="Lire automatiquement les réponses"
                    className={`p-2 rounded-full border text-xs transition ${
                      autoSpeak
                        ? 'bg-emerald-50 border-light-primary text-light-primary'
                        : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant'
                    }`}
                  >
                    {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={clearChat}
                    title="Nouvelle conversation"
                    className="p-2 rounded-full border bg-light-surface-container-low border-light-outline-variant text-light-on-surface-variant hover:text-emergency-crimson transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </header>

              {/* Scrollable Conversation Thread */}
              <div
                ref={scrollRef}
                className="flex flex-col gap-3.5 max-h-[440px] min-h-[260px] overflow-y-auto pr-1"
              >
                {messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-xl rounded-tr-sm bg-light-primary text-light-on-primary px-4 py-2.5 text-sm shadow-sm space-y-2">
                          {msg.image && (
                            <img
                              src={msg.image}
                              alt="Photo envoyée"
                              className="rounded-lg max-h-48 w-auto object-cover"
                            />
                          )}
                          {msg.text && (
                            <p dir="auto" className="whitespace-pre-line leading-relaxed">
                              {msg.viaVoice && <Mic className="inline w-3.5 h-3.5 mr-1 text-amber-300" />}
                              {msg.text}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const isPlan = msg.kind === 'plan' && msg.result;
                  return (
                    <div key={msg.id} className="flex flex-col items-start gap-1.5">
                      <div className="w-full max-w-[96%] rounded-xl rounded-tl-sm bg-light-surface-container-low border border-light-outline-variant/60 p-3.5 text-sm text-light-on-surface space-y-2.5">
                        <p dir="auto" className="whitespace-pre-line leading-relaxed font-body text-body-md">
                          <RichText text={msg.text} />
                        </p>

                        {msg.matchedNode && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={() => onAnchorChange(msg.matchedNode.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200 hover:bg-emerald-100"
                            >
                              <MapPin className="w-3 h-3" /> Ana rani hna : {msg.matchedNode.name}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                sendMessage(
                                  `Je suis devant ${msg.matchedNode.name}, que visiter et où manger autour à pied ?`,
                                  { image: null, forcePlan: true, startNodeId: msg.matchedNode.id }
                                )
                              }
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-warm-gold-soft text-warm-gold-ink border border-amber-300 hover:bg-amber-100"
                            >
                              <Sparkles className="w-3 h-3" /> Wach kayen qrib?
                            </button>
                          </div>
                        )}

                        {isPlan && (
                          <div className="space-y-2.5 pt-1">
                            <RcrInspector result={msg.result} />

                            {msg.result.stops?.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {msg.result.stops.map((stop, idx) => {
                                  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`;
                                  const canBook = isPassEligible(stop);
                                  return (
                                    <div
                                      key={stop.id}
                                      className="rounded-lg bg-white border border-stone-200 p-2.5 text-xs space-y-1.5"
                                    >
                                      <div className="flex items-start justify-between gap-1.5">
                                        <span className="font-bold text-stone-900">
                                          {idx + 1}. {stop.name}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-warm-gold-soft text-warm-gold-ink font-bold shrink-0">
                                          {stop.price_da === 0 ? '0 DA' : `${stop.price_da} DA`}
                                        </span>
                                      </div>
                                      {stop.transitFromStart && (
                                        <p className="text-[11px] text-stone-600">
                                          {stop.transitFromStart.distanceKm} km · {stop.transitFromStart.walkMin} min à pied
                                        </p>
                                      )}
                                      <div className="flex items-center gap-1.5 pt-1">
                                        <a
                                          href={mapsUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-300 text-[10px] font-bold text-stone-700 hover:bg-stone-50"
                                        >
                                          <ExternalLink className="w-3 h-3" /> Maps
                                        </a>
                                        {canBook && onOpenPass ? (
                                          <button
                                            type="button"
                                            onClick={() => onOpenPass(stop)}
                                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-light-primary text-white text-[10px] font-bold hover:bg-light-primary-container"
                                          >
                                            <Ticket className="w-3 h-3 text-amber-300" /> Chid Blassa
                                          </button>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-[#064E3B] border border-emerald-200 text-[10px] font-bold">
                                            <CheckCircle2 className="w-3 h-3" /> Accès Libre (0 DA)
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5 px-1">
                        <button
                          type="button"
                          onClick={() => speakMsg(msg)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-light-on-surface-variant hover:text-light-primary"
                        >
                          {speakingId === msg.id ? (
                            <VolumeX className="w-3.5 h-3.5 text-emergency-crimson" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          {speakingId === msg.id ? 'Arrêter' : 'Écouter'}
                        </button>
                        {msg.engineMode && msg.id !== 'welcome' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-500">
                            <Cpu className="w-3 h-3" /> {msg.engineMode}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {loading && (
                  <div className="flex justify-start">
                    <div className="rounded-xl rounded-tl-sm bg-light-surface-container-low border border-light-outline-variant/60 px-4 py-3 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce" />
                      <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce [animation-delay:150ms]" />
                      <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce [animation-delay:300ms]" />
                    </div>
                  </div>
                )}
              </div>

              {/* Pending Photo Preview */}
              {pendingImage && (
                <div className="relative inline-block self-start">
                  <img
                    src={pendingImage.dataUrl}
                    alt="Aperçu"
                    className="h-20 rounded-xl border border-light-outline-variant object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setPendingImage(null)}
                    className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-stone-900 text-white flex items-center justify-center"
                    aria-label="Retirer la photo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Composer: Photo + Text + Live Mic + Send */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handlePickImage}
                />
                <button
                  type="button"
                  title="Envoyer une photo"
                  aria-label="Envoyer une photo"
                  onClick={() => imageInputRef.current?.click()}
                  className="w-11 h-11 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:border-light-primary flex items-center justify-center shrink-0 transition"
                >
                  <ImagePlus className="w-5 h-5" />
                </button>

                <input
                  type="text"
                  dir="auto"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder={
                    voiceState === 'recording'
                      ? '🎤 Je vous écoute...'
                      : voiceState === 'transcribing'
                      ? 'Transcription...'
                      : pendingImage
                      ? 'Question sur la photo (optionnel)...'
                      : 'Ask in EN, FR, AR, or Darija...'
                  }
                  className="flex-1 min-w-0 rounded-full border border-light-outline-variant bg-light-surface-container-low px-4 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />

                {queryInput.trim() || pendingImage ? (
                  <button
                    type="submit"
                    disabled={loading}
                    className="rounded-full bg-light-primary text-light-on-primary px-4 min-h-[44px] inline-flex items-center gap-1.5 font-body text-label-md hover:bg-light-primary-container shrink-0 disabled:opacity-60"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    <span>Send</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={toggleVoice}
                    disabled={loading || voiceState === 'transcribing'}
                    title={voiceState === 'recording' ? 'Arrêter et envoyer' : 'Message vocal'}
                    aria-label="Message vocal"
                    className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition disabled:opacity-60 ${
                      voiceState === 'recording'
                        ? 'bg-emergency-crimson text-white animate-pulse'
                        : 'bg-warm-gold-soft text-warm-gold-ink hover:bg-light-secondary-container'
                    }`}
                  >
                    {voiceState === 'transcribing' ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : voiceState === 'recording' ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                  </button>
                )}
              </form>

              <footer className="pt-2 border-t border-light-outline-variant/40 flex flex-col gap-2.5">
                <span className="font-body text-label-md text-light-on-surface-variant">1-Tap Questions:</span>
                <div className="flex flex-wrap gap-2">
                  {PROMPT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => sendMessage(formatTpl(preset.query), { image: null })}
                      className="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant px-4 py-2 min-h-[40px] text-light-on-surface hover:border-light-primary transition-colors font-body text-label-md"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </footer>
            </article>
          </div>

          {/* Right: 3 Highlight Cards driven by constantine_kg.json */}
          <div className="lg:col-span-6 flex flex-col gap-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-headline text-headline-md text-light-on-surface">Constantine Highlights</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Walking minutes calculated from {activeAnchor?.name || 'your selected anchor'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('food')}
                className="text-label-lg font-body text-light-primary hover:underline shrink-0"
              >
                See all spots
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
              {highlights.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.targetView)}
                  className="text-left rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden hover:border-light-primary transition-colors flex flex-col h-full"
                >
                  <div className="h-52 w-full bg-light-surface-container overflow-hidden">
                    <img src={item.img} alt={item.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-4 flex flex-col justify-between flex-1 gap-3 w-full">
                    <div className="flex flex-col gap-1">
                      <h3 className="font-body text-title-md text-light-on-surface">{item.name}</h3>
                      <p className="font-body text-body-md text-light-on-surface-variant line-clamp-2">
                        {item.story_en}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-body text-label-md rounded-full bg-light-surface-container-low px-2.5 py-1 text-light-on-surface">
                        {item.walkMin} min walk
                      </span>
                      <span
                        className={
                          item.openFriday
                            ? 'font-body text-label-md rounded-full bg-status-open-bg px-2.5 py-1 text-status-open'
                            : 'font-body text-label-md rounded-full bg-status-caution-bg px-2.5 py-1 text-status-caution'
                        }
                      >
                        {item.openFriday ? 'Open Daily' : 'Closed Fri'}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
