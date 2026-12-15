/**
 * CirtaAI Neuro-Symbolic Agent
 * ---------------------------------------------------------------
 * Step 1  PLAN        LLM planner (Groq JSON mode) -> structured constraints
 *                     (regex planner is used only if Groq is unavailable / fails)
 * Step 2  TOOL        kg.filter  : day / budget / family / category over constantine_kg.json
 * Step 3  TOOL        graph.traverse : BFS over nearby_ids (depth <= 2) from the best anchor
 *                     + route.order : nearest-neighbour ordering with Haversine legs
 * Step 4  RESOLVE     closures & conflicts -> alternatives computed from the KG
 * Step 5  SYNTHESIZE  grounded Groq answer (only verified stops) + grounding check
 *                     (template only if Groq is unavailable / fails, with the reason)
 * Every step is timed and recorded in `trace` (rendered by RcrInspector).
 */
import constantineKG from '../data/constantine_kg.json';
import { groqChat, groqUnavailableReason, parseJsonLoose } from './groqClient.js';
import {
  extractConstraints,
  haversineKm,
  estimateTransit,
  getNodeById,
  historyToGroqMessages,
  buildOfflineConciergeText,
} from './rcrEngine.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const DAY_CODES = ['Sam', 'Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven'];
const JS_DAY_TO_CODE = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const CATEGORIES = ['monument', 'food', 'artisan_culture', 'hotel'];
const LANGS = ['darija', 'fr', 'ar', 'en'];

export const todayCode = () => JS_DAY_TO_CODE[new Date().getDay()];
export const tomorrowCode = () => JS_DAY_TO_CODE[(new Date().getDay() + 1) % 7];

