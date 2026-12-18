"""Second-step card enricher:
1. Detailed "What could be built" (strictly tagged from_sources vs suggestion).
2. Explicit location extraction (never inferred; clamped to district for crime/health/minors).
3. Official institutional contact lookup & HTTP 200 verification (never individuals, never guessed).

Privacy & honesty rules:
- Full article text is read IN MEMORY ONLY when allowed by robots.txt and never stored on disk or in SQLite.
- If blocked by paywall, robots.txt, or HTTP != 200, falls back to snippet and lowers confidence to "low".
- Never invents statistics, prices, vendor names, or contact details.
"""

from __future__ import annotations

import html
import json
import os
import re
from typing import Any
from urllib.parse import urljoin, urlparse

import requests

from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import clean_snippet, utc_now_iso

PAYWALL_MARKERS = (
    "subscribe to read",
    "subscription required",
    "sign in to continue reading",
    "register to continue reading",
    "paywall",
    "members-only story",
)

CRIME_HEALTH_MINOR_MARKERS = (
    "crime",
    "police",
    "murder",
    "assault",
    "trafficking",
    "illegal liquor",
    "minor",
    "child",
    "children",
    "juvenile",
    "patient",
    "hospital",
    "health",
    "death",
    "casualt",
    "outbreak",
)

OFFICIAL_DOMAIN_SUFFIXES = (
    ".gov.in",
    ".nic.in",
    ".org.in",
    ".ac.in",
    ".edu.in",
    "who.int",
    "worldbank.org",
    "prsindia.org",
)

INDIAN_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand",
    "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
    "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan",
    "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh",
    "Uttarakhand", "West Bengal", "Chandigarh", "Jammu and Kashmir", "Ladakh",
]

REAL_PUBLIC_DATASETS = [
    ("data.gov.in", "Open Government Data Platform India (data.gov.in)"),
    ("indiaai", "MeitY IndiaAI Mission public releases"),
    ("meity", "Ministry of Electronics and Information Technology (MeitY) public notices"),
    ("pib", "Press Information Bureau (PIB) India public releases"),
    ("world bank", "World Bank Open Data API (India)"),
    ("who", "WHO Global Health Observatory API (India)"),
    ("prs", "PRS India / Sansad.in parliamentary records"),
    ("cpgrams", "CPGRAMS public grievance summary reports"),
    ("eprocure", "Central Public Procurement Portal (eprocure.gov.in)"),
    ("gem.gov.in", "Government e-Marketplace (GeM) public notices"),
]


def _strip_html_in_memory(raw_html: str, max_chars: int = 6000) -> str:
    """Extract readable text in memory only (never persisted)."""
    text = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", raw_html, flags=re.I | re.S)
    text = html.unescape(text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[:max_chars]


def _read_source_texts_in_memory(
    fetcher: PoliteFetcher,
    sources: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], bool, list[str]]:
    """Read source pages in memory when allowed by robots.txt and not paywalled.

    Returns (source_records_with_memory_text, any_full_text_read, notes).
    """
    records: list[dict[str, Any]] = []
    any_full_text = False
    notes: list[str] = []

    for src in sources[:4]:
        url = str(src.get("finalUrl") or src.get("url") or "").strip()
        snippet = f"{src.get('title', '')}".strip()
        mem_text = snippet
        full_read = False

        if url and "news.google.com" not in url.lower():
            res = fetcher.get(
                url,
                min_delay_seconds=0.8,
                check_robots=True,
                use_conditional_get=False,
            )
            if res.ok and res.status_code == 200 and res.text:
                extracted = _strip_html_in_memory(res.text)
                lower_ext = extracted.lower()
                if any(m in lower_ext for m in PAYWALL_MARKERS):
                    notes.append(f"Paywall detected on {urlparse(url).netloc}; used snippet only.")
                elif len(extracted) >= 240:
                    mem_text = extracted
                    full_read = True
                    any_full_text = True
            else:
                notes.append(f"Could not read full text from {urlparse(url).netloc} ({res.error}); used snippet only.")
        else:
            notes.append("Aggregator redirect link; used headline/snippet only.")

        records.append(
            {
                "url": url,
                "outlet": str(src.get("outlet") or src.get("publisher") or ""),
                "type": str(src.get("type") or "news"),
                "title": str(src.get("title") or ""),
                "memory_text": mem_text,
                "full_read": full_read,
            }
        )

    return records, any_full_text, notes


