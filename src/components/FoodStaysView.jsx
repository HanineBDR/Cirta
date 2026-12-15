import React, { useMemo, useState } from 'react';

const STAY_IMAGES = [
  'https://lh3.googleusercontent.com/aida/ALJJyrDrPS5cxU_I3ccuCjGUiZg31ikgZ2M7YxYrAKx_VYmewCaJ9P6cI4iALp-qcVx-6FZ72mxW-zLsaPuhC8zfgRacl9udCbmTkZ2uYlsoA4wujp0t34lnCdsHL6Qfv6Ts5axKgEqJ0L_BZSACPT5ODzK_aBqekBGWJUo0IuoBXJWUXvzFbSDUYaSukVIwsKMqpY1mgEPMce7qZPLs2UJv-zIqyzvvuxLK8KQyRlDtUG9iwvvyLxNikAKV8EM',
  'https://lh3.googleusercontent.com/aida/ALJJyrBE7uMmgBy_FCv7WW2fPw1ofK80MwJU8f51t8E6l-cCDlz-HXIe_rruSCUeGhgvthOIoDO6Hg65yFLaXzAwrgnwz6yfyPh-wRNKS_60FQR-w3nPEFk1F8EhHyyu2JXxDudNWoVrfUr2IktKnbsI3R36fWeEJeauZ82I2sFu6U1cK-HUWoM1esSDQ0dljS-4KZrBG0rQfTN_2qfnLhLsBO8jpwlOgqahRGJ9TLg4I7pjCQHY-VviS-9Vwg',
  'https://lh3.googleusercontent.com/aida/ALJJyrAsDx6xdh6KLtoF185Jivd-S8HMf2ccWkTsxNe2dBou_k0Go6Qw1Rk9cSQBj06KWJT9Cges9CyODwPEKQ0UNPwYLZP8Q8-vyDcSLEwvFYajvGNxDlWiKCXZl-eZEs2vv1RaAWsU5w4-6JBVG06uVZrNfQho5FdgdfErTX8Iow7vbHGZpSpspPG9IkMD8Xf3usiv-LavUqii9JNOnpy5xAjv0GCIVoy38BgraP4w9ooqWJjLS5RzJOSsvQ4',
];

const FOOD_IMAGES = [
  'https://lh3.googleusercontent.com/aida/ALJJyrBa2463D1B9hKLvFZdMy3DANOS0bQLXVDqZGLXYRsBPt0oHZ97AwEllEHwhbplNpDPTnfS1vTBKha4bC6MJQsWg8xY0bcXsOfvXYY2q_Qh3-0w573mCTf2KoWHyWPw3l6ffWGNluLTJJxav3f2MoRden9fmhqe4Opkp5Da7G3Cs1l1LtV-lpBRnxyORgJO-LSDFlOOXTPjDgliQSuIEgBb7DNlXRr7sYb7FTz7c1DAEtLTLGgZ45my2Uw7X',
  'https://lh3.googleusercontent.com/aida/ALJJyrAAW3IKnkkanc-QaEw0YEUgSSBb1I-MqNJs6mysoJt84V7XUnmStR9YI1Xd6nnVbkGcIqcr5xOKN1vuMfME-9rPS4eHoeFeadvrZSIwI0zKkDmh24-p_u48OR6F8QKskKMnfxlztHe9VeaDCo01gKsHt3mL-6qaUzS9LirZOVgVysq6IaTOfZNYPshUi-H8nMzXucq6jehfWVeSwx8yIJWZaSnm2UNt_m-gnqonXWO49pBfLGGwllUF74M',
  'https://lh3.googleusercontent.com/aida/ALJJyrAx1RY2MQbwIAMcCrLbBSDyaykgQsGh1qr5X7uN4ER7Utl4E0ZtCrMhT7Xbz0QrXHWMgfzcqYL9R_Q178sg_wAZT_GZTP2fFZR1pMTe_jywRbAmuTt7XRfWfrE1r3x_Y59UeLBpjpZRVl6BVA-t9j39XgZub2R8PiAUD5XQ6xdCTi3USb-I0MB3NyNUuGD6losLLizUcfSZfWvvSZZazdoPds9UTgiC-Tnetg7Iz1h78bCeNV7W-Q',
];

function budgetLabel(price) {
  if (price <= 6000) return 'Budget';
  if (price <= 15000) return 'Mid-Range';
  return 'Premium';
}

function foodBudgetMatch(price, tier) {
  if (tier === 'all') return true;
  if (tier === 'budget') return price <= 700;
  if (tier === 'mid') return price > 700 && price <= 1000;
  return price > 1000;
}

function stayBudgetMatch(price, tier) {
  if (tier === 'all') return true;
  if (tier === 'budget') return price <= 10000;
  if (tier === 'mid') return price > 10000 && price <= 16000;
  return price > 16000;
}

