import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  MapPin,
  Calendar,
  Wallet,
  Users,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Cpu,
  Mic,
  Square,
  ImagePlus,
  X,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Trash2,
  Loader2,
  Map as MapIcon,
} from 'lucide-react';
import {
  DAYS_LIST,
  STARTING_POINT_IDS,
  getAllNodes,
  getNodeById,
  getActiveGroqKey,
  runChatTurn,
  runImageChat,
  transcribeAudio,
  speakText,
  stopSpeaking,
  subscribeSpeech,
  getActiveSpeechId,
  resizeImageToJpegDataUrl,
} from '../engine/rcrEngine';
import RcrInspector from './RcrInspector';
import StopCard from './StopCard';

const PRESET_CHIPS = [
  '1500 DA · Vendredi · Famille : win nrouhou w naklou?',
  'Hôtel qrib mel centre-ville + visite historique 1 jour',
  'Win nakel Chakhchoukha w nachri Jawzia b budget sghir?',
  'Parcours Ponts & Artisans de Constantine (2h)',
];

const WELCOME_MESSAGE = {
  id: 'welcome',
  role: 'bot',
  kind: 'chat',
  text:
    "Salam! 👋 Ana **CirtaAI**, el guide ta3ek f Qacentina.\n\nAhder m3aya b'el ktiba ✍️, ab3athli **taswira** 📷 ta3 blassa, wla ahder m3aya b'el **sout** 🎤 — w nrod 3lik.",
  engineMode: 'CirtaAI',
  lang: 'darija',
};

let msgCounter = 0;
const newId = () => `m_${Date.now()}_${msgCounter++}`;

/** Minimal **bold** renderer. */
function RichText({ text }) {
  const parts = (text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, i) =>
    p.startsWith('**') && p.endsWith('**') ? (
      <strong key={i} className="font-extrabold text-stone-900">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={i}>{p}</React.Fragment>
    )
  );
}