# ---------------------------------------------------------------------------
# 1. LOCATION EXTRACTION (strictly stated in sources; district-only for sensitive)
# ---------------------------------------------------------------------------

def extract_location_from_sources(
    card_row: dict[str, Any],
    source_records: list[dict[str, Any]],
    cities_config: list[dict[str, Any]],
) -> dict[str, Any]:
    """Extract only what the sources explicitly state. Never infer, never store private addresses."""
    topic = str(card_row.get("topic") or "")
    sensitive = bool(card_row.get("sensitive"))
    combined_lower = " ".join(
        f"{r['title']} {r['memory_text']}" for r in source_records
    ).lower()

    clamp_to_district = (
        sensitive
        or topic == "Health"
        or any(k in combined_lower for k in CRIME_HEALTH_MINOR_MARKERS)
    )

    for rec in source_records:
        text = f"{rec['title']} {rec['memory_text']}"
        url = rec["url"] or None

        # Check explicit ward / locality / village / town / district patterns first
        if not clamp_to_district:
            m_ward = re.search(r"\b(Ward\s+(?:No\.?\s*)?[A-Z0-9-]+(?:\s+[A-Z][a-z]+)?)\b", text)
            if m_ward:
                return {"text": m_ward.group(1).strip(), "level": "ward", "sourceUrl": url}

            m_village = re.search(r"\b([A-Z][a-z]{2,20})\s+village\b", text)
            if m_village:
                return {"text": f"{m_village.group(1)} village", "level": "village", "sourceUrl": url}

        m_dist = re.search(r"\b([A-Z][a-z]{2,20})\s+district\b", text)
        if m_dist:
            return {"text": f"{m_dist.group(1)} district", "level": "district", "sourceUrl": url}

        # Check explicitly mentioned Indian cities (treated as district/town level)
        for entry in cities_config:
            city_name = str(entry.get("name") or "").strip()
            if city_name and re.search(rf"\b{re.escape(city_name)}\b", text, re.IGNORECASE):
                lvl = "district" if clamp_to_district else "town"
                return {"text": city_name, "level": lvl, "sourceUrl": url}

        # Check explicitly mentioned Indian states
        for st in INDIAN_STATES:
            if re.search(rf"\b{re.escape(st)}\b", text, re.IGNORECASE):
                return {"text": st, "level": "state", "sourceUrl": url}

        # Explicit "UP" shorthand for Uttar Pradesh in Indian headlines
        if re.search(r"\bUP(?:'s|’s)?\b", text):
            return {"text": "Uttar Pradesh", "level": "state", "sourceUrl": url}

    return {"text": "Not specified in sources", "level": None, "sourceUrl": None}


# ---------------------------------------------------------------------------
# 2. OFFICIAL INSTITUTIONAL CONTACTS (official pages only; never individuals)
# ---------------------------------------------------------------------------

def _is_official_url(url: str) -> bool:
    try:
        host = urlparse(url).netloc.lower()
    except Exception:
        return False
    return any(host == s or host.endswith(s) for s in OFFICIAL_DOMAIN_SUFFIXES)


