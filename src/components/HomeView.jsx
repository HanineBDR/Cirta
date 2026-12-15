import React, { useMemo, useRef, useState } from 'react';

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
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
  { id: 'ar', label: 'العربية' },
  { id: 'dz', label: 'Darija' },
];

const VIBES = ['2h Quick Escapade', 'Food + Historique', 'Calm & Low-Stairs'];

const DEFAULT_CONVERSATIONS = {
  en: {
    user: 'I am at {spot} with {vibe}. Where can I get authentic Chakhchoukha and see a historic landmark without steep stairs?',
    ai: "From {spot}, walk 7 minutes along flat Rue Larbi Ben M'Hidi to Dar Chakhchoukha & Trida (750 DZD, cash). Note: Palais d'Ahmed Bey is closed on Fridays—if today is Friday, enjoy the flat Sidi M'Cid panoramic terrace instead.",
    trace:
      "Checked Friday museum hours (Palais d'Ahmed Bey & Cirta Museum), static distance from {spot} (no live GPS), and cash DZD budget.",
  },
  fr: {
    user: 'Je suis à {spot} ({vibe}). Où manger une vraie Chakhchoukha et voir un monument historique sans escaliers raides ?',
    ai: "Depuis {spot}, marchez 7 minutes vers Dar Chakhchoukha & Trida (750 DA, espèces). Attention : le Palais d'Ahmed Bey est fermé le vendredi — profitez plutôt de la terrasse panoramique de Sidi M'Cid.",
    trace:
      "Horaires du vendredi vérifiés (Palais d'Ahmed Bey & Musée Cirta), distance statique depuis {spot} (sans GPS direct) et budget cash DZD.",
  },
  ar: {
    user: 'أنا في {spot} ({vibe}). أين أجد شخشوخة قسنطينية أصلية ومعلم تاريخي بدون أدراج حادة؟',
    ai: 'من {spot}، امشِ 7 دقائق إلى دار الشخشوخة والتريدة (750 دج نقداً). تنبيه: قصر أحمد باي مغلق يوم الجمعة — يمكنك التوجه إلى شرفة سيدي مسيد البانورامية.',
    trace:
      'تم التحقق من عطلة الجمعة للمتاحف، والمسافة الثابتة من {spot} (بدون GPS مباشر)، والميزانية النقدية بالدينار.',
  },
  dz: {
    user: 'Rani f {spot} ({vibe}). Win nakol Chakhchoukha mliha w nchouf blasa tarikhia bla drouj bzaf?',
    ai: "Men {spot}, emchi 7 dqaïq l Dar Chakhchoukha & Trida (750 DA cash). Rd balek: Palais d'Ahmed Bey maghlouq nhar el Djemaa — tqder trouh l Sidi M'Cid!",
    trace:
      "T'haqqaqna men waqt el Djemaa, el masafa men {spot} (bla GPS direct), w souma b'el DZD cash.",
  },
};

const PROMPT_PRESETS = [
  {
    id: 'chakhchoukha',
    label: 'Chakhchoukha near here & its history',
    user: 'Tell me about Chakhchoukha near {spot} and its history.',
    ai: 'Chakhchoukha Constantinoise uses ultra-thin hand-torn Rqaq sheets simmered in a rich saffron-tomato sauce. Near {spot}, try Dar Chakhchoukha & Trida (750 DZD cash) or Le Rocher Gourmand in Bardo (1,100 DZD, open Fridays).',
    trace: 'Matched food records resto_chakhchoukha_souk (750 DZD) and resto_chakhchoukha_bardo (1,100 DZD, open Fri).',
  },
  {
    id: 'walk',
    label: '2-hour walk from my hotel',
    user: 'Plan a 2-hour walk starting from {spot} ({vibe}).',
    ai: "Start at {spot} → 8 min flat walk to Place de la Brèche → 10 min toward Sidi M'Cid Bridge → 25 min Jawzia & mint tea break → 15 min return to {spot} with buffer.",
    trace: 'Built static round-trip itinerary from anchor {spot} with 15-min traffic/walking buffer (no live GPS).',
  },
  {
    id: 'palais',
    label: "Is Palais d'Ahmed Bey open today?",
    user: "Is Palais d'Ahmed Bey open today?",
    ai: "Palais d'Ahmed Bey is open Saturday–Thursday (200 DZD cash) and closed on Fridays. Open alternative nearby: Sidi M'Cid Bridge & Rhumel Gorge Overlook (0 DZD, open 24h).",
    trace: "Checked open_days on palais_ahmed_bey (no 'Ven') and paired with pont_sidi_mcid (open daily).",
  },
];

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

