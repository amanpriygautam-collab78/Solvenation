"""Stage 6 (Safety & Quality in plain code) and 7 Separate Scores (0-100, never merged).

Safety checks:
- Summary-vs-title similarity < 0.80
- Cross-card idea similarity < 0.80
- Zero private PII (emails/phones/handles)
- Official contact verified on official page or null
- Source URLs valid (linkOk == True)
- Trust-tier minimum evidence (1 official OR 2 independent major outlets)
- Sensitive-topic detection (never auto-published)

7 Separate Scores (0-100, displayed as low/medium/high bands with 1-line reasons):
  Code-computed: evidence_quality, current_relevance, recurrence, verification_confidence
  AI-scored:     problem_clarity, solution_feasibility, digital_suitability
"""

from __future__ import annotations

import json
import re
from difflib import SequenceMatcher
from typing import Any

from pipeline.auto_publish import _is_sensitive_card, _passes_trust_gate
from pipeline.freshness import age_in_days
from pipeline.providers.base import prepare_untrusted_source_text
from pipeline.providers.registry import ProviderRouter
from pipeline.schemas import AIScoresOutput
from pipeline.sources.base import utc_now_iso

SCORING_PROMPT_VERSION = "scores-v1.0"

PII_EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PII_MOBILE_RE = re.compile(r"(?:\+91[\s-]?)?\b[6-9]\d{9}\b")


def score_to_band(score: int) -> str:
    if score >= 75:
        return "high"
    if score >= 45:
        return "medium"
    return "low"


def text_similarity(a: str, b: str) -> float:
    a_clean = re.sub(r"\s+", " ", (a or "").strip().lower())
    b_clean = re.sub(r"\s+", " ", (b or "").strip().lower())
    if not a_clean or not b_clean:
        return 0.0
    return SequenceMatcher(None, a_clean, b_clean).ratio()


def run_safety_checks(
    *,
    title: str,
    summary: str,
    one_line_idea: str,
    existing_ideas: list[str],
    sources: list[dict[str, Any]],
    official_contact: dict[str, Any] | None,
    row_dict: dict[str, Any],
) -> dict[str, Any]:
    """Run all Stage 6 safety & quality checks in plain code."""
    failures: list[str] = []

    # 1. Summary not >= 80% similar to title
    ts_sim = text_similarity(title, summary)
    if ts_sim >= 0.80:
        failures.append(f"summary_too_similar_to_title ({ts_sim:.2f})")

    # 2. Idea not >= 80% similar to any existing card's idea
    max_idea_sim = 0.0
    for prev in existing_ideas:
        sim = text_similarity(one_line_idea, prev)
        if sim > max_idea_sim:
            max_idea_sim = sim
    if one_line_idea.strip() and max_idea_sim >= 0.80:
        failures.append(f"idea_too_similar_to_existing_card ({max_idea_sim:.2f})")

    # 3. Privacy check: zero personal emails or mobile numbers in title/summary/idea
    text_blob = f"{title} {summary} {one_line_idea}"
    if PII_EMAIL_RE.search(text_blob) or PII_MOBILE_RE.search(text_blob):
        failures.append("pii_detected_in_card_text")

    # 4. Source URL validation
    if not sources or not all(bool(s.get("linkOk")) for s in sources):
        failures.append("source_url_not_verified_live")

    # 5. Minimum trust-tier evidence
    if not _passes_trust_gate(sources):
        failures.append("trust_tier_below_minimum")

    # 6. Sensitive-topic guard
    sensitive = _is_sensitive_card(row_dict, sources)
    if sensitive:
        failures.append("sensitive_topic_never_auto_publish")

    # 7. Official contact sanity
    if official_contact is not None and not official_contact.get("sourceUrl"):
        failures.append("unverified_official_contact")

    return {
        "passed": len(failures) == 0,
        "sensitive": sensitive,
        "title_summary_similarity": round(ts_sim, 3),
        "max_idea_similarity": round(max_idea_sim, 3),
        "failures": failures,
    }


AI_SCORE_SYSTEM = """You are a civic product evaluator for Solvenation.
Score ONLY these 3 dimensions from 0 to 100, each with a concise 1-line reason:
- problem_clarity: Is the problem concrete, specific, and understandable?
- solution_feasibility: Can a small local team build a working v1 in 4-6 weeks?
- digital_suitability: Can software mainly address the core bottleneck (not physical infrastructure)?
Return ONLY valid JSON with these exact keys:
{
  "problem_clarity": {"score": 75, "reason": "..."},
  "solution_feasibility": {"score": 70, "reason": "..."},
  "digital_suitability": {"score": 80, "reason": "..."}
}"""


