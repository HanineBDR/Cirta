import React, { useState, useMemo } from 'react';
import {
  Clock,
  Building2,
  Sparkles,
  Car,
  Footprints,
  Ticket,
  ShieldCheck,
  MessageSquareQuote,
} from 'lucide-react';
import { generateChronoEscapade, isPassEligible } from '../engine/rcrEngine';

const HOTELS = [
  { id: 'hotel_marriott', label: 'Constantine Marriott Hotel (5★)' },
  { id: 'hotel_novotel', label: 'Novotel Constantine (4★)' },
  { id: 'hotel_ibis', label: 'Ibis Constantine (3★)' },
  { id: 'hotel_cirta', label: 'Hôtel Cirta (Centre Historique)' },
  { id: 'hotel_hocine', label: 'Hôtel Hocine (Zouaghi)' },
];

const VIBES = [
  { id: 'panorama', label: 'Photos Panoramiques Express', icon: '📸' },
  { id: 'jawzia', label: 'Café & Pâtisserie (Jawzia)', icon: '☕' },
  { id: 'histoire', label: 'Histoire & Architecture', icon: '🏛️' },
];

export default function TabChronoEscapade({ dayCode, onOpenPass }) {
  const [hotelId, setHotelId] = useState('hotel_marriott');
  const [hours, setHours] = useState(2);
  const [vibe, setVibe] = useState('panorama');
  const [startClock, setStartClock] = useState('14:00');

  const plan = useMemo(
    () => generateChronoEscapade({ hotelId, hours, vibe, dayCode, startClock }),
    [hotelId, hours, vibe, dayCode, startClock]
  );

  const handleGenerateEscapadePass = () => {
    const firstVisitStop = plan.chosenStops[0] || plan.hotel;
    onOpenPass({
      ...firstVisitStop,
      name: `Chrono-Escapade ${plan.hours}h (${plan.hotel.name})`,
      price_da: plan.totalCostDa,
      visual_cue: `Départ ${plan.startTime} → ${plan.chosenStops
        .map((s) => s.name)
        .join(' → ')} → Retour garanti ${plan.endTime}`,
      source_name: 'CirtaAI Chrono',
    });
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#D97706]">
              <Clock className="w-3.5 h-3.5" /> Micro-Planificateur Hôtel
            </span>
            <h2 className="text-lg font-extrabold text-stone-900">
              Chrono-Escapade : Combien de temps libre avez-vous ?
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Itinéraire aller-retour minuté avec marge trafic ponts pour rentrer à votre hôtel à l'heure exacte.
            </p>
          </div>
        </div>

        {/* 3 Simple Inputs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Input 1: Starting Hotel */}
          <div>
            <label className="block text-xs font-bold text-stone-800 mb-1.5 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#064E3B]" /> 1. Hôtel de départ
            </label>
            <select
              value={hotelId}
              onChange={(e) => setHotelId(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2.5 text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
            >
              {HOTELS.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.label}
                </option>
              ))}
            </select>
          </div>

          {/* Departure Time + Input 2: Duration */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1.5">
                Heure départ
              </label>
              <input
                type="time"
                value={startClock}
                onChange={(e) => setStartClock(e.target.value)}
                className="w-full rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1.5">
                2. Temps libre
              </label>
              <div className="grid grid-cols-3 gap-1">
                {[2, 3, 4].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHours(h)}
                    className={`py-2 rounded-xl text-xs font-extrabold border transition ${
                      hours === h
                        ? 'bg-[#064E3B] text-white border-[#064E3B]'
                        : 'bg-[#FAF8F5] text-stone-700 border-stone-300 hover:bg-stone-100'
                    }`}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Input 3: Vibe */}
        <div>
          <label className="block text-xs font-bold text-stone-800 mb-1.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#D97706]" /> 3. Ambiance souhaitée
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {VIBES.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVibe(v.id)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold text-left transition ${
                  vibe === v.id
                    ? 'bg-[#FEF3C7] border-amber-500 text-amber-950 shadow-sm'
                    : 'bg-[#FAF8F5] border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <span className="text-base">{v.icon}</span>
                <span>{v.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="rounded-2xl bg-[#064E3B] text-white p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <p className="text-[11px] uppercase tracking-wider text-amber-300 font-bold">
            Boucle Garantie ({dayCode}) · {plan.startTime} → {plan.endTime}
          </p>
          <h3 className="text-base font-extrabold">
            {plan.stopsCount} étapes depuis {plan.hotel.name}
          </h3>
          <p className="text-xs text-emerald-100 mt-0.5">
            Coût total transport + visites estimé : <strong>{plan.totalCostDa} DA</strong> (cash sur place)
          </p>
        </div>

        <button
          onClick={handleGenerateEscapadePass}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D97706] hover:bg-amber-600 text-white text-xs font-extrabold transition shadow-md"
        >
          <Ticket className="w-4 h-4" /> Générer Pass Escapade
        </button>
      </div>

      {/* Minute-by-Minute Vertical Timeline */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 shadow-sm">
        <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-emerald-200">
          {plan.timeline.map((item, idx) => {
            const isTransit = item.type === 'transit' || item.type === 'buffer';
            const isEndpoint = item.type === 'departure' || item.type === 'return';

            return (
              <div key={idx} className="relative">
                {/* Timeline dot */}
                <span
                  className={`absolute -left-[22px] top-1 w-4 h-4 rounded-full border-2 border-white shadow-sm ${
                    isEndpoint
                      ? 'bg-[#064E3B]'
                      : item.type === 'buffer'
                      ? 'bg-[#D97706]'
                      : isTransit
                      ? 'bg-amber-400'
                      : 'bg-emerald-600'
                  }`}
                />

                <div
                  className={`rounded-xl p-3.5 border ${
                    isEndpoint
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : item.type === 'buffer'
                      ? 'bg-[#FEF3C7]/70 border-amber-300'
                      : isTransit
                      ? 'bg-[#FAF8F5] border-stone-200'
                      : 'bg-white border-stone-200 shadow-sm'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-stone-900 text-amber-300">
                        {item.time}
                      </span>
                      <h4 className="text-sm font-extrabold text-stone-900">{item.title}</h4>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {item.durationMin > 0 && (
                        <span className="text-[11px] font-bold text-stone-600 bg-white px-2 py-0.5 rounded-md border border-stone-200">
                          {item.durationMin} min
                        </span>
                      )}
                      {item.fareDa > 0 && (
                        <span className="text-[11px] font-extrabold text-amber-950 bg-[#FEF3C7] px-2 py-0.5 rounded-md border border-amber-300">
                          ~{item.fareDa} DA
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">{item.detail}</p>

                  {/* One-tap Taxi / Tramway instruction card */}
                  {item.darijaPhrase && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-white border border-amber-200 px-3 py-2 text-xs">
                      {item.title.includes('pied') ? (
                        <Footprints className="w-4 h-4 text-[#064E3B] shrink-0 mt-0.5" />
                      ) : (
                        <Car className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                          <MessageSquareQuote className="w-3 h-3 inline mr-1" />
                          Phrase à montrer au chauffeur :
                        </span>
                        <span className="font-bold text-stone-900">« {item.darijaPhrase} »</span>
                      </div>
                    </div>
                  )}

                  {item.node && item.type === 'stop' && (
                    <div className="mt-2 flex items-center justify-between text-[11px] text-[#064E3B] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" /> {item.node.source_name} ·{' '}
                        {item.node.trust_level}
                      </span>
                      {isPassEligible(item.node) ? (
                        <button
                          onClick={() => onOpenPass(item.node)}
                          className="underline hover:text-emerald-900 font-bold"
                        >
                          Pass étape gratuit →
                        </button>
                      ) : (
                        <span className="text-emerald-800 font-bold">Accès Libre · Gratuit (0 DA)</span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
