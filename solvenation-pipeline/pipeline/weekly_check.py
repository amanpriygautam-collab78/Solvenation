"""Stage 4: Weekly 'Possibly fixed' & 'Stale' suggestion checker.

ONLY creates suggestions in suggestions_inbox — never auto-changes a card's status.
"""

from __future__ import annotations

from typing import Any

from pipeline.dedup import jaccard_similarity, tokenize
from pipeline.freshness import is_card_stale
from pipeline.sources.base import utc_now_iso

RESOLUTION_HINTS = (
    "launched", "goes live", "portal launched", "app launched", "resolved",
    "implemented", "rolled out", "now live", "inaugurated", "fixed",
)


def run_weekly_suggestions(conn: Any, freshness_cfg: dict[str, Any]) -> int:
    """Check approved cards for staleness or 'Possibly fixed' news signals."""
    approved_rows = conn.execute(
        "SELECT * FROM problem_candidates WHERE review_status = 'approved'"
    ).fetchall()
    recent_raw = conn.execute(
        "SELECT headline, short_summary, url, published_date FROM raw_items ORDER BY id DESC LIMIT 120"
    ).fetchall()

    now_iso = utc_now_iso()
    created = 0

    for card in approved_rows:
        card_id = card["id"]
        card_title = card["title"]

        # 1. Stale suggestion (no new source for 60 days)
        if is_card_stale(str(card["newest_source_date"]), freshness_cfg):
            exists = conn.execute(
                """
                SELECT 1 FROM suggestions_inbox
                WHERE problem_id = ? AND suggestion_type = 'stale' AND status = 'open'
                """,
                (card_id,),
            ).fetchone()
            if not exists:
                conn.execute(
                    """
                    INSERT INTO suggestions_inbox (
                        problem_id, problem_title, suggestion_type, reason, evidence_url, status, created_at
                    ) VALUES (?, ?, 'stale', ?, NULL, 'open', ?)
                    """,
                    (
                        card_id,
                        card_title,
                        f"No new source since {card['newest_source_date']} (over 60 days).",
                        now_iso,
                    ),
                )
                created += 1

        # 2. Possibly fixed suggestion (recent fetched headline mentions launch/resolution)
        card_tokens = tokenize(f"{card_title} {card['city']}")
        for raw in recent_raw:
            text = f"{raw['headline']} {raw['short_summary']}".lower()
            if not any(hint in text for hint in RESOLUTION_HINTS):
                continue
            if jaccard_similarity(card_tokens, tokenize(text)) >= 0.30:
                exists = conn.execute(
                    """
                    SELECT 1 FROM suggestions_inbox
                    WHERE problem_id = ? AND suggestion_type = 'possibly_fixed' AND status = 'open'
                    """,
                    (card_id,),
                ).fetchone()
                if not exists:
                    conn.execute(
                        """
                        INSERT INTO suggestions_inbox (
                            problem_id, problem_title, suggestion_type, reason, evidence_url, status, created_at
                        ) VALUES (?, ?, 'possibly_fixed', ?, ?, 'open', ?)
                        """,
                        (
                            card_id,
                            card_title,
                            f"Recent headline suggests a possible fix: {raw['headline'][:120]}",
                            raw["url"],
                            now_iso,
                        ),
                    )
                    created += 1
                break

    conn.commit()
    return created
