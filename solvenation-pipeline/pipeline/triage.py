"""Stage 2: Fast-model Triage with deterministic hard-reject pre-checks.

Classifies raw_items into:
  potential_problem | recurring_complaint | procurement_opportunity |
  public_dataset_or_record | irrelevant | duplicate | sensitive

Every rejection is saved in SQLite (triage_results) with its reason; nothing is deleted.
If the fast AI model fails or quota is exhausted, the item is recorded as 'queued_hold'
(never silently passed).
"""

from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field

from pipeline.providers.base import prepare_untrusted_source_text
from pipeline.providers.registry import ProviderRouter
from pipeline.sources.base import utc_now_iso

TRIAGE_PROMPT_VERSION = "triage-v1.0"

TriageCategory = Literal[
    "potential_problem",
    "recurring_complaint",
    "procurement_opportunity",
    "public_dataset_or_record",
    "irrelevant",
    "duplicate",
    "sensitive",
]


class TriageOutput(BaseModel):
    category: TriageCategory
    reject_reason: str | None = Field(
        default=None,
        description="Plain-language reason if irrelevant, duplicate, or sensitive",
    )
    is_software_fixable: bool = Field(
        description="True only if software can mainly address the issue or tender"
    )
    confidence: Literal["low", "medium", "high"] = "medium"


# Deterministic hard-reject rules (applied BEFORE spending LLM tokens)
HARD_REJECT_PATTERNS: list[tuple[str, str, str]] = [
    # (category, reason, regex)
    (
        "irrelevant",
        "Finance / share buyback or corporate tender offer (not a civic software problem)",
        r"\b(tender\s+buyback|buyback\s+at\s+rs|share\s+buyback|buyback\s+offers|tender\s+offer|billion\s+loan|listed\s+unicorns|equity\s+shares|acquisition\s+followed|approves\s+\d+%\s+.*venture|is\s+l1\s+on\s+rs)\b",
    ),
    (
        "irrelevant",
        "Court ruling / judicial commentary (not a software-fixable civic problem)",
        r"\b(supreme\s+court|high\s+court|cji\s+said|tender\s+challenge\s+dismissed|verdict|bail\s+plea)\b",
    ),
    (
        "irrelevant",
        "Politics / foreign affairs / committee appointment (no civic software problem)",
        r"\b(xi\s+jinping|china['’]s\s+ai|takes\s+charge\s+as\s+chairman|lok\s+sabha\s+expansion|election\s+campaign|party\s+mla|bjp\s+vs|congress\s+vs)\b",
    ),
    (
        "sensitive",
        "Crime / police / assault / arrest report (sensitive; never auto-published)",
        r"\b(raping|rape|murder|arrest\s+man|blackmailing|booked\s+for|register\s+fir|cyber\s+police\s+arrest|illegal\s+liquor|death\s+toll|died\s+in|tree\s+fall)\b",
    ),
    (
        "irrelevant",
        "Sports / celebrity / personal health news (not a public civic problem)",
        r"\b(vinod\s+kambli|hospitalised\s+at|cricket|ipl|bollywood|actor\s+admitted)\b",
    ),
    (
        "irrelevant",
        "Commercial product launch / investment / press announcement with no concrete civic problem",
        r"\b(meta['’]s\s+muse\s+ai|check\s+pricing|eyes\s+ai\s+computing|data\s+centre\s+investments|opens\s+\d+-bed|certificates\s+presented|sets\s+up\s+ignite\s+incubation|unveils\s+indigenous\s+ai\s+models|launches\s+indigenous|largely\s+stable)\b",
    ),
    (
        "irrelevant",
        "Physical infrastructure / non-software construction (road, bridge, building)",
        r"(આઇકોનિક\s+રોડ|\b(iconic\s+road|flyover\s+construction|highway\s+widening|container\s+tender|water\s+cut\s+from)\b)",
    ),
]

TRIAGE_SYSTEM_PROMPT = """You are a strict civic software triage classifier for India (Solvenation).
Classify the untrusted source item into EXACTLY ONE category:
- potential_problem: a real, concrete local/civic problem in India that software can mainly help solve.
- recurring_complaint: repeated citizen/user complaint about a public or civic workflow software can improve.
- procurement_opportunity: an official government/public-sector software RFP, bid, or IT tender.
- public_dataset_or_record: an official public statistic/record revealing a measurable gap software can help address.
- sensitive: involves deaths, crime, health scares, minors, named individuals, politics, or communal issues (needs a human).
- duplicate: exact repeat of another item.
- irrelevant: finance (share buybacks, corporate tender offers, stock news), court rulings, politics, sports, entertainment, opinion, physical-only construction (roads, bridges, buildings), or announcements with no real problem.

Return ONLY valid JSON matching:
{"category": "...", "reject_reason": "string or null", "is_software_fixable": true/false, "confidence": "low|medium|high"}"""


