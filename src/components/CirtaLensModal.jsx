import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Camera,
  Upload,
  Sparkles,
  MapPin,
  Volume2,
  Square,
  Ticket,
  Compass,
  Footprints,
  CheckCircle2,
  Landmark,
} from 'lucide-react';
import {
  CIRTALENS_DEMO_SAMPLES,
  identifyLandmarkFromPhoto,
  speakText,
  stopSpeaking,
  subscribeSpeech,
  getActiveSpeechId,
  resizeImageToJpegDataUrl,
  isPassEligible,
} from '../engine/rcrEngine';

export default function CirtaLensModal({
  isOpen,
  onClose,
  onLocationUpdated,
  onExploreAround,
  onOpenPass,
}) {
  const [scanning, setScanning] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [activeSampleTitle, setActiveSampleTitle] = useState('');
  const [result, setResult] = useState(null);
  const [storyLang, setStoryLang] = useState('fr');
  const [activeSpeech, setActiveSpeech] = useState(() => getActiveSpeechId());
  const fileInputRef = useRef(null);

  useEffect(() => subscribeSpeech(setActiveSpeech), []);

  if (!isOpen) return null;

  const runAnalysis = async ({ base64DataUrl, fileName, sampleNodeId, label }) => {
    setScanning(true);
    setResult(null);
    setActiveSampleTitle(label || fileName || 'Photo capturée');

    const [identified] = await Promise.all([
      identifyLandmarkFromPhoto({ base64DataUrl, fileName, sampleNodeId }),
      new Promise((r) => setTimeout(r, 750)),
    ]);

    setResult(identified);
    setScanning(false);

    if (identified?.matchedNode) {
      onLocationUpdated?.(identified.matchedNode);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      // Resize & compress client-side (max 800px width, JPEG 0.75) for Groq Vision payload limits
      const dataUrl = await resizeImageToJpegDataUrl(file, 800, 0.75);
      setPreviewUrl(dataUrl);
      runAnalysis({
        base64DataUrl: dataUrl,
        fileName: file.name,
        label: file.name,
      });
    } catch {
      // Fallback if browser cannot decode image
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        setPreviewUrl(dataUrl);
        runAnalysis({ base64DataUrl: dataUrl, fileName: file.name, label: file.name });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSampleClick = (sample) => {
    setPreviewUrl(null);
    runAnalysis({
      sampleNodeId: sample.nodeId,
      label: sample.title,
    });
  };

  const matched = result?.matchedNode;
  const speechId = matched ? `lens_${matched.id}` : 'lens_none';
  const isSpeaking = activeSpeech === speechId;
  const canBookPass = matched ? isPassEligible(matched) : false;

  const storyText = matched
    ? storyLang === 'darija'
      ? matched.story_darija
      : storyLang === 'ar'
      ? matched.story_ar
      : storyLang === 'en'
      ? matched.story_en
      : matched.story_fr
    : '';

  const handleSpeakStory = () => {
    if (!matched) return;
    if (isSpeaking) {
      stopSpeaking();
      return;
    }
    speakText(storyText, storyLang, {
      id: speechId,
      fallbackText: matched.story_fr || matched.story_en,
      fallbackLang: 'fr',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#FAF8F5] shadow-2xl border border-stone-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#064E3B] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              <Camera className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-extrabold leading-tight">CirtaLens · Localisation Visuelle</h3>
              <p className="text-[11px] text-emerald-100">
                Scannez un monument pour mettre à jour votre position sans GPS
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 transition" aria-label="Fermer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Camera / Upload Controls */}
          <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-sm">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#065F46] transition shadow-sm"
              >
                <Camera className="w-4 h-4 text-amber-300" /> Prendre une Photo / Caméra
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-stone-300 bg-[#FAF8F5] text-stone-800 text-xs font-bold hover:bg-stone-100 transition"
              >
                <Upload className="w-4 h-4 text-[#D97706]" /> Importer une Image
              </button>
            </div>

            {/* 4 One-Click Demo Sample Photos */}
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500 mb-2">
                Photos Démo Instantanées (Sans fichier requis) :
              </p>
              <div className="grid grid-cols-2 gap-2">
                {CIRTALENS_DEMO_SAMPLES.map((sample) => (
                  <button
                    key={sample.nodeId}
                    onClick={() => handleSampleClick(sample)}
                    className={`group relative overflow-hidden rounded-xl p-3 text-left text-white bg-gradient-to-br ${sample.gradient} hover:scale-[1.01] transition shadow-sm`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/30 text-amber-200">
                        {sample.badge}
                      </span>
                      <Landmark className="w-4 h-4 text-white/80" />
                    </div>
                    <p className="text-xs font-extrabold leading-tight">{sample.title}</p>
                    <p className="text-[10px] text-white/80 mt-0.5">{sample.subtitle}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Scanning Animation */}
          {scanning && (
            <div className="relative rounded-2xl overflow-hidden bg-stone-900 text-white p-6 text-center space-y-3 border border-amber-400/40">
              {previewUrl && (
                <img src={previewUrl} alt="Aperçu" className="mx-auto h-36 w-full object-cover rounded-xl opacity-50" />
              )}
              <div className="absolute left-4 right-4 h-0.5 bg-amber-400 shadow-[0_0_12px_#fbbf24] animate-scanline" />
              <Sparkles className="w-7 h-7 text-amber-300 mx-auto animate-pulse" />
              <p className="text-sm font-bold">Analyse visuelle CirtaLens en cours...</p>
              <p className="text-xs text-stone-300">
                Identification du monument ({activeSampleTitle}) & calcul Haversine sans GPS
              </p>
            </div>
          )}

          {/* Result Card */}
          {result && matched && !scanning && (
            <div className="space-y-4">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt={matched.name}
                  className="w-full h-40 object-cover rounded-2xl border border-stone-200 shadow-sm"
                />
              )}

              {/* Auto-updated position banner */}
              <div className="rounded-2xl bg-emerald-900 text-white p-3.5 flex items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-amber-300 shrink-0" />
                  <div>
                    <p className="text-xs font-extrabold">
                      Position mise à jour : Vous êtes devant {matched.name} ✓
                    </p>
                    <p className="text-[11px] text-emerald-100">
                      Confiance {Math.round(result.confidence * 100)}% · {result.engineMode}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-white/15 shrink-0">
                  {matched.source_name}
                </span>
              </div>

              {/* Architectural Story & Facts */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-base font-extrabold text-stone-900">{matched.name}</h4>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-amber-900 border border-amber-300">
                    {matched.price_da === 0 ? 'Accès Libre' : `${matched.price_da} DA`}
                  </span>
                </div>

                <p className="text-xs text-stone-600 bg-amber-50/70 border border-amber-200 rounded-xl px-3 py-2">
                  <strong className="text-amber-900">Observation visuelle :</strong> {result.visualDetailsObserved}
                </p>

                {/* Story Switcher + Speech */}
                <div className="flex items-center justify-between gap-2 pt-1">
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
                          storyLang === l.id ? 'bg-[#064E3B] text-white' : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={handleSpeakStory}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
                      isSpeaking
                        ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                        : 'bg-emerald-50 text-[#064E3B] border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    {isSpeaking ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
                    {isSpeaking ? 'Arrêter' : "Écouter l'histoire"}
                  </button>
                </div>

                <p
                  dir={storyLang === 'ar' ? 'rtl' : 'ltr'}
                  className={`text-xs text-stone-700 leading-relaxed ${storyLang === 'ar' ? 'font-arabic text-sm' : ''}`}
                >
                  {storyText}
                </p>

                <div className="pt-2 border-t border-stone-100 space-y-1.5">
                  <p className="text-[11px] font-bold text-[#064E3B] uppercase tracking-wider">
                    3 Points Clés d'Architecture & Histoire :
                  </p>
                  {matched.architectural_highlights.map((fact, idx) => (
                    <p key={idx} className="text-xs text-stone-700 flex items-start gap-2">
                      <span className="text-[#D97706] font-extrabold">•</span>
                      <span>{fact}</span>
                    </p>
                  ))}
                </div>
              </div>

              {/* 3 Nearby Connected Stops */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 space-y-2.5 shadow-sm">
                <p className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#D97706]" /> 3 Étapes Connectées à Proximité :
                </p>
                <div className="space-y-2">
                  {result.nearbyStops.map(({ node, transit }) => (
                    <div
                      key={node.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F5] border border-stone-200 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-stone-900">{node.name}</p>
                        <p className="text-[11px] text-stone-600">
                          {node.price_da === 0 ? 'Gratuit' : `${node.price_da} DA`} · {node.source_name}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 font-bold text-[#064E3B] bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0">
                        <Footprints className="w-3.5 h-3.5" /> {transit.walkMin} min
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  onClick={() => {
                    onExploreAround?.(matched);
                    onClose();
                  }}
                  className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#D97706] text-white text-xs font-extrabold hover:bg-amber-700 transition shadow-sm"
                >
                  <Compass className="w-4 h-4" /> Explorer autour de moi (Concierge IA)
                </button>
                {canBookPass ? (
                  <button
                    onClick={() => onOpenPass?.(matched)}
                    className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#064E3B] text-white text-xs font-extrabold hover:bg-[#065F46] transition shadow-sm"
                  >
                    <Ticket className="w-4 h-4 text-amber-300" /> Chid Blassa (Pass Gratuit)
                  </button>
                ) : (
                  <span className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-50 text-[#064E3B] border border-emerald-200 text-xs font-extrabold">
                    <CheckCircle2 className="w-4 h-4" /> Accès Libre · Gratuit (0 DA)
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
