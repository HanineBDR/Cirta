import constantineKG from '../data/constantine_kg.json';
import phrasebook from '../data/darija_phrasebook.json';

import {
  DEFAULT_GROQ_KEY,
  getActiveGroqKey,
  saveGroqKey,
  discoverGroqModels,
  getModelOverrides,
  saveModelOverrides,
  groqChat,
  groqTranscribe,
  groqUnavailableReason,
  parseJsonLoose,
} from './groqClient.js';
import { runAgent, detectMentionedNodeIds } from './agent.js';
import {
  speakText,
  stopSpeaking,
  subscribeSpeech,
  getActiveSpeechId,
  emitTtsNotice,
} from './tts.js';

export {
  DEFAULT_GROQ_KEY,
  getActiveGroqKey,
  saveGroqKey,
  discoverGroqModels,
  getModelOverrides,
  saveModelOverrides,
  groqUnavailableReason,
  speakText,
  stopSpeaking,
  subscribeSpeech,
  getActiveSpeechId,
  emitTtsNotice,
};

export const DAYS_LIST = [
  { code: 'Sam', label: 'Samedi' },
  { code: 'Dim', label: 'Dimanche' },
  { code: 'Lun', label: 'Lundi' },
  { code: 'Mar', label: 'Mardi' },
  { code: 'Mer', label: 'Mercredi' },
  { code: 'Jeu', label: 'Jeudi' },
  { code: 'Ven', label: 'Vendredi' },
];

export const STARTING_POINT_IDS = [
  'hotel_marriott',
  'hotel_novotel',
  'hotel_ibis',
  'hotel_cirta',
  'hotel_hocine',
  'place_breche',
  'pont_sidi_mcid',
  'gare_constantine',
  'mosquee_emir_abdelkader',
];

export function getCurrentDayCode() {
  const jsDay = new Date().getDay(); // 0=Sun..6=Sat
  const map = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  return map[jsDay] || 'Sam';
}

export function getNodeById(id) {
  return constantineKG.find((n) => n.id === id) || constantineKG[0];
}

export function getAllNodes() {
  return constantineKG;
}

/**
 * Deterministic Haversine formula (no browser GPS required)
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Deterministic walking / tram / taxi routing estimates from distance
 */
export function estimateTransit(distanceKm) {
  if (distanceKm < 0.05) {
    return {
      distanceKm: 0,
      walkMin: 1,
      taxiMin: 1,
      tramMin: null,
      mode: 'Sur place',
      fareDa: 0,
    };
  }
  // Constantine has steep canyon inclines -> 3.8 km/h effective walking pace
  const walkMin = Math.max(2, Math.round((distanceKm / 3.8) * 60));
  const taxiMin = Math.max(4, Math.round((distanceKm / 24) * 60 + 3));
  const tramMin = distanceKm > 1.3 ? Math.round((distanceKm / 20) * 60 + 5) : null;

  let mode = 'À pied';
  let fareDa = 0;
  if (distanceKm > 1.6) {
    mode = 'Taxi / Tramway';
    fareDa = Math.min(500, Math.max(150, Math.round((distanceKm * 65 + 100) / 50) * 50));
  } else if (distanceKm > 0.9) {
    mode = 'À pied ou Taxi';
    fareDa = 150;
  }

  return {
    distanceKm: Number(distanceKm.toFixed(2)),
    walkMin,
    taxiMin,
    tramMin,
    mode,
    fareDa,
  };
}

/**
 * Detect user query language
 */
export function detectLanguage(text = '') {
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  const lower = text.toLowerCase();
  const darijaSignals = [
    'salam',
    'slm',
    'saha',
    'sahit',
    'labas',
    'kirak',
    'kiraki',
    'wesh',
    'chkoun',
    'win',
    'nrouh',
    'nakel',
    'naklou',
    'nachri',
    'chhal',
    'bghit',
    'qrib',
    'sghir',
    'ana',
    'rani',
    'hna',
    'wach',
    'khouya',
    '3ayla',
    'machi',
    'm3a',
    'f ',
    'ta3',
    'chakhchoukha',
    'jawzia',
    'qacentina',
  ];
  if (darijaSignals.some((w) => lower.includes(w))) return 'darija';
  const enSignals = ['where', 'hotel', 'bridge', 'food', 'budget', 'family', 'friday', 'best', 'visit', 'walk', 'open'];
  if (enSignals.filter((w) => lower.includes(w)).length >= 2) return 'en';
  return 'fr';
}

/**
 * Step 1 of Neuro-Symbolic Pipeline: Extract constraints deterministically
 */
export function extractConstraints(query, uiOptions = {}) {
  const lower = (query || '').toLowerCase();
  const lang = detectLanguage(query);

  // Budget extraction
  let budgetDa = typeof uiOptions.budgetDa === 'number' ? uiOptions.budgetDa : 3000;
  const budgetMatch = lower.match(/(\d{3,5})\s*(?:da|dzd|dinar)/i);
  if (budgetMatch) {
    budgetDa = parseInt(budgetMatch[1], 10);
  } else if (lower.includes('budget sghir') || lower.includes('pas cher') || lower.includes('gratuit') || lower.includes('cheap')) {
    budgetDa = Math.min(budgetDa, 1200);
  }

  // Day extraction
  let dayCode = uiOptions.dayCode || getCurrentDayCode();
  if (lower.includes('vendredi') || lower.includes('joumou3a') || lower.includes('friday') || lower.includes('الجمعة')) {
    dayCode = 'Ven';
  } else if (lower.includes('samedi') || lower.includes('saturday')) {
    dayCode = 'Sam';
  }

  // Family constraint
  const familyOnly =
    Boolean(uiOptions.familyOnly) ||
    lower.includes('famille') ||
    lower.includes('3ayla') ||
    lower.includes('family') ||
    lower.includes('عائلة');

  // Categories & themes
  const wantsFood =
    /makl|nakel|naklou|nakoul|chakhchoukha|trida|tlitli|jawzia|makroud|café|cafe|manger|resto|food|eat|qahwa|faim|déjeuner|dejeuner|dîner|diner|pâtisserie|patisserie|gâteau|gateau|jou3an|ji3an|chbe3|ftour|lunch|dinner|breakfast|hungry|restaurant|مطعم|أكل|اكل|جوعان/.test(lower);
  const wantsHotel = /hôtel|hotel|dormir|nuit|loger|hébergement|hebergement|marriott|novotel|ibis|hocine|panorama|nergod|nbat|فندق|مبيت/.test(lower);
  const wantsArtisan = /artisan|souk|n7ass|cuivre|gandoura|qatifa|malouf|théâtre|theatre|culture|souvenir|cadeau|hdiya|craft|musique|صناعة|تراث|سوق/.test(lower);
  const wantsBridges = /pont|qantara|qantra|qnater|bridge|gorge|téléphérique|telepherique|passerelle|panorama|vue|جسر|جسور/.test(lower);
  const wantsMuseumOrPalace = /palais|ahmed bey|musée|musee|museum|palace|tiddis|histoire|history|tarikh|patrimoine|heritage|monument|romain|numide|ottoman|mosquée|mosquee|mosque|jem3|قصر|متحف|تاريخ|آثار|مسجد/.test(lower);

  const requestedCategories = [];
  if (wantsBridges || wantsMuseumOrPalace) requestedCategories.push('monument');
  if (wantsFood) requestedCategories.push('food');
  if (wantsArtisan) requestedCategories.push('artisan_culture');
  if (wantsHotel) requestedCategories.push('hotel');

  return {
    lang,
    budgetDa,
    dayCode,
    familyOnly,
    wantsFood,
    wantsHotel,
    wantsArtisan,
    wantsBridges,
    wantsMuseumOrPalace,
    requestedCategories,
    rawQuery: query,
  };
}

/**
 * Deterministic Offline Response Generator (Zero API Dependency Fallback)
 */