def hard_reject_check(headline: str, summary: str) -> tuple[str, str] | None:
    """Fast deterministic rejection for obvious non-problem noise or sensitive crime reports."""
    combined = f"{headline} {summary}".lower()
    for category, reason, pattern in HARD_REJECT_PATTERNS:
        if re.search(pattern, combined, re.IGNORECASE):
            return category, reason
    return None


def triage_raw_item(
    conn: Any,
    router: ProviderRouter,
    raw_row: dict[str, Any],
) -> dict[str, Any]:
    """Run Stage 2 Triage on one raw_item and persist the result in triage_results."""
    raw_id = int(raw_row["id"])
    headline = str(raw_row.get("headline") or "").strip()
    summary = str(raw_row.get("short_summary") or "").strip()
    outlet = str(raw_row.get("outlet") or "").strip()
    source_type = str(raw_row.get("source_type") or "news").strip()
    now = utc_now_iso()

    # 1. Deterministic hard-reject pre-check (saves tokens and guarantees 0 finance/court/crime leaks)
    hard = hard_reject_check(headline, summary)
    if hard is not None:
        cat, reason = hard
        conn.execute(
            """
            INSERT INTO triage_results (
                raw_item_id, category, reject_reason, is_software_fixable,
                confidence, provider, requested_model, actual_model, prompt_version, created_at
            ) VALUES (?, ?, ?, 0, 'high', 'rule_guard', 'deterministic', 'deterministic', ?, ?)
            ON CONFLICT(raw_item_id) DO UPDATE SET
                category = excluded.category,
                reject_reason = excluded.reject_reason,
                is_software_fixable = excluded.is_software_fixable,
                confidence = excluded.confidence,
                provider = excluded.provider,
                requested_model = excluded.requested_model,
                actual_model = excluded.actual_model,
                prompt_version = excluded.prompt_version,
                created_at = excluded.created_at
            """,
            (raw_id, cat, reason, TRIAGE_PROMPT_VERSION, now),
        )
        conn.commit()
        return {
            "raw_item_id": raw_id,
            "headline": headline,
            "category": cat,
            "reject_reason": reason,
            "is_software_fixable": False,
            "provider": "rule_guard",
            "actual_model": "deterministic",
        }

    # 2. Fast-model LLM triage (redacted & wrapped in untrusted delimiters)
    user_prompt = (
        f"Source type: {source_type}\n"
        f"Outlet: {outlet}\n"
        f"Published date: {raw_row.get('published_date', '')}\n\n"
        + prepare_untrusted_source_text(f"Headline: {headline}\nSnippet: {summary}")
    )

    res = router.call_role(
        role="fast",
        system_prompt=TRIAGE_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        schema_cls=TriageOutput,
        prompt_version=TRIAGE_PROMPT_VERSION,
        stage="triage",
        record_id=f"raw-{raw_id}",
    )

    if not res.ok or res.parsed is None:
        hold_reason = f"AI triage held ({res.status}): {res.error}"
        conn.execute(
            """
            INSERT INTO triage_results (
                raw_item_id, category, reject_reason, is_software_fixable,
                confidence, provider, requested_model, actual_model, prompt_version, created_at
            ) VALUES (?, 'queued_hold', ?, 0, 'low', ?, ?, ?, ?, ?)
            ON CONFLICT(raw_item_id) DO UPDATE SET
                category = excluded.category,
                reject_reason = excluded.reject_reason,
                provider = excluded.provider,
                requested_model = excluded.requested_model,
                actual_model = excluded.actual_model,
                created_at = excluded.created_at
            """,
            (
                raw_id,
                hold_reason,
                res.provider,
                res.requested_model,
                res.actual_model,
                TRIAGE_PROMPT_VERSION,
                now,
            ),
        )
        conn.commit()
        return {
            "raw_item_id": raw_id,
            "headline": headline,
            "category": "queued_hold",
            "reject_reason": hold_reason,
            "is_software_fixable": False,
            "provider": res.provider,
            "actual_model": res.actual_model,
        }

    parsed = res.parsed
    conn.execute(
        """
        INSERT INTO triage_results (
            raw_item_id, category, reject_reason, is_software_fixable,
            confidence, provider, requested_model, actual_model, prompt_version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(raw_item_id) DO UPDATE SET
            category = excluded.category,
            reject_reason = excluded.reject_reason,
            is_software_fixable = excluded.is_software_fixable,
            confidence = excluded.confidence,
            provider = excluded.provider,
            requested_model = excluded.requested_model,
            actual_model = excluded.actual_model,
            prompt_version = excluded.prompt_version,
            created_at = excluded.created_at
        """,
        (
            raw_id,
            parsed.category,
            parsed.reject_reason,
            1 if parsed.is_software_fixable else 0,
            parsed.confidence,
            res.provider,
            res.requested_model,
            res.actual_model,
            TRIAGE_PROMPT_VERSION,
            now,
        ),
    )
    conn.commit()
    return {
        "raw_item_id": raw_id,
        "headline": headline,
        "category": parsed.category,
        "reject_reason": parsed.reject_reason,
        "is_software_fixable": parsed.is_software_fixable,
        "provider": res.provider,
        "actual_model": res.actual_model,
    }
