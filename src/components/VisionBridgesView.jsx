import React, { useMemo, useState } from 'react';

const STORAGE_KEY = 'cirta_posted_photos_v1';

function loadPostedPhotos() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persistence helper: saves immediately to localStorage (`cirta_posted_photos_v1`).
 * To connect a shared backend later without changing UI code, plug in an async
 * HTTP upload here (e.g., Cloudinary unsigned upload, REST API, or Supabase Storage):
 *
 *   // const res = await fetch('https://your-endpoint.example/photos', {
 *   //   method: 'POST',
 *   //   headers: { 'Content-Type': 'application/json' },
 *   //   body: JSON.stringify(item),
 *   // });
 *   // if (res.ok) return await res.json();
 */
async function publishPhotoToStore(item) {
  const existing = loadPostedPhotos();
  const next = [item, ...existing];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage quota exceeded — keep UI state responsive
  }
  return next;
}

function deletePhotoFromStore(id) {
  const next = loadPostedPhotos().filter((p) => p.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

/**
 * Compress an uploaded image File using HTML5 <canvas> (max width 800px, JPEG 0.72).
 */
function compressImageToJpeg(file, maxWidth = 800, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const QUICK_PICKS = [
  {
    key: 'suspension',
    id: 'pont_sidi_mcid',
    label: 'Suspension Bridge',
    icon: 'architecture',
    year: '1912',
    img: 'https://lh3.googleusercontent.com/aida/ALJJyrAsDx6xdh6KLtoF185Jivd-S8HMf2ccWkTsxNe2dBou_k0Go6Qw1Rk9cSQBj06KWJT9Cges9CyODwPEKQ0UNPwYLZP8Q8-vyDcSLEwvFYajvGNxDlWiKCXZl-eZEs2vv1RaAWsU5w4-6JBVG06uVZrNfQho5FdgdfErTX8Iow7vbHGZpSpspPG9IkMD8Xf3usiv-LavUqii9JNOnpy5xAjv0GCIVoy38BgraP4w9ooqWJjLS5RzJOSsvQ4',
  },
  {
    key: 'viaduct',
    id: 'pont_sidi_rached',
    label: 'Arch Viaduct',
    icon: 'landscape',
    year: '1912',
    img: 'https://lh3.googleusercontent.com/aida/ALJJyrBE7uMmgBy_FCv7WW2fPw1ofK80MwJU8f51t8E6l-cCDlz-HXIe_rruSCUeGhgvthOIoDO6Hg65yFLaXzAwrgnwz6yfyPh-wRNKS_60FQR-w3nPEFk1F8EhHyyu2JXxDudNWoVrfUr2IktKnbsI3R36fWeEJeauZ82I2sFu6U1cK-HUWoM1esSDQ0dljS-4KZrBG0rQfTN_2qfnLhLsBO8jpwlOgqahRGJ9TLg4I7pjCQHY-VviS-9Vwg',
  },
  {
    key: 'palace',
    id: 'palais_ahmed_bey',
    label: 'Historic Palace',
    icon: 'castle',
    year: '1835',
    img: 'https://lh3.googleusercontent.com/aida/ALJJyrAAW3IKnkkanc-QaEw0YEUgSSBb1I-MqNJs6mysoJt84V7XUnmStR9YI1Xd6nnVbkGcIqcr5xOKN1vuMfME-9rPS4eHoeFeadvrZSIwI0zKkDmh24-p_u48OR6F8QKskKMnfxlztHe9VeaDCo01gKsHt3mL-6qaUzS9LirZOVgVysq6IaTOfZNYPshUi-H8nMzXucq6jehfWVeSwx8yIJWZaSnm2UNt_m-gnqonXWO49pBfLGGwllUF74M',
  },
  {
    key: 'steps',
    id: 'souk_el_asser_n7ass',
    label: 'Old Souk & Steps',
    icon: 'stairs',
    year: 'Medina',
    img: 'https://lh3.googleusercontent.com/aida/ALJJyrDRVnmvTIYBHW68QbCGI2Jnh3R6J1eKcCdxyr81GZ-1lqKsYLsBlPXo4Ybq2GZ9e74SVWe7TcExPd5RzatT0Z3_-oCWIZNr2p9pkPr0w9cYkhpb21CWtST7u8_FJ8bXU4ZxnnbrKx7sRR9GoCIEyBZ9lh6zFoSSne8F-F0fooTlLWCoa3mcWaj-vzdoiut5FZmDIjj6QoSJOZolq2TDCoxQklXsfEQwP_QkufqLq6_PYT7vD1IKyXlDYHZ8j6Cw',
  },
];

const STORY_LANGS = [
  { id: 'dz', label: 'Darija', field: 'story_darija' },
  { id: 'ar', label: 'العربية', field: 'story_ar' },
  { id: 'fr', label: 'Français', field: 'story_fr' },
  { id: 'en', label: 'English', field: 'story_en' },
];

export default function VisionBridgesView({ kgData, onAnchorChange }) {
  const [activeKey, setActiveKey] = useState('suspension');
  const [storyLang, setStoryLang] = useState('en');
  const [uploadedPreview, setUploadedPreview] = useState(null);
  const [caption, setCaption] = useState('');
  const [postedPhotos, setPostedPhotos] = useState(loadPostedPhotos);
  const [posting, setPosting] = useState(false);
  const [postFeedback, setPostFeedback] = useState('');
  const [crowd, setCrowd] = useState('Calm');
  const [spotSaved, setSpotSaved] = useState(false);

  const activePick = QUICK_PICKS.find((p) => p.key === activeKey) || QUICK_PICKS[0];
  const activeRecord = useMemo(
    () => kgData.find((item) => item.id === activePick.id) || kgData[0],
    [kgData, activePick]
  );

  const storyField = STORY_LANGS.find((l) => l.id === storyLang)?.field || 'story_en';
  const storyText = activeRecord?.[storyField] || activeRecord?.story_en || '';

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressedDataUrl = await compressImageToJpeg(file, 800, 0.72);
      setUploadedPreview(compressedDataUrl);
      setPostFeedback('Photo compressed & ready to post.');
    } catch {
      setPostFeedback('Could not process that image.');
    }
    e.target.value = '';
  };

  const handlePostPhoto = async () => {
    const src = uploadedPreview || activePick.img;
    if (!src) return;
    setPosting(true);
    try {
      const newPost = {
        id: `photo_${Date.now()}`,
        src,
        caption: caption.trim() || activeRecord?.name || activePick.label,
        spotId: activeRecord?.id || activePick.id,
        spotName: activeRecord?.name || activePick.label,
        postedAt: new Date().toLocaleString([], {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      };
      const updated = await publishPhotoToStore(newPost);
      setPostedPhotos(updated);
      setCaption('');
      setUploadedPreview(null);
      setPostFeedback('Photo posted to gallery!');
      setTimeout(() => setPostFeedback(''), 2500);
    } finally {
      setPosting(false);
    }
  };

  const handleDeletePhoto = (id) => {
    setPostedPhotos(deletePhotoFromStore(id));
  };

  const handleSetAnchor = () => {
    if (activeRecord?.id && typeof onAnchorChange === 'function') {
      onAnchorChange(activeRecord.id);
    }
    setSpotSaved(true);
    setTimeout(() => setSpotSaved(false), 3000);
  };

  return (
    <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface">
          CirtaLens Vision &amp; BridgePulse
        </h1>
        <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose">
          Identify any bridge, palace, or alley from a photo, post snapshots with no account, read stories in 4 languages, and check gorge visibility—zero live GPS.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Identifier + Post + Result Card */}
        <section className="lg:col-span-7 flex flex-col gap-6">
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                CirtaLens Landmark Identifier
              </h2>
              <span className="font-body text-label-md rounded-full bg-light-surface-variant text-light-primary px-3 py-1">
                No GPS • No Account
              </span>
            </div>

            <label
              htmlFor="lens-upload"
              className="cursor-pointer rounded-xl border-2 border-dashed border-light-primary/40 bg-light-surface-container-low hover:bg-light-surface-container p-6 flex flex-col items-center text-center gap-3 transition-colors"
            >
              <div className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                  photo_camera
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-body text-title-md text-light-on-surface">
                  Upload or Snap a Photo of a Bridge, Monument, or Alley
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  Auto-compressed (max 800px JPEG) • Works offline
                </span>
              </div>
              <input
                id="lens-upload"
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="sr-only"
              />
            </label>

            <div className="flex flex-col gap-2">
              <span className="font-body text-label-md text-light-on-surface-variant">
                Or pick what you see:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {QUICK_PICKS.map((pick) => {
                  const active = pick.key === activeKey;
                  return (
                    <button
                      key={pick.key}
                      type="button"
                      onClick={() => {
                        setActiveKey(pick.key);
                        setUploadedPreview(null);
                      }}
                      className={
                        active
                          ? 'rounded-lg bg-light-primary text-light-on-primary p-3 text-left flex flex-col gap-1'
                          : 'rounded-lg bg-light-surface-container-low border border-light-outline-variant text-light-on-surface p-3 text-left flex flex-col gap-1 hover:border-light-primary'
                      }
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {pick.icon}
                      </span>
                      <span className="font-body text-label-md">{pick.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Post Photo Bar (no account required) */}
            <div className="pt-3 border-t border-light-outline-variant/40 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={`Optional caption (default: ${activeRecord?.name || activePick.label})`}
                className="flex-1 rounded-full border border-light-outline-variant bg-light-surface-container-low px-4 py-2.5 font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none"
              />
              <button
                type="button"
                disabled={posting}
                onClick={handlePostPhoto}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-light-primary text-light-on-primary px-5 py-2.5 min-h-[44px] hover:bg-light-primary-container transition-colors shrink-0 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add_a_photo
                </span>
                <span className="font-body text-label-lg">{posting ? 'Posting...' : 'Post Photo'}</span>
              </button>
            </div>
            {postFeedback && (
              <p className="font-body text-label-md text-light-primary -mt-2">{postFeedback}</p>
            )}
          </div>

          <article className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col">
            <div className="grid grid-cols-1 sm:grid-cols-12">
              <div className="sm:col-span-5 h-56 sm:h-auto bg-light-surface-container">
                <img
                  src={uploadedPreview || activePick.img}
                  alt={activeRecord?.name || 'Identified Constantine landmark'}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-status-open-bg text-status-open px-3 py-1 font-body text-label-md">
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        check_circle
                      </span>
                      Identified Landmark
                    </span>
                    <span className="rounded-full bg-warm-gold-soft text-warm-gold-ink px-3 py-1 font-mono text-mono-md">
                      {activePick.year}
                    </span>
                  </div>
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    {activeRecord?.name}
                  </h3>

                  <div
                    role="tablist"
                    aria-label="Landmark story language"
                    className="inline-flex flex-wrap gap-1 rounded-full bg-light-surface-container-low p-1 border border-light-outline-variant/60 self-start"
                  >
                    {STORY_LANGS.map((l) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => setStoryLang(l.id)}
                        className={
                          storyLang === l.id
                            ? 'rounded-full bg-light-primary text-light-on-primary px-2.5 py-1 text-label-md font-body'
                            : 'rounded-full text-light-on-surface-variant px-2.5 py-1 text-label-md font-body'
                        }
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>

                  <p
                    dir={storyLang === 'ar' ? 'rtl' : 'ltr'}
                    className="font-body text-body-md text-light-on-surface-variant"
                  >
                    {storyText}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSetAnchor}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-light-primary text-light-on-primary px-5 py-3 min-h-[44px] shadow-sm hover:bg-light-primary-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    my_location
                  </span>
                  <span className="font-body text-label-lg">
                    {spotSaved
                      ? `Spot Set: ${activeRecord?.name} (Ana Rani Hna)`
                      : 'Set as My Current Spot (Ana Rani Hna)'}
                  </span>
                </button>
              </div>
            </div>
          </article>
        </section>

        {/* Right: BridgePulse */}
        <aside className="lg:col-span-5 flex flex-col gap-5">
          <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant/40 pb-4">
              <div>
                <h2 className="font-headline text-headline-sm text-light-on-surface">BridgePulse Status</h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Rhumel Gorge &amp; Bridge Viewpoints
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-status-open-bg text-status-open px-3.5 py-1.5 font-body text-label-md">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  wb_sunny
                </span>
                Clear Gorge View • 19°C
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-lg bg-warm-gold-soft/70 border border-warm-gold/30 p-4 flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-warm-gold-ink">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    wb_twilight
                  </span>
                  <span className="font-body text-label-md">Best Photo / Golden Hour</span>
                </div>
                <span className="font-mono text-mono-lg text-warm-gold-ink tabular-nums">16:20 – 17:15</span>
                <span className="font-body text-body-md text-warm-gold-ink">
                  Warm side-light on Sidi Rached arches.
                </span>
              </div>

              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant/50 p-4 flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-light-primary">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    air
                  </span>
                  <span className="font-body text-label-md">Wind &amp; Stairs Comfort</span>
                </div>
                <span className="font-body text-title-md text-light-on-surface">Light Breeze (11 km/h)</span>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  Dry stone steps; flat path via Kasbah side.
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-light-surface-variant/60 border border-light-outline-variant p-4 flex items-start gap-3">
              <span className="material-symbols-outlined text-light-primary text-[20px] mt-0.5" aria-hidden="true">
                visibility
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-body text-label-lg text-light-on-surface">Morning Fog Cleared</span>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  Canyon floor and waterfalls are fully visible from Sidi M&apos;Cid and Mellah Slimane Footbridge.
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-2 border-t border-light-outline-variant/40">
              <div className="flex items-center justify-between">
                <span className="font-body text-title-md text-light-on-surface">Bridge Crowd Level</span>
                <span className="font-body text-label-md text-light-primary">
                  Updated to: {crowd}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {['Calm', 'Moderate', 'Busy'].map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setCrowd(level)}
                    className={
                      crowd === level
                        ? 'rounded-full bg-light-primary text-light-on-primary py-2.5 px-4 min-h-[44px] font-body text-label-lg'
                        : 'rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface py-2.5 px-4 min-h-[44px] font-body text-label-lg hover:border-light-primary'
                    }
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Posted Photos Gallery (persisted in localStorage) */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Posted Photos ({postedPhotos.length})
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Saved locally across reloads (zero account required). Ready to connect to a shared HTTP store.
            </p>
          </div>
        </div>

        {postedPhotos.length === 0 ? (
          <div className="rounded-xl bg-light-surface-container-low border border-dashed border-light-outline-variant p-8 text-center text-body-md text-light-on-surface-variant">
            No photos posted yet. Upload a photo or pick a sample landmark above and tap &ldquo;Post Photo&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
            {postedPhotos.map((photo) => (
              <article
                key={photo.id}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant/60 shadow-sm overflow-hidden flex flex-col"
              >
                <div className="h-48 bg-light-surface-container overflow-hidden">
                  <img src={photo.src} alt={photo.caption} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 flex flex-col gap-2 flex-1 justify-between">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-body text-title-md text-light-on-surface">{photo.caption}</h3>
                    <span className="font-body text-label-md text-light-primary">{photo.spotName}</span>
                    <span className="font-mono text-label-sm text-light-on-surface-variant">
                      {photo.postedAt}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePhoto(photo.id)}
                    className="self-start inline-flex items-center gap-1 rounded-full bg-emergency-tint text-emergency-ink px-3 py-1.5 text-label-md font-body hover:bg-light-error-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      delete
                    </span>
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
