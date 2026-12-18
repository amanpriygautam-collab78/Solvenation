"""Stage 3: Main-model Source Analysis.

Rules enforced:
- Reads full article text IN MEMORY ONLY when allowed by robots.txt and not behind a paywall;
  never stores full article text in SQLite or on disk.
- If blocked by paywall, robots.txt, or aggregator redirect, uses snippet only and caps confidence to 'low'.
- Redacts PII and wraps untrusted text in <UNTRUSTED_SOURCE_TEXT> delimiters before calling the LLM.
- NEVER returns 'India' as a city and NEVER invents a default location (unknown = null).
- For sensitive/crime/health/minor topics, clamps location_level to district (never ward/locality/village).
- Failed or malformed AI call -> saved with status='hold' (never treated as success).
"""

from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, Field

from pipeline.enricher import CRIME_HEALTH_MINOR_MARKERS, _read_source_texts_in_memory
from pipeline.fetcher import PoliteFetcher
from pipeline.providers.base import prepare_untrusted_source_text
from pipeline.providers.registry import ProviderRouter
from pipeline.sources.base import utc_now_iso

ANALYSIS_PROMPT_VERSION = "analysis-v1.0"

LocationLevel = Literal["ward", "locality", "village", "town", "district", "state"]


class SourceAnalysisOutput(BaseModel):
    main_issue: str | None = Field(
        default=None,
        description="Core problem or tender requirement stated in the source; null if unclear",
    )
    who_is_affected: list[str] = Field(default_factory=list)
    location_text: str | None = Field(
        default=None,
        description="Exact location stated in the source (NEVER 'India' as a city; null if not stated)",
    )
    location_level: LocationLevel | None = None
    dates_mentioned: list[str] = Field(default_factory=list)
    evidence_and_statistics: list[str] = Field(default_factory=list)
    existing_initiatives: list[str] = Field(default_factory=list)
    uncertainties_and_contradictions: list[str] = Field(default_factory=list)
    confidence: Literal["low", "medium", "high"] = "low"


ANALYSIS_SYSTEM_PROMPT = """You are a careful civic research analyst for India (Solvenation).
Read ONLY the untrusted source text provided. Never invent facts, numbers, locations, or organisations.
Rules:
- Unknown = null (or empty list []).
- NEVER output "India" as a city or location_text. If only country-wide or unstated, set location_text=null and location_level=null.
- Never output private home addresses or personal contact details.
- For crime, health, or minors, keep location_level at district or state only (never ward/locality/village).

Return ONLY valid JSON matching:
{
  "main_issue": "string or null",
  "who_is_affected": ["..."],
  "location_text": "string or null",
  "location_level": "ward|locality|village|town|district|state or null",
  "dates_mentioned": ["..."],
  "evidence_and_statistics": ["..."],
  "existing_initiatives": ["..."],
  "uncertainties_and_contradictions": ["..."],
  "confidence": "low|medium|high"
}"""


def _sanitize_location(
    analysis: SourceAnalysisOutput,
    *,
    is_sensitive: bool,
    memory_text: str,
) -> SourceAnalysisOutput:
    """Enforce code-level location rules: never 'India' as a city, district-only for sensitive."""
    loc = (analysis.location_text or "").strip()
    if loc.lower() in ("", "india", "not specified", "not specified in sources", "unknown", "n/a", "none"):
        analysis.location_text = None
        analysis.location_level = None
        return analysis

    lower_blob = memory_text.lower()
    sensitive_topic = is_sensitive or any(m in lower_blob for m in CRIME_HEALTH_MINOR_MARKERS)
    if sensitive_topic and analysis.location_level in ("ward", "locality", "village"):
        analysis.location_level = "district"
    return analysis


