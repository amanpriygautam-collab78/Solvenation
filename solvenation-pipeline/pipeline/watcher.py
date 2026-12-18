"""Stage 6: 'Keep it true' watcher.

Checks whether published problems may have been solved by someone else,
using existing fetched sources (news, tenders/awards, official records, complaints)
and any public 'Still a problem?' queue items.

STRICT RULE: Never auto-changes a problem's status!
Only records checked_at, watch_evidence_json, and 'Needs checking' inbox items
for human review in /solvenation-admin.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from pipeline.config import BASE_DIR
from pipeline.dedup import jaccard_similarity, tokenize
from pipeline.freshness import age_in_days, is_card_stale
from pipeline.sources.base import utc_now_iso

LIVE_FIX_SIGNALS = (
    "launched", "goes live", "now live", "rolled out", "operational",
    "implemented", "resolved", "started functioning", "awarded", "work order",
)
ANNOUNCED_ONLY_SIGNALS = (
    "plans to", "proposed", "will launch", "to be launched", "mulls", "considers", "announced",
)
BEING_IMPLEMENTED_SIGNALS = (
    "tender awarded", "work order", "under development", "pilot phase", "rollout underway", "in progress",
)
PARTIAL_FIX_SIGNALS = (
    "partially", "pilot in", "first phase", "phase 1", "selected wards", "beta",
)


def classify_already_fixed_status(evidence_text: str, *, has_live_proof: bool) -> str:
    """Classify follow-up evidence into the 6-class taxonomy:
    resolved | partially_resolved | being_implemented | announced_not_implemented | unresolved | uncertain.
    An announcement is NEVER treated as resolved.
    """
    text = (evidence_text or "").lower().strip()
    if not text:
        return "unresolved"
    if any(k in text for k in ANNOUNCED_ONLY_SIGNALS) and not has_live_proof:
        return "announced_not_implemented"
    if any(k in text for k in BEING_IMPLEMENTED_SIGNALS):
        return "being_implemented"
    if any(k in text for k in PARTIAL_FIX_SIGNALS) and has_live_proof:
        return "partially_resolved"
    if has_live_proof and any(k in text for k in LIVE_FIX_SIGNALS):
        return "resolved"
    return "uncertain"


def build_watch_terms(card: dict[str, Any]) -> list[str]:
    """Extract watch terms: city, state, department (who_pays), topic, and key source phrases."""
    terms: list[str] = []
    for field in ("city", "state", "who_pays", "topic"):
        val = str(card.get(field) or "").strip()
        if val and val.lower() not in ("india", ""):
            terms.append(val)

    tokens = sorted(tokenize(f"{card.get('title', '')} {card.get('one_line_idea', '')}"))
    terms.extend(tokens[:6])
    return list(dict.fromkeys(terms))


def infer_area_level(city: str | None, state: str | None) -> str:
    if city and city.lower() != "india":
        return "city"
    if state and state.lower() != "india":
        return "state"
    return "national"


def needs_recheck(card: dict[str, Any]) -> bool:
    """Daily for Funded / In progress problems; weekly (7 days) for the rest."""
    checked_at = card.get("checked_at")
    if not checked_at:
        return True
    days_since = age_in_days(str(checked_at))
    status = str(card.get("problem_status") or "Spotted")
    if status in ("Funded", "In progress"):
        return days_since >= 1
    return days_since >= 7


def import_public_still_problem_queue(conn: Any, queue_path: Path) -> int:
    """Import demo 'Still a problem?' reports written by the public site into Needs checking."""
    if not queue_path.exists():
        return 0
    try:
        rows = json.loads(queue_path.read_text(encoding="utf-8"))
        if not isinstance(rows, list):
            return 0
    except Exception:
        return 0

    added = 0
    now_iso = utc_now_iso()
    for item in rows:
        if item.get("verdict") != "fixed_now":
            continue
        pid = str(item.get("problemId") or "").strip()
        ptitle = str(item.get("problemTitle") or pid).strip()
        proof_url = str(item.get("proofUrl") or "").strip()
        if not pid or not proof_url:
            continue

        exists = conn.execute(
            "SELECT 1 FROM watch_needs_checking WHERE problem_id=? AND status='open' AND evidence_json LIKE ?",
            (pid, f"%{proof_url}%"),
        ).fetchone()
        if exists:
            continue

        evidence = [
            {
                "url": proof_url,
                "outlet": "Public 'Still a problem?' report (demo)",
                "date": str(item.get("reportedAt") or now_iso[:10])[:10],
                "areaLevel": "city",
                "isLiveNotAnnounced": True,
                "summary": str(item.get("note") or "Visitor reported this problem as fixed now."),
            }
        ]
        conn.execute(
            """
            INSERT INTO watch_needs_checking (
                problem_id, problem_title, confidence, reason, evidence_json, status, created_at
            ) VALUES (?, ?, 'Medium', ?, ?, 'open', ?)
            """,
            (
                pid,
                ptitle,
                "Public visitor clicked 'Fixed now' with a proof link (demo queue).",
                json.dumps(evidence, ensure_ascii=False),
                now_iso,
            ),
        )
        added += 1

    conn.commit()
    return added


def run_keep_it_true_watcher(
    conn: Any, freshness_cfg: dict[str, Any]
) -> dict[str, int]:
    """Run Stage 6 watcher across all approved/published cards without auto-changing status."""
    now_iso = utc_now_iso()
    approved = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM problem_candidates WHERE review_status IN ('approved', 'pending')"
        ).fetchall()
    ]
    raw_items = [
        dict(r)
        for r in conn.execute("SELECT * FROM raw_items ORDER BY id DESC LIMIT 200").fetchall()
    ]

    checked_count = 0
    flagged_count = 0
    stale_flagged = 0

    for card in approved:
        watch_terms = build_watch_terms(card)
        conn.execute(
            "UPDATE problem_candidates SET watch_terms_json=? WHERE id=?",
            (json.dumps(watch_terms, ensure_ascii=False), card["id"]),
        )

        if card["review_status"] != "approved" or not needs_recheck(card):
            continue

        checked_count += 1
        sources = json.loads(card.get("sources_json") or "[]")
        first_source_date = min(
            (str(s.get("date") or "2026-01-01") for s in sources),
            default="2026-01-01",
        )
        card_tokens = tokenize(
            f"{card['title']} {card['city']} {card['who_pays']} {card['one_line_idea']}"
        )

        matched_evidence: list[dict[str, Any]] = []
        for raw in raw_items:
            raw_date = str(raw.get("published_date") or "")
            # Evidence rule: must be dated AFTER the problem's first source
            if raw_date <= first_source_date:
                continue
            text = f"{raw['headline']} {raw['short_summary']}".lower()
            has_live_signal = any(sig in text for sig in LIVE_FIX_SIGNALS)
            if not has_live_signal:
                continue
            if jaccard_similarity(card_tokens, tokenize(text)) < 0.28:
                continue

            is_announced_only = any(a in text for a in ANNOUNCED_ONLY_SIGNALS)
            matched_evidence.append(
                {
                    "url": raw["url"],
                    "outlet": raw["outlet"],
                    "date": raw_date,
                    "areaLevel": infer_area_level(
                        raw.get("city_hint"), raw.get("state_hint")
                    ),
                    "isLiveNotAnnounced": not is_announced_only,
                    "summary": raw["headline"],
                }
            )

        # Store checked_at & evidence list on every checked problem
        conn.execute(
            """
            UPDATE problem_candidates
            SET checked_at=?, watch_evidence_json=?, updated_at=?
            WHERE id=?
            """,
            (now_iso, json.dumps(matched_evidence, ensure_ascii=False), now_iso, card["id"]),
        )

        # Create 'Needs checking' item if live evidence suggests a fix
        live_only = [e for e in matched_evidence if e["isLiveNotAnnounced"]]
        if live_only:
            confidence = "High" if len(live_only) >= 2 else "Medium"
            exists = conn.execute(
                "SELECT 1 FROM watch_needs_checking WHERE problem_id=? AND status='open'",
                (card["id"],),
            ).fetchone()
            if not exists:
                conn.execute(
                    """
                    INSERT INTO watch_needs_checking (
                        problem_id, problem_title, confidence, reason, evidence_json, status, created_at
                    ) VALUES (?, ?, ?, ?, ?, 'open', ?)
                    """,
                    (
                        card["id"],
                        card["title"],
                        confidence,
                        f"Found {len(live_only)} live resolution signal(s) dated after {first_source_date}.",
                        json.dumps(live_only, ensure_ascii=False),
                        now_iso,
                    ),
                )
                conn.execute(
                    "UPDATE problem_candidates SET watch_state='possibly_fixed' WHERE id=? AND watch_state='open'",
                    (card["id"],),
                )
                flagged_count += 1

        # Stale check (no new source for 60 days) -> flag in inbox, never delete
        if is_card_stale(str(card["newest_source_date"]), freshness_cfg):
            stale_flagged += 1

    queue_path = (BASE_DIR / "../data/live/still_a_problem_queue.json").resolve()
    imported_public = import_public_still_problem_queue(conn, queue_path)

    conn.commit()
    return {
        "checked": checked_count,
        "flagged_needs_checking": flagged_count,
        "imported_public_reports": imported_public,
        "stale_detected": stale_flagged,
    }
