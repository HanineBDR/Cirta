import React, { useState } from 'react';

const COPY = {
  en: {
    back: 'Back to Guide',
    title: 'Need Immediate Help?',
    sub: 'Tap any card below to call directly from your phone. No internet or account required.',
  },
  fr: {
    back: 'Retour au Guide',
    title: "Besoin d'aide immédiate ?",
    sub: 'Appuyez sur une carte ci-dessous pour appeler directement. Sans internet ni compte.',
  },
  ar: {
    back: 'العودة إلى الدليل',
    title: 'هل تحتاج إلى مساعدة فورية؟',
    sub: 'اضغط على أي بطاقة أدناه للاتصال مباشرة من هاتفك. لا يتطلب إنترنت أو حساباً.',
  },
};

const EMERGENCY_CARDS = [
  {
    number: '1548',
    label: 'Police / Urban Emergency',
    sub: 'Sûreté Nationale (Constantine city & medina)',
    cta: 'Tap to Call 1548',
  },
  {
    number: '14',
    label: 'Civil Protection / Fire & Rescue',
    sub: 'Protection Civile (Canyon, bridge & fire rescue)',
    cta: 'Tap to Call 14',
  },
  {
    number: '1021',
    label: 'Ambulance / Medical Urgent Care',
    sub: 'SAMU & Civil Protection Medical Response',
    cta: 'Tap to Call 1021',
  },
];

export default function EmergencyView({ onBack }) {
  const [lang, setLang] = useState('en');
  const t = COPY[lang];

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      <header className="sticky top-0 z-40 bg-light-surface-container-lowest border-b border-light-outline-variant/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-primary px-5 py-2.5 min-h-[44px] hover:border-light-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                arrow_back
              </span>
              <span className="font-body text-label-lg">{t.back}</span>
            </button>
            <div className="hidden sm:flex items-center gap-2 pl-2">
              <span className="font-headline text-title-md text-light-primary">CirtaAI</span>
              <span className="font-body text-label-sm rounded-full bg-light-surface-variant text-light-primary px-2.5 py-0.5">
                Offline-Ready
              </span>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Safety language"
            className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-low p-1 border border-light-outline-variant/60"
          >
            {[
              { id: 'ar', label: 'العربية' },
              { id: 'fr', label: 'Français' },
              { id: 'en', label: 'English' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLang(opt.id)}
                className={
                  lang === opt.id
                    ? 'rounded-full bg-light-primary text-light-on-primary px-4 py-1.5 min-h-[40px] font-body text-label-md'
                    : 'rounded-full text-light-on-surface-variant px-4 py-1.5 min-h-[40px] font-body text-label-md'
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-8">
        <section
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="rounded-xl bg-emergency-tint border border-emergency-crimson/25 p-6 sm:p-8 flex flex-col gap-6"
        >
          <div className="flex flex-col gap-1.5">
            <div className="inline-flex items-center gap-2 text-emergency-ink">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                emergency
              </span>
              <span className="font-body text-label-lg">Algeria National Emergency Numbers</span>
            </div>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-emergency-ink">
              {t.title}
            </h1>
            <p className="font-body text-body-lg text-emergency-ink max-w-prose">{t.sub}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {EMERGENCY_CARDS.map((card) => (
              <a
                key={card.number}
                href={`tel:${card.number}`}
                className="rounded-xl bg-light-surface-container-lowest border border-emergency-crimson/20 p-6 shadow-sm flex flex-col justify-between gap-4 hover:border-emergency-crimson transition-colors"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-body text-label-md text-emergency-ink">{card.label}</span>
                  <span className="font-mono text-display-lg-mobile md:text-display-lg text-emergency-crimson tabular-nums">
                    {card.number}
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant">{card.sub}</span>
                </div>
                <span className="inline-flex items-center justify-center gap-2 rounded-full bg-emergency-crimson text-on-emergency-crimson py-3 px-5 min-h-[48px] font-body text-label-lg">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    call
                  </span>
                  {card.cta}
                </span>
              </a>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-6 flex flex-col gap-4 h-full">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-light-surface-variant text-light-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  local_hospital
                </span>
              </div>
              <h2 className="font-body text-title-lg text-light-on-surface">Hospitals &amp; Medical Care</h2>
            </div>
            <div className="flex flex-col gap-3">
              <div className="rounded-lg bg-light-surface-container-low p-3.5">
                <p className="font-body text-title-md text-light-on-surface">CHU Benbadis (University Hospital)</p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  24/7 Emergency Wing • Right across Sidi M&apos;Cid Bridge plateau.
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-low p-3.5">
                <p className="font-body text-title-md text-light-on-surface">Clinique El Bir / City Pharmacies</p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Ask any hotel reception for the nearest 24h night pharmacy (&quot;Pharmacie de Garde&quot;).
                </p>
              </div>
            </div>
          </article>

          <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-6 flex flex-col gap-4 h-full">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-light-surface-variant text-light-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  shield
                </span>
              </div>
              <h2 className="font-body text-title-lg text-light-on-surface">Security &amp; Tourist Assistance</h2>
            </div>
            <div className="flex flex-col gap-3">
              <div className="rounded-lg bg-light-surface-container-low p-3.5">
                <p className="font-body text-title-md text-light-on-surface">Sûreté de Wilaya (Central Station)</p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Near Place des Martyrs &amp; City Center; officers regularly patrol bridge viewpoints.
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-low p-3.5">
                <p className="font-body text-title-md text-light-on-surface">Gendarmerie Nationale (Roadways)</p>
                <p className="font-body text-body-md text-light-on-surface-variant font-mono tabular-nums">
                  Call 1055 for highway or airport road assistance.
                </p>
              </div>
            </div>
          </article>

          <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-6 flex flex-col gap-4 h-full">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-warm-gold-soft text-warm-gold-ink flex items-center justify-center">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  tips_and_updates
                </span>
              </div>
              <h2 className="font-body text-title-lg text-light-on-surface">Constantine Visitor Tips</h2>
            </div>
            <ul className="flex flex-col gap-2.5 text-body-md text-light-on-surface-variant">
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-light-primary text-[18px] mt-0.5" aria-hidden="true">
                  check_circle
                </span>
                <span>
                  <strong className="text-light-on-surface">Steep Steps &amp; Railings:</strong> Wear grippy shoes on medina stone stairs and stay behind gorge railings.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-light-primary text-[18px] mt-0.5" aria-hidden="true">
                  check_circle
                </span>
                <span>
                  <strong className="text-light-on-surface">Small DZD Cash:</strong> Keep 200, 500, and 1,000 DZD notes for taxis, water, and Souk El Asser stalls.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-light-primary text-[18px] mt-0.5" aria-hidden="true">
                  check_circle
                </span>
                <span>
                  <strong className="text-light-on-surface">Return Buffer:</strong> Allow 20 minutes extra before flights or meetings on bridge approach roads.
                </span>
              </li>
            </ul>
          </article>
        </section>

        <div
          role="alert"
          className="w-full rounded-xl bg-light-surface-variant border border-light-outline-variant p-5 flex items-center gap-3"
        >
          <span className="material-symbols-outlined text-light-primary text-[24px]" aria-hidden="true">
            screenshot
          </span>
          <div className="flex flex-col">
            <span className="font-body text-title-md text-light-on-surface">Save Offline / Screenshot Tip</span>
            <span className="font-body text-body-md text-light-on-surface-variant">
              Take a screenshot of this page right now so emergency numbers and hospital directions stay on your phone without internet or an account.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
