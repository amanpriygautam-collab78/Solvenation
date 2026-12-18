"""Live JSON exporter with pre-publish link verification, 10-backup rotation, and Undo.

Rules enforced on export:
- Only human-approved cards go to data/live/problems.json.
- Re-checks every source link before publishing (resolving finalUrl, setting linkOk & checkedAt).
- Rejects any card that has NO working source link (linkOk == True).
- De-duplicates sources inside each card by finalUrl.
- Exports dates strictly as ISO UTC strings and omits untruthful fields.
"""

from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pipeline.ai_filter import candidate_to_problem_card
from pipeline.config import BASE_DIR, load_config
from pipeline.enricher import reverify_official_contact
from pipeline.fetcher import PoliteFetcher
from pipeline.freshness import is_card_stale
from pipeline.links import resolve_and_check_link
from pipeline.sources.base import utc_now_iso

BACKUPS_DIR = BASE_DIR / "backups"
MAX_BACKUPS = 10


def _rotate_backups(live_path: Path) -> Path | None:
    """Copy existing live problems.json to backups/ and keep only the latest 10."""
    if not live_path.exists():
        return None
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    backup_path = BACKUPS_DIR / f"problems_{stamp}.json"
    shutil.copy2(live_path, backup_path)

    backups = sorted(BACKUPS_DIR.glob("problems_*.json"), reverse=True)
    for old in backups[MAX_BACKUPS:]:
        old.unlink(missing_ok=True)
    return backup_path


def _recheck_card_sources(
    card: dict[str, Any],
    fetcher: PoliteFetcher,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Re-verify every source URL on a card, dedupe by finalUrl, and collect failed links."""
    checked_sources: list[dict[str, Any]] = []
    seen_final: set[str] = set()
    failed: list[dict[str, Any]] = []

    for src in card.get("sources", []):
        orig_url = str(src.get("url") or "").strip()
        target_url = str(src.get("finalUrl") or orig_url).strip()
        chk = resolve_and_check_link(fetcher, target_url, min_delay_seconds=0.5)

        final_key = chk.final_url.lower()
        if final_key and final_key in seen_final:
            continue
        if final_key:
            seen_final.add(final_key)

        updated = {
            **src,
            "url": orig_url or target_url,
            "finalUrl": chk.final_url or target_url,
            "linkOk": chk.link_ok,
            "checkedAt": chk.checked_at,
        }
        checked_sources.append(updated)

        if not chk.link_ok:
            failed.append(
                {
                    "problem_id": card["id"],
                    "url": orig_url or target_url,
                    "finalUrl": chk.final_url,
                    "status": chk.status_code,
                    "error": chk.error,
                }
            )

    return checked_sources, failed


def export_live_problems(
    conn: Any,
    live_path: Path,
    freshness_cfg: dict[str, Any],
    *,
    fetcher: PoliteFetcher | None = None,
    recheck_links: bool = True,
    mark_published: bool = False,
) -> dict[str, Any]:
    """Export all approved, non-stale problem cards with at least 1 working link to data/live/problems.json."""
    if recheck_links and fetcher is None:
        cfg = load_config()
        fetcher = PoliteFetcher(
            user_agent=cfg["fetcher"]["user_agent"],
            timeout_seconds=int(cfg["fetcher"]["timeout_seconds"]),
            default_delay_seconds=0.8,
            jitter_max_seconds=0.3,
        )

    rows = conn.execute(
        """
        SELECT * FROM problem_candidates
        WHERE review_status = 'approved'
        ORDER BY approved_at DESC, created_at DESC
        """
    ).fetchall()

    cards: list[dict[str, Any]] = []
    skipped_stale = 0
    rejected_no_working_link = 0
    skipped_cards: list[dict[str, str]] = []
    failed_links: list[dict[str, Any]] = []
    now_iso = utc_now_iso()

    for row in rows:
        row_dict = dict(row)
        if is_card_stale(str(row_dict["newest_source_date"]), freshness_cfg):
            skipped_stale += 1
            skipped_cards.append(
                {
                    "id": row_dict["id"],
                    "title": row_dict["title"],
                    "reason": f"stale (>60 days since {row_dict['newest_source_date']})",
                }
            )
            continue

        card = candidate_to_problem_card(row_dict)
        if card.get("pausedReason") == "moved_to_held_phase0_exception":
            card["pausedReason"] = None
            conn.execute(
                "UPDATE problem_candidates SET paused_reason = NULL WHERE id = ?",
                (row_dict["id"],),
            )

        if recheck_links and fetcher is not None:
            checked_sources, card_failed = _recheck_card_sources(card, fetcher)
            failed_links.extend(card_failed)
            card["sources"] = checked_sources
            card["checkedAt"] = now_iso

            # Persist fresh link health back into SQLite
            conn.execute(
                "UPDATE problem_candidates SET sources_json = ?, checked_at = ?, updated_at = ? WHERE id = ?",
                (
                    json.dumps(checked_sources, ensure_ascii=False),
                    now_iso,
                    now_iso,
                    row_dict["id"],
                ),
            )

            # Re-verify official contact before publishing; drop to null if official page fails
            if card.get("officialContact"):
                verified_contact = reverify_official_contact(
                    fetcher, card["officialContact"]
                )
                card["officialContact"] = verified_contact
                conn.execute(
                    "UPDATE problem_candidates SET official_contact_json = ?, updated_at = ? WHERE id = ?",
                    (
                        json.dumps(verified_contact, ensure_ascii=False)
                        if verified_contact is not None
                        else None,
                        now_iso,
                        row_dict["id"],
                    ),
                )

            # Reject any card with NO working source link
            if not any(bool(s.get("linkOk")) for s in checked_sources):
                rejected_no_working_link += 1
                skipped_cards.append(
                    {
                        "id": row_dict["id"],
                        "title": row_dict["title"],
                        "reason": "no working source link (HTTP != 200)",
                    }
                )
                continue

        if mark_published:
            card["publishedAt"] = now_iso
            conn.execute(
                "UPDATE problem_candidates SET published_at = ? WHERE id = ?",
                (now_iso, row_dict["id"]),
            )

        cards.append(card)

    conn.commit()

    live_path.parent.mkdir(parents=True, exist_ok=True)
    backup_created = _rotate_backups(live_path)

    with live_path.open("w", encoding="utf-8") as f:
        json.dump(cards, f, indent=2, ensure_ascii=False)

    return {
        "exported_count": len(cards),
        "skipped_stale": skipped_stale,
        "rejected_no_working_link": rejected_no_working_link,
        "skipped_cards": skipped_cards,
        "failed_links": failed_links,
        "live_path": str(live_path),
        "published_at": now_iso,
        "backup_created": str(backup_created) if backup_created else None,
    }


def undo_last_publish(live_path: Path) -> tuple[bool, str]:
    """Restore the most recent backup from backups/ into data/live/problems.json."""
    if not BACKUPS_DIR.exists():
        return False, "No backups available to undo."
    backups = sorted(BACKUPS_DIR.glob("problems_*.json"), reverse=True)
    if not backups:
        return False, "No backups available to undo."
    latest = backups[0]
    live_path.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(latest, live_path)
    latest.unlink(missing_ok=True)
    return True, f"Restored backup {latest.name}."
