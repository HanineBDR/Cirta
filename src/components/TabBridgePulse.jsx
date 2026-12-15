import React, { useState, useEffect, useMemo } from 'react';
import {
  CloudSun,
  Wind,
  Droplets,
  Eye,
  Sun,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  fetchConstantineWeather,
  interpretWeatherCode,
  computeBridgePulse,
} from '../engine/rcrEngine';

const STORAGE_KEY = 'cirta_crowd_overrides_v1';

export default function TabBridgePulse({ onJumpToSpot }) {
  const [weather, setWeather] = useState(null);
  const [loadingWeather, setLoadingWeather] = useState(true);
  const [simHour, setSimHour] = useState(() => {
    const h = new Date().getHours();
    return Math.min(21, Math.max(8, h));
  });
  const [crowdOverrides, setCrowdOverrides] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const loadWeather = async () => {
    setLoadingWeather(true);
    const data = await fetchConstantineWeather();
    setWeather(data);
    setLoadingWeather(false);
  };

  useEffect(() => {
    loadWeather();
  }, []);

  const handleReportCrowd = (nodeId, statusKey) => {
    const next = { ...crowdOverrides, [nodeId]: statusKey };
    setCrowdOverrides(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const pulse = useMemo(
    () => computeBridgePulse(simHour, weather, crowdOverrides),
    [simHour, weather, crowdOverrides]
  );

  const badgeStyle = (statusKey) => {
    if (statusKey === 'Quiet') return 'bg-emerald-50 text-emerald-800 border-emerald-300';
    if (statusKey === 'Packed') return 'bg-red-50 text-red-800 border-red-300';
    return 'bg-[#FEF3C7] text-amber-900 border-amber-300';
  };

  return (
    <div className="space-y-4">
      {/* Live Weather + Canyon Visibility */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#064E3B]">
                Météo Live · Constantine
              </span>
              <h3 className="text-base font-extrabold text-stone-900">
                Microclimat des Gorges (Open-Meteo)
              </h3>
            </div>
            <button
              onClick={loadWeather}
              className="p-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700"
              title="Actualiser météo"
            >
              <RefreshCw className={`w-4 h-4 ${loadingWeather ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {weather && (
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-xl bg-[#FAF8F5] border border-stone-200 p-2.5">
                <CloudSun className="w-4 h-4 text-[#D97706] mx-auto mb-1" />
                <p className="text-sm font-extrabold text-stone-900">
                  {Math.round(weather.temperature_2m)}°C
                </p>
                <p className="text-[10px] text-stone-500">
                  {interpretWeatherCode(weather.weather_code)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] border border-stone-200 p-2.5">
                <Droplets className="w-4 h-4 text-sky-600 mx-auto mb-1" />
                <p className="text-sm font-extrabold text-stone-900">
                  {weather.relative_humidity_2m}%
                </p>
                <p className="text-[10px] text-stone-500">Humidité</p>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] border border-stone-200 p-2.5">
                <Wind className="w-4 h-4 text-[#064E3B] mx-auto mb-1" />
                <p className="text-sm font-extrabold text-stone-900">
                  {Math.round(weather.wind_speed_10m)} km/h
                </p>
                <p className="text-[10px] text-stone-500">Vent</p>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] border border-stone-200 p-2.5">
                <Eye className="w-4 h-4 text-emerald-700 mx-auto mb-1" />
                <p className="text-sm font-extrabold text-stone-900">
                  {Math.round((weather.visibility ?? 18000) / 1000)} km
                </p>
                <p className="text-[10px] text-stone-500">Visibilité</p>
              </div>
            </div>
          )}

          {weather?.isOfflineFallback && (
            <p className="text-[11px] text-amber-800 font-semibold">
              Mode cache local actif (API météo indisponible).
            </p>
          )}
        </div>

        {/* Canyon Visibility Alert Card */}
        <div
          className={`rounded-2xl border p-4 shadow-sm flex flex-col justify-between ${
            pulse.canyonVisibility.level === 'clear'
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-[#FEF3C7] border-amber-300'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {pulse.canyonVisibility.level === 'clear' ? (
              <CheckCircle2 className="w-5 h-5 text-[#064E3B] shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
            )}
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-600">
                Indice Visibilité Gorges du Rhumel
              </span>
              <h3 className="text-base font-extrabold text-stone-900">
                {pulse.canyonVisibility.title}
              </h3>
              <p className="text-xs text-stone-700 mt-1 leading-relaxed">
                {pulse.canyonVisibility.detail}
              </p>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-black/10 text-[11px] font-semibold text-stone-700 flex items-center justify-between">
            <span>Capteur canyon : 36.3650° N, 6.6147° E</span>
            <span className="font-bold text-[#064E3B]">Actualisé</span>
          </div>
        </div>
      </div>

      {/* Sun-Angle & Golden Hour Demo Time Slider */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#D97706]" />
            <h3 className="text-sm font-extrabold text-stone-900">
              Simuler l'heure (Soleil & Trafic Ponts)
            </h3>
          </div>
          <span className="font-mono text-sm font-black px-3 py-1 rounded-xl bg-[#064E3B] text-amber-300">
            {String(simHour).padStart(2, '0')}:00
          </span>
        </div>

        <div>
          <input
            type="range"
            min={8}
            max={21}
            step={1}
            value={simHour}
            onChange={(e) => setSimHour(Number(e.target.value))}
            className="w-full accent-[#D97706]"
          />
          <div className="flex justify-between text-[10px] font-bold text-stone-500 mt-1">
            <span>08h Matin</span>
            <span>12h Zénith</span>
            <span className="text-[#D97706]">16h–18h Golden Hour ★</span>
            <span>21h Soirée</span>
          </div>
        </div>

        {/* Dynamic Recommendation Box */}
        <div className="rounded-xl bg-gradient-to-r from-[#064E3B] to-emerald-800 text-white p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-400 text-stone-950">
              <Sun className="w-3.5 h-3.5" /> {pulse.sunAdvice.badge}
            </span>
            <button
              onClick={() => onJumpToSpot?.(pulse.sunAdvice.bestSpotId)}
              className="text-[11px] font-bold underline text-amber-200 hover:text-white"
            >
              Voir sur la Carte →
            </button>
          </div>
          <h4 className="text-sm sm:text-base font-extrabold">{pulse.sunAdvice.headline}</h4>
          <p className="text-xs text-emerald-100 leading-relaxed">{pulse.sunAdvice.advice}</p>
        </div>
      </div>

      {/* Live Crowd-Status Board + 1-Tap Crowd Reporter */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-stone-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#064E3B]" /> Affluence Live & Signalement 1-Tap
            </h3>
            <p className="text-[11px] text-stone-500">
              Touristes et concierges d'hôtels peuvent actualiser l'état des ponts en un clic (sauvegardé localement).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {pulse.spotsStatus.map(({ node, statusKey, statusLabel, isReportedByUser }) => (
            <div
              key={node.id}
              className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold text-stone-900">{node.name}</h4>
                  <p className="text-[10px] text-stone-500">
                    Lumière idéale : {node.best_lighting === 'golden_hour' ? 'Golden Hour' : node.best_lighting === 'morning' ? 'Matin' : 'Toute la journée'}
                    {isReportedByUser ? ' · Mis à jour à l’instant ✓' : ''}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full border shrink-0 ${badgeStyle(
                    statusKey
                  )}`}
                >
                  {statusLabel}
                </span>
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-stone-200/70">
                <span className="text-[10px] font-semibold text-stone-500">Signaler :</span>
                <div className="flex gap-1">
                  {[
                    { k: 'Quiet', l: 'Calme' },
                    { k: 'Moderate', l: 'Modéré' },
                    { k: 'Packed', l: 'Saturé' },
                  ].map((opt) => (
                    <button
                      key={opt.k}
                      onClick={() => handleReportCrowd(node.id, opt.k)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                        statusKey === opt.k
                          ? 'bg-[#064E3B] text-white border-[#064E3B]'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      {opt.l}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