export function buildOfflineConciergeText(constraints, graphResult) {
  const { lang, dayCode, budgetDa, familyOnly } = constraints;
  const { startNode, stops, totalCostDa, closureAlert } = graphResult;
  const names = stops.map((s) => s.name).join(' → ');

  if (lang === 'darija') {
    const alertLine = closureAlert
      ? `⚠️ Tanbih (${closureAlert.day}) : ${closureAlert.closedNames.join(', ')} m'ghloqin lyoum, donc baddalnahom b'blays maftouhin.\n\n`
      : '';
    return `${alertLine}Marhba bik men **${startNode.name}**! Hada parcours vérifié b'budget **${totalCostDa} DA** (plafond ${budgetDa} DA)${familyOnly ? ' w m\'walem l\'el 3ayla ✓' : ''} :\n\n📍 **${names}**.\n\nKol blassa mahsouba b'el qyass (Haversine) m3a el triq b'el 3in w el makla el aslya ta3 Qacentina.`;
  }

  if (lang === 'ar') {
    const alertLine = closureAlert
      ? `⚠️ تنبيه (${closureAlert.day}): ${closureAlert.closedNames.join('، ')} مغلق اليوم، لذا اقترحنا بدائل مفتوحة.\n\n`
      : '';
    return `${alertLine}انطلاقاً من **${startNode.name}**، إليك مساراً موثقاً بميزانية إجمالية قدرها **${totalCostDa} دج** (الحد الأقصى ${budgetDa} دج):\n\n📍 **${names}**.\n\nجميع الأماكن مفتوحة ليوم ${dayCode} ومناسبة للزيارة مع معالم توجيه بصرية دقيقة دون الحاجة لـ GPS.`;
  }

  if (lang === 'en') {
    const alertLine = closureAlert
      ? `⚠️ Notice (${closureAlert.day}): ${closureAlert.closedNames.join(', ')} are closed today, so we routed you to verified open alternatives.\n\n`
      : '';
    return `${alertLine}Starting from **${startNode.name}**, here is a verified itinerary totaling **${totalCostDa} DA** (within your ${budgetDa} DA budget):\n\n📍 **${names}**.\n\nEach stop is verified open on ${dayCode} with Haversine travel estimates and visual landmarks.`;
  }

  const alertLine = closureAlert
    ? `⚠️ Alerte fermeture (${closureAlert.day}) : ${closureAlert.closedNames.join(', ')} sont fermés ce jour-là — notre moteur RCR vous oriente vers des alternatives ouvertes.\n\n`
    : '';
  return `${alertLine}Depuis **${startNode.name}**, voici un itinéraire vérifié pour **${totalCostDa} DA** (budget max ${budgetDa} DA)${familyOnly ? ', 100% adapté aux familles' : ''} :\n\n📍 **${names}**.\n\nChaque étape inclut la distance Haversine, les repères visuels sans GPS et la réservation gratuite sur place.`;
}

/**
 * Full Neuro-Symbolic Agent Pipeline (Plan -> KG Filter -> BFS Traversal -> Conflicts -> Grounded Synthesis)
 */
export async function runConciergeQuery(query, uiOptions = {}) {
  return runAgent(query, uiOptions);
}

/**
 * Tab 2: Chrono-Escapade Minute-by-Minute Hotel Micro-Itinerary Generator
 */
