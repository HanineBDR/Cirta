import React, { useMemo, useState } from 'react';

const ARTISAN_IMAGES = [
  'https://lh3.googleusercontent.com/aida/ALJJyrDRVnmvTIYBHW68QbCGI2Jnh3R6J1eKcCdxyr81GZ-1lqKsYLsBlPXo4Ybq2GZ9e74SVWe7TcExPd5RzatT0Z3_-oCWIZNr2p9pkPr0w9cYkhpb21CWtST7u8_FJ8bXU4ZxnnbrKx7sRR9GoCIEyBZ9lh6zFoSSne8F-F0fooTlLWCoa3mcWaj-vzdoiut5FZmDIjj6QoSJOZolq2TDCoxQklXsfEQwP_QkufqLq6_PYT7vD1IKyXlDYHZ8j6Cw',
  'https://lh3.googleusercontent.com/aida/ALJJyrAx1RY2MQbwIAMcCrLbBSDyaykgQsGh1qr5X7uN4ER7Utl4E0ZtCrMhT7Xbz0QrXHWMgfzcqYL9R_Q178sg_wAZT_GZTP2fFZR1pMTe_jywRbAmuTt7XRfWfrE1r3x_Y59UeLBpjpZRVl6BVA-t9j39XgZub2R8PiAUD5XQ6xdCTi3USb-I0MB3NyNUuGD6losLLizUcfSZfWvvSZZazdoPds9UTgiC-Tnetg7Iz1h78bCeNV7W-Q',
];