def _extract_contact_from_official_html(
    raw_html: str,
    page_url: str,
    default_org: str,
) -> dict[str, Any] | None:
    """Read verbatim institutional contact details from an official page. Never guess."""
    text = _strip_html_in_memory(raw_html, max_chars=25000)
    if not text:
        return None

    # Institutional emails only (gov.in, nic.in, org.in, edu.in, ac.in, who.int, worldbank.org, prsindia.org)
    email_matches = re.findall(
        r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.(?:gov\.in|nic\.in|org\.in|ac\.in|edu\.in|who\.int|worldbank\.org|prsindia\.org)\b",
        text,
        re.IGNORECASE,
    )
    email = email_matches[0] if email_matches else None

    # Official landline / toll-free / STD desk numbers only (skip 10-digit personal mobiles)
    phone_matches = re.findall(
        r"\b(?:1800[-\s]?\d{3}[-\s]?\d{4}|0\d{2,4}[-\s]?\d{6,8}|\+91[-\s]?11[-\s]?\d{8})\b",
        text,
    )
    phone = phone_matches[0].strip() if phone_matches else None

    # Official page title for orgName
    m_title = re.search(r"<title[^>]*>(.*?)</title>", raw_html, re.IGNORECASE | re.DOTALL)
    org_name = clean_snippet(m_title.group(1), max_chars=90) if m_title else default_org
    if not org_name:
        org_name = default_org

    # Only return a contact if we actually read at least a phone or email on the official page
    if not email and not phone:
        return None

    parsed = urlparse(page_url)
    website = f"{parsed.scheme}://{parsed.netloc}/"

    return {
        "orgName": org_name,
        "role": "Official institutional desk",
        "phone": phone,
        "email": email,
        "website": website,
        "address": None,
        "sourceUrl": page_url,
        "verifiedAt": utc_now_iso(),
    }