export default function TabConcierge({
  startNodeId,
  onChangeStartNode,
  dayCode,
  onChangeDayCode,
  onOpenPass,
  onPlanGenerated,
  onViewOnMap,
  externalQueryTrigger,
  onConsumedExternalQuery,
}) {
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [pendingImage, setPendingImage] = useState(null); // { dataUrl, name }
  const [loading, setLoading] = useState(false);
  const [voiceState, setVoiceState] = useState('idle'); // idle | recording | transcribing
  const [voiceLang, setVoiceLang] = useState('fr-FR');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [speakingId, setSpeakingId] = useState(() => getActiveSpeechId());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [budgetDa, setBudgetDa] = useState(2000);
  const [familyOnly, setFamilyOnly] = useState(false);

  const messagesRef = useRef(messages);
  const scrollRef = useRef(null);
  const fileInputRef = useRef(null);
  const recorderRef = useRef(null);
  const recognitionRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);

  const allNodes = getAllNodes();
  const selectableStartNodes = allNodes.filter(
    (n) => STARTING_POINT_IDS.includes(n.id) || n.id === startNodeId
  );
  const currentStartNode = getNodeById(startNodeId);

  useEffect(() => {
    messagesRef.current = messages;
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => subscribeSpeech(setSpeakingId), []);

  useEffect(() => () => {
    stopSpeaking();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    recognitionRef.current?.abort?.();
  }, []);

  const pushMessage = (msg) => setMessages((prev) => [...prev, { id: newId(), ...msg }]);

  const speak = (msg) => {
    if (speakingId === msg.id) {
      stopSpeaking();
      return;
    }
    speakText(msg.text, msg.lang, { id: msg.id });
  };

  const sendMessage = async (rawText, opts = {}) => {
    const text = (rawText ?? input).trim();
    const image = opts.image !== undefined ? opts.image : pendingImage;
    if ((!text && !image) || loading) return;

    const history = messagesRef.current.filter((m) => m.id !== 'welcome');
    pushMessage({ role: 'user', text, image: image?.dataUrl || null, viaVoice: Boolean(opts.viaVoice) });
    setInput('');
    setPendingImage(null);
    setLoading(true);

    let reply;
    try {
      if (image) {
        reply = await runImageChat({ dataUrl: image.dataUrl, fileName: image.name, question: text, history });
      } else {
        reply = await runChatTurn(text, {
          history,
          startNodeId: opts.startNodeId || startNodeId,
          dayCode,
          budgetDa,
          familyOnly,
          forcePlan: opts.forcePlan,
        });
      }
    } catch {
      reply = { kind: 'chat', text: 'Smahli, kayen mochkil. Jarreb marra okhra 🙏', engineMode: 'Erreur', lang: 'darija' };
    }

    const botMsg = { id: newId(), role: 'bot', ...reply };
    setMessages((prev) => [...prev, botMsg]);
    setLoading(false);

    if (reply.kind === 'plan' && reply.result) {
      onPlanGenerated?.(reply.result);
    }

    if (reply.matchedNode) {
      onChangeStartNode?.(reply.matchedNode.id);
    }

    if (opts.viaVoice || autoSpeak) {
      speakText(botMsg.text, botMsg.lang, { id: botMsg.id });
    }
  };

  // Queries pushed from other tabs (CirtaLens, History...)
  useEffect(() => {
    if (externalQueryTrigger?.query) {
      sendMessage(externalQueryTrigger.query, {
        image: null,
        forcePlan: true,
        startNodeId: externalQueryTrigger.startNodeId || startNodeId,
      });
      onConsumedExternalQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalQueryTrigger]);

  /* ---------------- Photo ---------------- */
  const handlePickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToJpegDataUrl(file, 800, 0.75);
      setPendingImage({ dataUrl, name: file.name });
    } catch {
      pushMessage({ role: 'bot', kind: 'chat', text: "Ma qdertch nqra had taswira 😕. Jarreb wahda okhra.", lang: 'darija' });
    }
  };

  /* ---------------- Voice ---------------- */
  const SpeechRecognitionCtor =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

  const startBrowserRecognition = () => {
    const rec = new SpeechRecognitionCtor();
    rec.lang = voiceLang;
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
      setInput(finalText || interim);
    };
    rec.onerror = (ev) => {
      setVoiceState('idle');
      if (ev.error === 'not-allowed') {
        pushMessage({ role: 'bot', kind: 'chat', text: '🎤 Accès au micro refusé. Autorisez le micro dans votre navigateur.', lang: 'fr' });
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
        pushMessage({ role: 'bot', kind: 'chat', text: "🎤 Ma qdertch nfhem el vocal. Jarreb marra okhra.", lang: 'darija' });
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
    setSpeakingId(null);
    try {
      const canWhisper = getActiveGroqKey() && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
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
      pushMessage({ role: 'bot', kind: 'chat', text: '🎤 Accès au micro refusé. Autorisez le micro dans votre navigateur.', lang: 'fr' });
    }
  };

  const clearChat = () => {
    stopSpeaking();
    setSpeakingId(null);
    setMessages([WELCOME_MESSAGE]);
  };

  /* ---------------- Render helpers ---------------- */
  const renderPlan = (result) => (
    <div className="mt-3 space-y-3">
      {result.closureAlert && (
        <div className="rounded-xl border-2 border-amber-400 bg-[#FEF3C7] p-3 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-amber-950">
            <p className="font-extrabold">Alerte Fermeture ({result.closureAlert.day})</p>
            <p>{result.closureAlert.reason}</p>
            <p className="font-semibold">
              Alternatives : <span className="text-[#064E3B]">{result.closureAlert.alternatives.join(' · ')}</span>
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" /> Budget ≤ {result.constraints.budgetDa} DA
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" /> Ouvert ({result.constraints.dayCode})
        </span>
        {result.constraints.familyOnly && (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200">
            <CheckCircle2 className="w-3 h-3" /> Famille OK
          </span>
        )}
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
          Sources : {result.uniqueSources.join(', ')}
        </span>
      </div>

      <RcrInspector result={result} />

      <div className="flex items-center justify-between gap-2 px-0.5">
        <h3 className="text-xs font-extrabold text-stone-900">
          Étapes recommandées ({result.stops.length}) · {result.totalKm} km
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[#064E3B]">Total : {result.totalCostDa} DA</span>
          {onViewOnMap && (
            <button
              onClick={onViewOnMap}
              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#064E3B] text-white hover:bg-[#065F46] transition"
            >
              <MapIcon className="w-3 h-3 text-amber-300" /> Voir sur la carte
            </button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {result.stops.map((stop, idx) => (
          <StopCard key={stop.id} stop={stop} index={idx} dayCode={result.constraints.dayCode} onOpenPass={onOpenPass} />
        ))}
      </div>
    </div>
  );

  const renderMessage = (msg) => {
    if (msg.role === 'user') {
      return (
        <div key={msg.id} className="flex justify-end">
          <div className="max-w-[85%] sm:max-w-[70%] rounded-2xl rounded-br-md bg-[#064E3B] text-white px-3.5 py-2.5 text-sm shadow-sm space-y-2">
            {msg.image && <img src={msg.image} alt="Photo envoyée" className="rounded-xl max-h-60 w-auto object-cover" />}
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
      <div key={msg.id} className="flex justify-start gap-2">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 font-black text-sm flex items-center justify-center shrink-0 shadow">
          C
        </div>
        <div className={`${isPlan ? 'flex-1 min-w-0' : 'max-w-[85%] sm:max-w-[75%]'}`}>
          <div className="rounded-2xl rounded-tl-md bg-white border border-stone-200 px-3.5 py-2.5 text-sm text-stone-800 shadow-sm">
            <p dir="auto" className="whitespace-pre-line leading-relaxed">
              <RichText text={msg.text} />
            </p>

            {msg.matchedNode && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <button
                  onClick={() => onChangeStartNode(msg.matchedNode.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200 hover:bg-emerald-100"
                >
                  <MapPin className="w-3 h-3" /> Ana rani hna : {msg.matchedNode.name}
                </button>
                <button
                  onClick={() =>
                    sendMessage(`Je suis devant ${msg.matchedNode.name}, que visiter et où manger autour à pied ?`, {
                      image: null,
                      forcePlan: true,
                      startNodeId: msg.matchedNode.id,
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FEF3C7] text-amber-950 border border-amber-300 hover:bg-amber-100"
                >
                  <Sparkles className="w-3 h-3" /> Wach kayen qrib?
                </button>
              </div>
            )}

            {isPlan && renderPlan(msg.result)}
          </div>

          <div className="flex items-center gap-2 mt-1 px-1">
            <button
              onClick={() => speak(msg)}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-stone-500 hover:text-[#064E3B]"
              title="Écouter"
            >
              {speakingId === msg.id ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {speakingId === msg.id ? 'Arrêter' : 'Écouter'}
            </button>
            {msg.engineMode && msg.id !== 'welcome' && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-400">
                <Cpu className="w-3 h-3" /> {msg.engineMode}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  /* ---------------- Layout ---------------- */
  return (
    <div className="space-y-3">
      {/* Compact context bar + collapsible filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-stone-600 flex items-center gap-1.5 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
            <span className="truncate">
              <strong className="text-stone-900">{currentStartNode.name}</strong> · {dayCode} · ≤ {budgetDa} DA
              {familyOnly ? ' · Famille' : ''}
            </span>
          </p>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setAutoSpeak((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                autoSpeak ? 'bg-emerald-50 border-[#064E3B] text-[#064E3B]' : 'bg-[#FAF8F5] border-stone-200 text-stone-600'
              }`}
              title="Lire automatiquement les réponses"
            >
              {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Voix auto</span>
            </button>
            <button
              onClick={() => setSettingsOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border bg-[#FAF8F5] border-stone-200 text-stone-700 hover:bg-stone-100"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Filtres</span>
            </button>
            <button
              onClick={clearChat}
              className="p-1.5 rounded-lg border bg-[#FAF8F5] border-stone-200 text-stone-500 hover:text-red-600"
              title="Nouvelle conversation"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {settingsOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3">
            <div className="bg-[#FAF8F5] border border-stone-200 rounded-xl px-3 py-2">
              <span className="block text-[10px] font-semibold text-stone-500">📍 Ana rani hna (sans GPS)</span>
              <select
                value={startNodeId}
                onChange={(e) => onChangeStartNode(e.target.value)}
                className="w-full bg-transparent text-xs font-bold text-stone-900 focus:outline-none"
              >
                {selectableStartNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 bg-[#FAF8F5] border border-stone-200 rounded-xl px-3 py-2">
              <Calendar className="w-4 h-4 text-[#064E3B] shrink-0" />
              <div className="flex-1">
                <span className="block text-[10px] font-semibold text-stone-500">Jour de visite</span>
                <select
                  value={dayCode}
                  onChange={(e) => onChangeDayCode(e.target.value)}
                  className="w-full bg-transparent text-xs font-bold text-stone-900 focus:outline-none"
                >
                  {DAYS_LIST.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.label} ({d.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-[#FAF8F5] border border-stone-200 rounded-xl px-3 py-2">
              <Wallet className="w-4 h-4 text-[#D97706] shrink-0" />
              <div className="flex-1">
                <div className="flex items-center justify-between text-[10px] font-semibold text-stone-500">
                  <span>Budget Max</span>
                  <span className="font-extrabold text-stone-900">{budgetDa} DA</span>
                </div>
                <input
                  type="range"
                  min={500}
                  max={15000}
                  step={250}
                  value={budgetDa}
                  onChange={(e) => setBudgetDa(Number(e.target.value))}
                  className="w-full accent-[#064E3B] h-1.5"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFamilyOnly((v) => !v)}
                className={`flex items-center justify-center gap-1 px-2 py-2 rounded-xl border text-[11px] font-bold transition ${
                  familyOnly ? 'bg-emerald-50 border-[#064E3B] text-[#064E3B]' : 'bg-[#FAF8F5] border-stone-200 text-stone-700'
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Famille
              </button>
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value)}
                title="Langue du micro (navigateur)"
                className="rounded-xl border border-stone-200 bg-[#FAF8F5] px-2 text-[11px] font-bold text-stone-700 focus:outline-none"
              >
                <option value="fr-FR">🎤 FR</option>
                <option value="ar-DZ">🎤 AR/DZ</option>
                <option value="en-US">🎤 EN</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Chat window */}
      <div className="bg-[#F5F1EA] rounded-2xl border border-stone-200 shadow-sm flex flex-col h-[calc(100vh-260px)] min-h-[420px]">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
          {messages.map(renderMessage)}

          {loading && (
            <div className="flex justify-start gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 font-black text-sm flex items-center justify-center shrink-0">
                C
              </div>
              <div className="rounded-2xl rounded-tl-md bg-white border border-stone-200 px-4 py-3 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce" />
                <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce [animation-delay:150ms]" />
                <span className="w-2 h-2 rounded-full bg-stone-400 animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          )}

          {messages.length === 1 && !loading && (
            <div className="flex flex-wrap gap-1.5 pl-10">
              {PRESET_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => sendMessage(chip, { image: null })}
                  className="text-left text-[11px] font-semibold px-3 py-1.5 rounded-full bg-[#FEF3C7]/80 hover:bg-[#FEF3C7] text-amber-950 border border-amber-300 transition"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-stone-200 bg-white rounded-b-2xl p-2.5 space-y-2">
          {pendingImage && (
            <div className="relative inline-block">
              <img src={pendingImage.dataUrl} alt="Aperçu" className="h-20 rounded-xl border border-stone-200 object-cover" />
              <button
                onClick={() => setPendingImage(null)}
                className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-stone-900 text-white flex items-center justify-center"
                aria-label="Retirer la photo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-1.5"
          >
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handlePickImage} />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2.5 rounded-xl text-stone-600 hover:bg-stone-100 hover:text-[#D97706] transition shrink-0"
              title="Envoyer une photo"
              aria-label="Envoyer une photo"
            >
              <ImagePlus className="w-5 h-5" />
            </button>

            <input
              type="text"
              dir="auto"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                voiceState === 'recording'
                  ? '🎤 Je vous écoute...'
                  : voiceState === 'transcribing'
                  ? 'Transcription...'
                  : pendingImage
                  ? 'Ajoutez une question sur la photo (optionnel)...'
                  : 'Ekteb msg... (Darija, Français, العربية, English)'
              }
              className="flex-1 min-w-0 rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
            />

            {input.trim() || pendingImage ? (
              <button
                type="submit"
                disabled={loading}
                className="p-2.5 rounded-xl bg-[#064E3B] text-white hover:bg-[#065F46] disabled:opacity-60 transition shrink-0"
                aria-label="Envoyer"
              >
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5 text-amber-300" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={toggleVoice}
                disabled={loading || voiceState === 'transcribing'}
                className={`p-2.5 rounded-xl text-white transition shrink-0 disabled:opacity-60 ${
                  voiceState === 'recording' ? 'bg-red-600 animate-pulse' : 'bg-[#D97706] hover:bg-amber-700'
                }`}
                title={voiceState === 'recording' ? 'Arrêter et envoyer' : 'Parler'}
                aria-label="Message vocal"
              >
                {voiceState === 'transcribing' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : voiceState === 'recording' ? (
                  <Square className="w-5 h-5" />
                ) : (
                  <Mic className="w-5 h-5" />
                )}
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
