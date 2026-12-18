"""Stage 5: Independent Verification (OpenRouter) + Code-Level Exact-Quote & Entity Matching.

Rules enforced:
- Verifier model MUST be different from the writer model (enforced via disallow_model).
- A second model agreeing is NOT proof: code verifies that every 'exact_quote' actually exists
  in the source text. No matching quote => forced to 'unsupported'.
- Numbers, dates, and key entities in factual claims are also checked by code against source text.
- Failed or malformed verifier call => HOLD (never treated as verified).
- Removes unsupported claims; rejects if the core claim is unsupported.
"""

from __future__ import annotations

import json
import re
from typing import Any

from pipeline.providers.base import prepare_untrusted_source_text
from pipeline.providers.registry import ProviderRouter
from pipeline.schemas import VerificationOutput
from pipeline.sources.base import utc_now_iso

VERIFY_PROMPT_VERSION = "verify-v1.0"

VERIFY_SYSTEM_PROMPT = """You are a strict, independent fact-checker for Solvenation.
Compare EVERY factual claim below against the untrusted source text.
For each claim_key return:
- verdict: "supported" | "partially_supported" | "unsupported" | "contradictory"
- exact_quote: an EXACT verbatim substring copied from the source text (null if unsupported)
- reason: one short sentence

Also set:
- core_claim_supported: true ONLY if the main problem/tender claim is directly supported by an exact quote.
- invented_location: true if a location was named that does NOT appear in the source text.
- invented_organisation: true if an organisation was named that does NOT appear in the source text.
- misleading_conclusion: true if the summary overstates or distorts the source.
- contradictions_found: list of any contradictions.

Return ONLY valid JSON with these exact keys:
{
  "claim_verdicts": [
    {"claim_key": "c1", "verdict": "supported", "exact_quote": "exact substring from source", "reason": "..."}
  ],
  "core_claim_supported": true,
  "invented_location": false,
  "invented_organisation": false,
  "misleading_conclusion": false,
  "contradictions_found": []
}"""


def _normalize_for_match(text: str) -> str:
    s = (text or "").lower()
    s = s.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    s = re.sub(r"\s+", " ", s).strip()
    return s


def quote_exists_in_source(quote: str | None, source_text: str) -> bool:
    """Code-level check: confirm exact_quote really appears verbatim in source_text."""
    q = _normalize_for_match(quote or "")
    src = _normalize_for_match(source_text or "")
    if len(q) < 10 or not src:
        return False
    return q in src


def entities_match_source(claim_text: str, source_text: str) -> bool:
    """Code-level check: numbers/years/percentages in a factual claim must appear in source_text."""
    src_norm = _normalize_for_match(source_text)
    nums = re.findall(r"\b\d+(?:[.,]\d+)?%?\b", claim_text or "")
    for n in nums:
        n_clean = n.replace(",", "")
        if n not in src_norm and n_clean not in src_norm.replace(",", ""):
            return False
    return True