def find_and_verify_official_contact(
    fetcher: PoliteFetcher,
    sources: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Only look on official institutional pages directly cited in sources. Returns None if not verified."""
    candidate_official_urls: list[tuple[str, str]] = []
    for src in sources:
        url = str(src.get("finalUrl") or src.get("url") or "").strip()
        outlet = str(src.get("outlet") or src.get("publisher") or "Official office").strip()
        if url and _is_official_url(url):
            candidate_official_urls.append((url, outlet))

    for url, outlet in candidate_official_urls:
        res = fetcher.get(
            url,
            min_delay_seconds=0.8,
            check_robots=True,
            use_conditional_get=False,
        )
        if not res.ok or res.status_code != 200 or not res.text:
            continue

        contact = _extract_contact_from_official_html(res.text, res.final_url or url, outlet)
        if contact:
            return contact

        # Check if the same official site has a direct "/contact" link in its HTML
        m_contact = re.search(
            r'href=["\']([^"\']*(?:contact-us|contactus|contact)[^"\']*)["\']',
            res.text[:40000],
            re.IGNORECASE,
        )
        if m_contact:
            contact_url = urljoin(res.final_url or url, m_contact.group(1).strip())
            if _is_official_url(contact_url):
                res2 = fetcher.get(
                    contact_url,
                    min_delay_seconds=0.8,
                    check_robots=True,
                    use_conditional_get=False,
                )
                if res2.ok and res2.status_code == 200 and res2.text:
                    contact2 = _extract_contact_from_official_html(
                        res2.text, res2.final_url or contact_url, outlet
                    )
                    if contact2:
                        return contact2

    return None


def reverify_official_contact(
    fetcher: PoliteFetcher,
    contact: dict[str, Any] | None,
) -> dict[str, Any] | None:
    """Re-verify an existing officialContact before publishing or during weekly checks."""
    if not contact or not isinstance(contact, dict):
        return None
    src_url = str(contact.get("sourceUrl") or "").strip()
    if not src_url or not _is_official_url(src_url):
        return None

    res = fetcher.get(
        src_url,
        min_delay_seconds=0.8,
        check_robots=True,
        use_conditional_get=False,
    )
    if not res.ok or res.status_code != 200:
        return None

    return {
        **contact,
        "verifiedAt": utc_now_iso(),
    }


# ---------------------------------------------------------------------------
# 3. DETAILED "WHAT COULD BE BUILT" (second AI step, tagged from_sources / suggestion)
# ---------------------------------------------------------------------------

def _call_ai_detailed_brief(
    card_row: dict[str, Any],
    source_records: list[dict[str, Any]],
    existing_evidence: list[dict[str, Any]],
    ai_cfg: dict[str, Any],
) -> dict[str, Any] | None:
    """Optional second AI step via Gemini free tier or local Ollama."""
    provider = str(ai_cfg.get("provider") or "gemini").lower()
    if provider == "gemini" and not os.getenv("GEMINI_API_KEY", "").strip():
        return None

    source_blob = "\n".join(
        f"- [{r['type']}] {r['outlet']} ({r['url']}): {r['memory_text'][:700]}"
        for r in source_records
    )
    prompt = (
        "You are a careful civic software architect. Write a detailed 'whatCouldBeBuilt' JSON object "
        "ONLY from the fetched sources below plus clearly labelled suggestions.\n"
        "RULES: Tag EVERY statement with basis='from_sources' or 'suggestion'. "
        "No invented statistics, prices, vendor names, or claims. If public data sources are not named, write 'unknown'.\n"
        f"Problem title: {card_row['title']}\n"
        f"Summary: {card_row['summary']}\n"
        f"Topic: {card_row['topic']}\n"
        f"What counts as fixed: {card_row['what_counts_as_fixed_json']}\n"
        f"Existing watcher evidence: {json.dumps(existing_evidence)}\n"
        f"Sources (in-memory only):\n{source_blob}\n\n"
        "Return valid JSON with keys: solutionName, whatItIs ([{text,basis}]), "
        "whoUsesIt ({affectedPeople:[{text,basis}],operators:[{text,basis}]}), "
        "keyFeatures (4-6 [{text,basis}]), howItWorks (4-6 [{step,text,basis}]), "
        "dataNeeded ([{text,basis}]), suggestedStack ([{text,basis}]), "
        "firstVersionScope ({inV1:[{text,basis}],outOfV1:[{text,basis}],targetWeeks:'4-6 weeks (estimate)'}), "
        "risksAndLimits ({privacy:{text,basis},adoption:{text,basis},accuracy:{text,basis}}), "
        "existingTools ([{text,basis}]), successMeasures ([{text,basis}]), "
        "effortWeeks ('4-6 weeks (estimate)'), assumptions ([{text,basis}]), confidence ('low'|'medium'|'high')."
    )

    try:
        if provider == "gemini":
            api_key = os.getenv("GEMINI_API_KEY", "").strip()
            model = os.getenv("GEMINI_MODEL") or ai_cfg.get("gemini_model") or "gemini-3.8-flash"
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
            resp = requests.post(
                url,
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
                timeout=30,
            )
            if resp.status_code != 200:
                return None
            return json.loads(resp.json()["candidates"][0]["content"]["parts"][0]["text"])

        if provider == "ollama":
            base_url = os.getenv("OLLAMA_BASE_URL") or ai_cfg.get("ollama_base_url") or "http://localhost:11434"
            model = os.getenv("OLLAMA_MODEL") or ai_cfg.get("ollama_model") or "llama3.1:8b"
            resp = requests.post(
                f"{base_url.rstrip('/')}/api/generate",
                json={"model": model, "prompt": prompt, "format": "json", "stream": False},
                timeout=35,
            )
            if resp.status_code != 200:
                return None
            return json.loads(resp.json().get("response", "{}"))
    except Exception:
        return None
    return None


def _build_grounded_fallback_brief(
    card_row: dict[str, Any],
    source_records: list[dict[str, Any]],
    existing_evidence: list[dict[str, Any]],
    any_full_text: bool,
    read_notes: list[str],
) -> dict[str, Any]:
    """Deterministic, strictly truthful detailed brief with every statement tagged."""
    title = str(card_row["title"]).strip()
    summary = str(card_row["summary"]).strip()
    idea = str(card_row.get("one_line_idea") or "Public status and reporting web tool").strip()
    checklist = json.loads(card_row.get("what_counts_as_fixed_json") or "[]")
    combined_lower = " ".join(f"{r['title']} {r['memory_text']}" for r in source_records).lower()

    # Detect only real public data sources explicitly mentioned in the fetched text
    data_needed: list[dict[str, str]] = []
    for needle, label in REAL_PUBLIC_DATASETS:
        if needle in combined_lower:
            data_needed.append({"text": label, "basis": "from_sources"})
    if not data_needed:
        data_needed.append(
            {
                "text": "unknown — no specific open dataset or public API is named in the cited sources",
                "basis": "from_sources",
            }
        )

    # Existing tools from Already-fixed watcher check
    existing_tools: list[dict[str, str]] = []
    for ev in existing_evidence[:3]:
        existing_tools.append(
            {
                "text": f"{ev.get('outlet', 'Public source')}: {ev.get('summary', '')} (gap: needs local verification that it covers this exact need)",
                "basis": "from_sources",
            }
        )
    if not existing_tools:
        existing_tools.append(
            {
                "text": "None confirmed live in the already-fixed watcher check (gap: no verified public tool found for this specific workflow yet).",
                "basis": "from_sources",
            }
        )

    # Confidence strictly lowered to "low" if full article text was blocked/paywalled
    distinct_outlets = {r["outlet"].lower() for r in source_records if r["outlet"]}
    if not any_full_text:
        confidence = "low"
    elif len(distinct_outlets) >= 2:
        confidence = "high"
    else:
        confidence = "medium"

    assumptions = [
        {
            "text": "Assumes an institutional partner or civic group is willing to keep status data updated after launch.",
            "basis": "suggestion",
        },
        {
            "text": "Assumes most end users access the tool on everyday Android smartphones over mobile data.",
            "basis": "suggestion",
        },
    ]
    if not any_full_text:
        assumptions.append(
            {
                "text": "Full article text could not be read directly (aggregator redirect, paywall, or robots.txt); brief is grounded in headline/snippet only.",
                "basis": "from_sources",
            }
        )
    elif read_notes:
        assumptions.append({"text": read_notes[0], "basis": "from_sources"})

    return {
        "solutionName": clean_snippet(idea, max_chars=70),
        "whatItIs": [
            {
                "text": f"Public sources report: {summary}",
                "basis": "from_sources",
            },
            {
                "text": f"A lightweight open-source {idea.lower()} designed for low-bandwidth Android phones and plain-language local use.",
                "basis": "suggestion",
            },
        ],
        "whoUsesIt": {
            "affectedPeople": [
                {
                    "text": "Residents, citizens, or local stakeholders directly affected by the issue reported in the cited sources.",
                    "basis": "from_sources",
                }
            ],
            "operators": [
                {
                    "text": "Public department staff, ward/district coordinators, or civic NGO operators who publish updates.",
                    "basis": "suggestion",
                }
            ],
        },
        "keyFeatures": [
            {
                "text": "Mobile-first status page showing current updates with clear IST timestamps.",
                "basis": "suggestion",
            },
            {
                "text": "Simple intake form or structured submission log with zero personal data published publicly.",
                "basis": "suggestion",
            },
            {
                "text": "Plain-language local interface (English plus local Indian language support).",
                "basis": "suggestion",
            },
            {
                "text": "CSV / JSON open export so public offices and local checkers can audit progress.",
                "basis": "suggestion",
            },
            {
                "text": "Source-linked public status history showing when each item was last checked.",
                "basis": "suggestion",
            },
        ],
        "howItWorks": [
            {
                "step": 1,
                "text": "Affected user opens the lightweight web link on their phone (no heavy app install required).",
                "basis": "suggestion",
            },
            {
                "step": 2,
                "text": "User views the latest verified status or submits a structured update for their area.",
                "basis": "suggestion",
            },
            {
                "step": 3,
                "text": "Operator desk reviews incoming entries in a clean, calm queue.",
                "basis": "suggestion",
            },
            {
                "step": 4,
                "text": "Public status board updates automatically with a clear timestamp and source note.",
                "basis": "suggestion",
            },
            {
                "step": 5,
                "text": "Local checkers verify real-world accuracy over a 30-day trial period.",
                "basis": "suggestion",
            },
        ],
        "dataNeeded": data_needed,
        "suggestedStack": [
            {"text": "Next.js + TypeScript + Tailwind CSS (free, open-source web frontend)", "basis": "suggestion"},
            {"text": "SQLite or PostgreSQL (free, open-source database)", "basis": "suggestion"},
            {"text": "Python FastAPI or Next.js API routes (free, open-source backend)", "basis": "suggestion"},
        ],
        "firstVersionScope": {
            "inV1": [
                {"text": "Core public lookup/status view and basic operator update form.", "basis": "suggestion"},
                {"text": "Mobile-friendly layout and plain-language labels.", "basis": "suggestion"},
            ],
            "outOfV1": [
                {"text": "Native iOS/Android app store builds.", "basis": "suggestion"},
                {"text": "Complex third-party ERP integrations not confirmed in the sources.", "basis": "suggestion"},
            ],
            "targetWeeks": "4-6 weeks (estimate)",
        },
        "risksAndLimits": {
            "privacy": {
                "text": "Must never publish personal names, phone numbers, or private addresses collected in reports.",
                "basis": "suggestion",
            },
            "adoption": {
                "text": "Will stall if the responsible local office does not update statuses regularly.",
                "basis": "suggestion",
            },
            "accuracy": {
                "text": "Requires periodic human checks against official notices so stale data is not mistaken for live truth.",
                "basis": "suggestion",
            },
        },
        "existingTools": existing_tools,
        "successMeasures": [
            {"text": str(item), "basis": "from_sources"} for item in checklist[:3]
        ],
        "effortWeeks": "4-6 weeks (estimate)",
        "assumptions": assumptions,
        "confidence": confidence,
    }


def enrich_candidate_card(
    conn: Any,
    fetcher: PoliteFetcher,
    card_row: dict[str, Any],
    cities_config: list[dict[str, Any]],
    ai_cfg: dict[str, Any],
) -> dict[str, Any]:
    """Run the second-step enrichment on one candidate row and save to SQLite."""
    sources = json.loads(card_row.get("sources_json") or "[]")
    existing_evidence = json.loads(card_row.get("watch_evidence_json") or "[]")

    source_records, any_full_text, read_notes = _read_source_texts_in_memory(
        fetcher, sources
    )

    location = extract_location_from_sources(card_row, source_records, cities_config)
    official_contact = find_and_verify_official_contact(fetcher, sources)

    ai_brief = _call_ai_detailed_brief(card_row, source_records, existing_evidence, ai_cfg)
    if ai_brief and isinstance(ai_brief, dict) and ai_brief.get("solutionName"):
        # Enforce lower confidence if full article text could not be read
        if not any_full_text:
            ai_brief["confidence"] = "low"
        what_could_be_built = ai_brief
    else:
        what_could_be_built = _build_grounded_fallback_brief(
            card_row, source_records, existing_evidence, any_full_text, read_notes
        )

    now = utc_now_iso()
    conn.execute(
        """
        UPDATE problem_candidates
        SET what_could_be_built_json = ?,
            location_json = ?,
            official_contact_json = ?,
            updated_at = ?
        WHERE id = ?
        """,
        (
            json.dumps(what_could_be_built, ensure_ascii=False),
            json.dumps(location, ensure_ascii=False),
            json.dumps(official_contact, ensure_ascii=False) if official_contact is not None else None,
            now,
            card_row["id"],
        ),
    )
    conn.commit()

    return {
        "id": card_row["id"],
        "title": card_row["title"],
        "whatCouldBeBuilt": what_could_be_built,
        "location": location,
        "officialContact": official_contact,
        "any_full_text_read": any_full_text,
    }
