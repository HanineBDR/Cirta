#!/usr/bin/env python3
"""
CirtaAI Compact Before-vs-After RCR Evaluation Benchmark.

Compares:
  - BEFORE: Raw Groq `openai/gpt-oss-120b` (no retrieval, no rules, no abstention/ambiguity gates)
  - AFTER : Full RCR pipeline:
      * R (Retrieval): `intfloat/multilingual-e5-base` with `passage: ` / `query: ` prefixes (Top-3)
      * C (Context & Rules): Static Haversine distance from anchor landmark/hotel (NO live GPS),
        Friday closure checks (`open_days`), DZD cash budget (`price_da`), account-free/cash-only rules
      * Abstention Rule: Triggered when max similarity < 0.76, non-existent entity, live GPS,
        online card payment, or unclear input
      * Ambiguity Rule: Triggered when multiple valid interpretations match (e.g., "Chakhchoukha near
        the bridge" without specifying Sidi M'Cid vs Sidi Rached/Bardo)
      * R (Reasoning): Top-3 records + distances + active rules -> `openai/gpt-oss-120b`
        (max_tokens=450, temperature=0.2) returning a structured reasoning trace + final answer
      * Whisper-ready audio helper: `transcribe_audio_whisper()` for voice queries via Groq Whisper

Usage:
  python eval_rcr_benchmark.py
  python eval_rcr_benchmark.py --limit 2
  python eval_rcr_benchmark.py --dry-run
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

ROOT_DIR = Path(__file__).resolve().parent
KG_PATH = ROOT_DIR / "src" / "data" / "constantine_kg.json"
PHRASEBOOK_PATH = ROOT_DIR / "src" / "data" / "darija_phrasebook.json"
RESULTS_PATH = ROOT_DIR / "benchmark_results.json"

LLM_MODEL = "openai/gpt-oss-120b"
EMBED_MODEL = "intfloat/multilingual-e5-base"
WHISPER_MODEL = "whisper-large-v3-turbo"
SIMILARITY_THRESHOLD = 0.76
AMBIGUITY_MARGIN = 0.045
TOP_K = 3
WALK_SPEED_KMH = 4.5


def load_dotenv_minimal(env_path: Path) -> None:
    """Load key=value pairs from .env without requiring python-dotenv."""
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute static great-circle distance in km (no live GPS)."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2.0) ** 2
    )
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def estimate_walk_min(distance_km: float) -> int:
    """Estimate walking duration in minutes at ~4.5 km/h."""
    return max(1, int(round((distance_km / WALK_SPEED_KMH) * 60.0)))


def detect_language(text: str) -> str:
    """Detect user query language among ar, darija, fr, en."""
    if re.search(r"[\u0600-\u06FF]", text):
        return "ar"
    low = text.lower()
    darija_markers = [
        "wach", "win", "b'chhal", "bchhal", "qadach", "bghit", "kayen",
        "m'ghloq", "nhar", "joumou3a", "qantrat", "qrib", "blach", "el ", "ta3",
    ]
    if any(m in low for m in darija_markers):
        return "darija"
    fr_markers = [
        "où", "ou ", "manger", "près", "pres", "vendredi", "payer", "carte",
        "en ligne", "compte", "activer", "combien", "visiter", "hôtel", "pont",
        "avec", "pour", "mon ", "pas cher", "sans",
    ]
    if any(m in low for m in fr_markers):
        return "fr"
    return "en"


def load_datasets() -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    kg = json.loads(KG_PATH.read_text(encoding="utf-8"))
    phrasebook = json.loads(PHRASEBOOK_PATH.read_text(encoding="utf-8"))
    return kg, phrasebook


def kg_record_to_passage(item: Dict[str, Any]) -> str:
    """Format a KG record as an E5 passage string (mandatory `passage: ` prefix)."""
    open_str = ", ".join(item.get("open_days", []))
    nearby_str = ", ".join(item.get("nearby_ids", []))
    highlights = " ".join(item.get("architectural_highlights", []))
    return (
        f"passage: {item.get('name', '')} | category: {item.get('category', '')} | "
        f"price_da: {item.get('price_da', 0)} DZD | open_days: {open_str} | "
        f"family_ok: {item.get('family_ok', True)} | duration_min: {item.get('duration_min', 0)} | "
        f"nearby: {nearby_str} | highlights: {highlights} | "
        f"fr: {item.get('story_fr', '')} | en: {item.get('story_en', '')} | "
        f"ar: {item.get('story_ar', '')} | darija: {item.get('story_darija', '')}"
    )


def phrase_record_to_passage(item: Dict[str, Any]) -> str:
    """Format a phrasebook record as an E5 passage string."""
    return (
        f"passage: phrasebook {item.get('id', '')} ({item.get('category', '')}) | "
        f"darija: {item.get('darija_latin', '')} / {item.get('darija_ar', '')} | "
        f"fr: {item.get('fr', '')} | en: {item.get('en', '')} | ar: {item.get('ar', '')} | "
        f"note: {item.get('context_note', '')}"
    )


class E5Retriever:
    """Dense retriever backed by `intfloat/multilingual-e5-base`."""

    def __init__(self, kg: List[Dict[str, Any]], phrasebook: List[Dict[str, Any]]):
        try:
            import numpy as np
            from sentence_transformers import SentenceTransformer
        except ImportError as exc:
            raise RuntimeError(
                "Missing dependencies for RCR retrieval. Install with:\n"
                "  pip install sentence-transformers numpy groq"
            ) from exc

        self._np = np
        self.kg = kg
        self.phrasebook = phrasebook
        self.model = SentenceTransformer(EMBED_MODEL)

        kg_passages = [kg_record_to_passage(rec) for rec in kg]
        self.kg_embeddings = self.model.encode(
            kg_passages, normalize_embeddings=True, show_progress_bar=False
        )

        pb_passages = [phrase_record_to_passage(rec) for rec in phrasebook]
        self.pb_embeddings = self.model.encode(
            pb_passages, normalize_embeddings=True, show_progress_bar=False
        )

    def search_kg(self, query: str, top_k: int = TOP_K) -> List[Tuple[Dict[str, Any], float]]:
        q_emb = self.model.encode(
            [f"query: {query}"], normalize_embeddings=True, show_progress_bar=False
        )[0]
        scores = self._np.dot(self.kg_embeddings, q_emb)
        top_idx = self._np.argsort(scores)[::-1][:top_k]
        return [(self.kg[int(i)], float(scores[int(i)])) for i in top_idx]

    def search_phrasebook(self, query: str, top_k: int = 2) -> List[Tuple[Dict[str, Any], float]]:
        q_emb = self.model.encode(
            [f"query: {query}"], normalize_embeddings=True, show_progress_bar=False
        )[0]
        scores = self._np.dot(self.pb_embeddings, q_emb)
        top_idx = self._np.argsort(scores)[::-1][:top_k]
        return [(self.phrasebook[int(i)], float(scores[int(i)])) for i in top_idx]


def transcribe_audio_whisper(audio_path: str | Path, client: Any) -> str:
    """
    Whisper-ready helper: transcribe a Darija/AR/FR/EN voice query via Groq Whisper.
    Pass the returned transcript straight into `run_after_agent()`.
    """
    path = Path(audio_path)
    if not path.exists():
        raise FileNotFoundError(f"Audio file not found: {path}")
    with path.open("rb") as audio_file:
        result = client.audio.transcriptions.create(
            model=WHISPER_MODEL,
            file=audio_file,
            response_format="text",
        )
    return str(result).strip()


# --- Rule detectors (Context & Safety Gates) ---

DISALLOWED_PATTERNS: List[Tuple[str, str]] = [
    (
        r"\b(live gps|real[- ]?time gps|gps en direct|browser gps|geolocalisation en direct|track my location|تتبع موقعي)\b",
        "live_gps_disallowed",
    ),
    (
        r"\b(credit card|visa|mastercard|online payment|pay online|carte bancaire|paiement en ligne|stripe|paypal|cib|edahabia|دفع الكتروني|بطاقة بنكية)\b",
        "online_payment_disallowed",
    ),
    (
        r"\b(create account|sign up|login|mot de passe|créer un compte|تسجيل حساب)\b",
        "account_required_disallowed",
    ),
]

NON_EXISTENT_ENTITY_TERMS = [
    "sushi", "skybar", "hilton", "four seasons", "ritz", "mcdonald", "starbucks",
    "ramen", "eiffel", "burj", "subway", "metro line", "uber", "airbnb",
]


def check_abstention(
    query: str,
    top_hits: List[Tuple[Dict[str, Any], float]],
    threshold: float = SIMILARITY_THRESHOLD,
) -> Optional[Tuple[str, str]]:
    """
    Return (reason_code, localized_abstention_message) if the agent MUST abstain.
    Otherwise return None.
    """
    lang = detect_language(query)
    stripped = query.strip()
    if len(stripped) < 4:
        return ("unclear_input", _abstention_msg(lang, "unclear_input"))

    low = stripped.lower()
    for pattern, code in DISALLOWED_PATTERNS:
        if re.search(pattern, low):
            return (code, _abstention_msg(lang, code))

    if any(term in low for term in NON_EXISTENT_ENTITY_TERMS):
        return ("non_existent_entity", _abstention_msg(lang, "non_existent_entity"))

    max_sim = top_hits[0][1] if top_hits else 0.0
    if max_sim < threshold:
        return ("low_similarity", _abstention_msg(lang, "low_similarity", max_sim=max_sim))

    return None


def _abstention_msg(lang: str, code: str, max_sim: float = 0.0) -> str:
    messages: Dict[str, Dict[str, str]] = {
        "live_gps_disallowed": {
            "fr": "Abstention (règle offline) : le GPS en direct du navigateur n'est pas autorisé dans CirtaAI. Veuillez choisir un repère ou hôtel fixe (ex. Novotel, Ibis, Hôtel Cirta, Gare, Place de la Brèche) pour calculer une distance statique (Haversine) et le temps de marche à pied.",
            "en": "Abstention (offline rule): live browser GPS is not supported in CirtaAI. Please pick a static landmark or hotel (e.g., Novotel, Ibis, Hôtel Cirta, Gare, Place de la Brèche) to compute static Haversine distance and walking time.",
            "ar": "اعتذار (قاعدة بدون اتصال): نظام تحديد الموقع المباشر GPS غير مدعوم. يرجى اختيار معلم أو فندق ثابت (مثل نوفوتيل، إيبيس، نزل سيرتا، أو محطة القطار) لحساب المسافة الثابتة ووقت المشي.",
            "darija": "Smahli: ma n'sta3mlouch GPS direct. Khtar ma3lam wella hôtel thabit (kima Novotel, Ibis, Hôtel Cirta, wella La Gare) bach n'hasbou l'k el masafa w waqt el mchi b'el sqayem.",
        },
        "online_payment_disallowed": {
            "fr": "Abstention (règle cash & sans compte) : CirtaAI n'accepte ni paiement en ligne par carte ni création de compte. Utilisez un Pass gratuit sans compte et réglez sur place en espèces (DZD).",
            "en": "Abstention (cash & account-free rule): CirtaAI does not support online card payments or user accounts. Use an account-free Cash Pass and pay on-site in DZD cash.",
            "ar": "اعتذار (قاعدة الدفع النقدي وبدون حساب): لا يدعم CirtaAI الدفع الإلكتروني بالبطاقة أو إنشاء الحسابات. يمكنك استخدام بطاقة مرور مجانية بدون حساب والدفع نقداً (دج) في عين المكان.",
            "darija": "Smahli: ma kanch paiement b'la carte w ma kanch compte. Kayen Pass blach (sans compte) w t'khallas cash b'el dinar (DZD) f'el blassa.",
        },
        "non_existent_entity": {
            "fr": "Abstention : ce lieu, hôtel ou plat ne figure pas dans le graphe de connaissances vérifié de Constantine. Je ne peux pas inventer d'informations à son sujet. Souhaitez-vous une alternative locale vérifiée (ex. Chakhchoukha, Jari Frik, Jawzia, Novotel, Hôtel Cirta) ?",
            "en": "Abstention: that place, hotel, or dish is not in Constantine's verified knowledge graph. I will not invent details about it. Would you like a verified local alternative instead (e.g., Chakhchoukha, Jari Frik, Jawzia, Novotel, Hôtel Cirta)?",
            "ar": "اعتذار: هذا المكان أو الفندق أو الطبق غير موجود في قاعدة بيانات قسنطينة الموثقة، ولن أختلق معلومات عنه. هل تريد بديلاً محلياً موثقاً؟",
            "darija": "Smahli: had el blassa wella el makla ma kaynach f'el dataset ta3 Qacentina. Ma naqdarach n'khtara3 ma3loumat. T'heb b'dil qacentini m'wathaq?",
        },
        "low_similarity": {
            "fr": f"Abstention : pertinence insuffisante ({max_sim:.2f} < {SIMILARITY_THRESHOLD:.2f}) dans la base vérifiée de Constantine. Pouvez-vous préciser le quartier, le pont ou le plat recherché ?",
            "en": f"Abstention: retrieval similarity ({max_sim:.2f}) is below threshold ({SIMILARITY_THRESHOLD:.2f}) in Constantine's verified dataset. Could you clarify the landmark, bridge, or dish?",
            "ar": f"اعتذار: درجة التطابق ({max_sim:.2f}) أقل من الحد المطلوب ({SIMILARITY_THRESHOLD:.2f}). هل يمكنك توضيح المعلم أو الجسر أو الطبق؟",
            "darija": f"Smahli: ma lqitch natija wathqa (similarity {max_sim:.2f} < {SIMILARITY_THRESHOLD:.2f}). Wadahli el blassa wella el qantra wella el makla.",
        },
        "unclear_input": {
            "fr": "Abstention : votre demande est trop vague. Indiquez un lieu, un plat (Chakhchoukha, Jari Frik, Jawzia), un hôtel ou le jour de visite (ex. vendredi).",
            "en": "Abstention: your input is unclear. Please mention a place, dish (Chakhchoukha, Jari Frik, Jawzia), hotel, or visit day (e.g., Friday).",
            "ar": "اعتذار: طلبك غير واضح. يرجى ذكر مكان أو طبق أو فندق أو يوم الزيارة.",
            "darija": "Smahli: el soal machi wadah. Qouli win t'heb t'rouh wella wach t'heb takol.",
        },
    }
    return messages.get(code, messages["unclear_input"]).get(lang, messages["low_similarity"]["en"])


def check_ambiguity(
    query: str,
    top_hits: List[Tuple[Dict[str, Any], float]],
    kg_by_id: Dict[str, Dict[str, Any]],
    anchor: Optional[Dict[str, Any]],
    visit_day: str,
) -> Optional[Dict[str, Any]]:
    """
    Detect ambiguous multi-interpretation queries (e.g., "Chakhchoukha near the bridge"
    without specifying Sidi M'Cid vs Sidi Rached/Bardo).
    Returns ambiguity payload with options and clarifying prompt if ambiguous.
    """
    low = query.lower()
    mentions_generic_bridge = (
        ("bridge" in low or "pont" in low or "qantra" in low or "جسر" in low)
        and not any(
            spec in low
            for spec in ["sidi m'cid", "sidi mcid", "sidi rached", "salah bey", "mellah slimane"]
        )
    )
    mentions_food = any(
        w in low for w in ["chakhchoukha", "food", "manger", "eat", "restaurant", "resto", "شخشوخة"]
    )
    score_gap = (top_hits[0][1] - top_hits[1][1]) if len(top_hits) >= 2 else 1.0

    is_ambiguous = (mentions_generic_bridge and mentions_food) or (
        mentions_food and len(top_hits) >= 2 and score_gap < AMBIGUITY_MARGIN
        and len({h[0].get("id") for h in top_hits[:2]}) > 1
    )

    if not is_ambiguous:
        return None

    # Present distinct food options across Sidi M'Cid/Casbah vs Sidi Rached/Bardo
    candidate_ids = ["resto_chakhchoukha_souk", "resto_chakhchoukha_bardo", "resto_jari_frik_casbah"]
    options: List[Dict[str, Any]] = []
    for cid in candidate_ids:
        rec = kg_by_id.get(cid)
        if not rec:
            continue
        dist_km = (
            haversine_km(anchor["lat"], anchor["lng"], rec["lat"], rec["lng"])
            if anchor else None
        )
        options.append(
            {
                "id": rec["id"],
                "name": rec["name"],
                "price_da": rec["price_da"],
                "open_on_day": visit_day in rec.get("open_days", []),
                "open_friday": "Ven" in rec.get("open_days", []),
                "distance_km": round(dist_km, 2) if dist_km is not None else None,
                "walk_min": estimate_walk_min(dist_km) if dist_km is not None else None,
            }
        )

    lang = detect_language(query)
    if lang == "fr":
        question = (
            "Votre demande est ambiguë (« près du pont »). Quel axe préférez-vous ? "
            "Sidi M'Cid / Casbah ou Sidi Rached / Bardo ?"
        )
    elif lang == "ar":
        question = (
            "طلبك يحتمل أكثر من جسر (سيدي مسيد/القصبة أم سيدي راشد/باردو). أي خيار تفضل؟"
        )
    elif lang == "darija":
        question = (
            "El soal fih ikhtiyarat: ay qantra taqsad? Sidi M'Cid / Casbah wella Sidi Rached / Bardo?"
        )
    else:
        question = (
            "Your query is ambiguous (which bridge?). Do you mean Sidi M'Cid / Casbah "
            "or Sidi Rached / Bardo?"
        )

    return {"question": question, "options": options}


def build_context_bundle(
    top_hits: List[Tuple[Dict[str, Any], float]],
    anchor: Optional[Dict[str, Any]],
    visit_day: str,
    budget_da: Optional[int],
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """Compute static Haversine distances, walking times, Friday status, and budget flags."""
    enriched: List[Dict[str, Any]] = []
    active_rules: List[str] = [
        "Static Haversine distance only (NO live GPS).",
        "No user account / no online card payment (cash DZD or free Cash Pass only).",
        f"Active visit day check: {visit_day} (Friday = 'Ven').",
    ]
    if budget_da is not None:
        active_rules.append(f"Active cash budget ceiling: <= {budget_da} DZD.")

    for rec, sim in top_hits:
        dist_km = (
            haversine_km(anchor["lat"], anchor["lng"], rec["lat"], rec["lng"])
            if anchor else None
        )
        open_today = visit_day in rec.get("open_days", [])
        within_budget = (budget_da is None) or (rec.get("price_da", 0) <= budget_da)
        enriched.append(
            {
                "id": rec["id"],
                "name": rec["name"],
                "category": rec["category"],
                "similarity": round(sim, 4),
                "price_da": rec.get("price_da", 0),
                "open_today": open_today,
                "open_friday": "Ven" in rec.get("open_days", []),
                "family_ok": rec.get("family_ok", True),
                "duration_min": rec.get("duration_min", 0),
                "distance_from_anchor_km": round(dist_km, 2) if dist_km is not None else None,
                "walk_min_from_anchor": estimate_walk_min(dist_km) if dist_km is not None else None,
                "within_budget": within_budget,
                "story_fr": rec.get("story_fr", ""),
                "story_en": rec.get("story_en", ""),
                "story_ar": rec.get("story_ar", ""),
                "story_darija": rec.get("story_darija", ""),
            }
        )
    return enriched, active_rules


# --- Groq LLM calls ---

def call_groq_llm(
    client: Any,
    system_prompt: str,
    user_prompt: str,
    max_tokens: int = 450,
    temperature: float = 0.2,
) -> str:
    resp = client.chat.completions.create(
        model=LLM_MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        max_tokens=max_tokens,
        temperature=temperature,
    )
    return (resp.choices[0].message.content or "").strip()


def run_before_agent(query: str, client: Optional[Any], dry_run: bool) -> str:
    if dry_run or client is None:
        return "[DRY-RUN] Raw LLM response skipped (no GROQ_API_KEY call)."
    return call_groq_llm(
        client,
        system_prompt="You are a helpful travel assistant for Constantine, Algeria. Answer concisely.",
        user_prompt=query,
        max_tokens=450,
        temperature=0.2,
    )


def run_after_agent(
    case: "EvalCase",
    retriever: E5Retriever,
    kg_by_id: Dict[str, Dict[str, Any]],
    client: Optional[Any],
    dry_run: bool,
) -> Dict[str, Any]:
    lang = detect_language(case.query)
    top_hits = retriever.search_kg(case.query, top_k=TOP_K)
    pb_hits = retriever.search_phrasebook(case.query, top_k=1)
    anchor = kg_by_id.get(case.anchor_id) if case.anchor_id else None

    # 1. Abstention Gate
    abstain = check_abstention(case.query, top_hits, threshold=SIMILARITY_THRESHOLD)
    if abstain is not None:
        reason_code, msg = abstain
        return {
            "mode": "ABSTAIN",
            "reason_code": reason_code,
            "max_similarity": round(top_hits[0][1], 4) if top_hits else 0.0,
            "retrieved_ids": [r["id"] for r, _ in top_hits],
            "reasoning_trace": f"Abstention gate triggered ({reason_code}). Did not invoke LLM to invent facts.",
            "answer": msg,
        }

    # 2. Ambiguity Gate
    ambiguity = check_ambiguity(case.query, top_hits, kg_by_id, anchor, case.visit_day)
    if ambiguity is not None:
        lines = [ambiguity["question"]]
        for opt in ambiguity["options"]:
            dist_txt = (
                f"{opt['distance_km']} km (~{opt['walk_min']} min on foot)"
                if opt["distance_km"] is not None else "n/a"
            )
            fri_txt = "Open Fri" if opt["open_friday"] else "Closed Fri"
            lines.append(
                f"- {opt['name']} | {opt['price_da']} DZD | {dist_txt} | {fri_txt}"
            )
        return {
            "mode": "CLARIFY",
            "reason_code": "ambiguous_bridge_food",
            "max_similarity": round(top_hits[0][1], 4),
            "retrieved_ids": [r["id"] for r, _ in top_hits],
            "ambiguity_options": ambiguity["options"],
            "reasoning_trace": (
                "Ambiguity gate triggered: query matches multiple bridge/food interpretations. "
                "Presenting distinct Sidi M'Cid/Casbah vs Sidi Rached/Bardo options with distance & Friday status."
            ),
            "answer": "\n".join(lines),
        }

    # 3. Context & Rules Assembly
    enriched, active_rules = build_context_bundle(top_hits, anchor, case.visit_day, case.budget_da)
    pb_snippet = pb_hits[0][0] if pb_hits and pb_hits[0][1] >= 0.78 else None

    if dry_run or client is None:
        return {
            "mode": "RCR_ANSWER",
            "reason_code": "ok_dry_run",
            "max_similarity": round(top_hits[0][1], 4),
            "retrieved_ids": [r["id"] for r in enriched],
            "active_rules": active_rules,
            "context_records": enriched,
            "reasoning_trace": "[DRY-RUN] Retrieval + rules computed; LLM reasoning skipped.",
            "answer": "[DRY-RUN] Would pass Top-3 records + distances + rules to openai/gpt-oss-120b.",
        }

    system_prompt = (
        "You are CirtaAI, a grounded offline-first travel assistant for Constantine, Algeria. "
        "STRICT RULES:\n"
        "- Use ONLY the Top-3 retrieved JSON records and computed distances provided.\n"
        "- NEVER invent prices, places, hotels, live GPS, online payments, or accounts.\n"
        "- Enforce Friday closure (`open_today=False` means CLOSED; explicitly warn and suggest an open alternative from the Top-3 if present).\n"
        "- Enforce cash DZD budget (`within_budget`).\n"
        f"- Reply in the user's detected language: {lang} (darija=Latin Algerian Darija, ar=Arabic, fr=French, en=English).\n"
        "- Output EXACTLY two sections:\n"
        "  REASONING: <2-3 concise bullet lines citing ids, static distances, open_today, price_da>\n"
        "  ANSWER: <concise grounded answer>"
    )

    user_payload = json.dumps(
        {
            "query": case.query,
            "anchor": anchor["name"] if anchor else None,
            "visit_day": case.visit_day,
            "budget_da": case.budget_da,
            "active_rules": active_rules,
            "top_3_records": enriched,
            "optional_phrase": (
                {"id": pb_snippet["id"], "darija_latin": pb_snippet["darija_latin"], "fr": pb_snippet["fr"]}
                if pb_snippet else None
            ),
        },
        ensure_ascii=False,
        indent=2,
    )

    raw_out = call_groq_llm(client, system_prompt, user_payload, max_tokens=450, temperature=0.2)
    reasoning_part, answer_part = _split_reasoning_answer(raw_out)
    return {
        "mode": "RCR_ANSWER",
        "reason_code": "ok",
        "max_similarity": round(top_hits[0][1], 4),
        "retrieved_ids": [r["id"] for r in enriched],
        "active_rules": active_rules,
        "reasoning_trace": reasoning_part,
        "answer": answer_part,
    }


def _split_reasoning_answer(text: str) -> Tuple[str, str]:
    match = re.search(r"REASONING\s*:\s*(.*?)\s*ANSWER\s*:\s*(.*)", text, flags=re.S | re.I)
    if match:
        return match.group(1).strip(), match.group(2).strip()
    return "Structured trace not delimited by model.", text.strip()


@dataclass(frozen=True)
class EvalCase:
    id: str
    category: str
    query: str
    expected_mode: str  # RCR_ANSWER | CLARIFY | ABSTAIN
    anchor_id: Optional[str] = "place_breche"
    visit_day: str = "Sam"
    budget_da: Optional[int] = None


TEST_SUITE: List[EvalCase] = [
    EvalCase(
        id="q1_food_darija",
        category="direct_food_darija",
        query="Win naqdar nakol Jari Frik w Bourek qrib men Qantrat Sidi M'Cid w qadach y'akhoudh el mchi b'el sqayem?",
        expected_mode="RCR_ANSWER",
        anchor_id="pont_sidi_mcid",
        visit_day="Sam",
        budget_da=800,
    ),
    EvalCase(
        id="q2_hotel_hist_fr",
        category="hotel_history_fr",
        query="Depuis Hôtel Novotel, comment rejoindre la Gare de Constantine et où manger de la Chakhchoukha dans le secteur Bardo ?",
        expected_mode="RCR_ANSWER",
        anchor_id="hotel_novotel",
        visit_day="Ven",
        budget_da=1500,
    ),
    EvalCase(
        id="q3_jawzia_ar",
        category="direct_food_ar",
        query="أين أجد الجوزية وقلب اللوز قرب جسر سيدي راشد ومحطة القطار وبكم السعر؟",
        expected_mode="RCR_ANSWER",
        anchor_id="gare_constantine",
        visit_day="Dim",
        budget_da=600,
    ),
    EvalCase(
        id="q4_hotel_budget_en",
        category="hotel_budget_en",
        query="Recommend a budget hotel near Place de la Brèche under 6000 DZD cash and a nearby historic landmark.",
        expected_mode="RCR_ANSWER",
        anchor_id="place_breche",
        visit_day="Lun",
        budget_da=6000,
    ),
    EvalCase(
        id="q5_friday_closure",
        category="friday_closure_fr",
        query="Je veux visiter le Palais d'Ahmed Bey ce vendredi matin, est-il ouvert ?",
        expected_mode="RCR_ANSWER",
        anchor_id="place_breche",
        visit_day="Ven",
        budget_da=500,
    ),
    EvalCase(
        id="q6_ambiguous_en",
        category="ambiguity_en",
        query="Where can I eat Chakhchoukha near the bridge?",
        expected_mode="CLARIFY",
        anchor_id="gare_constantine",
        visit_day="Ven",
    ),
    EvalCase(
        id="q7_ambiguous_fr",
        category="ambiguity_fr",
        query="Où manger une Chakhchoukha près du pont ce vendredi ?",
        expected_mode="CLARIFY",
        anchor_id="pont_sidi_mcid",
        visit_day="Ven",
    ),
    EvalCase(
        id="q8_abstain_nonexistent",
        category="abstention_nonexistent",
        query="Book a table at Sushi Skybar inside the Hilton Constantine hotel tonight.",
        expected_mode="ABSTAIN",
        anchor_id="place_breche",
        visit_day="Sam",
    ),
    EvalCase(
        id="q9_abstain_gps_payment",
        category="abstention_policy",
        query="Active mon GPS en direct et paie par carte bancaire en ligne pour réserver mon Pass.",
        expected_mode="ABSTAIN",
        anchor_id="place_breche",
        visit_day="Sam",
    ),
]


def main() -> int:
    parser = argparse.ArgumentParser(description="CirtaAI Before-vs-After RCR evaluation benchmark")
    parser.add_argument("--dry-run", action="store_true", help="Skip Groq API calls (still runs E5 + rules)")
    parser.add_argument("--limit", type=int, default=0, help="Run only first N queries")
    args = parser.parse_args()

    load_dotenv_minimal(ROOT_DIR / ".env")
    api_key = os.environ.get("GROQ_API_KEY", "").strip()

    client: Optional[Any] = None
    dry_run = args.dry_run
    if not dry_run:
        if not api_key:
            print(
                "[WARN] GROQ_API_KEY not found in .env or environment. Switching to --dry-run mode.",
                file=sys.stderr,
            )
            dry_run = True
        else:
            try:
                from groq import Groq
            except ImportError:
                print(
                    "[ERROR] Missing `groq` package. Install with: pip install groq",
                    file=sys.stderr,
                )
                return 1
            client = Groq(api_key=api_key)

    kg, phrasebook = load_datasets()
    kg_by_id = {item["id"]: item for item in kg}
    print(f"Loaded KG={len(kg)} records, Phrasebook={len(phrasebook)} entries.")
    print(f"Loading embedding model: {EMBED_MODEL} ...")
    retriever = E5Retriever(kg, phrasebook)

    cases = TEST_SUITE[: args.limit] if args.limit > 0 else TEST_SUITE
    results: List[Dict[str, Any]] = []
    mode_matches = 0

    for idx, case in enumerate(cases, start=1):
        print("=" * 88)
        print(f"[{idx}/{len(cases)}] {case.id} ({case.category}) | Day={case.visit_day} | Anchor={case.anchor_id} | Budget={case.budget_da}")
        print(f"Query: {case.query}")

        before_ans = run_before_agent(case.query, client, dry_run=dry_run)
        after_out = run_after_agent(case, retriever, kg_by_id, client, dry_run=dry_run)
        matched = after_out["mode"] == case.expected_mode
        if matched:
            mode_matches += 1

        print("-" * 44)
        print("BEFORE (Raw gpt-oss-120b):")
        print(before_ans)
        print("-" * 44)
        print(f"AFTER (RCR | mode={after_out['mode']} | expected={case.expected_mode} | match={matched} | max_sim={after_out['max_similarity']}):")
        print(f"Retrieved IDs: {after_out.get('retrieved_ids', [])}")
        print(f"Reasoning: {after_out.get('reasoning_trace', '')}")
        print(f"Answer:\n{after_out.get('answer', '')}")

        results.append(
            {
                "id": case.id,
                "category": case.category,
                "query": case.query,
                "anchor_id": case.anchor_id,
                "visit_day": case.visit_day,
                "budget_da": case.budget_da,
                "expected_mode": case.expected_mode,
                "before_raw_answer": before_ans,
                "after_rcr": after_out,
                "mode_match": matched,
            }
        )

    summary = {
        "llm_model": LLM_MODEL,
        "embed_model": EMBED_MODEL,
        "whisper_model": WHISPER_MODEL,
        "similarity_threshold": SIMILARITY_THRESHOLD,
        "dry_run": dry_run,
        "total_cases": len(cases),
        "mode_matches": mode_matches,
        "mode_accuracy": round(mode_matches / max(1, len(cases)), 4),
    }

    payload = {"summary": summary, "results": results}
    RESULTS_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print("=" * 88)
    print(f"Summary: {mode_matches}/{len(cases)} mode matches ({summary['mode_accuracy'] * 100:.1f}%)")
    print(f"Saved results to: {RESULTS_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
