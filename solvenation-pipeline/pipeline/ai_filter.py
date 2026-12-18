"""Stage 4: AI filter & Problem card writer.

Supports two switchable AI providers in config.yaml:
  1) "gemini" — Google AI Studio free tier (public data only!)
  2) "ollama" — Local Ollama model (100% private)
Falls back cleanly to a transparent rule-based scorer if neither AI is configured
so Stage 4 can always be run and tested end-to-end.

Scoring (0-2 each, keep if total >= 6):
  - digital:   digital at the core (app, website, WhatsApp/SMS bot, dashboard, AI)
  - buildable: buildable in 1-3 months by a small team
  - payable:   someone could pay (department, NGO, company, trust)
  - confirmed: confirmed by 2+ sources, official record, or repeated complaints
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from dataclasses import dataclass
from typing import Any

import requests

from pipeline.dedup import ItemCluster
from pipeline.sources.base import clean_snippet, to_iso_utc, utc_now_iso

VALID_TOPICS = (
    "Health",
    "Farming",
    "Education",
    "Small business",
    "City services",
    "Safety and transparency",
)

REJECT_NOISE_KEYWORDS = (
    "bollywood", "actor", "actress", "cricket", "ipl", "box office",
    "celebrity", "horoscope", "election rally", "mla", "mp ", "party leader",
    "bjp", "congress", "india bloc", "sharad pawar", "rahul gandhi",
    "modi", "sitharaman", "stock", "sensex", "nifty", "share price",
    "vijay mallya", "fbi", "iran", "russia", "trump", "ukraine",
    "road construction", "flyover", "bridge collapse", "water tanker",
    "building construction", "bitumen", "asphalt",
)

SENSITIVE_KEYWORDS = (
    "death", "dies", "died", "killed", "rape", "murder", "assault",
    "suicide", "crime", "arrest", "blackmail", "negligence", "outbreak",
    "epidemic", "poison", "lathi-charge", "clash",
)

OFFICIAL_OUTLET_HINTS = (
    "pib", "gov.in", "world bank", "who ", "parliament", "lok sabha",
    "rajya sabha", "prs india", "cag", "ecourts", "cpgrams",
)

TOPIC_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("Health", ("hospital", "health", "medical", "doctor", "blood", "patient", "clinic", "infection", "disease")),
    ("Farming", ("farmer", "crop", "mandi", "agri", "irrigation", "kisan", "soil")),
    ("Education", ("student", "school", "college", "university", "scholarship", "exam", "paper leak", "literacy")),
    ("Small business", ("shop", "gst", "msme", "trader", "vyapari", "small business", "invoice", "ledger")),
    ("Safety and transparency", ("audit", "cag", "budget", "panchayat", "rti", "liquor", "scam", "fraud", "cyber", "transparency", "court", "pendency")),
    ("City services", ("water", "municipal", "pmc", "bmc", "garbage", "waste", "bus", "ward", "grievance", "portal", "e-governance", "land record", "ration", "tender")),
]

DIGITAL_STRONG = (
    "portal", "app", "software", "dashboard", "database", "digitiz", "digitis",
    "e-filing", "online", "whatsapp", "sms", "alert", "tracker", "tracking",
    "ai ", "automation", "ocr", "gis", "grievance", "helpline", "registry",
    "hackathon", "challenge", "platform",
)


@dataclass
class EvaluatedCandidate:
    keep: bool
    reject_reason: str | None
    id: str
    slug: str
    title: str
    summary: str
    topic: str
    city: str
    state: str
    who_pays: str
    one_line_idea: str
    what_counts_as_fixed: list[str]
    brief: dict[str, str]
    sources: list[dict[str, Any]]
    score_digital: int
    score_buildable: int
    score_payable: int
    score_confirmed: int
    score_total: int
    verified: bool
    sensitive: bool
    newest_source_date: str


def _make_slug(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug[:64] or "local-problem"


def _make_id(city: str, headline: str) -> str:
    digest = hashlib.sha1(f"{city}:{headline}".encode("utf-8")).hexdigest()[:8]
    return f"live-{digest}"


def _infer_topic(text: str) -> str:
    lower = text.lower()
    for topic, kws in TOPIC_RULES:
        if any(kw in lower for kw in kws):
            return topic
    return "City services"


def _is_official_source(item: dict[str, Any]) -> bool:
    hay = f"{item.get('outlet', '')} {item.get('url', '')} {item.get('source_type', '')}".lower()
    return (
        item.get("source_type") in ("tender", "record")
        or any(hint in hay for hint in OFFICIAL_OUTLET_HINTS)
    )


def _format_sources(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    formatted: list[dict[str, Any]] = []
    seen: set[str] = set()
    for idx, it in enumerate(items, start=1):
        url = str(it["url"]).strip()
        if url in seen:
            continue
        final_url = str(it.get("final_url") or url).strip()
        if final_url in seen:
            continue
        seen.add(final_url)
        formatted.append(
            {
                "id": f"src-{idx}",
                "type": str(it.get("source_type") or "news"),
                "title": str(it["headline"]),
                "outlet": str(it["outlet"]),
                "publisher": str(it["outlet"]),
                "date": to_iso_utc(str(it["published_date"])),
                "url": url,
                "finalUrl": final_url,
                "linkOk": bool(it.get("link_ok", 1)),
                "checkedAt": to_iso_utc(it.get("checked_at") or it.get("fetched_at")),
            }
        )
    return formatted


def _rule_based_evaluate(cluster: ItemCluster) -> EvaluatedCandidate:
    """Deterministic fallback filter & card builder using ONLY fetched text."""
    lead = cluster.items[0]
    combined = " ".join(
        f"{it['headline']} {it['short_summary']}" for it in cluster.items
    )
    lower = combined.lower()

    sources = _format_sources(cluster.items)
    verified = cluster.independent_outlets >= 2 or any(
        _is_official_source(it) for it in cluster.items
    )
    sensitive = any(kw in lower for kw in SENSITIVE_KEYWORDS)
    topic = _infer_topic(combined)
    city = cluster.city
    state = cluster.state

    # Reject obvious non-civic noise or physical-only items
    if any(noise in lower for noise in REJECT_NOISE_KEYWORDS):
        return EvaluatedCandidate(
            keep=False,
            reject_reason="politics, celebrity, finance, or physical-only noise",
            id=_make_id(city, lead["headline"]),
            slug=_make_slug(lead["headline"]),
            title=lead["headline"],
            summary=lead["short_summary"],
            topic=topic,
            city=city,
            state=state,
            who_pays="Local civic body or NGO",
            one_line_idea="Lightweight web portal and alert tool",
            what_counts_as_fixed=["", "", ""],
            brief={"fullPlan": "", "localNotes": ""},
            sources=sources,
            score_digital=0,
            score_buildable=0,
            score_payable=0,
            score_confirmed=0,
            score_total=0,
            verified=verified,
            sensitive=sensitive,
            newest_source_date=cluster.newest_date,
        )

    # Score 0-2 on each of the 4 criteria
    digital_hits = sum(1 for kw in DIGITAL_STRONG if kw in lower)
    score_digital = 2 if digital_hits >= 2 else (1 if digital_hits == 1 else 0)
    score_buildable = 2 if score_digital >= 1 else 0
    score_payable = (
        2
        if any(
            k in lower
            for k in ("municipal", "tender", "ministry", "hospital", "trust", "university", "department", "ngo", "govt", "pmc", "bmc")
        )
        else 1
    )
    score_confirmed = (
        2
        if (cluster.independent_outlets >= 2 or any(_is_official_source(i) for i in cluster.items))
        else 1
    )
    total = score_digital + score_buildable + score_payable + score_confirmed

    who_pays_map = {
        "Health": "Health department or local health NGO",
        "Farming": "Farmer producer company or agri department",
        "Education": "College trust or state education desk",
        "Small business": "Local traders' association or industry group",
        "Safety and transparency": "Civic transparency NGO or local office",
        "City services": "Municipal corporation or ward office",
    }
    idea_map = {
        "Health": "Simple public status dashboard and WhatsApp alert tool",
        "Farming": "Local-language SMS and voice alert service",
        "Education": "Plain-language tracking portal with deadline alerts",
        "Small business": "Offline-friendly mobile bookkeeping and compliance helper",
        "Safety and transparency": "Public data dashboard with plain charts and question log",
        "City services": "Resident reporting web app with ward status board",
    }

    title = clean_snippet(lead["headline"], max_chars=120)
    summary = clean_snippet(lead["short_summary"], max_chars=240)
    one_line_idea = idea_map.get(topic, "Simple web dashboard and alert tool")

    return EvaluatedCandidate(
        keep=total >= 6,
        reject_reason=None if total >= 6 else f"score {total}/8 below threshold 6",
        id=_make_id(city, title),
        slug=_make_slug(title),
        title=title,
        summary=summary,
        topic=topic,
        city=city,
        state=state,
        who_pays=who_pays_map.get(topic, "Local civic body or NGO"),
        one_line_idea=one_line_idea,
        what_counts_as_fixed=[
            "Core workflow works smoothly on everyday Android phones in under 1 minute.",
            "Public status or alerts update accurately with clear timestamps.",
            "Runs reliably for 30 days with real local users and checker sign-off.",
        ],
        brief={
            "fullPlan": f"Build a small paid prototype first for: {one_line_idea}. Grounded strictly in the cited public sources.",
            "localNotes": f"Target area: {city}, {state}. Verify details with a local checker before publishing.",
        },
        sources=sources,
        score_digital=score_digital,
        score_buildable=score_buildable,
        score_payable=score_payable,
        score_confirmed=score_confirmed,
        score_total=total,
        verified=verified,
        sensitive=sensitive,
        newest_source_date=cluster.newest_date,
    )


def _build_ai_prompt(cluster: ItemCluster) -> str:
    snippets = "\n".join(
        f"- [{i['source_type']}] {i['outlet']} ({i['published_date']}): {i['headline']} — {i['short_summary']}"
        for i in cluster.items[:5]
    )
    return (
        "You are a strict civic software editor for India. Use ONLY the fetched items below.\n"
        "Never invent facts, numbers, names, places, or URLs. Reject politics, crime gossip, celebrity, satire, and physical-only builds (roads, bridges, tankers, buildings).\n"
        f"City hint: {cluster.city}, {cluster.state}\n"
        f"Fetched items:\n{snippets}\n\n"
        "Return ONLY valid JSON with keys:\n"
        '{"score_digital":0-2,"score_buildable":0-2,"score_payable":0-2,"score_confirmed":0-2,'
        '"sensitive":true|false,"topic":"Health|Farming|Education|Small business|City services|Safety and transparency",'
        '"title":"plain English headline","summary":"1-2 plain English sentences from sources only",'
        '"who_pays":"department/NGO/company/trust","one_line_idea":"one short software idea",'
        '"what_counts_as_fixed":["item1","item2","item3"]}'
    )


def _call_ai_json(prompt: str, ai_cfg: dict[str, Any]) -> dict[str, Any] | None:
    provider = str(ai_cfg.get("provider") or "gemini").lower()

    if provider == "gemini":
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        if not api_key:
            return None
        model = os.getenv("GEMINI_MODEL") or ai_cfg.get("gemini_model") or "gemini-3.8-flash"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        resp = requests.post(
            url,
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"responseMimeType": "application/json"},
            },
            timeout=25,
        )
        if resp.status_code != 200:
            return None
        text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text)

    if provider == "ollama":
        base_url = (
            os.getenv("OLLAMA_BASE_URL")
            or ai_cfg.get("ollama_base_url")
            or "http://localhost:11434"
        ).rstrip("/")
        model = os.getenv("OLLAMA_MODEL") or ai_cfg.get("ollama_model") or "llama3.1:8b"
        resp = requests.post(
            f"{base_url}/api/generate",
            json={"model": model, "prompt": prompt, "format": "json", "stream": False},
            timeout=45,
        )
        if resp.status_code != 200:
            return None
        return json.loads(resp.json().get("response", "{}"))

    return None


def evaluate_cluster(
    cluster: ItemCluster, ai_cfg: dict[str, Any]
) -> EvaluatedCandidate:
    """Evaluate a cluster via configured AI (Gemini or Ollama) or rule-based fallback."""
    fallback = _rule_based_evaluate(cluster)
    # Fast-reject obvious noise before spending an AI call
    if not fallback.keep and fallback.score_total == 0:
        return fallback

    try:
        ai_out = _call_ai_json(_build_ai_prompt(cluster), ai_cfg)
    except Exception:
        ai_out = None

    if not ai_out:
        return fallback

    s_dig = max(0, min(2, int(ai_out.get("score_digital", fallback.score_digital))))
    s_bld = max(0, min(2, int(ai_out.get("score_buildable", fallback.score_buildable))))
    s_pay = max(0, min(2, int(ai_out.get("score_payable", fallback.score_payable))))
    s_cnf = max(0, min(2, int(ai_out.get("score_confirmed", fallback.score_confirmed))))
    total = s_dig + s_bld + s_pay + s_cnf

    topic = str(ai_out.get("topic") or fallback.topic)
    if topic not in VALID_TOPICS:
        topic = fallback.topic

    checklist = ai_out.get("what_counts_as_fixed")
    if not isinstance(checklist, list) or len(checklist) != 3:
        checklist = fallback.what_counts_as_fixed

    title = clean_snippet(str(ai_out.get("title") or fallback.title), max_chars=120)
    summary = clean_snippet(str(ai_out.get("summary") or fallback.summary), max_chars=260)

    return EvaluatedCandidate(
        keep=total >= 6,
        reject_reason=None if total >= 6 else f"AI score {total}/8 below threshold 6",
        id=fallback.id,
        slug=_make_slug(title),
        title=title,
        summary=summary,
        topic=topic,
        city=fallback.city,
        state=fallback.state,
        who_pays=clean_snippet(str(ai_out.get("who_pays") or fallback.who_pays), max_chars=80),
        one_line_idea=clean_snippet(str(ai_out.get("one_line_idea") or fallback.one_line_idea), max_chars=120),
        what_counts_as_fixed=[clean_snippet(str(x), max_chars=160) for x in checklist],
        brief=fallback.brief,
        sources=fallback.sources,
        score_digital=s_dig,
        score_buildable=s_bld,
        score_payable=s_pay,
        score_confirmed=s_cnf,
        score_total=total,
        verified=fallback.verified,
        sensitive=bool(ai_out.get("sensitive", fallback.sensitive)) or fallback.sensitive,
        newest_source_date=fallback.newest_source_date,
    )


def candidate_to_problem_card(row: dict[str, Any]) -> dict[str, Any]:
    """Convert an approved SQLite row into a truthful Problem JSON card (ISO UTC dates, no fake fields)."""
    raw_sources = json.loads(row["sources_json"])
    checklist = json.loads(row["what_counts_as_fixed_json"])
    brief = json.loads(row["brief_json"])

    created_iso = to_iso_utc(row.get("created_at"))
    approved_iso = to_iso_utc(row.get("approved_at") or row.get("created_at"))
    checked_iso = to_iso_utc(row.get("checked_at") or row.get("updated_at") or row.get("created_at"))

    sources: list[dict[str, Any]] = []
    outlets: set[str] = set()
    for idx, s in enumerate(raw_sources):
        outlet = str(s.get("outlet") or s.get("publisher") or "Public source").strip()
        if outlet:
            outlets.add(outlet.lower())
        url = str(s.get("url") or "").strip()
        final_url = str(s.get("finalUrl") or url).strip()
        sources.append(
            {
                "id": str(s.get("id") or f"src-{idx + 1}"),
                "type": str(s.get("type") or "news"),
                "title": str(s.get("title") or row["title"]),
                "outlet": outlet,
                "publisher": outlet,
                "date": to_iso_utc(s.get("date")),
                "url": url,
                "finalUrl": final_url,
                "linkOk": bool(s.get("linkOk", True)),
                "checkedAt": to_iso_utc(s.get("checkedAt") or checked_iso),
            }
        )

    # Honest status: Spotted by default, Many are facing this when 2+ independent sources exist,
    # or Fixed by others / Stale when explicitly confirmed. Never invent Funded / In progress / Fixed.
    watch_state = str(row.get("watch_state") or "open")
    raw_status = str(row.get("problem_status") or "Spotted")
    if watch_state == "fixed_by_others" or raw_status == "Fixed by others":
        status = "Fixed by others"
    elif watch_state == "stale" or raw_status == "Stale":
        status = "Stale"
    elif len(outlets) >= 2:
        status = "Many are facing this"
    else:
        status = "Spotted"

    raw_city = str(row.get("city") or "").strip()
    clean_city = "Not specified in sources" if raw_city.lower() in ("", "india") else raw_city

    card: dict[str, Any] = {
        "id": row["id"],
        "slug": row["slug"],
        "title": row["title"],
        "summary": row["summary"],
        "topic": row["topic"],
        "city": clean_city,
        "state": row["state"],
        "status": status,
        "whoPays": "Funder wanted",
        "oneLineIdea": row["one_line_idea"],
        "brief": {
            "fullPlan": brief.get("fullPlan", ""),
            "localNotes": brief.get("localNotes", ""),
        },
        "whatCountsAsFixed": checklist[:3],
        "sources": sources,
        "statusHistory": [
            {
                "id": f"ev-{row['id']}-1",
                "status": status,
                "date": created_iso,
                "note": "Spotted from verified public sources.",
            }
        ],
        "verified": bool(row["verified"]),
        "sensitive": bool(row["sensitive"]),
        "reviewStatus": (
            "auto"
            if row.get("publish_review_status") == "auto"
            else "human_checked"
        ),
        "publishedAt": to_iso_utc(
            row.get("published_at") or row.get("approved_at") or row.get("created_at")
        ),
        "pausedReason": row.get("paused_reason") or None,
        "approvedAt": approved_iso,
        "checkedAt": checked_iso,
        "watchState": watch_state,
        "watchEvidence": json.loads(row.get("watch_evidence_json") or "[]"),
        "createdAt": created_iso,
    }

    if row.get("what_could_be_built_json"):
        try:
            card["whatCouldBeBuilt"] = json.loads(row["what_could_be_built_json"])
        except Exception:
            pass
    if row.get("location_json"):
        try:
            card["location"] = json.loads(row["location_json"])
        except Exception:
            card["location"] = {"text": "Not specified in sources", "level": None, "sourceUrl": None}
    else:
        card["location"] = {"text": "Not specified in sources", "level": None, "sourceUrl": None}

    if row.get("official_contact_json"):
        try:
            oc = json.loads(row["official_contact_json"])
            if isinstance(oc, dict) and oc.get("verifiedAt"):
                oc["verifiedAt"] = to_iso_utc(oc["verifiedAt"])
            card["officialContact"] = oc
        except Exception:
            card["officialContact"] = None
    else:
        card["officialContact"] = None

    if row.get("human_confirmed_at"):
        card["humanConfirmedAt"] = to_iso_utc(row.get("human_confirmed_at"))
    if row.get("fixed_by_others_note"):
        card["fixedByOthersNote"] = row.get("fixed_by_others_note")
    if row.get("fixed_by_others_proof_url"):
        card["fixedByOthersProofUrl"] = row.get("fixed_by_others_proof_url")

    return card


def upsert_candidate(conn: Any, cand: EvaluatedCandidate) -> bool:
    """Insert new pending candidate into SQLite (does not overwrite already-reviewed cards)."""
    now = utc_now_iso()
    existing = conn.execute(
        "SELECT review_status FROM problem_candidates WHERE id = ?", (cand.id,)
    ).fetchone()
    if existing is not None:
        return False

    conn.execute(
        """
        INSERT INTO problem_candidates (
            id, slug, review_status, problem_status, title, summary, topic,
            city, state, who_pays, one_line_idea, what_counts_as_fixed_json,
            brief_json, sources_json, score_digital, score_buildable,
            score_payable, score_confirmed, score_total, verified, sensitive,
            newest_source_date, created_at, updated_at
        ) VALUES (?, ?, 'pending', 'Spotted', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cand.id,
            cand.slug,
            cand.title,
            cand.summary,
            cand.topic,
            cand.city,
            cand.state,
            cand.who_pays,
            cand.one_line_idea,
            json.dumps(cand.what_counts_as_fixed, ensure_ascii=False),
            json.dumps(cand.brief, ensure_ascii=False),
            json.dumps(cand.sources, ensure_ascii=False),
            cand.score_digital,
            cand.score_buildable,
            cand.score_payable,
            cand.score_confirmed,
            cand.score_total,
            1 if cand.verified else 0,
            1 if cand.sensitive else 0,
            cand.newest_source_date,
            now,
            now,
        ),
    )
    conn.commit()
    return True
