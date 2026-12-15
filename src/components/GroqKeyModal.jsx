import React, { useState } from 'react';
import { X, KeyRound, ExternalLink, RotateCcw, CheckCircle2 } from 'lucide-react';
import { DEFAULT_GROQ_KEY, getActiveGroqKey, saveGroqKey } from '../engine/rcrEngine';

export default function GroqKeyModal({ isOpen, onClose, onSaved }) {
  const [keyInput, setKeyInput] = useState(() => getActiveGroqKey());
  const [savedNotice, setSavedNotice] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e) => {
    e.preventDefault();
    saveGroqKey(keyInput);
    setSavedNotice(true);
    onSaved?.(keyInput);
    setTimeout(() => {
      setSavedNotice(false);
      onClose();
    }, 900);
  };

  const handleReset = () => {
    saveGroqKey('');
    setKeyInput(DEFAULT_GROQ_KEY);
    onSaved?.(DEFAULT_GROQ_KEY);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden"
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
            CirtaAI utilise <strong className="text-stone-900">Groq Llama-3.3-70B</strong> (RAG & Traduction Darija)
            et <strong className="text-stone-900">Llama-4-Scout Vision</strong> (CirtaLens) avec bascule automatique
            vers le moteur RCR hors-ligne.
          </p>

          <div>
            <label className="block text-xs font-bold text-stone-800 mb-1.5">
              Clé API Groq (pré-configurée pour la démo)
            </label>
            <input
              type="text"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="gsk_..."
              className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-xs font-mono text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#064E3B]"
            />
          </div>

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
              <CheckCircle2 className="w-4 h-4" /> Clé mise à jour avec succès !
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