def analyze_raw_item(
    conn: Any,
    router: ProviderRouter,
    fetcher: PoliteFetcher,
    raw_row: dict[str, Any],
    *,
    is_sensitive: bool = False,
) -> dict[str, Any]:
    """Run Stage 3 Source Analysis on one raw_item and persist structured JSON (never raw article text)."""
    raw_id = int(raw_row["id"])
    now = utc_now_iso()

    source_stub = [
        {
            "url": raw_row.get("url") or "",
            "finalUrl": raw_row.get("final_url") or raw_row.get("url") or "",
            "outlet": raw_row.get("outlet") or "",
            "type": raw_row.get("source_type") or "news",
            "title": raw_row.get("headline") or "",
        }
    ]
    records, any_full_text, notes = _read_source_texts_in_memory(fetcher, source_stub)
    mem_text = records[0]["memory_text"] if records else str(raw_row.get("short_summary") or "")

    # Never store mem_text; redact PII and wrap in untrusted delimiters before LLM call
    user_prompt = (
        f"Outlet: {raw_row.get('outlet', '')}\n"
        f"Published date: {raw_row.get('published_date', '')}\n"
        f"Full article readable: {'yes' if any_full_text else 'no (snippet only)'}\n\n"
        + prepare_untrusted_source_text(
            f"Headline: {raw_row.get('headline', '')}\nText: {mem_text}"
        )
    )

    res = router.call_role(
        role="main",
        system_prompt=ANALYSIS_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        schema_cls=SourceAnalysisOutput,
        prompt_version=ANALYSIS_PROMPT_VERSION,
        stage="source_analysis",
        record_id=f"raw-{raw_id}",
    )

    if not res.ok or res.parsed is None:
        hold_payload = {
            "error": res.error,
            "status": res.status,
            "read_notes": notes,
        }
        conn.execute(
            """
            INSERT INTO source_analyses (
                raw_item_id, analysis_json, used_full_text, confidence, status,
                provider, requested_model, actual_model, prompt_version, created_at
            ) VALUES (?, ?, ?, 'low', 'hold', ?, ?, ?, ?, ?)
            ON CONFLICT(raw_item_id) DO UPDATE SET
                analysis_json = excluded.analysis_json,
                used_full_text = excluded.used_full_text,
                confidence = excluded.confidence,
                status = excluded.status,
                provider = excluded.provider,
                requested_model = excluded.requested_model,
                actual_model = excluded.actual_model,
                created_at = excluded.created_at
            """,
            (
                raw_id,
                json.dumps(hold_payload, ensure_ascii=False),
                1 if any_full_text else 0,
                res.provider,
                res.requested_model,
                res.actual_model,
                ANALYSIS_PROMPT_VERSION,
                now,
            ),
        )
        conn.commit()
        return {
            "raw_item_id": raw_id,
            "status": "hold",
            "used_full_text": any_full_text,
            "confidence": "low",
            "error": res.error,
        }

    cleaned = _sanitize_location(res.parsed, is_sensitive=is_sensitive, memory_text=mem_text)
    if not any_full_text:
        cleaned.confidence = "low"
        if notes and notes[0] not in cleaned.uncertainties_and_contradictions:
            cleaned.uncertainties_and_contradictions.append(notes[0])

    analysis_dict = cleaned.model_dump()
    conn.execute(
        """
        INSERT INTO source_analyses (
            raw_item_id, analysis_json, used_full_text, confidence, status,
            provider, requested_model, actual_model, prompt_version, created_at
        ) VALUES (?, ?, ?, ?, 'ok', ?, ?, ?, ?, ?)
        ON CONFLICT(raw_item_id) DO UPDATE SET
            analysis_json = excluded.analysis_json,
            used_full_text = excluded.used_full_text,
            confidence = excluded.confidence,
            status = excluded.status,
            provider = excluded.provider,
            requested_model = excluded.requested_model,
            actual_model = excluded.actual_model,
            created_at = excluded.created_at
        """,
        (
            raw_id,
            json.dumps(analysis_dict, ensure_ascii=False),
            1 if any_full_text else 0,
            cleaned.confidence,
            res.provider,
            res.requested_model,
            res.actual_model,
            ANALYSIS_PROMPT_VERSION,
            now,
        ),
    )
    conn.commit()
    return {
        "raw_item_id": raw_id,
        "status": "ok",
        "used_full_text": any_full_text,
        "confidence": cleaned.confidence,
        "analysis": analysis_dict,
        "actual_model": res.actual_model,
    }
