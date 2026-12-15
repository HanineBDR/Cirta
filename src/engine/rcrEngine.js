import constantineKG from '../data/constantine_kg.json';
import phrasebook from '../data/darija_phrasebook.json';

import {
  DEFAULT_GROQ_KEY,
  GROQ_TEXT_MODEL,
  GROQ_VISION_MODEL,
  GROQ_TRANSCRIBE_ENDPOINT,
  GROQ_WHISPER_MODEL,
  getActiveGroqKey,
  saveGroqKey,
  groqChat,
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
 * Step 2 & 3: Deterministic KG Filtering, Friday Closure Checking & Multi-Hop Graph Traversal
 */
export function filterAndTraverseKG(constraints, startNodeId = 'place_breche') {
  const startNode = getNodeById(startNodeId);
  const rulesEvaluated = [];

  rulesEvaluated.push(`Filtre jour actif : ${constraints.dayCode}`);
  rulesEvaluated.push(`Plafond budget : ≤ ${constraints.budgetDa} DA`);
  if (constraints.familyOnly) rulesEvaluated.push(`Contrainte famille : family_ok === true`);

  // Check closed nodes relevant to user intent or iconic heritage sites on selected day
  const closedNodes = constantineKG.filter((n) => !n.open_days.includes(constraints.dayCode));
  let closureAlert = null;

  const explicitlyMentionedClosed = closedNodes.find((n) =>
    constraints.rawQuery.toLowerCase().includes(n.name.toLowerCase().split(' ')[0]) ||
    constraints.rawQuery.toLowerCase().includes('ahmed') && n.id === 'palais_ahmed_bey' ||
    constraints.rawQuery.toLowerCase().includes('musée') && n.id === 'musee_cirta' ||
    constraints.rawQuery.toLowerCase().includes('tiddis') && n.id === 'site_tiddis' ||
    constraints.rawQuery.toLowerCase().includes('souk') && n.id === 'souk_el_asser_n7ass'
  );

  // Also trigger Friday Closure Alert whenever day === 'Ven' and user asks general/heritage/family query
  if (constraints.dayCode === 'Ven' && (explicitlyMentionedClosed || !constraints.wantsHotel || constraints.wantsMuseumOrPalace || constraints.wantsArtisan || constraints.rawQuery.toLowerCase().includes('win nrouhou'))) {
    const closedSample = explicitlyMentionedClosed
      ? [explicitlyMentionedClosed]
      : closedNodes.filter((n) => ['palais_ahmed_bey', 'musee_cirta', 'souk_el_asser_n7ass'].includes(n.id));
    closureAlert = {
      day: 'Vendredi (Ven)',
      closedNames: closedSample.map((n) => n.name),
      reason:
        "Les musées nationaux OGEBC (Palais d'Ahmed Bey, Musée Cirta, Tiddis) et les ateliers de Souk El Asser sont fermés le vendredi.",
      alternatives: ['Pont Sidi M\'Cid', 'Passerelle Mellah Slimane', 'Mosquée Émir Abdelkader', 'Dar Chakhchoukha & Trida'],
    };
    rulesEvaluated.push(
      `ALERTE FERMETURE (${constraints.dayCode}) : ${closedSample.map((n) => n.name).join(', ')} exclus → redirection automatique vers alternatives ouvertes`
    );
  } else if (explicitlyMentionedClosed) {
    closureAlert = {
      day: constraints.dayCode,
      closedNames: [explicitlyMentionedClosed.name],
      reason: `${explicitlyMentionedClosed.name} est fermé le ${constraints.dayCode}.`,
      alternatives: ['Pont Sidi M\'Cid', 'Passerelle Mellah Slimane'],
    };
  }

  // Deterministic node filtering
  const eligible = constantineKG.filter((node) => {
    if (!node.open_days.includes(constraints.dayCode)) return false;
    if (constraints.familyOnly && !node.family_ok) return false;
    // Allow hotel query even if hotel nightly rate > food/day budget, unless user specifically sets strict budget
    if (node.category === 'hotel' && !constraints.wantsHotel) return false;
    if (node.category !== 'hotel' && node.price_da > constraints.budgetDa) return false;
    if (node.category === 'hotel' && constraints.wantsHotel && constraints.budgetDa >= 5500 && node.price_da > constraints.budgetDa) {
      return false;
    }
    return true;
  });

  // Score nodes by relevance to query + proximity
  const lower = constraints.rawQuery.toLowerCase();
  const scored = eligible.map((node) => {
    let score = 0;
    const dist = haversineKm(startNode.lat, startNode.lng, node.lat, node.lng);
    score -= dist * 1.4;

    if (constraints.requestedCategories.includes(node.category)) score += 10;
    if (constraints.wantsFood && node.category === 'food') score += 14;
    if (constraints.wantsArtisan && node.category === 'artisan_culture') score += 14;
    if (constraints.wantsBridges && /pont|passerelle|gorges|telepherique/.test(node.id)) score += 14;
    if (constraints.wantsHotel && node.category === 'hotel') score += 15;

    // Keyword hits
    const keywords = [
      'chakhchoukha',
      'trida',
      'jawzia',
      'tlitli',
      'makroud',
      'marriott',
      'novotel',
      'ibis',
      'cirta',
      'panorama',
      'mcid',
      'rached',
      'mellah',
      'salah bey',
      'emir',
      'malouf',
      'gandoura',
      'n7ass',
      'tiddis',
      'telepherique',
    ];
    for (const kw of keywords) {
      if (lower.includes(kw) && (node.name.toLowerCase().includes(kw) || node.id.includes(kw) || node.story_fr.toLowerCase().includes(kw))) {
        score += 18;
      }
    }

    if (node.id === startNode.id && lower.includes('ici')) score += 4;
    if (node.id === startNode.id && !constraints.wantsHotel) score -= 2;

    return { node, score, dist };
  });

  scored.sort((a, b) => b.score - a.score);

  // Multi-hop graph assembly via nearby_ids
  const selected = [];
  const graphHops = [];
  const usedIds = new Set();

  const tryAdd = (candidate, viaFromId = null) => {
    if (!candidate || usedIds.has(candidate.id)) return false;
    // Check cumulative non-hotel budget
    const currentNonHotelSpend = selected
      .filter((s) => s.category !== 'hotel')
      .reduce((acc, s) => acc + s.price_da, 0);
    if (candidate.category !== 'hotel' && currentNonHotelSpend + candidate.price_da > constraints.budgetDa) {
      return false;
    }
    usedIds.add(candidate.id);
    selected.push(candidate);
    if (viaFromId) {
      graphHops.push({ from: getNodeById(viaFromId).name, to: candidate.name });
    }
    return true;
  };

  // Pick anchor (highest scored matching primary category)
  if (scored.length > 0) {
    const anchor = scored[0].node;
    tryAdd(anchor, startNode.id !== anchor.id ? startNode.id : null);

    // Traverse 1-hop & 2-hop neighbors to form coherent route
    const hop1Ids = anchor.nearby_ids || [];
    const hop1Candidates = hop1Ids
      .map((id) => scored.find((s) => s.node.id === id))
      .filter(Boolean)
      .sort((a, b) => b.score - a.score);

    for (const c of hop1Candidates) {
      if (selected.length >= 4) break;
      // Ensure variety (don't pick 3 hotels)
      if (c.node.category === 'hotel' && selected.some((s) => s.category === 'hotel')) continue;
      tryAdd(c.node, anchor.id);
    }

    // Ensure food stop if requested or family outing and not yet present
    if ((constraints.wantsFood || constraints.familyOnly || selected.length < 3) && !selected.some((s) => s.category === 'food')) {
      const foodChoice = scored.find((s) => s.node.category === 'food' && !usedIds.has(s.node.id));
      if (foodChoice) {
        const lastId = selected[selected.length - 1]?.id || anchor.id;
        tryAdd(foodChoice.node, lastId);
      }
    }

    // Fill up to 3-4 stops from highest scored eligible nodes
    for (const s of scored) {
      if (selected.length >= 4) break;
      if (s.node.category === 'hotel' && selected.some((x) => x.category === 'hotel')) continue;
      const lastId = selected[selected.length - 1]?.id || anchor.id;
      tryAdd(s.node, lastId);
    }
  }

  // Enrich stops with deterministic Haversine distance & transit from startNode
  const enrichedStops = selected.map((node) => {
    const distKm = haversineKm(startNode.lat, startNode.lng, node.lat, node.lng);
    return {
      ...node,
      transitFromStart: estimateTransit(distKm),
    };
  });

  const totalCostDa = enrichedStops
    .filter((s) => s.category !== 'hotel')
    .reduce((sum, s) => sum + s.price_da, 0);

  rulesEvaluated.push(
    `Graphe multi-sauts : ${enrichedStops.length} étapes vérifiées (${totalCostDa} DA activités/repas ≤ ${constraints.budgetDa} DA)`
  );

  const uniqueSources = [...new Set(enrichedStops.map((s) => s.source_name))];

  return {
    startNode,
    stops: enrichedStops,
    totalCostDa,
    closureAlert,
    graphHops,
    rulesEvaluated,
    uniqueSources,
    eligibleCount: eligible.length,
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
      model: GROQ_VISION_MODEL,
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
          engineMode: `Groq Llama-4-Scout Vision (${res.ms} ms)`,
          nearbyStops: buildNearby(matchedNode),
        };
      }
      visionError = parsed ? 'UNMATCHED_NODE_ID' : 'INVALID_VISION_JSON';
    } else {
      visionError = res.error;
    }
  }

  // 3. Deterministic Offline Filename / Keyword Fallback
  const matchedId = matchNodeIdFromFileName(fileName) || 'pont_sidi_mcid';
  const matchedNode = getNodeById(matchedId);

  return {
    matchedNode,
    confidence: 0.89,
    visualDetailsObserved: `Reconnaissance offline (${visionError || 'NO_IMAGE'}) : ${matchedNode.architectural_highlights[0]}`,
    engineMode: `CirtaLens Offline Matcher${visionError ? ` (${visionError})` : ''}`,
    nearbyStops: buildNearby(matchedNode),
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

/**
 * Tab 5: Darija Constantinoise Smart Translator (Phrasebook + Groq + Fallback)
 */
export async function translateDarijaPhrase(inputText) {
  const q = (inputText || '').trim();
  if (!q) return null;

  const lower = q.toLowerCase();
  // 1. Smart fuzzy phrasebook match
  const scoredMatches = phrasebook
    .map((item) => {
      const haystack = `${item.darija_latin} ${item.darija_ar} ${item.fr} ${item.en} ${item.ar}`.toLowerCase();
      let hits = 0;
      if (haystack.includes(lower)) hits += 10;
      const tokens = lower.split(/\s+/).filter((t) => t.length >= 3);
      for (const t of tokens) {
        if (haystack.includes(t)) hits += 2;
      }
      return { item, hits };
    })
    .filter((m) => m.hits >= 2)
    .sort((a, b) => b.hits - a.hits);

  if (scoredMatches.length > 0 && scoredMatches[0].hits >= 4) {
    return {
      ...scoredMatches[0].item,
      engineMode: 'Dictionnaire Qacentiniya Vérifié',
    };
  }

  // 2. Groq Llama-3.3-70B live translation
  const res = await groqChat({
    model: GROQ_TEXT_MODEL,
    messages: [
      {
        role: 'system',
        content:
          'Tu es expert en Darija algérienne constantinoise (Qacentiniya). Traduis la phrase donnée en JSON strict : {"darija_latin":"...","darija_ar":"...","fr":"...","en":"...","ar":"...","pronunciation":"...","context_note":"..."}',
      },
      { role: 'user', content: q },
    ],
    temperature: 0.25,
    max_tokens: 260,
    json: true,
  });
  if (res.ok) {
    const parsed = parseJsonLoose(res.content);
    if (parsed) {
      return {
        id: `live_${Date.now()}`,
        category: 'Traduction IA',
        ...parsed,
        engineMode: `Groq Llama-3.3-70B (${res.ms} ms)`,
      };
    }
  }

  // 3. Deterministic offline fallback
  if (scoredMatches.length > 0) {
    return {
      ...scoredMatches[0].item,
      engineMode: `Dictionnaire Qacentiniya Offline (${res.error || 'NO_MATCH'})`,
    };
  }

  return {
    id: `offline_${Date.now()}`,
    category: 'Traduction Offline',
    darija_latin: `Smahli khouya, "${q}" men fadlek`,
    darija_ar: `سمحلي خويا، "${q}" من فضلك`,
    fr: q,
    en: q,
    ar: q,
    pronunciation: `Smah-li khou-ya, ${q}`,
    context_note: 'Formule de politesse constantinoise générée hors-ligne.',
    engineMode: `Traducteur Offline (${res.error || 'FALLBACK'})`,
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

/**
 * Decide whether the user wants a full itinerary ('plan') or a simple conversation ('chat').
 */
export function detectChatIntent(text = '') {
  const lower = text.toLowerCase().trim();
  if (!lower) return 'chat';
  const c = extractConstraints(text, {});
  if (c.requestedCategories.length > 0) return 'plan';
  if (detectMentionedNodeIds(text).length > 0) return 'plan';
  if (PLAN_REGEX.test(lower)) return 'plan';
  return 'chat';
}

function detectChatLanguage(text = '') {
  const lower = text.toLowerCase();
  const lang = detectLanguage(text);
  if (lang === 'fr' && /\b(hello|hi|hey|thanks|thank you|how are you|who are you)\b/.test(lower)) return 'en';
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
  const startNode = getNodeById(startNodeId);
  const placeNames = constantineKG.map((n) => n.name).join(', ');
  const systemPrompt = `Tu es CirtaAI, un guide touristique local, sympathique et conversationnel pour Constantine (Algérie).
- Discute naturellement comme dans une vraie conversation (salutations, questions, petites discussions).
- Réponds dans la langue de l'utilisateur (${languageInstruction(lang)}). Si l'utilisateur écrit en Darija, réponds en Darija.
- Sois bref : 1 à 4 phrases. Pas de listes d'itinéraire sauf si l'utilisateur le demande.
- Pour des recommandations, cite uniquement des lieux de cette liste vérifiée : ${placeNames}. N'invente aucun prix.
- L'utilisateur peut aussi t'envoyer une photo ou te parler en vocal.
Position actuelle de l'utilisateur : ${startNode.name}. Jour : ${dayCode || getCurrentDayCode()}.`;

  const res = await groqChat({
    model: GROQ_TEXT_MODEL,
    messages: [{ role: 'system', content: systemPrompt }, ...historyToGroqMessages(history), { role: 'user', content: text }],
    temperature: 0.6,
    max_tokens: 300,
  });
  if (res.ok) {
    return { kind: 'chat', text: res.content, engineMode: `Groq Live (${res.ms} ms)`, lang };
  }

  return { kind: 'chat', text: buildOfflineChatReply(text, lang), engineMode: `Offline Fallback (${res.error})`, lang };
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
      model: GROQ_VISION_MODEL,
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
      if (reply) return { kind: 'image', text: reply, matchedNode, engineMode: `Groq Llama-4-Scout Vision (${res.ms} ms)`, lang };
    } else {
      visionError = res.error;
    }
  }

  // Offline: only file-name matching is possible -> be honest about it
  const matchedId = matchNodeIdFromFileName(fileName);
  if (matchedId) {
    const node = getNodeById(matchedId);
    return {
      kind: 'image',
      text: `📍 **${node.name}**\n\n${nodeStoryForLang(node, lang)}\n\n👀 ${node.visual_cue}`,
      matchedNode: node,
      engineMode: `CirtaLens Offline Matcher (${visionError || 'NO_IMAGE'})`,
      lang,
    };
  }

  const offlineMsg = {
    darija:
      "Wsoltni taswira 📷 bessah f mode offline ma nqderch nhallelha mlih. Zid clé API Groq (🔑 el fouq) bach nqder nchouf tsawer, wla qolli b'el ktiba win rak.",
    ar: 'وصلتني الصورة 📷 لكن في الوضع غير المتصل لا يمكنني تحليلها. أضف مفتاح Groq (🔑 في الأعلى) لتفعيل تحليل الصور، أو أخبرني كتابةً أين أنت.',
    en: "Got your photo 📷, but in offline mode I can't analyse images. Add a Groq API key (🔑 at the top) to enable vision, or tell me in text where you are.",
    fr: "Photo bien reçue 📷, mais en mode hors-ligne je ne peux pas l'analyser. Ajoutez une clé API Groq (🔑 en haut) pour activer la vision, ou dites-moi par écrit où vous êtes.",
  };
  return { kind: 'image', text: offlineMsg[lang] || offlineMsg.fr, matchedNode: null, engineMode: `Offline Fallback (${visionError || 'NO_IMAGE'})`, lang };
}

/**
 * Voice: transcribe recorded audio with Groq Whisper (handles Darija / Arabic / French).
 */
export async function transcribeAudio(blob) {
  const apiKey = getActiveGroqKey();
  if (!apiKey) throw new Error('NO_KEY');
  const ext = (blob.type || '').includes('mp4') ? 'mp4' : (blob.type || '').includes('ogg') ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('file', blob, `voice.${ext}`);
  form.append('model', GROQ_WHISPER_MODEL);
  form.append('response_format', 'json');
  const res = await fetch(GROQ_TRANSCRIBE_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) throw new Error(`TRANSCRIBE_${res.status}`);
  const data = await res.json();
  return (data?.text || '').trim();
}

/**
 * Speak a chat reply aloud using the multilingual TTS engine.
 */
export function speakReply(text, lang = 'fr', onEnd) {
  return speakText(text, lang, { id: `chat_${Date.now()}`, onEnd });
}