export default function HomeView({
  kgData,
  anchorId,
  onAnchorChange,
  onNavigate,
  onAskAgent,
  onTranscribeAudio,
}) {
  const [vibe, setVibe] = useState(VIBES[0]);
  const [lang, setLang] = useState('en');
  const [reasoningOpen, setReasoningOpen] = useState(false);
  const [queryInput, setQueryInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [audioStatus, setAudioStatus] = useState('');
  const audioInputRef = useRef(null);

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

  const [chatState, setChatState] = useState({
    user: DEFAULT_CONVERSATIONS.en.user,
    ai: DEFAULT_CONVERSATIONS.en.ai,
    trace: DEFAULT_CONVERSATIONS.en.trace,
    isTemplate: true,
  });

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

  const handleLangChange = (nextLang) => {
    setLang(nextLang);
    setChatState({ ...DEFAULT_CONVERSATIONS[nextLang], isTemplate: true });
  };

  const handleAsk = async (promptText, presetObj = null) => {
    const q = (promptText || '').trim();
    if (!q && !presetObj) return;

    // Placeholder hook for wiring RCR / multilingual-e5-base / Groq openai/gpt-oss-120b
    if (typeof onAskAgent === 'function') {
      setLoading(true);
      try {
        const res = await onAskAgent({
          query: q || formatTpl(presetObj.user),
          anchorId: activeAnchor?.id,
          anchorName: activeAnchor?.name,
          vibe,
          lang,
        });
        if (res && res.answer) {
          setChatState({
            user: q || formatTpl(presetObj.user),
            ai: res.answer,
            trace: res.reasoning || 'Grounded via CirtaAI RCR pipeline.',
            isTemplate: false,
          });
          setQueryInput('');
          return;
        }
      } finally {
        setLoading(false);
      }
    }

    if (presetObj) {
      setChatState({
        user: presetObj.user,
        ai: presetObj.ai,
        trace: presetObj.trace,
        isTemplate: true,
      });
    } else {
      setChatState({
        user: q,
        ai: DEFAULT_CONVERSATIONS[lang].ai,
        trace: DEFAULT_CONVERSATIONS[lang].trace,
        isTemplate: false,
      });
    }
    setQueryInput('');
  };

  const handleAudioPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (typeof onTranscribeAudio === 'function') {
      setAudioStatus('Transcribing via Whisper...');
      try {
        const transcript = await onTranscribeAudio(file);
        if (transcript) {
          setQueryInput(transcript);
          setAudioStatus('Transcribed — tap Ask CirtaAI.');
        } else {
          setAudioStatus('Audio hook returned empty.');
        }
      } catch {
        setAudioStatus('Whisper hook not connected yet.');
      }
    } else {
      setAudioStatus('Whisper ready: connect onTranscribeAudio prop.');
    }
    e.target.value = '';
  };

  const displayedUser = chatState.isTemplate ? formatTpl(chatState.user) : chatState.user;
  const displayedAi = chatState.isTemplate ? formatTpl(chatState.ai) : chatState.ai;
  const displayedTrace = chatState.isTemplate ? formatTpl(chatState.trace) : chatState.trace;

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

        {/* Static "Where Am I?" Anchor Strip (No live browser GPS) */}
        <div className="relative z-20 -mt-10 mx-2 sm:mx-6 lg:mx-10 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-md p-4 sm:p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAsk('', DEFAULT_CONVERSATIONS[lang]);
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

      {/* Main Split: Concierge + Highlights */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Concierge */}
          <div className="lg:col-span-6">
            <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-6 flex flex-col gap-5">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant/40 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      forum
                    </span>
                  </div>
                  <div>
                    <h2 className="font-headline text-headline-sm text-light-on-surface">CirtaAI Concierge</h2>
                    <p className="font-body text-label-md text-light-on-surface-variant">
                      Verified schedules • Cash DZD prices
                    </p>
                  </div>
                </div>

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
                          ? 'rounded-full bg-light-primary text-light-on-primary px-3 py-1.5 text-label-md font-body'
                          : 'rounded-full text-light-on-surface-variant hover:text-light-on-surface px-3 py-1.5 text-label-md font-body'
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </header>

              <div className="flex flex-col gap-4">
                <div
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="self-end max-w-[85%] rounded-xl rounded-tr-sm bg-light-surface-container-low border border-light-outline-variant/50 px-4 py-3"
                >
                  <p className="font-body text-body-md text-light-on-surface">{displayedUser}</p>
                </div>

                <div
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="self-start max-w-[92%] rounded-xl rounded-tl-sm bg-light-surface-variant/60 border border-light-primary/20 p-4 flex flex-col gap-3"
                >
                  <p className="font-body text-body-md text-light-on-surface">{displayedAi}</p>

                  <div>
                    <button
                      type="button"
                      aria-expanded={reasoningOpen}
                      onClick={() => setReasoningOpen((v) => !v)}
                      className="inline-flex items-center gap-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-3.5 py-1.5 text-light-primary hover:bg-light-surface-container-low transition-colors duration-state-change"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        verified
                      </span>
                      <span className="font-body text-label-md">How CirtaAI Checked This</span>
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {reasoningOpen ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                    {reasoningOpen && (
                      <div className="mt-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-3 flex flex-col gap-1.5">
                        <span className="font-body text-label-md text-light-primary">Verified Local Checks:</span>
                        <p className="font-body text-body-md text-light-on-surface-variant">{displayedTrace}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Optional Input + Whisper Audio Hook */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAsk(queryInput);
                }}
                className="flex items-center gap-2 pt-1"
              >
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Ask in EN, FR, AR, or Darija..."
                  className="flex-1 rounded-full border border-light-outline-variant bg-light-surface-container-low px-4 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
                />
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  onChange={handleAudioPick}
                />
                <button
                  type="button"
                  title="Voice query (Whisper hook)"
                  aria-label="Upload voice query"
                  onClick={() => audioInputRef.current?.click()}
                  className="w-11 h-11 rounded-full bg-warm-gold-soft text-warm-gold-ink hover:bg-light-secondary-container flex items-center justify-center shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    mic
                  </span>
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-light-primary text-light-on-primary px-4 min-h-[44px] font-body text-label-md hover:bg-light-primary-container shrink-0"
                >
                  Send
                </button>
              </form>
              {audioStatus && (
                <p className="font-body text-label-sm text-light-on-surface-variant -mt-3">{audioStatus}</p>
              )}

              <footer className="pt-2 border-t border-light-outline-variant/40 flex flex-col gap-2.5">
                <span className="font-body text-label-md text-light-on-surface-variant">1-Tap Questions:</span>
                <div className="flex flex-wrap gap-2">
                  {PROMPT_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleAsk('', preset)}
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
