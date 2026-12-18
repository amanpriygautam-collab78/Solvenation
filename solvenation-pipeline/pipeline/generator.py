"""Stage 4: Structured Problem Statement & Procurement Opportunity generation + live card mapper.

Rules enforced:
- Main model generates strictly typed JSON (ProblemStatementOutput or ProcurementOpportunityOutput).
- Never defaults city to 'India' and never defaults topic when unknown.
- 'What could be built' must be tailored to THIS story with >= 2 concrete details from the source.
- The model may reject ('software cannot mainly fix this' or 'not a software tender').
- Procurement Opportunities are mapped as 'Open tender' with official notice link and never imply
  Solvenation awards government contracts.
"""

from __future__ import annotations

import hashlib
import json
import re
from typing import Any

from pipeline.providers.base import prepare_untrusted_source_text
from pipeline.providers.registry import ProviderRouter
from pipeline.schemas import ProcurementOpportunityOutput, ProblemStatementOutput
from pipeline.sources.base import to_iso_utc, utc_now_iso

PROBLEM_PROMPT_VERSION = "problem-gen-v1.0"
PROCUREMENT_PROMPT_VERSION = "procurement-gen-v1.0"

PROBLEM_GEN_SYSTEM = """You are a civic software architect for Solvenation (India).
Generate a structured, evidence-backed Problem Statement ONLY from the untrusted source text and analysis.
Strict rules:
- NEVER invent facts, numbers, locations, organisations, contacts, or links.
- NEVER output "India" as location_text; use null if not stated in sources.
- NEVER guess a topic if unclear; use null (allowed topics ONLY: "Health", "Farming", "Education", "Small business", "City services", "Safety and transparency").
- Break all key statements into individual 'claims', each tagged "fact" (strictly from source) or "suggestion" (AI idea).
- Your 'one_line_idea' and 'potential_digital_solutions' MUST be tailored to THIS specific story and cite at least 2 concrete details from the source in 'concrete_source_details_used' (never generic templates).
- If software cannot mainly solve this problem, set rejected_not_software=true with reject_reason.
Return ONLY valid JSON with these exact keys:
{
  "rejected_not_software": false,
  "reject_reason": null,
  "title": "concise plain English title",
  "description": "2-3 sentence summary grounded strictly in source",
  "topic": "City services",
  "who_is_affected": ["..."],
  "location_text": null,
  "location_level": null,
  "supporting_evidence": ["..."],
  "why_it_matters": "...",
  "one_line_idea": "story-specific software idea",
  "potential_digital_solutions": ["..."],
  "concrete_source_details_used": ["detail 1 from source", "detail 2 from source"],
  "suggested_deliverables": ["..."],
  "existing_solutions": ["..."],
  "technical_feasibility": "...",
  "constraints_and_dependencies": ["..."],
  "uncertainties": ["..."],
  "evidence_confidence": "low",
  "evidence_confidence_reason": "...",
  "what_counts_as_fixed": ["item 1", "item 2", "item 3"],
  "claims": [
    {"claim_key": "c1", "text": "verbatim-grounded factual statement from source", "tag": "fact"}
  ]
}"""

PROCUREMENT_GEN_SYSTEM = """You are a civic procurement analyst for Solvenation (India).
Extract a structured Procurement Opportunity ONLY if this is an official public-sector SOFTWARE / IT tender or RFP.
The word "tender" alone is NOT enough (reject share buybacks, civil construction, physical goods).
NEVER invent authority, estimated value, deadline, or submission links — unknown = null.
NEVER output "India" as location_text.
Break factual statements into 'claims' tagged "fact".
Return ONLY valid JSON with these exact keys:
{
  "is_software_tender": true,
  "reject_reason": null,
  "title": "tender title",
  "authority": "issuing public authority",
  "scope": "2-3 sentence software scope from source",
  "requirements": ["..."],
  "estimated_value_as_stated": null,
  "deadline": null,
  "eligibility": ["..."],
  "submission_process": null,
  "document_link": null,
  "topic": "City services",
  "location_text": null,
  "location_level": null,
  "claims": [
    {"claim_key": "c1", "text": "factual statement from tender source", "tag": "fact"}
  ]
}"""


def _make_record_id(prefix: str, raw_id: int, title: str) -> str:
    h = hashlib.sha1(f"{prefix}:{raw_id}:{title.lower()}".encode("utf-8")).hexdigest()[:8]
    return f"{prefix}-{h}"


