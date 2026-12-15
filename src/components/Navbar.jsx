import React from 'react';

const NAV_ITEMS = [
  { id: 'home', label: '1. Home & AI Guide' },
  { id: 'food', label: '2. Food, Stays & History' },
  { id: 'vision', label: '3. Vision & Bridges' },
  { id: 'darija', label: '4. Darija & Passes' },
];

export default function Navbar({ activeView, onNavigate, onOpenGroqModal }) {
  return (
    <header className="sticky top-0 z-40 bg-light-surface-container-lowest border-b border-light-outline-variant/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-3 shrink-0 text-left"
        >
          <svg
            width="42"
            height="42"
            viewBox="0 0 48 48"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <circle cx="24" cy="24" r="23" fill="#0D3B2E" stroke="#D4A34A" strokeWidth="2" />
            <path d="M10 31C14 27 18 22 24 22C30 22 34 27 38 31" stroke="#D4A34A" strokeWidth="2" strokeLinecap="round" />
            <path d="M16 18V31M32 18V31M10 25H38" stroke="#FAF9F6" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="24" cy="12" r="2" fill="#D4A34A" />
            <circle cx="16" cy="15" r="1.5" fill="#D4A34A" />
            <circle cx="32" cy="15" r="1.5" fill="#D4A34A" />
            <path d="M16 15L24 12L32 15" stroke="#D4A34A" strokeWidth="1" strokeDasharray="2 2" />
          </svg>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-headline text-title-lg text-light-primary">CirtaAI</span>
            <span className="font-body text-label-sm rounded-full bg-light-surface-variant text-light-primary px-2.5 py-0.5">
              Constantine • Offline-Ready
            </span>
          </div>
        </button>

        <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1.5">
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={
                  active
                    ? 'rounded-full bg-light-primary text-light-on-primary px-4 py-2 min-h-[40px] inline-flex items-center font-body text-label-md transition-colors duration-state-change'
                    : 'rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface px-4 py-2 min-h-[40px] inline-flex items-center font-body text-label-md transition-colors duration-state-change'
                }
              >
                {item.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onNavigate('emergency')}
            className="rounded-full bg-emergency-tint text-emergency-ink border border-emergency-crimson/20 hover:bg-light-error-container px-4 py-2 min-h-[40px] inline-flex items-center gap-1.5 ml-1 font-body text-label-md transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              emergency
            </span>
            <span>Emergency &amp; Safety</span>
          </button>

          {onOpenGroqModal && (
            <button
              type="button"
              onClick={onOpenGroqModal}
              title="Configurer clé API Groq (Qwen / Whisper)"
              aria-label="Configuration Groq"
              className="rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-primary hover:bg-light-surface-variant w-10 h-10 inline-flex items-center justify-center transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                key
              </span>
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}

export function Footer({ onNavigate }) {
  return (
    <footer className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest mt-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-headline text-title-md text-light-primary">CirtaAI</span>
          <span className="font-body text-body-md text-light-on-surface-variant">
            Guide Intelligent de Constantine • Zero Login • Cash DZD Friendly
          </span>
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onNavigate('darija')}
            className="text-label-md font-body text-light-primary hover:underline"
          >
            Darija Phrase Card
          </button>
          <button
            type="button"
            onClick={() => onNavigate('emergency')}
            className="text-label-md font-body text-emergency-crimson hover:underline"
          >
            Emergency &amp; Safety
          </button>
        </div>
      </div>
    </footer>
  );
}
