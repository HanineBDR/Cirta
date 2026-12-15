import React, { useState, useEffect } from 'react';
import {
  Languages,
  BookOpen,
  Volume2,
  Square,
  Maximize2,
  X,
  Search,
  Sparkles,
  Compass,
  Clock,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import phrasebook from '../data/darija_phrasebook.json';
import historyTimeline from '../data/history_timeline.json';
import {
  translateDarijaPhrase,
  speakText,
  stopSpeaking,
  subscribeSpeech,
  getActiveSpeechId,
} from '../engine/rcrEngine';

const PHRASE_CATEGORIES = [
  'Tous',
  'Salutations',
  'Makla',
  'Transport & Taxi',
  'Souk & Prix',
  'Expressions Qacentiniya',
];

export default function TabDarijaHistory({ onExploreEraWithAgent }) {
  const [subTab, setSubTab] = useState('darija'); // 'darija' | 'history'
  const [activeCategory, setActiveCategory] = useState('Tous');
  const [searchText, setSearchText] = useState('');
  const [translateInput, setTranslateInput] = useState('');
  const [translating, setTranslating] = useState(false);
  const [liveTranslation, setLiveTranslation] = useState(null);
  const [selectedDictCard, setSelectedDictCard] = useState(null);
  const [merchantCard, setMerchantCard] = useState(null);
  const [historyLang, setHistoryLang] = useState('fr');
  const [activeSpeech, setActiveSpeech] = useState(() => getActiveSpeechId());

  useEffect(() => subscribeSpeech(setActiveSpeech), []);

  const toggleSpeak = (id, text, lang, fallbackText) => {
    if (activeSpeech === id) {
      stopSpeaking();
      return;
    }
    speakText(text, lang, { id, fallbackText, fallbackLang: 'fr' });
  };

  const filteredPhrases = phrasebook.filter((p) => {
    const matchesCat = activeCategory === 'Tous' || p.category === activeCategory;
    if (!matchesCat) return false;
    if (!searchText.trim()) return true;
    const q = searchText.toLowerCase();
    return (
      p.darija_latin.toLowerCase().includes(q) ||
      p.darija_ar.includes(searchText) ||
      p.fr.toLowerCase().includes(q) ||
      p.en.toLowerCase().includes(q) ||
      p.ar.includes(searchText)
    );
  });

  const handleTranslate = async (e) => {
    e.preventDefault();
    if (!translateInput.trim()) return;
    setTranslating(true);
    const res = await translateDarijaPhrase(translateInput);
    setLiveTranslation(res);
    setTranslating(false);
  };

  return (
    <div className="space-y-4">
      {/* Sub-Toggle: Traducteur Darija vs Histoire de Cirta */}
      <div className="bg-white rounded-2xl border border-stone-200 p-1.5 shadow-sm grid grid-cols-2 gap-1.5">
        <button
          onClick={() => setSubTab('darija')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
            subTab === 'darija'
              ? 'bg-[#064E3B] text-white shadow-sm'
              : 'text-stone-700 hover:bg-stone-100'
          }`}
        >
          <Languages className="w-4 h-4 text-amber-300" /> Traducteur Darija Constantinoise
        </button>
        <button
          onClick={() => setSubTab('history')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
            subTab === 'history'
              ? 'bg-[#064E3B] text-white shadow-sm'
              : 'text-stone-700 hover:bg-stone-100'
          }`}
        >
          <BookOpen className="w-4 h-4 text-amber-300" /> Histoire de Cirta (5 Ères)
        </button>
      </div>

      {/* SUBTAB 1: DARIJA QACENTINIYA TRANSLATOR */}
      {subTab === 'darija' && (
        <div className="space-y-4">
          {/* Pure Groq AI Translator Box (Decoupled from Phrasebook) */}
          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
            <div>
              <h3 className="text-sm font-extrabold text-stone-900">
                Traducteur IA Darija Constantinoise (Qacentiniya)
              </h3>
              <p className="text-[11px] text-stone-500">
                Traduction contextuelle directe par Groq (Darija Latine & Arabe, FR, EN) — comprend l'argot et les fautes de frappe.
              </p>
            </div>

            <form onSubmit={handleTranslate} className="flex gap-2">
              <input
                type="text"
                value={translateInput}
                onChange={(e) => setTranslateInput(e.target.value)}
                placeholder="Ex: where is the mesume of cirta / Je veux acheter du cuivre..."
                className="flex-1 rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2.5 text-xs sm:text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
              <button
                type="submit"
                disabled={translating || !translateInput.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#D97706] hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition"
              >
                {translating ? (
                  <Sparkles className="w-4 h-4 animate-spin" />
                ) : (
                  <Languages className="w-4 h-4" />
                )}
                {translating ? 'Traduction...' : 'Traduire'}
              </button>
            </form>

            {translating && (
              <div className="rounded-xl bg-[#FAF8F5] border border-stone-200 p-4 flex items-center gap-2.5 text-xs font-bold text-stone-700">
                <Sparkles className="w-4 h-4 text-[#D97706] animate-spin" />
                Traduction IA en Darija Constantinoise (Groq Llama-3.3-70B) en cours...
              </div>
            )}

            {!translating && liveTranslation?.error && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex items-center gap-2.5 text-xs font-bold text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{liveTranslation.errorMessage}</span>
              </div>
            )}

            {!translating && liveTranslation && !liveTranslation.error && (
              <div className="rounded-xl bg-[#FEF3C7]/60 border border-amber-300 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#064E3B] text-amber-300">
                      {liveTranslation.engineBadge || 'TRADUCTION IA GROQ (QACENTINIYA)'}
                    </span>
                    {liveTranslation.detected_lang && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white text-stone-700 border border-stone-200">
                        Langue : {liveTranslation.detected_lang}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        toggleSpeak('darija_live', liveTranslation.darija_latin, 'darija', liveTranslation.fr)
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                        activeSpeech === 'darija_live'
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-white text-[#064E3B] border-emerald-200'
                      }`}
                    >
                      {activeSpeech === 'darija_live' ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}{' '}
                      {activeSpeech === 'darija_live' ? 'Arrêter' : 'Écouter'}
                    </button>
                    <button
                      onClick={() => setMerchantCard(liveTranslation)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#064E3B] text-white text-[11px] font-bold"
                    >
                      <Maximize2 className="w-3.5 h-3.5" /> Montrer au commerçant
                    </button>
                  </div>
                </div>

                <p className="text-base font-extrabold text-[#064E3B]">
                  {liveTranslation.darija_latin}
                </p>
                <p dir="rtl" className="text-lg font-bold font-arabic text-stone-900">
                  {liveTranslation.darija_ar}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-stone-700 pt-1 border-t border-amber-200">
                  <p>
                    <strong>FR :</strong> {liveTranslation.fr}
                  </p>
                  <p>
                    <strong>EN :</strong> {liveTranslation.en}
                  </p>
                </div>
                {liveTranslation.note && (
                  <p className="text-[11px] text-amber-950 italic">
                    💡 {liveTranslation.note}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Independent Quick-Tap Phrasebook Library */}
          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#064E3B]">
                  Bibliothèque Rapide · Dictionnaire Qacentiniya ({phrasebook.length} expressions)
                </h4>
                <p className="text-[11px] text-stone-500">
                  Touchez une carte pour l'afficher, l'écouter ou la montrer en plein écran.
                </p>
              </div>
            </div>

            {selectedDictCard && (
              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white text-[#064E3B] border border-emerald-300">
                    <CheckCircle2 className="w-3 h-3" /> DICTIONNAIRE QACENTINIYA VÉRIFIÉ
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => speakText(selectedDictCard.darija_latin, 'fr')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#064E3B] border border-emerald-200 text-[11px] font-bold"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> Écouter
                    </button>
                    <button
                      onClick={() => setMerchantCard(selectedDictCard)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#064E3B] text-white text-[11px] font-bold"
                    >
                      <Maximize2 className="w-3.5 h-3.5" /> Montrer au commerçant
                    </button>
                    <button
                      onClick={() => setSelectedDictCard(null)}
                      className="p-1 rounded-lg text-stone-500 hover:bg-white"
                      aria-label="Fermer la fiche"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <p className="text-base font-extrabold text-[#064E3B]">
                  {selectedDictCard.darija_latin}
                </p>
                <p dir="rtl" className="text-lg font-bold font-arabic text-stone-900">
                  {selectedDictCard.darija_ar}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-stone-700">
                  <p><strong>FR :</strong> {selectedDictCard.fr}</p>
                  <p><strong>EN :</strong> {selectedDictCard.en}</p>
                </div>
                {selectedDictCard.context_note && (
                  <p className="text-[11px] text-emerald-900 italic">💡 {selectedDictCard.context_note}</p>
                )}
              </div>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Filtrer les cartes du lexique (ex: Jawzia, taxi, N7ass, salam)..."
                className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] pl-9 pr-3 py-2 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PHRASE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition ${
                    activeCategory === cat
                      ? 'bg-[#064E3B] text-white border-[#064E3B]'
                      : 'bg-[#FAF8F5] text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Phrase Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
              {filteredPhrases.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedDictCard(item)}
                  className={`cursor-pointer rounded-xl border p-3.5 flex flex-col justify-between gap-2 transition ${
                    selectedDictCard?.id === item.id
                      ? 'border-[#064E3B] bg-emerald-50/40 ring-1 ring-[#064E3B]'
                      : 'border-stone-200 bg-[#FAF8F5] hover:border-amber-300'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        {item.category}
                      </span>
                      <span className="text-[10px] text-stone-500 font-mono">
                        /{item.pronunciation}/
                      </span>
                    </div>
                    <p className="text-sm font-extrabold text-[#064E3B]">{item.darija_latin}</p>
                    <p dir="rtl" className="text-base font-bold font-arabic text-stone-900">
                      {item.darija_ar}
                    </p>
                    <p className="text-xs text-stone-700">🇫🇷 {item.fr}</p>
                    <p className="text-xs text-stone-600">🇬🇧 {item.en}</p>
                    <p dir="rtl" className="text-xs font-arabic text-stone-600">
                      🇩🇿 {item.ar}
                    </p>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 pt-2 border-t border-stone-200/70"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={() =>
                        toggleSpeak(`phrase_${item.id}`, item.darija_latin, 'darija', item.fr)
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold ${
                        activeSpeech === `phrase_${item.id}`
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-100'
                      }`}
                    >
                      {activeSpeech === `phrase_${item.id}` ? (
                        <Square className="w-3 h-3 fill-current" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5 text-[#064E3B]" />
                      )}{' '}
                      {activeSpeech === `phrase_${item.id}` ? 'Arrêter' : 'Écouter'}
                    </button>
                    <button
                      onClick={() => setMerchantCard(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#064E3B] text-white text-[11px] font-bold hover:bg-[#065F46]"
                    >
                      <Maximize2 className="w-3.5 h-3.5 text-amber-300" /> Montrer au commerçant
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: HISTOIRE DE CIRTA (5 ERAS INTERACTIVE TIMELINE) */}
      {subTab === 'history' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-stone-900">
                2 500 ans d'Histoire : De Cirta Numide à Constantine
              </h3>
              <p className="text-[11px] text-stone-500">
                Explorez chaque époque et lancez l'agent IA sur les monuments associés.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-stone-100 p-1">
              {[
                { id: 'darija', label: 'Darija' },
                { id: 'fr', label: 'FR' },
                { id: 'ar', label: 'AR' },
                { id: 'en', label: 'EN' },
              ].map((l) => (
                <button
                  key={l.id}
                  onClick={() => setHistoryLang(l.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    historyLang === l.id
                      ? 'bg-[#064E3B] text-white shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative pl-6 space-y-4 before:content-[''] before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-amber-300">
            {historyTimeline.map((era, idx) => {
              const title =
                historyLang === 'darija'
                  ? era.title_darija
                  : historyLang === 'ar'
                  ? era.title_ar
                  : historyLang === 'en'
                  ? era.title_en
                  : era.title_fr;

              const summary =
                historyLang === 'darija'
                  ? era.summary_darija
                  : historyLang === 'ar'
                  ? era.summary_ar
                  : historyLang === 'en'
                  ? era.summary_en
                  : era.summary_fr;

              return (
                <div key={era.id} className="relative">
                  <span className="absolute -left-[23px] top-4 w-5 h-5 rounded-full bg-[#064E3B] text-amber-300 text-[10px] font-black flex items-center justify-center border-2 border-white shadow">
                    {idx + 1}
                  </span>

                  <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-amber-950 border border-amber-300">
                        <Clock className="w-3 h-3" /> {era.period_years}
                      </span>
                      <button
                        onClick={() =>
                          toggleSpeak(`era_${era.id}`, summary, historyLang, era.summary_fr || era.summary_en)
                        }
                        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                          activeSpeech === `era_${era.id}`
                            ? 'text-red-700 bg-red-50 border-red-200'
                            : 'text-[#064E3B] bg-emerald-50 border-emerald-200'
                        }`}
                      >
                        {activeSpeech === `era_${era.id}` ? (
                          <Square className="w-3 h-3 fill-current" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}{' '}
                        {activeSpeech === `era_${era.id}` ? 'Arrêter' : 'Écouter'}
                      </button>
                    </div>

                    <div dir={historyLang === 'ar' ? 'rtl' : 'ltr'}>
                      <h4
                        className={`text-base font-extrabold text-stone-900 ${
                          historyLang === 'ar' ? 'font-arabic text-lg' : ''
                        }`}
                      >
                        {title}
                      </h4>
                      <p
                        className={`text-xs text-stone-700 leading-relaxed mt-1.5 ${
                          historyLang === 'ar' ? 'font-arabic text-sm' : ''
                        }`}
                      >
                        {summary}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                      <div className="flex flex-wrap gap-1">
                        {era.key_figures.map((fig) => (
                          <span
                            key={fig}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-stone-100 text-stone-700"
                          >
                            {fig}
                          </span>
                        ))}
                      </div>

                      <button
                        onClick={() => onExploreEraWithAgent?.(era.agent_query)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-extrabold hover:bg-[#065F46] transition"
                      >
                        <Compass className="w-3.5 h-3.5 text-amber-300" /> Explorer les lieux liés avec l'Agent
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Full-Screen High-Contrast Merchant Card Modal */}
      {merchantCard && (
        <div
          className="fixed inset-0 z-50 bg-stone-950 text-white flex flex-col justify-between p-6"
          onClick={() => setMerchantCard(null)}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-widest font-bold text-amber-300">
              Mode Commerçant · CirtaAI
            </span>
            <button
              onClick={() => setMerchantCard(null)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20"
              aria-label="Fermer"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div
            className="my-auto text-center space-y-6 max-w-lg mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <p dir="rtl" className="text-4xl sm:text-5xl font-black font-arabic leading-snug text-amber-300">
              {merchantCard.darija_ar}
            </p>
            <p className="text-2xl sm:text-3xl font-extrabold text-white">
              {merchantCard.darija_latin}
            </p>
            <div className="pt-4 border-t border-white/20 space-y-1 text-sm text-stone-300">
              <p>🇫🇷 {merchantCard.fr}</p>
              <p>🇬🇧 {merchantCard.en}</p>
            </div>
            <button
              onClick={() =>
                toggleSpeak(`merchant_${merchantCard.id}`, merchantCard.darija_latin, 'darija', merchantCard.fr)
              }
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-amber-500 text-stone-950 text-sm font-black hover:bg-amber-400 transition"
            >
              {activeSpeech === `merchant_${merchantCard.id}` ? (
                <Square className="w-4 h-4 fill-current" />
              ) : (
                <Volume2 className="w-5 h-5" />
              )}{' '}
              {activeSpeech === `merchant_${merchantCard.id}` ? 'Arrêter' : 'Prononcer à voix haute'}
            </button>
          </div>

          <p className="text-center text-xs text-stone-400">
            Touchez n'importe où pour fermer l'écran plein format
          </p>
        </div>
      )}
    </div>
  );
}