export default function DarijaPassesView({ phrasebookData = [], kgData = [] }) {
  const categories = useMemo(
    () => Array.from(new Set(phrasebookData.map((p) => p.category))),
    [phrasebookData]
  );

  const [activeCat, setActiveCat] = useState(categories[0] || 'Makla');
  const [merchantPhrase, setMerchantPhrase] = useState(null);
  const [reserveSpot, setReserveSpot] = useState(null);
  const [visitorName, setVisitorName] = useState('');
  const [visitorSlot, setVisitorSlot] = useState('Today • 15:30');
  const [pass, setPass] = useState({
    code: 'CIRTA-4829',
    spot: 'Souk El Asser — Maîtres Dinandiers (N7ass)',
    visitor: 'Yasmine • Today 15:30',
  });

  const visiblePhrases = useMemo(
    () => phrasebookData.filter((p) => p.category === activeCat),
    [phrasebookData, activeCat]
  );

  const artisans = useMemo(
    () => kgData.filter((item) => item.category === 'artisan_culture'),
    [kgData]
  );

  const handleGeneratePass = (e) => {
    e.preventDefault();
    const code = `CIRTA-${Math.floor(1000 + Math.random() * 9000)}`;
    setPass({
      code,
      spot: reserveSpot || pass.spot,
      visitor: `${visitorName.trim() || 'Guest'} • ${visitorSlot}`,
    });
    setReserveSpot(null);
    setVisitorName('');
  };

  return (
    <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
          Darija Phrase Card &amp; Artisan Offline Passes
        </h1>
        <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose">
          Speak like a guest in Constantine, show big clear cards to taxi drivers or merchants, and reserve artisan visits with cash on arrival.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Darija Phrasebook from darija_phrasebook.json */}
        <section className="lg:col-span-6 flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <h2 className="font-headline text-headline-sm text-light-on-surface">Darija Constantinoise</h2>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCat(cat)}
                  className={
                    activeCat === cat
                      ? 'rounded-full bg-light-primary text-light-on-primary px-4 py-2 min-h-[40px] font-body text-label-md'
                      : 'rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface px-4 py-2 min-h-[40px] font-body text-label-md hover:border-light-primary'
                  }
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            {visiblePhrases.map((phrase) => (
              <article
                key={phrase.id}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="font-body text-title-lg text-light-on-surface" dir="rtl">
                      {phrase.darija_ar}
                    </span>
                    <span className="font-body text-body-lg text-light-primary font-semibold">
                      “{phrase.darija_latin}”
                    </span>
                    <span className="font-body text-body-md text-light-on-surface-variant">
                      {phrase.en} / {phrase.fr}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMerchantPhrase(phrase)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-primary py-2.5 px-5 min-h-[44px] hover:border-light-primary transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    fullscreen
                  </span>
                  <span className="font-body text-label-lg">Show to Merchant / Driver</span>
                </button>
              </article>
            ))}
          </div>
        </section>

        {/* Right: Artisan Cards & Zero-Account Offline Pass */}
        <section className="lg:col-span-6 flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Local Artisans &amp; Offline Passes
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Reserve a workshop visit in 2 taps—no account, no online payment.
            </p>
          </div>

          {artisans.map((artisan, idx) => (
            <article
              key={artisan.id}
              className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col sm:flex-row"
            >
              <div className="sm:w-44 h-44 sm:h-auto bg-light-surface-container shrink-0">
                <img
                  src={ARTISAN_IMAGES[idx % ARTISAN_IMAGES.length]}
                  alt={artisan.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex flex-col justify-between flex-1 gap-3">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-body text-label-md rounded-full bg-warm-gold-soft text-warm-gold-ink px-3 py-0.5">
                      Pay on Arrival (Cash DZD)
                    </span>
                    <span className="font-body text-label-md text-light-primary">
                      {artisan.duration_min} min visit
                    </span>
                  </div>
                  <h3 className="font-body text-title-lg text-light-on-surface">{artisan.name}</h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">{artisan.story_en}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setReserveSpot(artisan.name)}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-light-primary text-light-on-primary px-5 py-2.5 min-h-[44px] self-start hover:bg-light-primary-container transition-colors"
                >
                  <span className="font-body text-label-lg">Reserve Spot (No Account)</span>
                </button>
              </div>
            </article>
          ))}

          {/* Offline Pass Preview */}
          <div className="rounded-xl bg-light-primary text-light-on-primary p-6 shadow-md flex flex-col gap-4 border-2 border-warm-gold">
            <div className="flex items-center justify-between gap-3 border-b border-light-on-primary/20 pb-3">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-warm-gold text-[22px]" aria-hidden="true">
                  confirmation_number
                </span>
                <span className="font-body text-label-lg text-warm-gold">CirtaAI Offline Pass</span>
              </div>
              <span className="font-mono text-mono-lg text-light-on-primary tabular-nums">{pass.code}</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="font-body text-label-md text-light-inverse-primary">Artisan Spot</span>
                <p className="font-body text-title-md text-light-on-primary">{pass.spot}</p>
              </div>
              <div>
                <span className="font-body text-label-md text-light-inverse-primary">Visitor &amp; Time</span>
                <p className="font-body text-title-md text-light-on-primary">{pass.visitor}</p>
              </div>
            </div>
            <p className="font-body text-body-md text-light-on-primary-container bg-light-primary-container rounded-lg px-3.5 py-2">
              Show this screen on arrival — no online payment. Cash DZD only if you purchase crafts.
            </p>
          </div>
        </section>
      </div>

      {/* High-Contrast "Show to Merchant" Full-Screen Modal */}
      {merchantPhrase && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-light-primary text-light-on-primary p-6 flex flex-col items-center justify-center text-center gap-6"
        >
          <button
            type="button"
            onClick={() => setMerchantPhrase(null)}
            className="absolute top-6 right-6 rounded-full bg-light-surface-container-lowest text-light-primary px-5 py-2.5 min-h-[44px] font-body text-label-lg"
          >
            Close Card
          </button>
          <span className="font-body text-label-lg text-warm-gold">
            CirtaAI • Show to Merchant / Driver
          </span>
          <p className="font-body text-display-lg-mobile md:text-display-lg text-light-on-primary max-w-2xl" dir="rtl">
            {merchantPhrase.darija_ar}
          </p>
          <p className="font-body text-title-lg text-warm-gold-soft max-w-xl">
            {merchantPhrase.darija_latin}
          </p>
          <p className="font-body text-body-lg text-light-inverse-primary max-w-xl">
            {merchantPhrase.en} — {merchantPhrase.fr}
          </p>
        </div>
      )}

      {/* 2-Field Zero-Account Offline Pass Modal */}
      {reserveSpot && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-charcoal-ink/60 p-4 flex items-center justify-center"
        >
          <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 shadow-md flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-headline text-headline-sm text-light-on-surface">
                Reserve: {reserveSpot}
              </h3>
              <button
                type="button"
                aria-label="Close reservation form"
                onClick={() => setReserveSpot(null)}
                className="p-2 rounded-full hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <form onSubmit={handleGeneratePass} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="visitor-name" className="font-body text-label-md text-light-on-surface">
                  Visitor First Name
                </label>
                <input
                  id="visitor-name"
                  type="text"
                  required
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  placeholder="e.g., Karim"
                  className="rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface px-4 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="visitor-slot" className="font-body text-label-md text-light-on-surface">
                  Preferred Time Slot
                </label>
                <select
                  id="visitor-slot"
                  value={visitorSlot}
                  onChange={(e) => setVisitorSlot(e.target.value)}
                  className="rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface px-4 py-2.5 font-body text-body-md focus:border-light-primary focus:outline-none"
                >
                  <option>Today • 11:00</option>
                  <option>Today • 15:30</option>
                  <option>Tomorrow • 10:30</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full rounded-full bg-light-primary text-light-on-primary py-3 min-h-[44px] font-body text-label-lg"
              >
                Generate Offline Pass
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