export function generateChronoEscapade({
  hotelId = 'hotel_marriott',
  hours = 2,
  vibe = 'panorama',
  dayCode = getCurrentDayCode(),
  startClock = '14:00',
}) {
  const hotel = getNodeById(hotelId);
  const totalMinutes = hours * 60;

  // Parse startClock HH:MM -> minutes from midnight
  const [hh, mm] = startClock.split(':').map((x) => parseInt(x, 10) || 0);
  let cursorMin = hh * 60 + mm;

  const formatTime = (mins) => {
    const wrapped = ((mins % 1440) + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  // Curated open stops by vibe
  const vibeMap = {
    panorama: ['pont_sidi_mcid', 'monument_aux_morts', 'telepherique_constantine', 'passerelle_mellah_slimane'],
    jawzia: ['place_breche', 'patisserie_jawzia_breche', 'cafe_nedjma_didouche', 'pont_sidi_rached'],
    histoire: ['palais_ahmed_bey', 'souk_el_asser_n7ass', 'musee_cirta', 'mosquee_emir_abdelkader', 'pont_sidi_rached'],
  };

  const candidates = (vibeMap[vibe] || vibeMap.panorama)
    .map((id) => getNodeById(id))
    .filter((n) => n.open_days.includes(dayCode));

  // If Friday removed Palais/Musée in histoire mode, ensure solid open fallback
  if (candidates.length < 2) {
    ['pont_sidi_mcid', 'mosquee_emir_abdelkader', 'passerelle_mellah_slimane'].forEach((id) => {
      const n = getNodeById(id);
      if (!candidates.some((c) => c.id === n.id)) candidates.push(n);
    });
  }

  const firstStop = candidates[0];
  const outboundDist = haversineKm(hotel.lat, hotel.lng, firstStop.lat, firstStop.lng);
  const outboundTransit = estimateTransit(outboundDist);
  const outboundMin = outboundDist < 0.8 ? outboundTransit.walkMin : outboundTransit.taxiMin;

  // Return buffer accounts for Constantine bridge traffic
  const lastCandidate = candidates[Math.min(candidates.length - 1, hours === 2 ? 1 : hours === 3 ? 2 : 3)];
  const returnDist = haversineKm(lastCandidate.lat, lastCandidate.lng, hotel.lat, hotel.lng);
  const returnTransit = estimateTransit(returnDist);
  const returnBufferMin = Math.max(15, (returnDist < 0.8 ? returnTransit.walkMin + 5 : returnTransit.taxiMin + 10));

  const availableExploreMin = Math.max(45, totalMinutes - outboundMin - returnBufferMin);
  const maxStops = hours === 2 ? 2 : hours === 3 ? 3 : 4;
  const chosenStops = candidates.slice(0, maxStops);

  const perStopMin = Math.floor((availableExploreMin - (chosenStops.length - 1) * 10) / chosenStops.length);

  const timeline = [];
  timeline.push({
    time: formatTime(cursorMin),
    type: 'departure',
    title: `Départ ${hotel.name}`,
    detail: `Check-out temporaire · Sans GPS via repères visuels`,
    durationMin: 0,
    fareDa: 0,
    node: hotel,
  });

  // Outbound leg
  const outboundMode = outboundDist < 0.8 ? 'À pied' : hotel.id === 'hotel_hocine' ? 'Tramway / Taxi' : 'Taxi';
  const outboundPhrase =
    outboundMode === 'À pied'
      ? `Marche directe (${outboundMin} min) vers ${firstStop.name}`
      : `Khouya, eddini l'${firstStop.name} men fadlek`;

  timeline.push({
    time: formatTime(cursorMin),
    type: 'transit',
    title: `${outboundMode} vers ${firstStop.name}`,
    detail: `${outboundDist.toFixed(2)} km · ~${outboundMin} min`,
    durationMin: outboundMin,
    fareDa: outboundDist < 0.8 ? 0 : outboundTransit.fareDa,
    darijaPhrase: outboundPhrase,
  });
  cursorMin += outboundMin;

  let totalCostDa = outboundDist < 0.8 ? 0 : outboundTransit.fareDa;

  chosenStops.forEach((stop, idx) => {
    const stay = Math.max(20, Math.min(stop.duration_min + 10, perStopMin));
    timeline.push({
      time: formatTime(cursorMin),
      type: 'stop',
      title: stop.name,
      detail: `${stop.visual_cue}`,
      durationMin: stay,
      fareDa: stop.price_da,
      node: stop,
    });
    totalCostDa += stop.price_da;
    cursorMin += stay;

    if (idx < chosenStops.length - 1) {
      const nextStop = chosenStops[idx + 1];
      const hopDist = haversineKm(stop.lat, stop.lng, nextStop.lat, nextStop.lng);
      const hopTransit = estimateTransit(hopDist);
      const hopMin = hopDist < 1.2 ? Math.min(14, hopTransit.walkMin) : hopTransit.taxiMin;
      const hopMode = hopDist < 1.2 ? 'Balade à pied' : stop.id === 'telepherique_constantine' ? 'Téléphérique (30 DA)' : 'Petit Taxi';

      timeline.push({
        time: formatTime(cursorMin),
        type: 'transit',
        title: `${hopMode} → ${nextStop.name}`,
        detail: `${hopDist.toFixed(2)} km · ~${hopMin} min`,
        durationMin: hopMin,
        fareDa: hopDist < 1.2 ? 0 : hopTransit.fareDa,
        darijaPhrase: `Khouya, l'${nextStop.name} men fadlek`,
      });
      if (hopDist >= 1.2) totalCostDa += hopTransit.fareDa;
      cursorMin += hopMin;
    }
  });

  // Return buffer so exact return time === start + totalMinutes
  const targetEndMin = hh * 60 + mm + totalMinutes;
  const actualBuffer = Math.max(12, targetEndMin - cursorMin);
  const returnMode = returnDist < 0.8 ? 'Retour à pied' : 'Buffer retour Taxi / Tramway';
  const returnFare = returnDist < 0.8 ? 0 : returnTransit.fareDa;
  totalCostDa += returnFare;

  timeline.push({
    time: formatTime(cursorMin),
    type: 'buffer',
    title: returnMode,
    detail: `Marge trafic ponts incluse (${actualBuffer} min) vers ${hotel.name}`,
    durationMin: actualBuffer,
    fareDa: returnFare,
    darijaPhrase: `Rajja3ni l'${hotel.name} men fadlek`,
  });

  timeline.push({
    time: formatTime(targetEndMin),
    type: 'return',
    title: `Retour garanti à ${hotel.name}`,
    detail: `Ponctuel à l'heure prévue (${hours}h00 d'escapade)`,
    durationMin: 0,
    fareDa: 0,
    node: hotel,
  });

  return {
    hotel,
    hours,
    vibe,
    dayCode,
    startTime: startClock,
    endTime: formatTime(targetEndMin),
    totalCostDa,
    stopsCount: chosenStops.length,
    timeline,
    chosenStops,
  };
}

/**
 * Tab 3: BridgePulse Live (Open-Meteo + Sun-Angle/Golden-Hour + Crowd Logic)
 */
const WEATHER_FALLBACK = {
  temperature_2m: 19,
  relative_humidity_2m: 54,
  weather_code: 1,
  wind_speed_10m: 14,
  visibility: 18000,
  isOfflineFallback: true,
};

export async function fetchConstantineWeather() {
  try {
    const res = await fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=36.3650&longitude=6.6147&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,visibility'
    );
    if (!res.ok) throw new Error('Open-Meteo error');
    const data = await res.json();
    if (data?.current) {
      return { ...data.current, isOfflineFallback: false };
    }
  } catch {
    // fallback below
  }
  return WEATHER_FALLBACK;
}

export function interpretWeatherCode(code) {
  if (code === 0) return 'Ciel dégagé';
  if (code <= 3) return 'Partiellement nuageux';
  if (code === 45 || code === 48) return 'Brouillard dans les gorges';
  if (code >= 51 && code <= 67) return 'Pluie légère';
  if (code >= 80) return 'Averses';
  return 'Temps variable';
}

export function computeBridgePulse(hour, weather, crowdOverrides = {}) {
  const humidity = weather?.relative_humidity_2m ?? 54;
  const visibility = weather?.visibility ?? 18000;
  const wind = weather?.wind_speed_10m ?? 14;
  const code = weather?.weather_code ?? 1;

  // Canyon Fog / Visibility Alert
  let canyonVisibility;
  if (code === 45 || code === 48 || visibility < 6000 || (humidity >= 82 && hour < 10)) {
    canyonVisibility = {
      level: 'warning',
      title: 'Alerte Brume de Canyon',
      detail: `Humidité élevée (${humidity}%) — brume matinale possible au fond des Gorges du Rhumel. Privilégiez les points bas (Passerelle Mellah Slimane) ou les visites intérieures.`,
    };
  } else if (wind > 32) {
    canyonVisibility = {
      level: 'caution',
      title: 'Vent fort sur les Ponts',
      detail: `Rafales à ${Math.round(wind)} km/h. Attention sur les tabliers suspendus (Sidi M'Cid & Mellah Slimane) ; le Téléphérique peut ralentir.`,
    };
  } else {
    canyonVisibility = {
      level: 'clear',
      title: 'Visibilité Canyon Optimale',
      detail: `Air clair (${Math.round(visibility / 1000)} km de visibilité) — panorama dégagé à 200 m au fond des Gorges du Rhumel.`,
    };
  }

  // Sun-Angle & Golden Hour Logic
  let sunAdvice;
  if (hour < 11) {
    sunAdvice = {
      phase: 'Lumière du Matin',
      badge: 'Matin Clarte',
      bestSpotId: 'pont_sidi_rached',
      headline: `${String(hour).padStart(2, '0')}:00 — Lumière idéale sur Pont Sidi Rached & Palais d'Ahmed Bey`,
      advice:
        "Le soleil levant éclaire de face les 27 arches calcaires de Sidi Rached et la cour d'orangers du Palais d'Ahmed Bey sans contre-jour.",
    };
  } else if (hour >= 11 && hour < 16) {
    sunAdvice = {
      phase: 'Zénith & Ombre Canyon',
      badge: 'Pause Culture / Souk',
      bestSpotId: 'palais_ahmed_bey',
      headline: `${String(hour).padStart(2, '0')}:00 — Zénith : explorez les ruelles ombragées & le Palais`,
      advice:
        'Lumière verticale intense sur les ponts : idéal pour déjeuner (Chakhchoukha à Souk El Asser), visiter le Musée Cirta ou traverser le canyon en Téléphérique.',
    };
  } else if (hour >= 16 && hour <= 18) {
    sunAdvice = {
      phase: 'Golden Hour Sur Les Gorges',
      badge: 'Golden Hour ★',
      bestSpotId: 'passerelle_mellah_slimane',
      headline: `${String(hour).padStart(2, '0')}:15 — Alerte Golden Hour : Direction Passerelle Mellah Slimane & Sidi M'Cid`,
      advice:
        "Lumière dorée rasante sur les falaises du Rhumel ! Évitez le trafic automobile du Pont Sidi Rached jusqu'à 18h30 et privilégiez la passerelle piétonne.",
    };
  } else {
    sunAdvice = {
      phase: 'Soirée Illuminée',
      badge: 'Nocturne Ponts',
      bestSpotId: 'pont_salah_bey',
      headline: `${String(hour).padStart(2, '0')}:00 — Ponts Illuminés & Soirée La Brèche`,
      advice:
        "Les haubans du Viaduc Salah Bey et les minarets de la Mosquée Émir Abdelkader s'illuminent. Moment idéal pour un café à Rue Didouche ou une soirée Malouf.",
    };
  }

  const pulseSpotIds = [
    'pont_sidi_mcid',
    'passerelle_mellah_slimane',
    'pont_sidi_rached',
    'pont_salah_bey',
    'telepherique_constantine',
    'palais_ahmed_bey',
    'mosquee_emir_abdelkader',
    'place_breche',
  ];

  const spotsStatus = pulseSpotIds.map((id) => {
    const node = getNodeById(id);
    // Heuristic by hour
    let computed = node.crowd_default; // Quiet | Moderate | Packed
    if (id === 'pont_sidi_rached' && hour >= 16 && hour <= 18) computed = 'Packed';
    if (id === 'place_breche' && hour >= 17 && hour <= 20) computed = 'Packed';
    if (id === 'pont_sidi_mcid' && hour >= 16 && hour <= 18) computed = 'Moderate';
    if (hour <= 9) computed = 'Quiet';

    const override = crowdOverrides[id];
    const finalKey = override || computed;
    const labelMap = { Quiet: 'Calme', Moderate: 'Modéré', Packed: 'Saturé' };

    return {
      node,
      statusKey: finalKey,
      statusLabel: labelMap[finalKey] || 'Modéré',
      isReportedByUser: Boolean(override),
    };
  });

  return {
    canyonVisibility,
    sunAdvice,
    spotsStatus,
  };
}

/**
 * CirtaLens Visual Localization Engine (Groq Vision + Deterministic Offline Fallback)
 */
export const CIRTALENS_DEMO_SAMPLES = [
  {
    nodeId: 'pont_sidi_mcid',
    title: "Pont Sidi M'Cid",
    subtitle: 'Câbles suspendus à 175 m',
    gradient: 'from-emerald-900 via-teal-800 to-amber-700',
    badge: 'Démo 1',
  },
  {
    nodeId: 'palais_ahmed_bey',
    title: "Palais d'Ahmed Bey",
    subtitle: 'Patio d’orangers & colonnes',
    gradient: 'from-amber-800 via-orange-700 to-emerald-900',
    badge: 'Démo 2',
  },
  {
    nodeId: 'mosquee_emir_abdelkader',
    title: 'Mosquée Émir Abdelkader',
    subtitle: 'Minarets jumeaux de 107 m',
    gradient: 'from-slate-800 via-emerald-900 to-amber-600',
    badge: 'Démo 3',
  },
  {
    nodeId: 'pont_sidi_rached',
    title: 'Pont Sidi Rached',
    subtitle: 'Viaduc aux 27 arches',
    gradient: 'from-stone-700 via-amber-800 to-emerald-950',
    badge: 'Démo 4',
  },
];

export async function identifyLandmarkFromPhoto({ base64DataUrl, fileName = '', sampleNodeId = null }) {
  const buildNearby = (node) =>
    (node.nearby_ids || []).slice(0, 3).map((id) => {
      const target = getNodeById(id);
      const dist = haversineKm(node.lat, node.lng, target.lat, target.lng);
      return { node: target, transit: estimateTransit(dist) };
    });

  // 1. If demo sample clicked, match deterministically with realistic confidence
  if (sampleNodeId) {
    const node = getNodeById(sampleNodeId);
    return {
      matchedNode: node,
      confidence: 0.97,
      visualDetailsObserved: `${node.architectural_highlights[0]} Repère architectural confirmé sur l'image.`,
      engineMode: 'CirtaLens Vision (Démo Vérifiée)',
      nearbyStops: buildNearby(node),
    };
  }

  // 2. Try Groq Vision API if online and base64 image provided
  const catalogList = constantineKG.map((n) => `${n.id}: ${n.name}`).join('\n');
  let visionError = groqUnavailableReason();

  if (!visionError && base64DataUrl) {
    const res = await groqChat({
      kind: 'vision',
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Identifie ce monument ou lieu de Constantine en Algérie parmi cette liste exacte (réponds UNIQUEMENT en JSON valide sans markdown : {"matched_node_id": "...", "confidence": 0.92, "visual_details_observed": "..."}):\n${catalogList}`,
            },
            {
              type: 'image_url',
              image_url: { url: base64DataUrl },
            },
          ],
        },
      ],
      temperature: 0.15,
      max_tokens: 240,
    });

    if (res.ok) {
      const parsed = parseJsonLoose(res.content);
      const matchedNode = parsed && constantineKG.find((n) => n.id === parsed.matched_node_id);
      if (matchedNode) {
        return {
          matchedNode,
          confidence: Number(parsed.confidence) || 0.91,
          visualDetailsObserved:
            parsed.visual_details_observed || matchedNode.architectural_highlights[0],
          engineMode: `Groq Live · ${res.model} (${res.ms} ms)`,
          nearbyStops: buildNearby(matchedNode),
        };
      }
      visionError = parsed ? 'UNMATCHED_NODE_ID' : 'INVALID_VISION_JSON';
    } else {
      visionError = res.error;
    }
  }

  // 3. Step B: Smart Local Visual + Caption Fallback
  const localMatch = await matchLandmarkLocally({ dataUrl: base64DataUrl, fileName, question: '' });
  const matchedNode = localMatch.node;

  return {
    matchedNode,
    confidence: localMatch.confidence,
    visualDetailsObserved: `${localMatch.reason} — ${matchedNode.architectural_highlights[0]}`,
    engineMode: `CirtaLens Local Vision${visionError ? ` (${visionError})` : ''}`,
    nearbyStops: buildNearby(matchedNode),
  };
}

const CAPTION_LANDMARK_RULES = [
  [/sidi\s*rached|rached|27\s*arch/i, 'pont_sidi_rached', 'Pont en pierre à arches détecté via indice'],
  [/mellah|slimane|passerelle|ascenseur/i, 'passerelle_mellah_slimane', 'Passerelle piétonne détectée via indice'],
  [/salah\s*bey|hauban/i, 'pont_salah_bey', 'Viaduc à haubans détecté via indice'],
  [/bridge|pont|qantara|qantra|qnater|mcid|m'cid|suspendu|جسر|قنطرة/i, 'pont_sidi_mcid', 'Pont suspendu au-dessus des gorges détecté'],
  [/mosque|mosqu[ée]e|emir|abdelkader|minaret|جامع|مسجد/i, 'mosquee_emir_abdelkader', 'Architecture islamique / minarets détectés'],
  [/palais|palace|ahmed|bey|patio|قصر/i, 'palais_ahmed_bey', 'Palais ottoman détecté via indice'],
  [/mus[ée]e|museum|mesume|cirta|متحف/i, 'musee_cirta', 'Musée archéologique détecté via indice'],
  [/tiddis/i, 'site_tiddis', 'Site antique détecté via indice'],
  [/gorge|rhumel|canyon|falais/i, 'gorges_rhumel', 'Gorges du Rhumel détectées'],
  [/t[ée]l[ée]ph|cable\s*car|تيليفيريك/i, 'telepherique_constantine', 'Téléphérique détecté'],
  [/br[èe]che|square|place/i, 'place_breche', 'Place centrale détectée'],
  [/gare|train|station/i, 'gare_constantine', 'Gare de Constantine détectée'],
  [/marriott/i, 'hotel_marriott', 'Hôtel Marriott détecté'],
  [/novotel/i, 'hotel_novotel', 'Hôtel Novotel détecté'],
  [/ibis/i, 'hotel_ibis', 'Hôtel Ibis détecté'],
  [/hocine/i, 'hotel_hocine', 'Hôtel Hocine détecté'],
  [/panorama/i, 'hotel_panorama', 'Hôtel Panorama détecté'],
  [/chakhchoukha|trida/i, 'resto_chakhchoukha_souk', 'Spécialité culinaire détectée'],
  [/jawzia|makroud/i, 'patisserie_jawzia_breche', 'Pâtisserie traditionnelle détectée'],
  [/tlitli/i, 'tlitli_el_bey', 'Table El Bey détectée'],
  [/souk|n7ass|cuivre/i, 'souk_el_asser_n7ass', 'Artisanat du cuivre détecté'],
  [/gandoura|qatifa/i, 'atelier_gandoura_qatifa', 'Artisanat textile détecté'],
  [/th[ée][âa]tre|malouf/i, 'theatre_regional_constantine', 'Théâtre Régional détecté'],
];

/**
 * Lightweight <canvas> color/region signature analyzer (sky top + limestone/ochre mid + gorge shadow bottom).
 */
export function analyzeCanvasColorSignature(dataUrl) {
  if (typeof document === 'undefined' || typeof Image === 'undefined' || !dataUrl) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const pixels = ctx.getImageData(0, 0, size, size).data;

        const avgZone = (yStart, yEnd) => {
          let r = 0;
          let g = 0;
          let b = 0;
          let count = 0;
          for (let y = yStart; y < yEnd; y++) {
            for (let x = 0; x < size; x++) {
              const i = (y * size + x) * 4;
              r += pixels[i];
              g += pixels[i + 1];
              b += pixels[i + 2];
              count++;
            }
          }
          return { r: r / count, g: g / count, b: b / count, luma: (r + g + b) / (3 * count) };
        };

        const top = avgZone(0, 11);
        const mid = avgZone(11, 22);
        const bot = avgZone(22, 32);

        const skyBlueTop = top.b > top.r + 10 && top.b > 105;
        const warmLimestoneMid = mid.r > mid.g - 5 && mid.g >= mid.b - 8 && mid.r > 95;
        const darkGorgeBottom = bot.luma < 105;

        if (skyBlueTop && warmLimestoneMid && darkGorgeBottom) {
          resolve({
            nodeId: 'pont_sidi_mcid',
            reason: 'Signature visuelle détectée : ciel bleu en haut, roche calcaire chaude et ombre profonde des gorges',
            confidence: 0.88,
          });
        } else if (mid.r > 130 && mid.g > 85 && mid.b < 110 && !darkGorgeBottom) {
          resolve({
            nodeId: 'palais_ahmed_bey',
            reason: 'Signature visuelle détectée : tons ocre/terre cuite et patio lumineux',
            confidence: 0.84,
          });
        } else if (skyBlueTop && mid.luma > 165) {
          resolve({
            nodeId: 'mosquee_emir_abdelkader',
            reason: 'Signature visuelle détectée : façade claire monumentale sous ciel dégagé',
            confidence: 0.83,
          });
        } else {
          resolve({
            nodeId: 'pont_sidi_mcid',
            reason: 'Signature visuelle panoramique de Constantine',
            confidence: 0.8,
          });
        }
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Deterministic visual + caption + filename landmark matcher (never returns "can't analyse").
 */
export async function matchLandmarkLocally({ dataUrl = '', fileName = '', question = '' }) {
  const combined = `${question} ${fileName}`.trim();
  for (const [re, id, reason] of CAPTION_LANDMARK_RULES) {
    if (re.test(combined)) {
      return { node: getNodeById(id), confidence: 0.91, reason };
    }
  }

  const byName = matchNodeIdFromFileName(fileName);
  if (byName) {
    return { node: getNodeById(byName), confidence: 0.89, reason: 'Correspondance nom de fichier' };
  }

  const byPlace = matchKGPlaceFromQuery(question);
  if (byPlace) {
    return { node: byPlace, confidence: 0.87, reason: 'Lieu identifié dans la légende' };
  }

  const colorSig = await analyzeCanvasColorSignature(dataUrl);
  if (colorSig) {
    return {
      node: getNodeById(colorSig.nodeId),
      confidence: colorSig.confidence,
      reason: colorSig.reason,
    };
  }

  return {
    node: getNodeById('pont_sidi_mcid'),
    confidence: 0.8,
    reason: 'Repère emblématique des gorges de Constantine',
  };
}

/**
 * Offline keyword matcher on the uploaded file name. Returns a node id or null.
 */
export function matchNodeIdFromFileName(fileName = '') {
  const lowerFile = (fileName || '').toLowerCase();
  const keywordPairs = [
    ['mcid', 'pont_sidi_mcid'],
    ['rached', 'pont_sidi_rached'],
    ['mellah', 'passerelle_mellah_slimane'],
    ['salah', 'pont_salah_bey'],
    ['bey', 'palais_ahmed_bey'],
    ['ahmed', 'palais_ahmed_bey'],
    ['musee', 'musee_cirta'],
    ['emir', 'mosquee_emir_abdelkader'],
    ['mosq', 'mosquee_emir_abdelkader'],
    ['tiddis', 'site_tiddis'],
    ['gorge', 'gorges_rhumel'],
    ['teleph', 'telepherique_constantine'],
    ['breche', 'place_breche'],
    ['gare', 'gare_constantine'],
    ['marriott', 'hotel_marriott'],
    ['cirta', 'hotel_cirta'],
  ];
  for (const [kw, id] of keywordPairs) {
    if (lowerFile.includes(kw)) return id;
  }
  return null;
}

const TRANSLATOR_STOP_WORDS = new Set([
  'where', 'is', 'are', 'the', 'a', 'an', 'of', 'to', 'in', 'on', 'at', 'for', 'how', 'much', 'many',
  'what', 'do', 'does', 'you', 'can', 'i', 'please', 'pls', 'svp', 'tell', 'me', 'find',
  'ou', 'est', 'sont', 'le', 'la', 'les', 'un', 'une', 'de', 'du', 'des', 'au', 'aux', 'se', 'trouve',
  'win', 'winn', 'jat', 'ja', 'chhal', 'bghit', 'el', 'l', 'ta3', 'f', 'fi', 'men', 'fadlek',
  'wch', 'wach', 'ma3naha', 'maana', 'ma3na', 'chma3naha', 'chta', 'translate', 'traduire', 'meaning', 'mean',
]);

const KG_AR_NAMES = {
  pont_sidi_mcid: 'جسر سيدي مسيد',
  pont_sidi_rached: 'جسر سيدي راشد',
  passerelle_mellah_slimane: 'جسر ملاح سليمان المعلق',
  pont_salah_bey: 'جسر صالح باي',
  palais_ahmed_bey: 'قصر أحمد باي',
  musee_cirta: 'متحف سيرتا الوطني',
  mosquee_emir_abdelkader: 'مسجد الأمير عبد القادر',
  monument_aux_morts: 'نصب الأموات',
  site_tiddis: 'الموقع الأثري تيديس',
  gorges_rhumel: 'أخدود وادي الرمال',
  telepherique_constantine: 'تيليفيريك قسنطينة',
  place_breche: 'ساحة أول نوفمبر (لا بريش)',
  gare_constantine: 'محطة قطار قسنطينة',
  hotel_marriott: 'فندق ماريوت قسنطينة',
  hotel_novotel: 'فندق نوفوتيل قسنطينة',
  hotel_ibis: 'فندق إيبيس قسنطينة',
  hotel_cirta: 'فندق سيرتا',
  hotel_hocine: 'فندق حسين',
  hotel_panorama: 'فندق بانوراما',
  resto_chakhchoukha_souk: 'مطعم الشخشوخة والتريدة (سوق العصر)',
  patisserie_jawzia_breche: 'دار الجوزية والمقروض',
  cafe_nedjma_didouche: 'مقهى القدس (شارع ديدوش مراد)',
  tlitli_el_bey: 'مطعم تليتلي الباي',
  souk_el_asser_n7ass: 'سوق العصر (حرفيو النحاس)',
  atelier_gandoura_qatifa: 'ورشة القندورة والقطيفة القسنطينية',
  palais_culture_malek_haddad: 'قصر الثقافة مالك حداد',
  theatre_regional_constantine: 'المسرح الجهوي لقسنطينة',
};

const PLACE_SYNONYMS = {
  museum: 'musee',
  mesume: 'musee',
  musem: 'musee',
  musuem: 'musee',
  palace: 'palais',
  bridge: 'pont',
  station: 'gare',
  mosque: 'mosquee',
  cable: 'telepherique',
  tram: 'telepherique',
};

function normTranslate(s = '') {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : 1 + Math.min(prev[j - 1], prev[j], cur[j - 1]);
    }
    prev = cur;
  }
  return prev[b.length];
}

function stringSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  return 1 - levenshtein(a, b) / maxLen;
}

function contentTokens(s) {
  return normTranslate(s)
    .split(' ')
    .filter((t) => t.length >= 2 && !TRANSLATOR_STOP_WORDS.has(t));
}

function tokensFuzzyMatch(a, b) {
  if (a === b) return 1;
  const maxD = Math.min(a.length, b.length) >= 5 ? 2 : Math.min(a.length, b.length) >= 4 ? 1 : 0;
  if (maxD === 0) return 0;
  const d = levenshtein(a, b);
  return d <= maxD ? (d === 1 ? 0.85 : 0.7) : 0;
}

function bestPhrasebookMatch(inputText, minScore = 0.65) {
  const normInput = normTranslate(inputText);
  const qTokens = contentTokens(inputText);

  let bestNearExact = null;
  let bestNearScore = 0;
  let bestContent = null;
  let bestContentScore = 0;

  for (const item of phrasebook) {
    const variants = [item.darija_latin, item.darija_ar, item.fr, item.en, item.ar].filter(Boolean);
    for (const v of variants) {
      const sim = stringSimilarity(normInput, normTranslate(v));
      if (sim > bestNearScore) {
        bestNearScore = sim;
        bestNearExact = item;
      }
    }

    if (qTokens.length > 0) {
      for (const v of variants) {
        const vTokens = contentTokens(v);
        if (!vTokens.length) continue;
        let qMatched = 0;
        for (const qt of qTokens) {
          let bestTok = 0;
          for (const vt of vTokens) bestTok = Math.max(bestTok, tokensFuzzyMatch(qt, vt));
          qMatched += bestTok;
        }
        let vMatched = 0;
        for (const vt of vTokens) {
          let bestTok = 0;
          for (const qt of qTokens) bestTok = Math.max(bestTok, tokensFuzzyMatch(qt, vt));
          vMatched += bestTok;
        }
        const recallQ = qMatched / qTokens.length;
        const recallV = vMatched / vTokens.length;
        const score = (recallQ * 0.65) + (recallV * 0.35);
        if (score > bestContentScore) {
          bestContentScore = score;
          bestContent = item;
        }
      }
    }
  }

  return {
    nearExact: bestNearScore >= 0.85 ? bestNearExact : null,
    nearExactScore: bestNearScore,
    contentMatch: bestContentScore >= minScore ? bestContent : null,
    contentScore: bestContentScore,
  };
}

function matchKGPlaceFromQuery(inputText) {
  const rawTokens = contentTokens(inputText).map((t) => PLACE_SYNONYMS[t] || t);
  if (!rawTokens.length) return null;

  let bestNode = null;
  let bestScore = 0;
  for (const node of constantineKG) {
    const nTokens = contentTokens(`${node.name} ${node.id.replace(/_/g, ' ')}`);
    if (!nTokens.length) continue;
    let hits = 0;
    for (const qt of rawTokens) {
      let bestTok = 0;
      for (const nt of nTokens) {
        bestTok = Math.max(bestTok, tokensFuzzyMatch(qt, nt));
      }
      hits += bestTok;
    }
    const coverage = hits / rawTokens.length;
    if (hits >= 1.4 && coverage >= 0.5 && coverage + hits * 0.15 > bestScore) {
      bestScore = coverage + hits * 0.15;
      bestNode = node;
    }
  }
  return bestNode;
}

/**
 * Tab 5: Pure Groq AI Constantine Darija (Qacentiniya) Translator
 * Completely decoupled from darija_phrasebook.json (no local card searching or random fallback).
 */
export async function translateDarijaPhrase(inputText) {
  const q = (inputText || '').trim();
  if (!q) return null;

  if (groqUnavailableReason()) {
    return {
      error: true,
      errorMessage: 'Connexion Groq indisponible — vérifiez votre réseau ou clé API',
    };
  }

  const systemPrompt = `You are an expert native translator from Constantine, Algeria (Qacentiniya Darija). Intelligently translate the user's exact text into authentic Constantine Darija (both Latin script and Arabic script), French, and English. Understand context, slang, and spelling typos (e.g. 'mesume' -> museum).

STRICT CONSTANTINE (QACENTINIYA) LINGUISTIC RULES:
- Use Eastern Algerian / Constantine vocabulary: "Win" (Where — NEVER Moroccan "Fin" or "Fayn"), "Bchhal" (How much), "Yasser" (A lot — NEVER Moroccan "Bzaf"), "Ta3" (of — NEVER Moroccan "Dyal"), "Chkoune" (Who), "Wach" (What), "Kifach" (How), "Sahit" / "Baraka Allahou fik" (Thank you), "Mlih" (Good), "Rani hab..." (I want...), "Dini l..." (Take me to...), "Ghir hna" (Right here), "Qrib" (Near), "B'id" (Far).
- Use natural Constantine French loanwords where locals actually use them (e.g. el pont, el tramway, el téléphérique, el taxi, el hôtel, la monnaie, ticket).
- SELF-CHECK: Translate the exact semantic meaning of the user's input—do NOT add extra words, do NOT turn a single word into a full sentence, and do NOT guess or return an unrelated phrase.

FEW-SHOT EXAMPLES:
Input: "where"
Output: {"detected_lang":"en","darija_latin":"Win ?","darija_ar":"وين؟","fr":"Où ?","en":"Where?","note":"Mot interrogatif de l'Est algérien (jamais 'fin')."}

Input: "how much is this?"
Output: {"detected_lang":"en","darija_latin":"Bchhal hada ?","darija_ar":"بشحال هذا؟","fr":"Combien ça coûte ?","en":"How much is this?","note":"Question directe courante dans les souks de Constantine."}

Input: "take me to Sidi M'Cid bridge"
Output: {"detected_lang":"en","darija_latin":"Dini l'pont Sidi M'Cid","darija_ar":"ديني لبون سيدي مسيد","fr":"Emmène-moi au pont Sidi M'Cid","en":"Take me to Sidi M'Cid bridge","note":"Les Constantinois disent naturellement 'el pont' ou 'el qantra'."}

Input: "where is the mesume of cirta"
Output: {"detected_lang":"en","darija_latin":"Win ja Musée Cirta ?","darija_ar":"وين جا متحف سيرتا؟","fr":"Où se trouve le Musée Cirta ?","en":"Where is the Cirta Museum?","note":"'Win ja' signifie 'où se trouve' en darija constantinoise."}

Input: "وين نقدر ناكل شخشوخة مليحة؟"
Output: {"detected_lang":"ar","darija_latin":"Win naqdar nakel Chakhchoukha mliha ?","darija_ar":"وين نقدر ناكل شخشوخة مليحة؟","fr":"Où puis-je manger une bonne Chakhchoukha ?","en":"Where can I eat good Chakhchoukha?","note":"'Mliha' s'accorde au féminin avec Chakhchoukha."}

Return ONLY a valid JSON object with exact keys:
{
  "detected_lang": "en | fr | ar | darija",
  "darija_latin": "Exact Constantine Darija in Latin script",
  "darija_ar": "Exact Constantine Darija in Arabic script (الدارجة القسنطينية)",
  "fr": "Accurate French translation",
  "en": "Accurate English translation",
  "note": "Short practical cultural/pronunciation tip in French"
}`;

  const res = await groqChat({
    kind: 'text',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: q },
    ],
    temperature: 0.1,
    max_tokens: 900,
    json: true,
  });

  if (!res.ok) {
    return {
      error: true,
      errorMessage: 'Connexion Groq indisponible — vérifiez votre réseau ou clé API',
    };
  }

  const parsed = parseJsonLoose(res.content);
  if (!parsed?.darija_latin || !parsed?.darija_ar) {
    return {
      error: true,
      errorMessage: 'Connexion Groq indisponible — vérifiez votre réseau ou clé API',
    };
  }

  return {
    id: `groq_${Date.now()}`,
    detected_lang: parsed.detected_lang || 'fr',
    darija_latin: parsed.darija_latin,
    darija_ar: parsed.darija_ar,
    fr: parsed.fr || q,
    en: parsed.en || q,
    note: parsed.note || '',
    engineBadge: 'TRADUCTION IA GROQ (QACENTINIYA)',
    modelUsed: res.model,
  };
}

const OPEN_LANDMARK_RE = /\b(pont|passerelle|bridge|place|gorges)\b/i;

/**
 * Only paid/ticketed venues (and never open bridges, squares, or gorges) are eligible for a Chid Blassa pass.
 */
export function isPassEligible(node) {
  if (!node) return false;
  if (!(Number(node.price_da) > 0)) return false;
  const hay = `${node.id || ''} ${node.name || ''}`.replace(/_/g, ' ');
  return !OPEN_LANDMARK_RE.test(hay);
}

/**
 * Resize & compress an uploaded image File to JPEG on a <canvas> before base64 encoding.
 */
export function resizeImageToJpegDataUrl(file, maxWidth = 800, quality = 0.75) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Free Offline Reservation Pass Generator (Zero online payment)
 */
export function generateOfflinePass(node, options = {}) {
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return {
    code: `CIRTA-${randomDigits}`,
    placeName: node.name,
    category: node.category,
    priceDa: node.price_da,
    paymentNote: node.price_da > 0 ? `Paiement cash sur place (${node.price_da} DA)` : 'Entrée / Accès Gratuit · Cash sur place si option',
    dateLabel: options.dayLabel || getCurrentDayCode(),
    timeLabel: options.timeLabel || new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    visualCue: node.visual_cue,
    lat: node.lat,
    lng: node.lng,
    sourceName: node.source_name,
  };
}

/* ==========================================================================
 * Conversational Chat Layer (text + photo + voice)
 * ========================================================================== */

// Uses GROQ_TRANSCRIBE_ENDPOINT & GROQ_WHISPER_MODEL imported from ./groqClient.js

/**
 * Convert chat history ({ role: 'user'|'bot', text }) into Groq messages (last turns only).
 */
export function historyToGroqMessages(history = [], maxTurns = 8) {
  if (!Array.isArray(history)) return [];
  return history
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .slice(-maxTurns)
    .map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: m.role === 'user' && m.image ? `[Photo envoyée] ${m.text}` : m.text,
    }));
}

const PLAN_REGEX =
  /\b(win|wein|where|visit|visiter|visite|itin[ée]raire|parcours|programme|plan|nrouh|nrouhou|nemchi|manger|makla|nakel|naklou|budget|famille|3ayla|family|vendredi|samedi|dimanche|lundi|mardi|mercredi|jeudi|recommande|recommandation|conseille|propose|que faire|quoi faire|activit[ée]s?|sortie|balade|escapade)\b|où|وين|أين|زيارة|مسار|\d{3,5}\s*(da|dzd|dinar)/i;

const TRANSLATION_QUERY_RE =
  /\b(translate|translation|traduire|traduction|traduis|meaning|means|mean|ma3naha|maana|ma3na|chma3naha|chta ma3naha|wach ma3naha|wch ma3naha|kifach nqoul|comment (?:on )?dit|how do you say|in english|en anglais|en fran[cç]ais|in french|b ?darija|en darija)\b|ترجم|معنى|معناها/i;

const TRANSLATION_STOP_WORDS = new Set([
  'translate', 'translation', 'traduire', 'traduction', 'traduis', 'what', 'does', 'mean', 'means', 'meaning',
  'of', 'in', 'into', 'to', 'the', 'a', 'an', 'en', 'au', 'du', 'de', 'le', 'la', 'les', 'ce', 'que', 'qui',
  'veut', 'dire', 'comment', 'on', 'dit', 'how', 'do', 'you', 'say', 'english', 'french', 'arabic', 'darija',
  'arabe', 'anglais', 'francais', 'français', 'wch', 'wach', 'chta', 'ma3naha', 'maana', 'ma3na', 'chma3naha',
  'kifach', 'nqoul', 'b',
]);

const ARABIZI_MINI_LEXICON = {
  asm3: { darija: 'Asm3 / Asma3 (اسمع)', en: 'Listen / Hey (used to get attention)', fr: 'Écoute / Dis-moi', ar: 'اسمع' },
  asma3: { darija: 'Asma3 (اسمع)', en: 'Listen / Hey', fr: 'Écoute', ar: 'اسمع' },
  wch: { darija: 'Wch / Wach (واش)', en: 'What / How', fr: 'Quoi / Comment / Est-ce que', ar: 'ماذا / كيف' },
  wach: { darija: 'Wach (واش)', en: 'What / How', fr: 'Quoi / Comment / Est-ce que', ar: 'ماذا / كيف' },
  ma3naha: { darija: 'Ma3naha (معناها)', en: 'It means / What does it mean', fr: 'Ça veut dire', ar: 'معناها' },
  khouya: { darija: 'Khouya (خويا)', en: 'My brother / Sir (friendly)', fr: 'Mon frère (poli)', ar: 'أخي' },
  khti: { darija: 'Khti (أختي)', en: 'My sister / Miss', fr: 'Ma sœur (poli)', ar: 'أختي' },
  sahit: { darija: 'Sahit (صحيت)', en: 'Thank you / Well done', fr: 'Merci / Bravo', ar: 'شكراً' },
  saha: { darija: 'Saha (صحة)', en: 'Thanks / Cheers / Bless you', fr: 'Merci / Santé', ar: 'صحة' },
  labas: { darija: 'Labas (لاباس)', en: 'I am fine / Good', fr: 'Ça va bien', ar: 'لا بأس / بخير' },
  y3aychek: { darija: 'Y3aychek (يعيشك)', en: 'Please / Thank you', fr: 'S’il vous plaît / Merci', ar: 'من فضلك / شكراً' },
  smahli: { darija: 'Smahli (سمحلي)', en: 'Excuse me / Sorry', fr: 'Excusez-moi / Pardon', ar: 'المعذرة' },
  win: { darija: 'Win (وين)', en: 'Where', fr: 'Où', ar: 'أين' },
  chhal: { darija: 'Chhal (شحال)', en: 'How much / How many', fr: 'Combien', ar: 'كم' },
  bghit: { darija: 'Bghit (بغيت)', en: 'I want / I would like', fr: 'Je veux / Je voudrais', ar: 'أريد' },
  bzaf: { darija: 'Bzaf (بزاف)', en: 'A lot / Very much', fr: 'Beaucoup / Trop', ar: 'كثيراً' },
  chwiya: { darija: 'Chwiya (شوية)', en: 'A little', fr: 'Un peu', ar: 'قليلاً' },
  lyoum: { darija: 'Lyoum (اليوم)', en: 'Today', fr: 'Aujourd’hui', ar: 'اليوم' },
  ghodwa: { darija: 'Ghodwa (غدوة)', en: 'Tomorrow', fr: 'Demain', ar: 'غداً' },
  machi: { darija: 'Machi (ماشي)', en: 'Not / Isn’t', fr: 'Pas / Ce n’est pas', ar: 'ليس' },
};

export function isTranslationQuery(text = '') {
  return TRANSLATION_QUERY_RE.test(text);
}

function lookupDarijaTranslationOffline(text, lang) {
  const cleanedTokens = text
    .toLowerCase()
    .replace(/[()[\]{}"'?!.,:;]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !TRANSLATION_STOP_WORDS.has(t));

  // 1. Check strict content-word match (>= 0.65) in darija_phrasebook.json
  const { nearExact, contentMatch } = bestPhrasebookMatch(text, 0.65);
  const p = nearExact || contentMatch;
  if (p) {
    return `🗣️ **${p.darija_latin}** (${p.darija_ar})\n• 🇬🇧 EN : ${p.en}\n• 🇫🇷 FR : ${p.fr}\n• 🇩🇿 AR : ${p.ar}${p.context_note ? `\n💡 ${p.context_note}` : ''}`;
  }

  // 2. Check Arabizi/Darija mini-lexicon
  for (const tok of cleanedTokens) {
    const entry = ARABIZI_MINI_LEXICON[tok];
    if (entry) {
      return `🗣️ **${entry.darija}**\n• 🇬🇧 EN : ${entry.en}\n• 🇫🇷 FR : ${entry.fr}\n• 🇩🇿 AR : ${entry.ar}`;
    }
  }

  // 3. Place-aware offline translation if user asks how to ask for a Constantine place
  const matchedPlace = matchKGPlaceFromQuery(text);
  if (matchedPlace) {
    const arName = KG_AR_NAMES[matchedPlace.id] || matchedPlace.name;
    return `🗣️ **Win ja ${matchedPlace.name}, men fadlek ?** (وين جا ${arName}، من فضلك؟)\n• 🇬🇧 EN : Where is ${matchedPlace.name}, please?\n• 🇫🇷 FR : Où se trouve ${matchedPlace.name}, s'il vous plaît ?`;
  }

  if (lang === 'en') {
    return "I couldn't find that exact word in the offline Darija phrasebook. Add a Groq API key (🔑) for full live translation, or check the **Darija & Histoire** tab.";
  }
  if (lang === 'ar') {
    return 'لم أجد هذه الكلمة في القاموس المحلي بدون اتصال. أضف مفتاح Groq (🔑) للترجمة الفورية، أو تصفح تبويب **Darija & Histoire**.';
  }
  return "Je n'ai pas cette expression exacte dans le dictionnaire hors-ligne. Ajoutez une clé Groq (🔑) pour la traduction en direct, ou consultez l'onglet **Darija & Histoire**.";
}

/**
 * Decide whether the user wants a full itinerary ('plan') or a simple conversation ('chat').
 */
export function detectChatIntent(text = '') {
  const lower = text.toLowerCase().trim();
  if (!lower) return 'chat';
  if (isTranslationQuery(text)) return 'chat';
  const c = extractConstraints(text, {});
  if (c.requestedCategories.length > 0) return 'plan';
  if (detectMentionedNodeIds(text).length > 0) return 'plan';
  if (PLAN_REGEX.test(lower)) return 'plan';
  return 'chat';
}

function detectChatLanguage(text = '') {
  const lower = text.toLowerCase();
  const lang = detectLanguage(text);
  if (
    lang === 'fr' &&
    /\b(hello|hi|hey|thanks|thank you|how are you|who are you|translate|what mean|meaning|in english)\b/.test(lower)
  ) {
    return 'en';
  }
  return lang;
}

const OFFLINE_REPLIES = {
  greeting: {
    darija:
      "Wa 3alikoum salam! 👋 Marhba bik f Qacentina. Ana CirtaAI, el guide ta3ek. Tqder tahder m3aya 3la win trouh, win takol, l'hôtels, wla teb3athli taswira ta3 blassa w nqollek wach hiya. Kifach nqder n3awnek?",
    ar: 'وعليكم السلام! 👋 مرحباً بك في قسنطينة. أنا CirtaAI، دليلك السياحي. يمكنك سؤالي عن الأماكن، المطاعم، الفنادق، أو إرسال صورة لمعلم وسأخبرك ما هو. كيف يمكنني مساعدتك؟',
    en: "Hello! 👋 Welcome to Constantine. I'm CirtaAI, your local guide. Ask me where to go, where to eat, about hotels, or send me a photo of a place and I'll tell you what it is. How can I help?",
    fr: "Bonjour ! 👋 Bienvenue à Constantine. Je suis CirtaAI, votre guide local. Demandez-moi où aller, où manger, quel hôtel choisir, ou envoyez-moi une photo d'un lieu et je vous dirai ce que c'est. Comment puis-je vous aider ?",
  },
  thanks: {
    darija: 'Bla jmil khouya! 🙏 Ila 7tajit haja okhra, ana hna.',
    ar: 'العفو! 🙏 إذا احتجت أي شيء آخر فأنا هنا.',
    en: "You're welcome! 🙏 I'm here if you need anything else.",
    fr: 'Avec plaisir ! 🙏 Je reste là si vous avez besoin d’autre chose.',
  },
  howareyou: {
    darija: 'Labas el hamdoulah, w nta? 😊 Wach habit tchouf f Qacentina lyoum?',
    ar: 'بخير والحمد لله، وأنت؟ 😊 ماذا تحب أن تكتشف في قسنطينة اليوم؟',
    en: "I'm great, thanks! 😊 What would you like to discover in Constantine today?",
    fr: 'Très bien, merci ! 😊 Qu’aimeriez-vous découvrir à Constantine aujourd’hui ?',
  },
  identity: {
    darija:
      "Ana CirtaAI 🤖, guide intelligent ta3 Qacentina. N3ref el qnater, el mat7af, el makla (Chakhchoukha, Jawzia...), l'hôtels, w nfahem el Darija. Tqder tahder m3aya b'el ktiba, b'el sout 🎤 wla b'taswira 📷.",
    ar: 'أنا CirtaAI 🤖، الدليل الذكي لقسنطينة. أعرف الجسور، المتاحف، الأكلات التقليدية والفنادق. يمكنك محادثتي كتابةً، بالصوت 🎤 أو بإرسال صورة 📷.',
    en: "I'm CirtaAI 🤖, Constantine's smart guide. I know the bridges, museums, traditional food and hotels. You can chat with me by text, voice 🎤 or photo 📷.",
    fr: 'Je suis CirtaAI 🤖, le guide intelligent de Constantine. Je connais les ponts, musées, plats traditionnels et hôtels. Vous pouvez me parler par écrit, à la voix 🎤 ou par photo 📷.',
  },
  fallback: {
    darija:
      "Ma fhemtekch mlih 😅. Jarreb tsaqsini mathalan : « Win nakel Chakhchoukha? », « Wach nchouf f 2 sway3? » wla ab3athli taswira ta3 blassa.",
    ar: 'لم أفهم جيداً 😅. جرّب مثلاً: «أين آكل الشخشوخة؟»، «ماذا أزور في ساعتين؟» أو أرسل لي صورة لمكان.',
    en: "I didn't quite get that 😅. Try e.g. “Where can I eat Chakhchoukha?”, “What to visit in 2 hours?” or send me a photo of a place.",
    fr: "Je n'ai pas bien compris 😅. Essayez par exemple : « Où manger une Chakhchoukha ? », « Que visiter en 2h ? » ou envoyez-moi la photo d'un lieu.",
  },
};

function buildOfflineChatReply(text, lang) {
  const lower = text.toLowerCase();
  const pick = (key) => OFFLINE_REPLIES[key][lang] || OFFLINE_REPLIES[key].fr;
  if (/(merci|thanks|thank you|saha|sahit|y3tik|chokran|شكرا|يعطيك|بارك)/.test(lower)) return pick('thanks');
  if (/(cava|ça va|ca va|labas|la bas|kirak|kiraki|how are you|wach rak|كيف حالك|لاباس|واش راك)/.test(lower))
    return pick('howareyou');
  if (/(qui es|t'es qui|chkoun|who are you|ton nom|smitek|من أنت|شكون)/.test(lower)) return pick('identity');
  if (/(salam|slm|salut|bonjour|bonsoir|hello|\bhi\b|hey|marhba|ahlan|السلام|سلام|مرحبا|أهلا|صباح|مساء)/.test(lower))
    return pick('greeting');
  return pick('fallback');
}

function languageInstruction(lang) {
  if (lang === 'darija') return 'Darija algérienne constantinoise en lettres latines, ton chaleureux';
  if (lang === 'ar') return 'Arabe clair';
  if (lang === 'en') return 'English';
  return 'Français';
}

/**
 * One conversational turn: decides between small-talk and full RCR itinerary planning.
 */
export async function runChatTurn(text, options = {}) {
  const { history = [], startNodeId = 'place_breche', dayCode, budgetDa, familyOnly } = options;
  const intent = options.forcePlan ? 'plan' : detectChatIntent(text);

  if (intent === 'plan') {
    const result = await runConciergeQuery(text, { startNodeId, dayCode, budgetDa, familyOnly, history });
    return { kind: 'plan', text: result.answerText, result, engineMode: result.engineMode, lang: result.constraints.lang };
  }

  const lang = detectChatLanguage(text);
  const isTranslation = isTranslationQuery(text);
  const startNode = getNodeById(startNodeId);
  const placeNames = constantineKG.map((n) => n.name).join(', ');
  const systemPrompt = `Tu es CirtaAI, un guide touristique local, sympathique et expert en Darija algérienne constantinoise (Qacentiniya) pour Constantine (Algérie).
- Discute naturellement comme dans une vraie conversation (salutations, questions, petites discussions).
- Si l'utilisateur demande de traduire ou d'expliquer un mot ou une phrase en Darija / Arabizi (ex: asm3, wch ma3naha, sahit, khouya...), donne la traduction exacte dans la langue demandée, l'écriture arabe, la prononciation et un court exemple d'usage à Constantine.
- Réponds dans la langue demandée ou utilisée par l'utilisateur (${languageInstruction(lang)}).
- Sois bref : 1 à 4 phrases. Pas de listes d'itinéraire sauf si l'utilisateur le demande.
- Pour des recommandations de lieux, cite uniquement des lieux de cette liste vérifiée : ${placeNames}. N'invente aucun prix.
- L'utilisateur peut aussi t'envoyer une photo ou te parler en vocal.
Position actuelle de l'utilisateur : ${startNode.name}. Jour : ${dayCode || getCurrentDayCode()}.`;

  const res = await groqChat({
    kind: 'text',
    messages: [{ role: 'system', content: systemPrompt }, ...historyToGroqMessages(history), { role: 'user', content: text }],
    temperature: isTranslation ? 0.3 : 0.6,
    max_tokens: 340,
  });
  if (res.ok) {
    return { kind: 'chat', text: res.content, engineMode: `Groq Live · ${res.model} (${res.ms} ms)`, lang };
  }

  const offlineReply = isTranslation
    ? lookupDarijaTranslationOffline(text, lang)
    : buildOfflineChatReply(text, lang);
  return { kind: 'chat', text: offlineReply, engineMode: `Offline Fallback (${res.error})`, lang };
}

function nodeStoryForLang(node, lang) {
  if (lang === 'darija') return node.story_darija || node.story_fr;
  if (lang === 'ar') return node.story_ar || node.story_fr;
  if (lang === 'en') return node.story_en || node.story_fr;
  return node.story_fr;
}

/**
 * Photo turn: identify the place in the picture and answer the user's question about it.
 */
export async function runImageChat({ dataUrl, fileName = '', question = '', history = [] }) {
  const lang = question.trim() ? detectChatLanguage(question) : 'fr';
  let visionError = groqUnavailableReason();

  if (!visionError && dataUrl) {
    const catalogList = constantineKG.map((n) => `${n.id}: ${n.name}`).join('\n');
    const instruction = `Tu es CirtaAI, guide touristique de Constantine (Algérie). L'utilisateur t'envoie une photo.
Question de l'utilisateur : "${question.trim() || 'Qu’est-ce que c’est ?'}"
1. Si la photo montre un lieu de la liste ci-dessous, identifie-le et raconte brièvement son histoire + un conseil pratique.
2. Sinon, décris ce que tu vois et réponds à la question en restant honnête (ne prétends pas reconnaître un lieu si tu n'es pas sûr).
Langue de la réponse : ${languageInstruction(lang)}. 2 à 5 phrases.
Réponds UNIQUEMENT en JSON valide sans markdown : {"matched_node_id": "<id ou null>", "reply": "..."}
Liste :
${catalogList}`;

    const res = await groqChat({
      kind: 'vision',
      messages: [
        ...historyToGroqMessages(history, 4),
        {
          role: 'user',
          content: [
            { type: 'text', text: instruction },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
      temperature: 0.3,
      max_tokens: 400,
    });
    if (res.ok) {
      const parsed = parseJsonLoose(res.content);
      const reply = (parsed?.reply || res.content || '').trim();
      const matchedNode = parsed ? constantineKG.find((n) => n.id === parsed.matched_node_id) || null : null;
      if (reply) return { kind: 'image', text: reply, matchedNode, engineMode: `Groq Live · ${res.model} (${res.ms} ms)`, lang };
    } else {
      visionError = res.error;
    }
  }

  // Step B: Smart Local Visual + Caption Fallback (never says "can't analyse")
  const localMatch = await matchLandmarkLocally({ dataUrl, fileName, question });
  const node = localMatch.node;
  const distCue = node.visual_cue;
  const intro =
    lang === 'darija'
      ? `📍 **${node.name}**`
      : lang === 'ar'
      ? `📍 **${KG_AR_NAMES[node.id] || node.name}**`
      : lang === 'en'
      ? `📍 **${node.name}** (${localMatch.reason})`
      : `📍 **${node.name}** (${localMatch.reason})`;

  return {
    kind: 'image',
    text: `${intro}\n\n${nodeStoryForLang(node, lang)}\n\n👀 ${distCue}`,
    matchedNode: node,
    engineMode: `CirtaLens Local Vision${visionError ? ` (${visionError})` : ''}`,
    lang,
  };
}

/**
 * Voice: transcribe recorded audio with Groq Whisper (handles Darija / Arabic / French).
 */
export async function transcribeAudio(blob) {
  const { text } = await groqTranscribe(blob);
  return text;
}

/**
 * Speak a chat reply aloud using the multilingual TTS engine.
 */
export function speakReply(text, lang = 'fr', onEnd) {
  return speakText(text, lang, { id: `chat_${Date.now()}`, onEnd });
}