def compute_seven_scores(
    conn: Any,
    router: ProviderRouter | None,
    *,
    record_id: str,
    title: str,
    summary: str,
    one_line_idea: str,
    sources: list[dict[str, Any]],
    newest_source_date: str,
    verified_claims_ratio: float,
    quote_match_ratio: float,
    recurrence_count: int = 1,
) -> dict[str, Any]:
    """Compute the 7 separate 0-100 scores (4 in code, 3 via AI) and store in record_scores."""
    # 1. Evidence quality (code)
    outlets = {str(s.get("outlet") or s.get("publisher") or "").lower() for s in sources if s}
    has_trust = _passes_trust_gate(sources)
    ev_score = min(100, (55 if has_trust else 25) + min(45, len(outlets) * 15))
    ev_reason = f"{len(outlets)} independent source(s); trust gate {'passed' if has_trust else 'not met'}."

    # 2. Current relevance (code)
    age = age_in_days(newest_source_date)
    if age <= 7:
        rel_score = 95
    elif age <= 30:
        rel_score = 78
    elif age <= 60:
        rel_score = 52
    else:
        rel_score = 20
    rel_reason = f"Newest source is {age} day(s) old."

    # 3. Recurrence (code)
    rec_score = min(100, 30 + max(0, recurrence_count - 1) * 25)
    rec_reason = f"Seen across {recurrence_count} source item(s)."

    # 4. Verification confidence (code)
    ver_score = int(round((0.6 * verified_claims_ratio + 0.4 * quote_match_ratio) * 100))
    ver_reason = f"{int(verified_claims_ratio * 100)}% claims supported; {int(quote_match_ratio * 100)}% exact quotes matched by code."

    # 5-7. AI-scored clarity, feasibility, digital suitability (with safe fallback to 0/low if AI unavailable)
    clarity_score, clarity_reason = 0, "Pending AI scoring."
    feas_score, feas_reason = 0, "Pending AI scoring."
    dig_score, dig_reason = 0, "Pending AI scoring."

    if router is not None:
        user_prompt = prepare_untrusted_source_text(
            f"Title: {title}\nSummary: {summary}\nIdea: {one_line_idea}"
        )
        res = router.call_role(
            role="fast",
            system_prompt=AI_SCORE_SYSTEM,
            user_prompt=user_prompt,
            schema_cls=AIScoresOutput,
            prompt_version=SCORING_PROMPT_VERSION,
            stage="scoring",
            record_id=record_id,
        )
        if res.ok and res.parsed is not None:
            clarity_score = res.parsed.problem_clarity.score
            clarity_reason = res.parsed.problem_clarity.reason
            feas_score = res.parsed.solution_feasibility.score
            feas_reason = res.parsed.solution_feasibility.reason
            dig_score = res.parsed.digital_suitability.score
            dig_reason = res.parsed.digital_suitability.reason

    now = utc_now_iso()
    conn.execute(
        """
        INSERT INTO record_scores (
            record_id,
            evidence_quality, evidence_quality_reason,
            problem_clarity, problem_clarity_reason,
            current_relevance, current_relevance_reason,
            recurrence, recurrence_reason,
            solution_feasibility, solution_feasibility_reason,
            digital_suitability, digital_suitability_reason,
            verification_confidence, verification_confidence_reason,
            updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(record_id) DO UPDATE SET
            evidence_quality = excluded.evidence_quality,
            evidence_quality_reason = excluded.evidence_quality_reason,
            problem_clarity = excluded.problem_clarity,
            problem_clarity_reason = excluded.problem_clarity_reason,
            current_relevance = excluded.current_relevance,
            current_relevance_reason = excluded.current_relevance_reason,
            recurrence = excluded.recurrence,
            recurrence_reason = excluded.recurrence_reason,
            solution_feasibility = excluded.solution_feasibility,
            solution_feasibility_reason = excluded.solution_feasibility_reason,
            digital_suitability = excluded.digital_suitability,
            digital_suitability_reason = excluded.digital_suitability_reason,
            verification_confidence = excluded.verification_confidence,
            verification_confidence_reason = excluded.verification_confidence_reason,
            updated_at = excluded.updated_at
        """,
        (
            record_id,
            ev_score, ev_reason,
            clarity_score, clarity_reason,
            rel_score, rel_reason,
            rec_score, rec_reason,
            feas_score, feas_reason,
            dig_score, dig_reason,
            ver_score, ver_reason,
            now,
        ),
    )
    conn.commit()

    return {
        "evidence_quality": {"score": ev_score, "band": score_to_band(ev_score), "reason": ev_reason},
        "problem_clarity": {"score": clarity_score, "band": score_to_band(clarity_score), "reason": clarity_reason},
        "current_relevance": {"score": rel_score, "band": score_to_band(rel_score), "reason": rel_reason},
        "recurrence": {"score": rec_score, "band": score_to_band(rec_score), "reason": rec_reason},
        "solution_feasibility": {"score": feas_score, "band": score_to_band(feas_score), "reason": feas_reason},
        "digital_suitability": {"score": dig_score, "band": score_to_band(dig_score), "reason": dig_reason},
        "verification_confidence": {"score": ver_score, "band": score_to_band(ver_score), "reason": ver_reason},
    }
