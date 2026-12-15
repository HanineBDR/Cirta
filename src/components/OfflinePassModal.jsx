import React, { useState } from 'react';
import { X, Ticket, CheckCircle2, MapPin, Copy, Check, ExternalLink, Printer } from 'lucide-react';

export default function OfflinePassModal({ passData, onClose }) {
  const [copied, setCopied] = useState(false);

  if (!passData) return null;

  const handleCopy = () => {
    navigator.clipboard?.writeText(passData.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${passData.lat},${passData.lng}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-[#FAF8F5] shadow-2xl border border-amber-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Heritage Banner */}
        <div className="bg-[#064E3B] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              <Ticket className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-amber-300 font-semibold">
                Pass Gratuit Hors-Ligne
              </p>
              <h3 className="text-base font-bold leading-tight">CirtaAI · Chid Blassa</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Ticket Body */}
        <div className="p-5 space-y-4">
          <div className="bg-white rounded-xl border border-stone-200 p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200 mb-1.5">
                  <CheckCircle2 className="w-3 h-3" /> Réservation Confirmée
                </span>
                <h4 className="text-lg font-extrabold text-stone-900 leading-snug">
                  {passData.placeName}
                </h4>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#FEF3C7] text-amber-900 border border-amber-300 shrink-0">
                {passData.priceDa > 0 ? `${passData.priceDa} DA` : 'Gratuit'}
              </span>
            </div>

            <div className="mt-3 pt-3 border-t border-dashed border-stone-200 flex items-center justify-between text-xs text-stone-600">
              <span>Jour : <strong className="text-stone-900">{passData.dateLabel}</strong></span>
              <span>Heure : <strong className="text-stone-900">{passData.timeLabel}</strong></span>
              <span>Source : <strong className="text-[#064E3B]">{passData.sourceName}</strong></span>
            </div>
          </div>

          {/* Unique Code Box */}
          <div className="bg-[#FEF3C7]/70 border-2 border-dashed border-amber-500 rounded-xl p-4 text-center">
            <p className="text-[11px] uppercase tracking-widest font-semibold text-amber-900">
              Code Unique à Présenter sur Place
            </p>
            <div className="mt-1 flex items-center justify-center gap-2">
              <span className="text-2xl font-black tracking-wider text-[#064E3B] font-mono">
                {passData.code}
              </span>
              <button
                onClick={handleCopy}
                className="p-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 hover:bg-amber-50 transition"
                title="Copier le code"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-amber-950 bg-white/80 px-3 py-1 rounded-full border border-amber-300">
              💵 Paiement cash sur place · Zéro paiement en ligne
            </p>
          </div>

          {/* Visual Cue (No GPS) */}
          <div className="bg-white rounded-xl border border-stone-200 p-3.5 text-xs text-stone-700">
            <p className="font-bold text-[#064E3B] flex items-center gap-1.5 mb-1">
              <MapPin className="w-3.5 h-3.5 text-[#D97706]" /> Repère visuel sans GPS :
            </p>
            <p className="leading-relaxed">{passData.visualCue}</p>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-stone-300 bg-white text-stone-800 text-xs font-bold hover:bg-stone-50 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Google Maps
            </a>
            <button
              onClick={() => window.print()}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#065F46] transition"
            >
              <Printer className="w-3.5 h-3.5" /> Capture / Imprimer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