def _make_slug(title: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    return slug[:64] or "record"


def _clean_location(loc: str | None) -> str | None:
    val = (loc or "").strip()
    if val.lower() in ("", "india", "not specified", "not specified in sources", "unknown", "n/a", "none"):
        return None
    return val


def generate_problem_statement(
    conn: Any,
    router: ProviderRouter,
    raw_row: dict[str, Any],
    analysis_dict: dict[str, Any],
) -> dict[str, Any]:
    """Generate a Problem Statement via the main model and persist to generated_records + claims."""
    raw_id = int(raw_row["id"])
    now = utc_now_iso()

    user_prompt = (
        f"Source URL: {raw_row.get('final_url') or raw_row.get('url')}\n"
        f"Outlet: {raw_row.get('outlet')}\n"
        f"Published: {raw_row.get('published_date')}\n"
        f"Stage 3 Analysis: {json.dumps(analysis_dict, ensure_ascii=False)}\n\n"
        + prepare_untrusted_source_text(
            f"Headline: {raw_row.get('headline', '')}\nSnippet: {raw_row.get('short_summary', '')}"
        )
    )

    res = router.call_role(
        role="main",
        system_prompt=PROBLEM_GEN_SYSTEM,
        user_prompt=user_prompt,
        schema_cls=ProblemStatementOutput,
        prompt_version=PROBLEM_PROMPT_VERSION,
        stage="problem_generation",
        record_id=f"raw-{raw_id}",
    )

    if not res.ok or res.parsed is None:
        return {"ok": False, "status": "hold", "error": res.error, "raw_item_id": raw_id}

    out = res.parsed
    out.location_text = _clean_location(out.location_text)
    if out.location_text is None:
        out.location_level = None

    rec_id = _make_record_id("prob", raw_id, out.title)
    rec_status = "rejected" if out.rejected_not_software else "pending"
    reject_reason = out.reject_reason

    # Enforce >= 2 concrete source details for non-rejected Problem Statements
    if rec_status == "pending" and len(out.concrete_source_details_used) < 2:
        rec_status = "held"
        reject_reason = "Generated solution lacked >= 2 concrete details from the source"

    conn.execute(
        """
        INSERT INTO generated_records (
            id, raw_item_id, record_type, status, reject_reason, payload_json,
            provider, requested_model, actual_model, prompt_version, created_at, updated_at
        ) VALUES (?, ?, 'problem_statement', ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            status = excluded.status,
            reject_reason = excluded.reject_reason,
            payload_json = excluded.payload_json,
            actual_model = excluded.actual_model,
            updated_at = excluded.updated_at
        """,
        (
            rec_id,
            raw_id,
            rec_status,
            reject_reason,
            out.model_dump_json(),
            res.provider,
            res.requested_model,
            res.actual_model,
            PROBLEM_PROMPT_VERSION,
            now,
            now,
        ),
    )

    # Persist individual claims for Stage 5 verification
    conn.execute("DELETE FROM claims WHERE record_id = ?", (rec_id,))
    src_url = str(raw_row.get("final_url") or raw_row.get("url") or "")
    for cl in out.claims:
        conn.execute(
            """
            INSERT INTO claims (
                record_id, claim_key, text, tag, source_url, verdict,
                quote_verified_by_code, entity_match_ok, created_at
            ) VALUES (?, ?, ?, ?, ?, 'pending', 0, 0, ?)
            """,
            (rec_id, cl.claim_key, cl.text, cl.tag, cl.source_url or src_url, now),
        )
    conn.commit()

    return {
        "ok": True,
        "record_id": rec_id,
        "record_type": "problem_statement",
        "status": rec_status,
        "reject_reason": reject_reason,
        "actual_model": res.actual_model,
        "claims_count": len(out.claims),
        "payload": out.model_dump(),
    }


def generate_procurement_opportunity(
    conn: Any,
    router: ProviderRouter,
    raw_row: dict[str, Any],
    analysis_dict: dict[str, Any],
) -> dict[str, Any]:
    """Generate a Procurement Opportunity (Open tender) via the main model."""
    raw_id = int(raw_row["id"])
    now = utc_now_iso()

    user_prompt = (
        f"Source URL: {raw_row.get('final_url') or raw_row.get('url')}\n"
        f"Outlet: {raw_row.get('outlet')}\n"
        f"Published: {raw_row.get('published_date')}\n"
        f"Stage 3 Analysis: {json.dumps(analysis_dict, ensure_ascii=False)}\n\n"
        + prepare_untrusted_source_text(
            f"Headline: {raw_row.get('headline', '')}\nSnippet: {raw_row.get('short_summary', '')}"
        )
    )

    res = router.call_role(
        role="main",
        system_prompt=PROCUREMENT_GEN_SYSTEM,
        user_prompt=user_prompt,
        schema_cls=ProcurementOpportunityOutput,
        prompt_version=PROCUREMENT_PROMPT_VERSION,
        stage="procurement_generation",
        record_id=f"raw-{raw_id}",
    )

    if not res.ok or res.parsed is None:
        return {"ok": False, "status": "hold", "error": res.error, "raw_item_id": raw_id}

    out = res.parsed
    out.location_text = _clean_location(out.location_text)
    if out.location_text is None:
        out.location_level = None

    rec_id = _make_record_id("tend", raw_id, out.title)
    rec_status = "pending" if out.is_software_tender else "rejected"

    conn.execute(
        """
        INSERT INTO generated_records (
            id, raw_item_id, record_type, status, reject_reason, payload_json,
            provider, requested_model, actual_model, prompt_version, created_at, updated_at
        ) VALUES (?, ?, 'procurement_opportunity', ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
            status = excluded.status,
            reject_reason = excluded.reject_reason,
            payload_json = excluded.payload_json,
            actual_model = excluded.actual_model,
            updated_at = excluded.updated_at
        """,
        (
            rec_id,
            raw_id,
            rec_status,
            out.reject_reason,
            out.model_dump_json(),
            res.provider,
            res.requested_model,
            res.actual_model,
            PROCUREMENT_PROMPT_VERSION,
            now,
            now,
        ),
    )

    conn.execute("DELETE FROM claims WHERE record_id = ?", (rec_id,))
    src_url = str(raw_row.get("final_url") or raw_row.get("url") or "")
    for cl in out.claims:
        conn.execute(
            """
            INSERT INTO claims (
                record_id, claim_key, text, tag, source_url, verdict,
                quote_verified_by_code, entity_match_ok, created_at
            ) VALUES (?, ?, ?, ?, ?, 'pending', 0, 0, ?)
            """,
            (rec_id, cl.claim_key, cl.text, cl.tag, cl.source_url or src_url, now),
        )
    conn.commit()

    return {
        "ok": True,
        "record_id": rec_id,
        "record_type": "procurement_opportunity",
        "status": rec_status,
        "reject_reason": out.reject_reason,
        "actual_model": res.actual_model,
        "claims_count": len(out.claims),
        "payload": out.model_dump(),
    }


def map_record_to_live_card(
    record_row: dict[str, Any],
    raw_row: dict[str, Any],
    *,
    review_status: str = "human_checked",
    published_at: str | None = None,
    paused_reason: str | None = None,
) -> dict[str, Any]:
    """Map either ProblemStatement or ProcurementOpportunity to the existing Next.js live card format."""
    payload = json.loads(record_row["payload_json"])
    rec_type = record_row["record_type"]
    created_iso = to_iso_utc(record_row.get("created_at"))
    pub_iso = to_iso_utc(published_at or created_iso)
    src_url = str(raw_row.get("final_url") or raw_row.get("url") or "")

    loc_text = _clean_location(payload.get("location_text")) or "Not specified in sources"
    loc_level = payload.get("location_level") if loc_text != "Not specified in sources" else None

    source_entry = {
        "id": "src-1",
        "type": "tender" if rec_type == "procurement_opportunity" else str(raw_row.get("source_type") or "news"),
        "title": str(raw_row.get("headline") or payload["title"]),
        "outlet": str(raw_row.get("outlet") or "Public source"),
        "publisher": str(raw_row.get("outlet") or "Public source"),
        "date": to_iso_utc(raw_row.get("published_date")),
        "url": str(raw_row.get("url") or src_url),
        "finalUrl": src_url,
        "linkOk": bool(raw_row.get("link_ok", 1)),
        "checkedAt": to_iso_utc(raw_row.get("checked_at") or created_iso),
    }

    card: dict[str, Any] = {
        "id": record_row["id"],
        "slug": _make_slug(payload["title"]),
        "recordType": "open_tender" if rec_type == "procurement_opportunity" else "problem",
        "title": payload["title"],
        "summary": payload.get("scope") if rec_type == "procurement_opportunity" else payload.get("description", ""),
        "topic": payload.get("topic") or "Not specified in sources",
        "city": loc_text,
        "state": "",
        "status": "Spotted",
        "whoPays": payload.get("authority") if rec_type == "procurement_opportunity" else "Funder wanted",
        "oneLineIdea": (
            f"Official software tender by {payload.get('authority', 'public authority')}"
            if rec_type == "procurement_opportunity"
            else payload.get("one_line_idea", "")
        ),
        "brief": {
            "fullPlan": payload.get("scope", "") if rec_type == "procurement_opportunity" else payload.get("why_it_matters", ""),
            "localNotes": f"Location as reported: {loc_text}",
        },
        "whatCountsAsFixed": (
            (payload.get("requirements") or ["Official tender deliverables as published"])[:3]
            if rec_type == "procurement_opportunity"
            else (payload.get("what_counts_as_fixed") or ["Verified working software against source criteria"])[:3]
        ),
        "sources": [source_entry],
        "statusHistory": [
            {"id": f"ev-{record_row['id']}-1", "status": "Spotted", "date": created_iso, "note": "Extracted from verified public source."}
        ],
        "location": {"text": loc_text, "level": loc_level, "sourceUrl": src_url or None},
        "officialContact": None,
        "verified": True,
        "sensitive": False,
        "reviewStatus": review_status,
        "publishedAt": pub_iso,
        "pausedReason": paused_reason,
        "approvedAt": pub_iso,
        "checkedAt": created_iso,
        "createdAt": created_iso,
    }

    if rec_type == "procurement_opportunity":
        card["procurement"] = {
            "authority": payload.get("authority"),
            "scope": payload.get("scope"),
            "requirements": payload.get("requirements", []),
            "estimatedValueAsStated": payload.get("estimated_value_as_stated"),
            "deadline": payload.get("deadline"),
            "eligibility": payload.get("eligibility", []),
            "submissionProcess": payload.get("submission_process"),
            "documentLink": payload.get("document_link") or src_url,
        }

    return card


def bridge_verified_records_to_candidates(conn: Any) -> int:
    """Promote Stage 5 verified generated_records into problem_candidates (review_status='pending')
    so they appear in Admin Screen 1 for human approval without losing full traceability.
    """
    rows = conn.execute(
        """
        SELECT g.*, r.url AS r_url, r.final_url AS r_final_url, r.outlet AS r_outlet,
               r.source_type AS r_type, r.published_date AS r_date, r.headline AS r_headline,
               r.link_ok AS r_link_ok, r.checked_at AS r_checked_at
        FROM generated_records g
        JOIN raw_items r ON r.id = g.raw_item_id
        WHERE g.status = 'verified'
        """
    ).fetchall()

    inserted = 0
    now = utc_now_iso()
    for gr in rows:
        gr_d = dict(gr)
        exists = conn.execute(
            "SELECT 1 FROM problem_candidates WHERE id = ?", (gr_d["id"],)
        ).fetchone()
        if exists:
            continue

        raw_stub = {
            "url": gr_d["r_url"],
            "final_url": gr_d["r_final_url"],
            "outlet": gr_d["r_outlet"],
            "source_type": gr_d["r_type"],
            "published_date": gr_d["r_date"],
            "headline": gr_d["r_headline"],
            "link_ok": gr_d["r_link_ok"],
            "checked_at": gr_d["r_checked_at"],
        }
        card = map_record_to_live_card(gr_d, raw_stub)
        loc_json = json.dumps(card["location"], ensure_ascii=False)

        conn.execute(
            """
            INSERT INTO problem_candidates (
                id, slug, review_status, problem_status, title, summary, topic,
                city, state, who_pays, one_line_idea, what_counts_as_fixed_json,
                brief_json, sources_json, score_digital, score_buildable,
                score_payable, score_confirmed, score_total, verified, sensitive,
                newest_source_date, location_json, created_at, updated_at
            ) VALUES (?, ?, 'pending', 'Spotted', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 2, 2, 2, 1, 7, 1, 0, ?, ?, ?, ?)
            """,
            (
                card["id"],
                card["slug"],
                card["title"],
                card["summary"],
                card["topic"],
                card["city"],
                card["state"],
                card["whoPays"],
                card["oneLineIdea"],
                json.dumps(card["whatCountsAsFixed"], ensure_ascii=False),
                json.dumps(card["brief"], ensure_ascii=False),
                json.dumps(card["sources"], ensure_ascii=False),
                str(gr_d["r_date"])[:10],
                loc_json,
                now,
                now,
            ),
        )
        inserted += 1

    conn.commit()
    return inserted
