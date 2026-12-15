import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Network, ShieldCheck, GitBranch, Cpu, Clock, AlertCircle } from 'lucide-react';

const STATUS_STYLE = {
  ok: 'bg-emerald-100 text-[#064E3B] border-emerald-300',
  warn: 'bg-amber-100 text-amber-900 border-amber-300',
  fallback: 'bg-stone-200 text-stone-800 border-stone-300',
};

export default function RcrInspector({ result }) {
  const [open, setOpen] = useState(false);

  if (!result) return null;

  const trace = result.trace || [];
  const hops = result.graphHops || [];
  const excluded = (result.excluded || []).filter((x) => x.reason !== 'hôtel non demandé');
  const isLive = result.engine?.synthesis === 'groq';

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-emerald-50 transition gap-2"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Network className="w-4 h-4 text-[#064E3B] shrink-0" />
          <span className="text-xs font-bold text-[#064E3B]">Inspecteur RCR (Trace d’Exécution)</span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800">
            {result.eligibleCount} éligibles · {hops.length} sauts
            {typeof result.totalMs === 'number' ? ` · ${result.totalMs} ms` : ''}
          </span>
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
              isLive ? 'bg-stone-900 text-amber-300 border-stone-800' : 'bg-amber-100 text-amber-950 border-amber-300'
            }`}
          >
            <Cpu className="w-3 h-3" /> {result.engineMode}
          </span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-[#064E3B] shrink-0" /> : <ChevronDown className="w-4 h-4 text-[#064E3B] shrink-0" />}
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-emerald-200/70 space-y-3 text-xs text-stone-700">
          {/* Runtime Step-by-Step Trace */}
          {trace.length > 0 && (
            <div className="space-y-2">
              <p className="font-bold text-stone-900 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#064E3B]" /> Pipeline Agent ({trace.length} étapes) :
              </p>
              <div className="space-y-1.5">
                {trace.map((step) => (
                  <div key={step.n} className="rounded-lg bg-white border border-emerald-200/80 p-2.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-extrabold text-stone-900">
                        {step.n}. {step.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            STATUS_STYLE[step.status] || STATUS_STYLE.ok
                          }`}
                        >
                          {step.tool}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-stone-500">
                          <Clock className="w-3 h-3" /> {step.ms} ms
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-stone-700 font-medium">{step.summary}</p>
                    {step.details?.length > 0 && (
                      <ul className="text-[11px] text-stone-600 pl-3 space-y-0.5 border-l-2 border-emerald-200">
                        {step.details.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Graph Hops */}
          {hops.length > 0 && (
            <div>
              <p className="font-bold text-stone-900 mb-1 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[#D97706]" /> Parcours du graphe (nearby_ids) :
              </p>
              <div className="flex flex-wrap gap-1.5">
                {hops.map((hop, idx) => (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border ${
                      hop.edge === false
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-white border-stone-200 text-stone-800'
                    }`}
                  >
                    {hop.from} <span className="text-[#D97706] font-bold">→</span> {hop.to}
                    {hop.edge === false && <span className="text-[9px] uppercase font-bold">(hors-arête)</span>}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Excluded Closed / Filtered Nodes */}
          {excluded.length > 0 && (
            <div>
              <p className="font-bold text-stone-900 mb-1 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-700" /> Nœuds exclus ({excluded.length}) :
              </p>
              <div className="flex flex-wrap gap-1">
                {excluded.map((ex) => (
                  <span key={ex.id} className="text-[10px] px-2 py-0.5 rounded-md bg-white border border-stone-200 text-stone-700">
                    {ex.name} ({ex.reason})
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="font-bold text-stone-800">Sources vérifiées :</span>
            {(result.uniqueSources || []).map((src) => (
              <span
                key={src}
                className="px-2 py-0.5 rounded-md bg-white border border-emerald-300 text-[11px] font-bold text-[#064E3B]"
              >
                {src}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
