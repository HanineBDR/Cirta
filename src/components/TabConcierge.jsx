import React, { useState, useEffect } from 'react';
import {
  Send,
  MapPin,
  Camera,
  Calendar,
  Wallet,
  Users,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Cpu,
} from 'lucide-react';
import {
  DAYS_LIST,
  STARTING_POINT_IDS,
  getAllNodes,
  getNodeById,
  runConciergeQuery,
} from '../engine/rcrEngine';
import RcrInspector from './RcrInspector';
import StopCard from './StopCard';

const PRESET_CHIPS = [
  '1500 DA · Vendredi · Famille : win nrouhou w naklou?',
  'Hôtel qrib mel centre-ville + visite historique 1 jour',
  'Win nakel Chakhchoukha w nachri Jawzia b budget sghir?',
  'Parcours Ponts & Artisans de Constantine (2h)',
];

export default function TabConcierge({
  startNodeId,
  onChangeStartNode,
  dayCode,
  onChangeDayCode,
  onOpenCirtaLens,
  onOpenPass,
  externalQueryTrigger,
  onConsumedExternalQuery,
}) {
  const [query, setQuery] = useState(PRESET_CHIPS[0]);
  const [budgetDa, setBudgetDa] = useState(2000);
  const [familyOnly, setFamilyOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const allNodes = getAllNodes();
  const selectableStartNodes = allNodes.filter(
    (n) => STARTING_POINT_IDS.includes(n.id) || n.id === startNodeId
  );

  const executeQuery = async (textToRun, overrideOpts = {}) => {
    const q = (textToRun || query).trim();
    if (!q) return;
    setLoading(true);
    const res = await runConciergeQuery(q, {
      startNodeId: overrideOpts.startNodeId || startNodeId,
      dayCode: overrideOpts.dayCode || dayCode,
      budgetDa: overrideOpts.budgetDa ?? budgetDa,
      familyOnly: overrideOpts.familyOnly ?? familyOnly,
    });
    setResult(res);
    setLoading(false);
  };

  useEffect(() => {
    // Initial run on mount
    executeQuery(PRESET_CHIPS[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (externalQueryTrigger?.query) {
      setQuery(externalQueryTrigger.query);
      executeQuery(externalQueryTrigger.query, {
        startNodeId: externalQueryTrigger.startNodeId || startNodeId,
      });
      onConsumedExternalQuery?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalQueryTrigger]);

  const handlePresetClick = (chipText) => {
    setQuery(chipText);
    const lower = chipText.toLowerCase();
    let nextDay = dayCode;
    let nextBudget = budgetDa;
    let nextFamily = familyOnly;

    if (lower.includes('vendredi')) {
      nextDay = 'Ven';
      onChangeDayCode('Ven');
    }
    if (lower.includes('1500 da')) {
      nextBudget = 1500;
      setBudgetDa(1500);
    } else if (lower.includes('budget sghir')) {
      nextBudget = 1200;
      setBudgetDa(1200);
    } else if (lower.includes('hôtel')) {
      nextBudget = 12000;
      setBudgetDa(12000);
    }
    if (lower.includes('famille')) {
      nextFamily = true;
      setFamilyOnly(true);
    }

    executeQuery(chipText, {
      dayCode: nextDay,
      budgetDa: nextBudget,
      familyOnly: nextFamily,
    });
  };

  const currentStartNode = getNodeById(startNodeId);

  return (
    <div className="space-y-4">
      {/* Control Strip: Ana rani hna + CirtaLens + Day + Budget */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#064E3B] mb-1">
              📍 Ana rani hna / Position simulée (Sans GPS)
            </label>
            <div className="relative">
              <select
                value={startNodeId}
                onChange={(e) => onChangeStartNode(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              >
                {selectableStartNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={onOpenCirtaLens}
            className="mt-4 sm:mt-5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97706] text-white text-xs font-extrabold hover:bg-amber-700 transition shadow-sm"
          >
            <Camera className="w-4 h-4" /> CirtaLens Photo
          </button>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          {/* Day selector */}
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

          {/* Budget selector */}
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

          {/* Family Toggle */}
          <button
            type="button"
            onClick={() => setFamilyOnly((v) => !v)}
            className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs font-bold transition ${
              familyOnly
                ? 'bg-emerald-50 border-[#064E3B] text-[#064E3B]'
                : 'bg-[#FAF8F5] border-stone-200 text-stone-700'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Mode Famille
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] ${
                familyOnly ? 'bg-[#064E3B] text-white' : 'bg-stone-200 text-stone-600'
              }`}
            >
              {familyOnly ? 'ACTIF ✓' : 'Tous'}
            </span>
          </button>
        </div>

        <p className="text-[11px] text-stone-500 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#D97706]" />
          Distances calculées par formule <strong>Haversine</strong> depuis{' '}
          <strong className="text-stone-800">{currentStartNode.name}</strong>.
        </p>
      </div>

      {/* Chat Prompt + 4 Demo Preset Chips */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESET_CHIPS.map((chip) => (
            <button
              key={chip}
              onClick={() => handlePresetClick(chip)}
              className="text-left text-[11px] font-semibold px-3 py-1.5 rounded-full bg-[#FEF3C7]/70 hover:bg-[#FEF3C7] text-amber-950 border border-amber-300 transition"
            >
              {chip}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeQuery(query);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Posez votre question en Darija, Français, العربية ou English..."
            className="flex-1 rounded-xl border border-stone-300 bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#064E3B] text-white text-xs font-extrabold hover:bg-[#065F46] disabled:opacity-60 transition shrink-0"
          >
            {loading ? (
              <Sparkles className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4 text-amber-300" />
            )}
            <span className="hidden sm:inline">Analyser</span>
          </button>
        </form>
      </div>

      {/* Results Section */}
      {loading && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 text-center space-y-2">
          <Sparkles className="w-6 h-6 text-[#D97706] mx-auto animate-spin" />
          <p className="text-xs font-bold text-stone-700">
            Filtrage Knowledge Graph & Génération Groq en cours...
          </p>
        </div>
      )}

      {result && !loading && (
        <div className="space-y-4">
          {/* Closure Alert Banner (Friday / Day Rule Check) */}
          {result.closureAlert && (
            <div className="rounded-2xl border-2 border-amber-400 bg-[#FEF3C7] p-4 shadow-sm flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs text-amber-950">
                <p className="font-extrabold text-sm">
                  Alerte Fermeture ({result.closureAlert.day})
                </p>
                <p className="leading-relaxed">{result.closureAlert.reason}</p>
                <p className="font-semibold">
                  Alternatives ouvertes sélectionnées :{' '}
                  <span className="text-[#064E3B]">
                    {result.closureAlert.alternatives.join(' · ')}
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Verification Badges + Engine Status */}
          <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Budget ≤ {result.constraints.budgetDa} DA ✓
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ouvert ({result.constraints.dayCode}) ✓
                </span>
                {result.constraints.familyOnly && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Famille OK ✓
                  </span>
                )}
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
                  Sources Vérifiées ({result.uniqueSources.join(', ')}) ✓
                </span>
              </div>

              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-lg bg-stone-900 text-amber-300">
                <Cpu className="w-3.5 h-3.5" /> {result.engineMode}
              </span>
            </div>

            {/* AI Answer Box */}
            <div
              dir={result.constraints.lang === 'ar' ? 'rtl' : 'ltr'}
              className={`rounded-xl bg-[#FAF8F5] border border-stone-200 p-3.5 text-sm text-stone-800 leading-relaxed whitespace-pre-line ${
                result.constraints.lang === 'ar' ? 'font-arabic' : ''
              }`}
            >
              {result.answerText}
            </div>

            {/* Collapsible RCR Proof & Graph Inspector */}
            <RcrInspector result={result} />
          </div>

          {/* Visual Stop Cards */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-extrabold text-stone-900">
                Étapes Recommandées ({result.stops.length})
              </h3>
              <span className="text-xs font-bold text-[#064E3B]">
                Total estimé : {result.totalCostDa} DA
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {result.stops.map((stop, idx) => (
                <StopCard
                  key={stop.id}
                  stop={stop}
                  index={idx}
                  dayCode={result.constraints.dayCode}
                  onOpenPass={onOpenPass}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