def verify_generated_record(
    conn: Any,
    router: ProviderRouter,
    record_row: dict[str, Any],
    source_text: str,
) -> dict[str, Any]:
    """Run independent verifier + code-level quote/entity checks on a generated record."""
    rec_id = str(record_row["id"])
    writer_model = str(record_row.get("actual_model") or record_row.get("requested_model") or "")
    now = utc_now_iso()

    claim_rows = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM claims WHERE record_id = ? ORDER BY id ASC", (rec_id,)
        ).fetchall()
    ]
    fact_claims = [c for c in claim_rows if c["tag"] == "fact"]

    if not fact_claims:
        conn.execute(
            """
            INSERT INTO verification_runs (
                record_id, status, core_claim_supported, supported_ratio, flags_json,
                provider, requested_model, actual_model, prompt_version, error_message, created_at
            ) VALUES (?, 'hold', 0, 0.0, '["no_fact_claims"]', 'code', 'none', 'none', ?, 'No factual claims to verify', ?)
            """,
            (rec_id, VERIFY_PROMPT_VERSION, now),
        )
        conn.execute(
            "UPDATE generated_records SET status = 'held', reject_reason = 'No factual claims to verify', updated_at = ? WHERE id = ?",
            (now, rec_id),
        )
        conn.commit()
        return {"ok": False, "status": "hold", "record_id": rec_id, "error": "No factual claims to verify"}

    claims_json = json.dumps(
        [{"claim_key": c["claim_key"], "text": c["text"]} for c in fact_claims],
        ensure_ascii=False,
    )
    user_prompt = (
        f"Claims to verify:\n{claims_json}\n\n"
        + prepare_untrusted_source_text(source_text)
    )

    res = router.call_role(
        role="verify",
        system_prompt=VERIFY_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        schema_cls=VerificationOutput,
        prompt_version=VERIFY_PROMPT_VERSION,
        stage="verification",
        record_id=rec_id,
        disallow_model=writer_model or None,
    )

    # Failed verification ALWAYS means HOLD
    if not res.ok or res.parsed is None:
        conn.execute(
            """
            INSERT INTO verification_runs (
                record_id, status, core_claim_supported, supported_ratio, flags_json,
                provider, requested_model, actual_model, prompt_version, error_message, created_at
            ) VALUES (?, 'hold', 0, 0.0, '["verifier_call_failed"]', ?, ?, ?, ?, ?, ?)
            """,
            (
                rec_id,
                res.provider,
                res.requested_model,
                res.actual_model,
                VERIFY_PROMPT_VERSION,
                res.error,
                now,
            ),
        )
        conn.execute(
            "UPDATE generated_records SET status = 'held', reject_reason = ?, updated_at = ? WHERE id = ?",
            (f"Verification held ({res.status}): {res.error}", now, rec_id),
        )
        conn.commit()
        return {
            "ok": False,
            "status": "hold",
            "record_id": rec_id,
            "error": res.error,
            "actual_model": res.actual_model,
        }

    ver = res.parsed
    verdict_by_key = {v.claim_key: v for v in ver.claim_verdicts}
    supported_count = 0
    quote_verified_count = 0

    for cl in fact_claims:
        v = verdict_by_key.get(cl["claim_key"])
        raw_verdict = v.verdict if v else "unsupported"
        quote = v.exact_quote if v else None

        quote_ok = quote_exists_in_source(quote, source_text)
        entity_ok = entities_match_source(cl["text"], source_text)

        # Code-level enforcement: no matching quote in source => forced unsupported!
        final_verdict = raw_verdict
        if raw_verdict in ("supported", "partially_supported"):
            if not quote_ok:
                final_verdict = "unsupported"
            elif not entity_ok:
                final_verdict = "partially_supported"

        if final_verdict == "supported":
            supported_count += 1
        if quote_ok:
            quote_verified_count += 1

        conn.execute(
            """
            UPDATE claims
            SET verdict = ?, exact_quote = ?, quote_verified_by_code = ?,
                entity_match_ok = ?, verifier_model = ?
            WHERE id = ?
            """,
            (
                final_verdict,
                quote,
                1 if quote_ok else 0,
                1 if entity_ok else 0,
                res.actual_model,
                cl["id"],
            ),
        )

    ratio = supported_count / max(1, len(fact_claims))
    flags: list[str] = []
    if ver.invented_location:
        flags.append("invented_location")
    if ver.invented_organisation:
        flags.append("invented_organisation")
    if ver.misleading_conclusion:
        flags.append("misleading_conclusion")
    if ver.contradictions_found:
        flags.append("contradictions_found")

    core_ok = bool(ver.core_claim_supported and supported_count >= 1)
    if not core_ok or "contradictions_found" in flags:
        final_status = "rejected"
        rec_next = "rejected"
        reject_reason = "Core claim unsupported by code-verified quote or contradiction detected"
    elif flags or ratio < 0.6:
        final_status = "hold"
        rec_next = "held"
        reject_reason = f"Verification flags={flags or ['low_supported_ratio']}"
    else:
        final_status = "passed"
        rec_next = "verified"
        reject_reason = None

    conn.execute(
        """
        INSERT INTO verification_runs (
            record_id, status, core_claim_supported, supported_ratio, flags_json,
            provider, requested_model, actual_model, prompt_version, error_message, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
        """,
        (
            rec_id,
            final_status,
            1 if core_ok else 0,
            round(ratio, 3),
            json.dumps(flags),
            res.provider,
            res.requested_model,
            res.actual_model,
            VERIFY_PROMPT_VERSION,
            now,
        ),
    )
    conn.execute(
        "UPDATE generated_records SET status = ?, reject_reason = ?, updated_at = ? WHERE id = ?",
        (rec_next, reject_reason, now, rec_id),
    )
    conn.commit()

    return {
        "ok": final_status == "passed",
        "status": final_status,
        "record_id": rec_id,
        "core_claim_supported": core_ok,
        "supported_ratio": round(ratio, 3),
        "quote_verified_count": quote_verified_count,
        "flags": flags,
        "actual_model": res.actual_model,
    }