export default function FoodStaysView({ kgData, historyData = [], anchorId }) {
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [budgetTier, setBudgetTier] = useState('all');
  const [familyOnly, setFamilyOnly] = useState(false);
  const [openStories, setOpenStories] = useState({});
  const [copied, setCopied] = useState(false);

  const anchor = useMemo(
    () => kgData.find((i) => i.id === anchorId) || kgData.find((i) => i.id === 'hotel_cirta') || kgData[0],
    [kgData, anchorId]
  );

  const stays = useMemo(
    () =>
      kgData
        .filter((item) => item.category === 'hotel')
        .filter((item) => stayBudgetMatch(item.price_da, budgetTier))
        .filter((item) => (!familyOnly ? true : item.family_ok !== false)),
    [kgData, budgetTier, familyOnly]
  );

  const foods = useMemo(
    () =>
      kgData
        .filter((item) => item.category === 'food')
        .filter((item) => foodBudgetMatch(item.price_da, budgetTier))
        .filter((item) => (!familyOnly ? true : item.family_ok !== false)),
    [kgData, budgetTier, familyOnly]
  );

  const toggleStory = (id) => {
    setOpenStories((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopyPlan = () => {
    const text = `CirtaAI 2h30m Plan (${anchor?.name || 'Hôtel Cirta'}): 14:00 Depart -> 14:15 Sidi M'Cid Bridge -> 15:05 Jawzia & Tea (~450 DZD cash) -> 16:30 Return (15m buffer).`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-10">
      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
            Food, Historic Stays &amp; Chrono-Escapades
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose">
            Verified stays, traditional dishes with cultural stories, and timed hotel round-trips—all cash DZD friendly.
          </p>
        </div>

        {/* Friday Closure Warning */}
        <div
          role="alert"
          className="w-full rounded-lg bg-status-caution-bg border border-warm-gold/40 p-4 flex items-start gap-3"
        >
          <span className="material-symbols-outlined text-status-caution text-[22px] mt-0.5" aria-hidden="true">
            schedule
          </span>
          <div className="flex flex-col gap-1">
            <span className="font-body text-title-md text-warm-gold-ink">Friday &amp; Museum Schedule Notice</span>
            <span className="font-body text-body-md text-warm-gold-ink">
              Musée National Cirta, Palais d&apos;Ahmed Bey, and Maison du Jari Frik (Casbah) close on Fridays. Open alternatives: Sidi M&apos;Cid Bridge, Le Rocher Gourmand (Bardo), and Atelier Jawzia (Axe Sidi Rached).
            </span>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-body text-label-md text-light-on-surface-variant mr-2">Category:</span>
            {[
              { id: 'all', label: 'All' },
              { id: 'stays', label: 'Historic Hotels' },
              { id: 'food', label: 'Traditional Dishes & Spots' },
              { id: 'chrono', label: '2–4h Hotel Escapades' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategoryFilter(f.id)}
                className={
                  categoryFilter === f.id
                    ? 'rounded-full bg-light-primary text-light-on-primary px-4 py-2 min-h-[40px] font-body text-label-md'
                    : 'rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface px-4 py-2 min-h-[40px] font-body text-label-md hover:border-light-primary'
                }
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-body text-label-md text-light-on-surface-variant">Budget (DZD):</span>
              {[
                { id: 'all', label: 'Any' },
                { id: 'budget', label: 'Budget' },
                { id: 'mid', label: 'Mid-Range' },
                { id: 'premium', label: 'Premium' },
              ].map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBudgetTier(b.id)}
                  className={
                    budgetTier === b.id
                      ? 'rounded-full bg-warm-gold-soft text-warm-gold-ink px-3.5 py-1.5 font-body text-label-md'
                      : 'rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface px-3.5 py-1.5 font-body text-label-md'
                  }
                >
                  {b.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-body text-label-md text-light-on-surface-variant">Comfort:</span>
              <button
                type="button"
                onClick={() => setFamilyOnly((v) => !v)}
                className={
                  familyOnly
                    ? 'rounded-full bg-light-surface-variant text-light-primary px-3.5 py-1.5 font-body text-label-md inline-flex items-center gap-1 border border-light-primary/30'
                    : 'rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface px-3.5 py-1.5 font-body text-label-md'
                }
              >
                Family Friendly
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Stays */}
      {(categoryFilter === 'all' || categoryFilter === 'stays') && (
        <section className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md text-light-on-surface">Historic &amp; Heritage Stays</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {stays.length} verified stays from constantine_kg.json.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {stays.map((stay, idx) => (
              <article
                key={stay.id}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col h-full"
              >
                <div className="h-48 bg-light-surface-container overflow-hidden">
                  <img
                    src={STAY_IMAGES[idx % STAY_IMAGES.length]}
                    alt={stay.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex flex-col justify-between flex-1 gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-body text-label-md rounded-full bg-warm-gold-soft text-warm-gold-ink px-3 py-1 tabular-nums">
                        {budgetLabel(stay.price_da)} • {stay.price_da.toLocaleString()} DZD/night
                      </span>
                      <span className="font-body text-label-md text-light-primary">
                        {stay.id === anchor?.id ? 'Anchor' : stay.crowd_default || 'Verified'}
                      </span>
                    </div>
                    <h3 className="font-body text-title-lg text-light-on-surface">{stay.name}</h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      <strong className="text-light-on-surface">Why Stay Here:</strong> {stay.story_en}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-light-outline-variant/40 flex items-center gap-2 text-light-primary">
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      payments
                    </span>
                    <span className="font-body text-label-md">Cash DZD friendly • Zero account</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Food & Historique */}
      {(categoryFilter === 'all' || categoryFilter === 'food') && (
        <section className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Traditional Gastronomy &amp; L&apos;Historique
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {foods.length} authentic spots with cash DZD estimates and Friday availability.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {foods.map((food, idx) => {
              const openFri = (food.open_days || []).includes('Ven');
              const isOpen = !!openStories[food.id];
              return (
                <article
                  key={food.id}
                  className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col h-full"
                >
                  <div className="h-44 bg-light-surface-container overflow-hidden">
                    <img
                      src={FOOD_IMAGES[idx % FOOD_IMAGES.length]}
                      alt={food.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex flex-col justify-between flex-1 gap-4">
                    <div className="flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-mono-md rounded-full bg-light-surface-variant text-light-primary px-3 py-1 tabular-nums">
                          {food.price_da} DZD • Cash
                        </span>
                        <span
                          className={
                            openFri
                              ? 'font-body text-label-md rounded-full bg-status-open-bg text-status-open px-3 py-1'
                              : 'font-body text-label-md rounded-full bg-status-caution-bg text-status-caution px-3 py-1'
                          }
                        >
                          {openFri ? 'Open Fri' : 'Closed Fri'}
                        </span>
                      </div>
                      <h3 className="font-body text-title-lg text-light-on-surface">{food.name}</h3>
                      <p className="font-body text-body-md text-light-on-surface-variant">{food.story_en}</p>
                    </div>
                    <div>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleStory(food.id)}
                        className="inline-flex items-center gap-1.5 text-label-lg font-body text-light-primary hover:underline"
                      >
                        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                          menu_book
                        </span>
                        L&apos;Historique ({isOpen ? 'Hide' : 'Read Story'})
                      </button>
                      {isOpen && (
                        <div className="mt-2 rounded-lg bg-light-surface-container-low p-3 flex flex-col gap-1.5 text-body-md text-light-on-surface-variant">
                          <p>{food.story_fr}</p>
                          <p className="text-light-primary font-medium">{food.story_darija}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Compact History Timeline from history_timeline.json */}
      {categoryFilter === 'all' && historyData.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="font-headline text-headline-md text-light-on-surface">Timeline of Constantine</h2>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {historyData.map((era) => (
              <div
                key={era.id}
                className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-4 flex flex-col gap-1.5"
              >
                <span className="font-mono text-mono-md text-warm-gold">{era.period_years}</span>
                <h3 className="font-body text-title-md text-light-on-surface">{era.title_en}</h3>
                <p className="font-body text-body-md text-light-on-surface-variant line-clamp-3">
                  {era.summary_en}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Chrono-Escapade Plan */}
      {(categoryFilter === 'all' || categoryFilter === 'chrono') && (
        <section>
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-6 sm:p-8 flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant/40 pb-4">
              <div className="flex flex-col gap-1">
                <div className="inline-flex items-center gap-2 text-light-primary">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    timer
                  </span>
                  <span className="font-body text-label-md">Chrono-Escapade • Guaranteed On-Time Return</span>
                </div>
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  2h 30m Hotel Round-Trip Plan ({anchor?.name || 'Hôtel Cirta'})
                </h2>
              </div>

              <button
                type="button"
                onClick={handleCopyPlan}
                className="inline-flex items-center gap-2 rounded-full bg-light-primary text-light-on-primary px-6 py-3 min-h-[44px] shadow-sm hover:bg-light-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  content_copy
                </span>
                <span className="font-body text-label-lg">{copied ? 'Copied Plan!' : 'Copy Plan'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 p-4 flex flex-col gap-1.5">
                <span className="font-mono text-mono-md text-light-primary tabular-nums">14:00 • Depart</span>
                <h3 className="font-body text-title-md text-light-on-surface">{anchor?.name || 'Hôtel Cirta'}</h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Static start anchor (no live GPS needed).
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 p-4 flex flex-col gap-1.5">
                <span className="font-mono text-mono-md text-light-primary tabular-nums">14:15 • Stop 1</span>
                <h3 className="font-body text-title-md text-light-on-surface">Sidi M&apos;Cid Bridge View</h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  40 min photos &amp; canyon overlook (low stairs).
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 p-4 flex flex-col gap-1.5">
                <span className="font-mono text-mono-md text-light-primary tabular-nums">15:05 • Stop 2</span>
                <h3 className="font-body text-title-md text-light-on-surface">Jawzia &amp; Mint Tea</h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  35 min tasting (~450–500 DZD cash).
                </p>
              </div>
              <div className="rounded-lg bg-light-surface-variant/60 border border-light-primary/30 p-4 flex flex-col gap-1.5">
                <span className="font-mono text-mono-md text-light-primary tabular-nums">16:30 • Return</span>
                <h3 className="font-body text-title-md text-light-on-surface">Back at Hotel</h3>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Includes 15-min taxi/tram traffic buffer.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
