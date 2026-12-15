import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Network, ShieldCheck, GitBranch } from 'lucide-react';

export default function RcrInspector({ result }) {
  const [open, setOpen] = useState(false);

  if (!result) return null;

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-emerald-50 transition"
      >
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-[#064E3B]" />
          <span className="text-xs font-bold text-[#064E3B]">
            Inspecteur RCR (Preuve & Graphe)
          </span>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800">
            {result.eligibleCount} nœuds éligibles · {result.graphHops.length} sauts
          </span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-[#064E3B]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[#064E3B]" />
        )}
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-1 border-t border-emerald-200/70 space-y-3 text-xs text-stone-700">
          <div>
            <p className="font-bold text-stone-900 mb-1 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#064E3B]" /> Règles symboliques évaluées :
            </p>
            <ul className="space-y-1 pl-1">
              {result.rulesEvaluated.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="text-emerald-700 font-bold">•</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          {result.graphHops.length > 0 && (
            <div>
              <p className="font-bold text-stone-900 mb-1 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[#D97706]" /> Parcours du graphe (nearby_ids) :
              </p>
              <div className="flex flex-wrap gap-1.5">
                {result.graphHops.map((hop, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 bg-white border border-stone-200 px-2 py-1 rounded-lg text-[11px] font-medium"
                  >
                    {hop.from} <span className="text-[#D97706] font-bold">→</span> {hop.to}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="font-bold text-stone-800">Sources vérifiées :</span>
            {result.uniqueSources.map((src) => (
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
