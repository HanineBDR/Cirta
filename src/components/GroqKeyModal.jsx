import React, { useState } from 'react';
import {
  X,
  KeyRound,
  ExternalLink,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  DEFAULT_GROQ_KEY,
  getActiveGroqKey,
  saveGroqKey,
  discoverGroqModels,
  getModelOverrides,
  saveModelOverrides,
} from '../engine/rcrEngine';

export default function GroqKeyModal({ isOpen, onClose, onSaved }) {
  const [keyInput, setKeyInput] = useState(() => getActiveGroqKey());
  const [savedNotice, setSavedNotice] = useState(false);
  const [testing, setTesting] = useState(false);
  const [diag, setDiag] = useState(null);
  const [overrides, setOverrides] = useState(() => getModelOverrides());

  if (!isOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    const res = await discoverGroqModels(keyInput.trim(), true);
    setDiag(res);
    if (res.ok) {
      setOverrides((prev) => ({
        text: prev.text && res.textModels.includes(prev.text) ? prev.text : res.selectedText,
        vision: prev.vision && res.visionModels.includes(prev.vision) ? prev.vision : res.selectedVision,
        whisper: prev.whisper && res.whisperModels.includes(prev.whisper) ? prev.whisper : res.selectedWhisper,
      }));
    }
    setTesting(false);
  };

  const handleSave = (e) => {
    e.preventDefault();
    saveGroqKey(keyInput);
    saveModelOverrides(overrides);
    setSavedNotice(true);
    onSaved?.(keyInput);
    setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 900);
  };

  const handleReset = () => {
    saveGroqKey('');
    saveModelOverrides({ text: '', vision: '', whisper: '' });
    setKeyInput(DEFAULT_GROQ_KEY);
    setOverrides({ text: '', vision: '', whisper: '' });
    setDiag(null);
    onSaved?.(DEFAULT_GROQ_KEY);
  };

  const statusBadge = () => {
    if (!diag) return null;
    if (diag.ok && diag.allActiveIds.length > 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-[#064E3B] border border-emerald-200">
          <CheckCircle2 className="w-3.5 h-3.5" /> Clé valide ✓ ({diag.allActiveIds.length} modèles actifs)
        </span>
      );
    }
    if (diag.status === 401) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
          <AlertCircle className="w-3.5 h-3.5" /> Clé invalide (401)
        </span>
      );
    }
    if (diag.ok && diag.allActiveIds.length === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-300">
          <AlertCircle className="w-3.5 h-3.5" /> Aucun modèle activé
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
        <AlertCircle className="w-3.5 h-3.5" /> {diag.error || 'Erreur réseau'}
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-stone-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#064E3B] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-amber-300" />
            <h3 className="font-bold text-base">Configuration Clé API Groq</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <p className="text-xs text-stone-600 leading-relaxed">
            CirtaAI privilégie <strong className="text-stone-900">Qwen sur Groq</strong> (auto-détecté via{' '}
            <code className="text-[11px] bg-stone-100 px-1 py-0.5 rounded">/openai/v1/models</code> pour Chat, Vision
            &amp; Whisper) avec bascule automatique vers le moteur RCR hors-ligne.
          </p>

          <div>
            <label className="block text-xs font-bold text-stone-800 mb-1.5">Clé API Groq</label>
            <div className="flex gap-2">
              <input
                type="password"
                value={keyInput}
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  setDiag(null);
                }}
                placeholder="gsk_..."
                className="flex-1 rounded-xl border border-stone-300 px-3 py-2.5 text-xs font-mono text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
              />
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || !keyInput.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D97706] hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold shrink-0 transition"
              >
                {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Tester la clé Groq
              </button>
            </div>
          </div>

          {/* Diagnostic & Model Picker */}
          {diag && (
            <div className="rounded-xl border border-stone-200 bg-[#FAF8F5] p-3 space-y-2.5 text-xs">
              <div>{statusBadge()}</div>

              {diag.ok && diag.allActiveIds.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-stone-500 mb-0.5">
                      Modèle Chat / Traduction ({diag.textModels.length})
                    </label>
                    <select
                      value={overrides.text || diag.selectedText}
                      onChange={(e) => setOverrides((p) => ({ ...p, text: e.target.value }))}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-mono text-stone-800"
                    >
                      {diag.textModels.map((id) => (
                        <option key={id} value={id}>
                          {id}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-stone-500 mb-0.5">
                      Modèle Vision CirtaLens ({diag.visionModels.length})
                    </label>
                    {diag.visionModels.length > 0 ? (
                      <select
                        value={overrides.vision || diag.selectedVision}
                        onChange={(e) => setOverrides((p) => ({ ...p, vision: e.target.value }))}
                        className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-mono text-stone-800"
                      >
                        {diag.visionModels.map((id) => (
                          <option key={id} value={id}>
                            {id}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-[11px] text-amber-800">Aucun modèle vision activé sur cette clé.</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase text-stone-500 mb-0.5">
                      Modèle Audio Whisper ({diag.whisperModels.length})
                    </label>
                    {diag.whisperModels.length > 0 ? (
                      <select
                        value={overrides.whisper || diag.selectedWhisper}
                        onChange={(e) => setOverrides((p) => ({ ...p, whisper: e.target.value }))}
                        className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-mono text-stone-800"
                      >
                        {diag.whisperModels.map((id) => (
                          <option key={id} value={id}>
                            {id}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-[11px] text-amber-800">Aucun modèle Whisper activé sur cette clé.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <a
            href="https://console.groq.com/authenticate"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D97706] hover:underline"
          >
            Obtenir ou gérer une clé sur Groq Console <ExternalLink className="w-3.5 h-3.5" />
          </a>

          {savedNotice && (
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
              <CheckCircle2 className="w-4 h-4" /> Clé et modèles enregistrés !
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Clé par défaut
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#064E3B] text-white text-xs font-bold hover:bg-[#065F46] transition"
            >
              Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
