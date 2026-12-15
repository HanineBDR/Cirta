import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Footprints,
  Car,
  ExternalLink,
  Ticket,
  Volume2,
  Square,
  ShieldCheck,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  speakText,
  stopSpeaking,
  subscribeSpeech,
  getActiveSpeechId,
  isPassEligible,
} from '../engine/rcrEngine';

const CATEGORY_META = {
  monument: { label: 'Monument', color: 'bg-emerald-50 text-[#064E3B] border-emerald-200' },
  hotel: { label: 'Hôtel', color: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  food: { label: 'Makla & Café', color: 'bg-amber-50 text-amber-900 border-amber-200' },
  artisan_culture: { label: 'Artisanat & Culture', color: 'bg-rose-50 text-rose-900 border-rose-200' },
};

export default function StopCard({ stop, dayCode, onOpenPass, index }) {
  const [storyLang, setStoryLang] = useState('fr');
  const speechId = `stop_${stop.id}_${index ?? 0}`;
  const [activeSpeech, setActiveSpeech] = useState(() => getActiveSpeechId());

  useEffect(() => subscribeSpeech(setActiveSpeech), []);

  const isSpeaking = activeSpeech === speechId;
  const cat = CATEGORY_META[stop.category] || CATEGORY_META.monument;
  const isOpen = !dayCode || stop.open_days.includes(dayCode);
  const canBookPass = isPassEligible(stop);

  const storyText =
    storyLang === 'darija'
      ? stop.story_darija
      : storyLang === 'ar'
      ? stop.story_ar
      : storyLang === 'en'
      ? stop.story_en
      : stop.story_fr;

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`;

  const handleSpeak = () => {
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    speakText(storyText, storyLang, {
      id: speechId,
      fallbackText: stop.story_fr || stop.story_en,
      fallbackLang: 'fr',
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200 shadow-sm hover:shadow-md transition p-4 space-y-3">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {typeof index === 'number' && (
              <span className="w-5 h-5 rounded-full bg-[#064E3B] text-white text-[11px] font-bold flex items-center justify-center">
                {index + 1}
              </span>
            )}
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${cat.color}`}>
              {cat.label}
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                isOpen
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {isOpen ? `Ouvert (${dayCode || 'Aujourd’hui'})` : `Fermé (${dayCode})`}
            </span>
            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700">
              <ShieldCheck className="w-3 h-3 text-[#064E3B]" /> {stop.source_name} · {stop.trust_level}
            </span>
          </div>
          <h4 className="text-base font-extrabold text-stone-900 leading-snug">{stop.name}</h4>
        </div>

        <div className="text-right shrink-0">
          <span className="inline-block px-2.5 py-1 rounded-xl bg-[#FEF3C7] text-amber-950 text-xs font-extrabold border border-amber-300">
            {stop.price_da === 0 ? 'Gratuit' : `${stop.price_da} DA`}
          </span>
        </div>
      </div>

      {/* Haversine Distance & Transit */}
      {stop.transitFromStart && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 bg-[#FAF8F5] rounded-xl px-3 py-2 border border-stone-200/70">
          <span className="font-semibold text-stone-800">{stop.transitFromStart.distanceKm} km</span>
          <span className="inline-flex items-center gap-1">
            <Footprints className="w-3.5 h-3.5 text-[#064E3B]" /> {stop.transitFromStart.walkMin} min à pied
          </span>
          <span className="inline-flex items-center gap-1">
            <Car className="w-3.5 h-3.5 text-[#D97706]" /> {stop.transitFromStart.taxiMin} min taxi
            {stop.transitFromStart.fareDa > 0 ? ` (~${stop.transitFromStart.fareDa} DA)` : ''}
          </span>
          <span className="inline-flex items-center gap-1 ml-auto text-stone-500">
            <Clock className="w-3.5 h-3.5" /> ~{stop.duration_min} min visite
          </span>
        </div>
      )}

      {/* Visual Cue (No-GPS landmark instructions) */}
      <div className="text-xs text-stone-700 bg-amber-50/50 border border-amber-200/80 rounded-xl px-3 py-2">
        <span className="font-bold text-amber-900 inline-flex items-center gap-1 mr-1">
          <MapPin className="w-3.5 h-3.5 text-[#D97706]" /> Repère visuel :
        </span>
        {stop.visual_cue}
      </div>

      {/* Story Language Toggle + Audio */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-stone-100 p-0.5">
            {[
              { id: 'darija', label: 'Darija' },
              { id: 'fr', label: 'FR' },
              { id: 'ar', label: 'AR' },
              { id: 'en', label: 'EN' },
            ].map((l) => (
              <button
                key={l.id}
                onClick={() => setStoryLang(l.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  storyLang === l.id ? 'bg-[#064E3B] text-white shadow-sm' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <button
            onClick={handleSpeak}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
              isSpeaking
                ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                : 'bg-emerald-50 text-[#064E3B] border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            {isSpeaking ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
            {isSpeaking ? 'Arrêter' : 'Écouter'}
          </button>
        </div>

        <p
          dir={storyLang === 'ar' ? 'rtl' : 'ltr'}
          className={`text-xs text-stone-700 leading-relaxed ${storyLang === 'ar' ? 'font-arabic text-sm' : ''}`}
        >
          {storyText}
        </p>
      </div>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-stone-300 text-stone-800 text-xs font-bold hover:bg-stone-50 transition"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Ouvrir sur Google Maps
        </a>
        {canBookPass ? (
          <button
            onClick={() => onOpenPass(stop)}
            className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#065F46] transition shadow-sm"
          >
            <Ticket className="w-3.5 h-3.5 text-amber-300" /> Chid Blassa (Pass Gratuit)
          </button>
        ) : (
          <span className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-50 text-[#064E3B] border border-emerald-200 text-xs font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" /> Accès Libre · Gratuit (0 DA)
          </span>
        )}
      </div>
    </div>
  );
}