/** lowercase, strip accents and apostrophes ("M'Cid" -> "mcid", "Musée" -> "musee"). */
export function normalizeText(s = '') {
  return String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`]/g, '');
}

/* ------------------------------------------------------------------ */
/* Regex planner helpers (fallback only)                               */
/* ------------------------------------------------------------------ */
const DAY_PATTERNS = [
  ['Sam', /\b(samedi|saturday|sebt|essebt)\b|السبت/],
  ['Dim', /\b(dimanche|sunday|l7ad|lhad|elhad)\b|الأحد|الاحد/],
  ['Lun', /\b(lundi|monday|letnin|lethnine|litnin)\b|الاثنين|الإثنين/],
  ['Mar', /\b(mardi|tuesday|tlata|ethlatha)\b|الثلاثاء/],
  ['Mer', /\b(mercredi|wednesday|larb3a|larbaa)\b|الأربعاء|الاربعاء/],
  ['Jeu', /\b(jeudi|thursday|lakhmis|lekhmis)\b|الخميس/],
  ['Ven', /\b(vendredi|friday|jem3a|jemaa|joumou3a|djemaa)\b|الجمعة/],
];

function regexDay(text) {
  const raw = String(text).toLowerCase();
  const n = normalizeText(text);
  const test = (re) => re.test(n) || re.test(raw);
  if (test(/\b(demain|tomorrow|ghodwa|ghedwa)\b|غدا|غدوة/)) return tomorrowCode();
  if (test(/\b(aujourdhui|aujourd hui|today|lyoum|elyoum|lyouma)\b|اليوم/)) return todayCode();
  for (const [code, re] of DAY_PATTERNS) if (test(re)) return code;
  return null;
}

function regexBudget(text) {
  const n = normalizeText(text);
  const m = n.match(/(\d[\d\s.]{2,7})\s*(da|dzd|dinars?|دج)/);
  if (m) {
    const v = parseInt(m[1].replace(/[\s.]/g, ''), 10);
    if (v >= 100 && v <= 200000) return v;
  }
  if (/budget sghir|pas cher|petit budget|cheap|low budget|rkhis|ميزانية صغيرة/.test(n)) return 1200;
  return null;
}

function regexMaxStops(text) {
  const n = normalizeText(text);
  if (/(journee|nhar kamel|full day|1 jour|un jour|يوم كامل)/.test(n)) return 5;
  const h = n.match(/(\d)\s*(h|heures?|hours?|sway3|sa3at|ساعات)/);
  if (h) return Math.max(2, Math.min(5, parseInt(h[1], 10) + 1));
  return 4;
}

const GENERIC_TOKENS = new Set(
  'pont place palais musee national hotel mosquee passerelle monument dar souk cafe rue de des du la le les et aux el sidi constantine restaurant patisserie theatre regional gorges site gare table centre ville grand grande arts and the of'.split(
    ' '
  )
);

/** Distinctive tokens per node, derived from the KG itself (no hand-written keyword list). */
const NODE_TOKENS = constantineKG.map((n) => ({
  id: n.id,
  tokens: [
    ...new Set(
      normalizeText(`${n.name} ${n.id.replace(/_/g, ' ')}`)
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4 && !GENERIC_TOKENS.has(t))
    ),
  ],
}));

export function detectMentionedNodeIds(text = '') {
  const words = new Set(normalizeText(text).split(/[^a-z0-9]+/).filter(Boolean));
  return NODE_TOKENS.filter((nt) => nt.tokens.some((t) => words.has(t))).map((nt) => nt.id);
}

function regexPlan(query, ui) {
  const base = extractConstraints(query, ui);
  return {
    language: base.lang,
    categories: base.requestedCategories,
    budget_da: regexBudget(query),
    day: regexDay(query),
    family: base.familyOnly || null,
    max_stops: regexMaxStops(query),
    mentioned_place_ids: detectMentionedNodeIds(query),
    keywords: [],
  };
}

/* ------------------------------------------------------------------ */
/* Step 1: LLM planner                                                 */
/* ------------------------------------------------------------------ */
function sanitizePlan(p = {}) {
  const num = Number(p.budget_da);
  return {
    language: LANGS.includes(p.language) ? p.language : null,
    categories: Array.isArray(p.categories) ? [...new Set(p.categories.filter((c) => CATEGORIES.includes(c)))] : [],
    budget_da: Number.isFinite(num) && num >= 100 && num <= 200000 ? Math.round(num) : null,
    day: DAY_CODES.includes(p.day) ? p.day : null,
    family: typeof p.family === 'boolean' ? p.family : null,
    max_stops: Number.isFinite(Number(p.max_stops)) ? Math.max(2, Math.min(5, Math.round(Number(p.max_stops)))) : null,
    mentioned_place_ids: Array.isArray(p.mentioned_place_ids)
      ? p.mentioned_place_ids.filter((id) => constantineKG.some((n) => n.id === id))
      : [],
    keywords: Array.isArray(p.keywords) ? p.keywords.filter((k) => typeof k === 'string').slice(0, 8) : [],
  };
}

async function llmPlan(query, history) {
  const catalog = constantineKG.map((n) => `${n.id} | ${n.name} | ${n.category}`).join('\n');
  const system = `Tu es le module PLANIFICATEUR d'un agent touristique neuro-symbolique pour Constantine (Algérie).
Tu n'écris PAS la réponse finale : tu convertis la demande de l'utilisateur (Darija, français, arabe ou anglais) en contraintes JSON.
Aujourd'hui = ${todayCode()}, demain = ${tomorrowCode()}. Codes jours valides : ${DAY_CODES.join(', ')}.
Catégories valides : monument, food, artisan_culture, hotel.
Réponds UNIQUEMENT avec un objet JSON de la forme :
{"language":"darija|fr|ar|en","categories":["..."],"budget_da":null,"day":null,"family":null,"max_stops":4,"mentioned_place_ids":[],"keywords":[]}
Règles :
- budget_da : nombre seulement si l'utilisateur donne un montant ; "budget sghir"/"pas cher" = 1200 ; sinon null.
- day : résous lyoum/aujourd'hui/اليوم, ghodwa/demain/غدا, et les noms de jours dans toutes les langues ; sinon null.
- family : true si famille/enfants/3ayla/drari ; null si non mentionné.
- max_stops : 2 à 5 selon la durée demandée (2h ≈ 3, journée ≈ 5).
- mentioned_place_ids : uniquement des id EXACTS du catalogue explicitement cités ou clairement visés.
- categories : ce que l'utilisateur veut faire (manger -> food, hôtel -> hotel, ponts/musées/histoire -> monument, artisanat/souk/musique -> artisan_culture).
Catalogue :
${catalog}`;
  const r = await groqChat({
    kind: 'text',
    messages: [{ role: 'system', content: system }, ...historyToGroqMessages(history, 4), { role: 'user', content: query }],
    temperature: 0,
    max_tokens: 300,
    json: true,
  });
  if (!r.ok) return { ok: false, error: r.error, ms: r.ms, model: r.model };
  const parsed = parseJsonLoose(r.content);
  if (!parsed) return { ok: false, error: 'INVALID_JSON', ms: r.ms, model: r.model };
  return { ok: true, plan: sanitizePlan(parsed), ms: r.ms, model: r.model };
}

function mergeConstraints(query, plan, fallback, ui) {
  const categories = plan.categories.length ? plan.categories : fallback.categories;
  const budgetDa = plan.budget_da ?? fallback.budget_da ?? (typeof ui.budgetDa === 'number' ? ui.budgetDa : 3000);
  const dayCode = plan.day || fallback.day || ui.dayCode || todayCode();
  const familyOnly = Boolean(ui.familyOnly) || (plan.family ?? fallback.family ?? false);
  return {
    lang: plan.language || fallback.language || 'fr',
    budgetDa,
    budgetSource: plan.budget_da != null || fallback.budget_da != null ? 'requête' : 'curseur UI',
    dayCode,
    daySource: plan.day || fallback.day ? 'requête' : 'sélecteur UI',
    familyOnly,
    requestedCategories: categories,
    wantsFood: categories.includes('food'),
    wantsHotel: categories.includes('hotel'),
    wantsArtisan: categories.includes('artisan_culture'),
    wantsMonument: categories.includes('monument'),
    mentionedIds: [...new Set([...plan.mentioned_place_ids, ...fallback.mentioned_place_ids])],
    keywords: plan.keywords,
    maxStops: plan.max_stops || fallback.max_stops || 4,
    rawQuery: query,
  };
}

/* ------------------------------------------------------------------ */
/* Step 2: kg.filter                                                   */
/* ------------------------------------------------------------------ */
export function toolFilterKG(c) {
  const eligible = [];
  const excluded = [];
  for (const n of constantineKG) {
    let reason = null;
    if (!n.open_days.includes(c.dayCode)) reason = `fermé le ${c.dayCode}`;
    else if (c.familyOnly && !n.family_ok) reason = 'non adapté aux familles';
    else if (n.category === 'hotel' && !c.wantsHotel) reason = 'hôtel non demandé';
    else if (n.category !== 'hotel' && n.price_da > c.budgetDa) reason = `${n.price_da} DA > budget ${c.budgetDa} DA`;
    else if (n.category === 'hotel' && c.budgetDa >= 5500 && n.price_da > c.budgetDa)
      reason = `nuitée ${n.price_da} DA > budget ${c.budgetDa} DA`;
    if (reason) excluded.push({ id: n.id, name: n.name, category: n.category, reason });
    else eligible.push(n);
  }
  return { eligible, excluded };
}

/* ------------------------------------------------------------------ */
/* Step 3: scoring, graph.traverse, route.order                        */
/* ------------------------------------------------------------------ */
function scoreNode(node, c, startNode) {
  const dist = haversineKm(startNode.lat, startNode.lng, node.lat, node.lng);
  let score = -dist * 1.4;
  if (c.requestedCategories.includes(node.category)) score += 12;
  if (!c.requestedCategories.length && node.category === 'monument') score += 4;
  if (c.mentionedIds.includes(node.id)) score += 30;
  const hay = normalizeText(`${node.name} ${node.story_fr}`);
  for (const kw of c.keywords) {
    const k = normalizeText(kw).trim();
    if (k.length >= 4 && hay.includes(k)) score += 6;
  }
  return score;
}

function toolTraverseGraph(c, eligible, startNode) {
  const eligibleIds = new Set(eligible.map((n) => n.id));
  const scoreOf = new Map(eligible.map((n) => [n.id, scoreNode(n, c, startNode)]));
  const ranked = [...eligible].sort((a, b) => scoreOf.get(b.id) - scoreOf.get(a.id));
  if (!ranked.length) return { anchor: null, selected: [], hops: [], visitedCount: 0, scoreOf };

  const mentionedEligible = ranked.find((n) => c.mentionedIds.includes(n.id));
  const anchor = mentionedEligible || ranked[0];

  // BFS over real nearby_ids edges (may pass through ineligible nodes, never selects them)
  const parent = new Map([[anchor.id, null]]);
  const depthOf = new Map([[anchor.id, 0]]);
  const queue = [anchor.id];
  const candidates = [];
  while (queue.length) {
    const cur = queue.shift();
    const d = depthOf.get(cur);
    if (d >= 2) continue;
    for (const nb of getNodeById(cur).nearby_ids || []) {
      if (parent.has(nb)) continue;
      parent.set(nb, cur);
      depthOf.set(nb, d + 1);
      queue.push(nb);
      if (eligibleIds.has(nb)) candidates.push(nb);
    }
  }

  const selected = [anchor];
  let spend = anchor.category === 'hotel' ? 0 : anchor.price_da;
  const fits = (n) =>
    !selected.some((s) => s.id === n.id) &&
    !(n.category === 'hotel' && selected.some((s) => s.category === 'hotel')) &&
    (n.category === 'hotel' || spend + n.price_da <= c.budgetDa);
  const take = (n) => {
    selected.push(n);
    if (n.category !== 'hotel') spend += n.price_da;
  };
  const candNodes = candidates
    .map((id) => getNodeById(id))
    .sort((a, b) => scoreOf.get(b.id) + (depthOf.get(b.id) === 1 ? 2 : 0) - (scoreOf.get(a.id) + (depthOf.get(a.id) === 1 ? 2 : 0)));

  // Pass 1: cover each requested category from the graph neighbourhood
  for (const cat of c.requestedCategories) {
    if (selected.length >= c.maxStops || selected.some((s) => s.category === cat)) continue;
    const pick = candNodes.find((n) => n.category === cat && fits(n));
    if (pick) take(pick);
  }
  // Pass 2: fill by score from the neighbourhood
  for (const n of candNodes) {
    if (selected.length >= c.maxStops) break;
    if (fits(n)) take(n);
  }

  const hops = [];
  const pushPath = (id) => {
    const chain = [];
    let cur = id;
    while (parent.get(cur)) {
      chain.unshift({ from: getNodeById(parent.get(cur)).name, to: getNodeById(cur).name, edge: true, depth: depthOf.get(cur) });
      cur = parent.get(cur);
    }
    for (const h of chain) if (!hops.some((x) => x.from === h.from && x.to === h.to)) hops.push(h);
  };
  selected.slice(1).forEach((n) => pushPath(n.id));

  // Requested category unreachable through nearby_ids -> explicit off-graph jump (flagged, not disguised)
  for (const cat of c.requestedCategories) {
    if (selected.length >= c.maxStops + 1 || selected.some((s) => s.category === cat)) continue;
    const pick = ranked.find((n) => n.category === cat && fits(n));
    if (pick) {
      hops.push({ from: selected[selected.length - 1].name, to: pick.name, edge: false, depth: null });
      take(pick);
    }
  }
  // Very sparse neighbourhood -> top up with nearest high-score eligible nodes (flagged)
  for (const n of ranked) {
    if (selected.length >= Math.min(2, c.maxStops)) break;
    if (fits(n)) {
      hops.push({ from: selected[selected.length - 1].name, to: n.name, edge: false, depth: null });
      take(n);
    }
  }

  return { anchor, selected, hops, visitedCount: parent.size, scoreOf, candidatesCount: candidates.length };
}

function toolOrderRoute(startNode, selected) {
  const remaining = [...selected];
  const ordered = [];
  let cur = startNode;
  while (remaining.length) {
    remaining.sort((a, b) => haversineKm(cur.lat, cur.lng, a.lat, a.lng) - haversineKm(cur.lat, cur.lng, b.lat, b.lng));
    const next = remaining.shift();
    const leg = estimateTransit(haversineKm(cur.lat, cur.lng, next.lat, next.lng));
    ordered.push({
      ...next,
      legFromPrev: { fromName: cur.name, ...leg },
      transitFromStart: estimateTransit(haversineKm(startNode.lat, startNode.lng, next.lat, next.lng)),
    });
    cur = next;
  }
  const totalKm = ordered.reduce((s, n) => s + n.legFromPrev.distanceKm, 0);
  const totalWalkMin = ordered.reduce((s, n) => s + n.legFromPrev.walkMin, 0);
  return { stops: ordered, totalKm: Number(totalKm.toFixed(2)), totalWalkMin };
}

/* ------------------------------------------------------------------ */
/* Step 4: closures & conflicts                                        */
/* ------------------------------------------------------------------ */
function toolResolveConflicts(c, excluded, eligible, selected, startNode) {
  const minSelectedScore = selected.length ? Math.min(...selected.map((n) => scoreNode(n, c, startNode))) : Infinity;
  const relevantClosed = excluded
    .filter((x) => x.reason.startsWith('fermé'))
    .map((x) => getNodeById(x.id))
    .filter((n) => c.mentionedIds.includes(n.id) || scoreNode(n, c, startNode) >= minSelectedScore)
    .sort((a, b) => scoreNode(b, c, startNode) - scoreNode(a, c, startNode))
    .slice(0, 3);

  let closureAlert = null;
  if (relevantClosed.length) {
    const alternatives = [];
    for (const closed of relevantClosed) {
      eligible
        .filter((n) => n.category === closed.category && n.id !== closed.id)
        .sort((a, b) => haversineKm(closed.lat, closed.lng, a.lat, a.lng) - haversineKm(closed.lat, closed.lng, b.lat, b.lng))
        .slice(0, 2)
        .forEach((n) => !alternatives.includes(n.name) && alternatives.push(n.name));
    }
    closureAlert = {
      day: c.dayCode,
      closedNames: relevantClosed.map((n) => n.name),
      reason: relevantClosed.map((n) => `${n.name} est fermé le ${c.dayCode} (ouvert : ${n.open_days.join(', ')})`).join(' · '),
      alternatives,
    };
  }

  const conflicts = excluded
    .filter((x) => c.mentionedIds.includes(x.id) && !x.reason.startsWith('fermé'))
    .map((x) => `${x.name} : ${x.reason}`);

  return { closureAlert, conflicts };
}

/* ------------------------------------------------------------------ */
/* Agent entry point                                                   */
/* ------------------------------------------------------------------ */
export async function runAgent(query, ui = {}) {
  const tStart = now();
  const trace = [];
  const startNode = getNodeById(ui.startNodeId || 'place_breche');
  const history = ui.history || [];

  // STEP 1 — PLAN
  let t = now();
  const fallbackPlan = regexPlan(query, ui);
  const unavailable = groqUnavailableReason();
  let plannerSource = 'regex';
  let plannerModel = null;
  let plannerError = unavailable;
  let plan = fallbackPlan;
  if (!unavailable) {
    const llm = await llmPlan(query, history);
    if (llm.ok) {
      plan = llm.plan;
      plannerSource = 'groq';
      plannerModel = llm.model;
      plannerError = null;
    } else {
      plannerError = llm.error;
    }
  }
  const c = mergeConstraints(query, plan, fallbackPlan, ui);
  trace.push({
    n: 1,
    name: 'Planification (intention & contraintes)',
    tool: plannerSource === 'groq' ? `Groq ${plannerModel} · JSON mode` : 'Planner regex (fallback)',
    status: plannerSource === 'groq' ? 'ok' : 'fallback',
    ms: Math.round(now() - t),
    summary: `langue=${c.lang} · jour=${c.dayCode} (${c.daySource}) · budget=${c.budgetDa} DA (${c.budgetSource}) · famille=${c.familyOnly} · catégories=[${c.requestedCategories.join(', ') || 'aucune'}] · max_stops=${c.maxStops}`,
    details: [
      c.mentionedIds.length ? `Lieux cités : ${c.mentionedIds.join(', ')}` : 'Aucun lieu explicitement cité',
      c.keywords.length ? `Mots-clés : ${c.keywords.join(', ')}` : null,
      plannerError ? `Groq planner indisponible : ${plannerError}` : null,
    ].filter(Boolean),
  });

  // STEP 2 — KG FILTER
  t = now();
  const { eligible, excluded } = toolFilterKG(c);
  trace.push({
    n: 2,
    name: 'Exécution outil : filtre Knowledge Graph',
    tool: 'kg.filter(constantine_kg.json)',
    status: eligible.length ? 'ok' : 'warn',
    ms: Math.round(now() - t),
    summary: `${constantineKG.length} nœuds → ${eligible.length} éligibles, ${excluded.length} exclus`,
    details: excluded.filter((x) => x.reason !== 'hôtel non demandé').map((x) => `✗ ${x.name} — ${x.reason}`),
  });

  // STEP 3 — GRAPH TRAVERSAL + ROUTING
  t = now();
  const g = toolTraverseGraph(c, eligible, startNode);
  const route = toolOrderRoute(startNode, g.selected);
  trace.push({
    n: 3,
    name: 'Parcours multi-sauts nearby_ids & routage Haversine',
    tool: 'graph.bfs(depth≤2) + route.nearestNeighbour',
    status: route.stops.length ? 'ok' : 'warn',
    ms: Math.round(now() - t),
    summary: g.anchor
      ? `Ancre : ${g.anchor.name} · ${g.visitedCount} nœuds visités · ${g.candidatesCount} voisins éligibles · ${route.stops.length} étapes · ${route.totalKm} km`
      : 'Aucun nœud éligible — parcours impossible',
    details: route.stops.map(
      (s, i) => `${i + 1}. ${s.legFromPrev.fromName} → ${s.name} : ${s.legFromPrev.distanceKm} km (${s.legFromPrev.walkMin} min à pied, ${s.legFromPrev.mode})`
    ),
  });

  // STEP 4 — CONFLICT RESOLUTION
  t = now();
  const { closureAlert, conflicts } = toolResolveConflicts(c, excluded, eligible, g.selected, startNode);
  const totalCostDa = route.stops.filter((s) => s.category !== 'hotel').reduce((sum, s) => sum + s.price_da, 0);
  trace.push({
    n: 4,
    name: 'Résolution fermetures & conflits',
    tool: 'conflict.resolve',
    status: closureAlert || conflicts.length ? 'warn' : 'ok',
    ms: Math.round(now() - t),
    summary: closureAlert
      ? `${closureAlert.closedNames.length} lieu(x) pertinent(s) fermé(s) → alternatives : ${closureAlert.alternatives.join(', ') || 'aucune'}`
      : 'Aucune fermeture pertinente',
    details: [...conflicts.map((x) => `Conflit : ${x}`), `Coût activités/repas ${totalCostDa} DA ≤ ${c.budgetDa} DA ✓`],
  });

  // STEP 5 — GROUNDED SYNTHESIS
  t = now();
  const graphResult = { startNode, stops: route.stops, totalCostDa, closureAlert };
  let answerText = '';
  let synthSource = 'offline';
  let synthModel = null;
  let synthError = unavailable;
  let grounding = null;
  if (!unavailable) {
    const context = route.stops.map((s) => ({
      name: s.name,
      category: s.category,
      price_da: s.price_da,
      from: s.legFromPrev.fromName,
      distance_km: s.legFromPrev.distanceKm,
      walk_min: s.legFromPrev.walkMin,
      visual_cue: s.visual_cue,
      source: s.source_name,
    }));
    const system = `Tu es CirtaAI, guide touristique de Constantine. Tu rédiges la réponse FINALE à partir d'un plan déjà vérifié par des outils symboliques.
RÈGLES STRICTES :
1. Langue : ${c.lang === 'darija' ? 'Darija constantinoise en lettres latines' : c.lang === 'ar' ? 'arabe' : c.lang === 'en' ? 'anglais' : 'français'}.
2. Cite UNIQUEMENT les étapes de ITINERAIRE, dans cet ordre. N'invente aucun lieu, prix ou horaire.
3. Si FERMETURES n'est pas vide, explique en une phrase pourquoi le lieu est remplacé. Si CONFLITS n'est pas vide, mentionne-les.
4. 3 à 6 phrases, concret et chaleureux.
DEPART: ${startNode.name} | JOUR: ${c.dayCode} | BUDGET_MAX: ${c.budgetDa} DA | COUT: ${totalCostDa} DA | DISTANCE: ${route.totalKm} km
FERMETURES: ${closureAlert ? JSON.stringify(closureAlert) : 'aucune'}
CONFLITS: ${conflicts.length ? conflicts.join(' ; ') : 'aucun'}
ITINERAIRE: ${JSON.stringify(context)}`;
    const r = await groqChat({
      kind: 'text',
      messages: [{ role: 'system', content: system }, ...historyToGroqMessages(history), { role: 'user', content: query }],
      temperature: 0.35,
      max_tokens: 420,
    });
    if (r.ok) {
      answerText = r.content;
      synthSource = 'groq';
      synthModel = r.model;
      synthError = null;
      const lower = normalizeText(answerText);
      const cited = route.stops.filter((s) => lower.includes(normalizeText(s.name).split(' ').slice(0, 3).join(' '))).length;
      grounding = { cited, total: route.stops.length };
    } else {
      synthError = r.error;
    }
  }
  if (!answerText) answerText = buildOfflineConciergeText(c, graphResult);
  trace.push({
    n: 5,
    name: 'Synthèse ancrée (grounded)',
    tool: synthSource === 'groq' ? `Groq ${synthModel}` : 'Template déterministe (fallback)',
    status: synthSource === 'groq' ? 'ok' : 'fallback',
    ms: Math.round(now() - t),
    summary:
      synthSource === 'groq'
        ? `Réponse LLM générée · ancrage : ${grounding.cited}/${grounding.total} étapes citées`
        : `Fallback hors-ligne : ${synthError}`,
    details: [],
  });

  const totalMs = Math.round(now() - tStart);
  const engineMode =
    synthSource === 'groq'
      ? `Groq Live · ${synthModel}${plannerSource === 'groq' ? '' : ' (planner regex)'}`
      : `Offline Fallback (${synthError})`;

  return {
    constraints: c,
    startNode,
    stops: route.stops,
    totalCostDa,
    totalKm: route.totalKm,
    totalWalkMin: route.totalWalkMin,
    closureAlert,
    conflicts,
    graphHops: g.hops,
    excluded,
    eligibleCount: eligible.length,
    uniqueSources: [...new Set(route.stops.map((s) => s.source_name))],
    rulesEvaluated: trace.map((s) => `Étape ${s.n} · ${s.name} : ${s.summary}`),
    answerText,
    engineMode,
    engine: { planner: plannerSource, plannerError, synthesis: synthSource, synthesisError: synthError, grounding },
    trace,
    totalMs,
  };
}
