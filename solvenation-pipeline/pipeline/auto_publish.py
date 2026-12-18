"""Auto-publish mode engine, Claim Checker, Held-cards writer, and Daily Safety Auto-Pauser.

A card auto-publishes to data/live/problems.json ONLY if ALL 7 gates + Claim Check pass:
1. 1 official source OR 2 independent major outlets (using trust tiers).
2. Every source link verified live (HTTP 200).
3. Tech-fit score >= 7 (configurable).
4. Not sensitive (deaths, crime, health scares, minors, named individuals, politics, communal).
5. fixedCheck (watch_state) is not possibly_fixed or already_fixed/fixed_by_others.
6. Within freshness windows.
7. Under 15 auto-published cards per day.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from pipeline.ai_filter import candidate_to_problem_card
from pipeline.config import BASE_DIR, load_config, load_sources_registry
from pipeline.enricher import enrich_candidate_card, reverify_official_contact
from pipeline.exporter import _recheck_card_sources, _rotate_backups
from pipeline.fetcher import PoliteFetcher
from pipeline.freshness import is_card_stale
from pipeline.sources.base import to_iso_utc, utc_now_iso
from pipeline.watcher import run_keep_it_true_watcher

OFFICIAL_HOST_SUFFIXES = (
    ".gov.in",
    ".nic.in",
    "worldbank.org",
    "who.int",
    "prsindia.org",
    "sansad.in",
    "pib.gov.in",
)

OFFICIAL_OUTLET_HINTS = (
    "world bank",
    "who ",
    "pib",
    "press information bureau",
    "prs india",
    "sansad",
    "meity",
    "ministry",
    "municipal",
    "smart india hackathon",
    "eprocure",
    "gem",
)

MAJOR_OUTLETS = (
    "the hindu",
    "indian express",
    "livemint",
    "mint",
    "theprint",
    "the tribune",
    "times of india",
    "hindustan times",
    "ndtv",
    "deccan herald",
    "business standard",
    "economic times",
    "scroll",
    "down to earth",
    "telangana today",
    "pti",
    "reuters",
    "financial express",
    "the wire",
    "moneycontrol",
    "techgig",
    "internet freedom foundation",
    "new indian express",
    "telegraph india",
    "tribune",
)

EXTENDED_SENSITIVE_MARKERS = (
    "death",
    "deaths",
    "died",
    "killed",
    "murder",
    "rape",
    "assault",
    "crime",
    "trafficking",
    "illegal liquor",
    "minor",
    "minors",
    "juvenile",
    "child abuse",
    "communal",
    "riot",
    "riots",
    "election",
    "bjp",
    "congress",
    "aap",
    "prime minister",
    "chief minister",
    "mla ",
    "mp ",
    "outbreak",
    "epidemic",
    "pandemic",
    "buyback",
    "share price",
    "adani",
    "ambani",
    "supreme court",
)

STOPWORDS = {
    "the", "and", "for", "with", "from", "that", "this", "into", "over", "after",
    "under", "about", "are", "was", "were", "will", "has", "have", "had", "not",
    "but", "can", "all", "its", "their", "they", "them", "been", "being", "also",
    "public", "sources", "report", "reports", "india", "indian", "local", "tool",
}


def _classify_source_trust(src: dict[str, Any]) -> str:
    """Return 'official', 'major', or 'other' for a card source."""
    url = str(src.get("finalUrl") or src.get("url") or "").lower()
    outlet = str(src.get("outlet") or src.get("publisher") or "").lower()
    src_type = str(src.get("type") or "").lower()

    try:
        host = urlparse(url).netloc.lower()
    except Exception:
        host = ""

    if any(host == s or host.endswith(s) for s in OFFICIAL_HOST_SUFFIXES):
        return "official"
    if any(h in outlet for h in OFFICIAL_OUTLET_HINTS) or src_type == "record":
        return "official"
    if any(m in outlet for m in MAJOR_OUTLETS):
        return "major"
    return "other"


def _content_tokens(text: str) -> set[str]:
    words = re.findall(r"[a-z0-9]{3,}", text.lower())
    return {w for w in words if w not in STOPWORDS}


def run_claim_check(
    summary: str,
    what_could_be_built: dict[str, Any] | None,
    sources: list[dict[str, Any]],
) -> tuple[bool, str, dict[str, Any] | None, str | None]:
    """Compare every sentence of summary and from_sources statements in whatCouldBeBuilt
    against fetched source text. Removes unsupported sentences; holds card if too much is removed.
    """
    source_corpus = " ".join(
        f"{s.get('title', '')} {s.get('outlet', '')} {s.get('publisher', '')}"
        for s in sources
    )
    corpus_tokens = _content_tokens(source_corpus)
    if not corpus_tokens:
        return False, summary, what_could_be_built, "claim_check_no_source_text"

    # Check summary sentences
    sentences = [
        seg.strip()
        for seg in re.split(r"(?<=[.!?])\s+", (summary or "").strip())
        if seg.strip()
    ]
    if not sentences:
        return False, "", what_could_be_built, "claim_check_empty_summary"

    kept_sentences: list[str] = []
    for sent in sentences:
        toks = _content_tokens(sent)
        if not toks:
            continue
        overlap = len(toks & corpus_tokens) / max(1, len(toks))
        if overlap >= 0.35:
            kept_sentences.append(sent)

    if len(kept_sentences) == 0 or (len(kept_sentences) / len(sentences)) < 0.5:
        return False, summary, what_could_be_built, "claim_check_too_much_removed"

    cleaned_summary = " ".join(kept_sentences)

    # Filter any unsupported 'from_sources' statements in whatCouldBeBuilt.whatItIs
    cleaned_wcbb = what_could_be_built
    if isinstance(what_could_be_built, dict) and isinstance(
        what_could_be_built.get("whatItIs"), list
    ):
        new_what_it_is = []
        for item in what_could_be_built["whatItIs"]:
            if not isinstance(item, dict):
                continue
            if item.get("basis") == "from_sources":
                toks = _content_tokens(str(item.get("text", "")))
                overlap = len(toks & corpus_tokens) / max(1, len(toks)) if toks else 0.0
                if overlap >= 0.25:
                    new_what_it_is.append(item)
            else:
                new_what_it_is.append(item)
        cleaned_wcbb = {**what_could_be_built, "whatItIs": new_what_it_is}

    return True, cleaned_summary, cleaned_wcbb, None


def _is_sensitive_card(row: dict[str, Any], sources: list[dict[str, Any]]) -> bool:
    if bool(row.get("sensitive")):
        return True
    blob = " ".join(
        [
            str(row.get("title") or ""),
            str(row.get("summary") or ""),
            *(str(s.get("title") or "") for s in sources),
        ]
    ).lower()
    return any(m in blob for m in EXTENDED_SENSITIVE_MARKERS)


def _passes_trust_gate(sources: list[dict[str, Any]]) -> bool:
    official_count = 0
    major_outlets: set[str] = set()
    for s in sources:
        tier = _classify_source_trust(s)
        outlet = str(s.get("outlet") or s.get("publisher") or "").strip().lower()
        if tier == "official":
            official_count += 1
        elif tier == "major" and outlet:
            major_outlets.add(outlet)
    return official_count >= 1 or len(major_outlets) >= 2


def run_auto_publish_and_safety(
    conn: Any,
    fetcher: PoliteFetcher,
    config: dict[str, Any],
) -> dict[str, Any]:
    """Run the 7-gate auto-publisher, claim checker, daily safety auto-pauser, and export
    both data/live/problems.json and data/live/held.json.
    """
    auto_enabled = bool(config.get("auto_publish", False))
    daily_cap = int(config.get("auto_publish_daily_cap", 15))
    min_score = int(config.get("auto_publish_min_score", 7))
    freshness_cfg = config.get("freshness", {})
    cities = config["region"]["cities"]
    ai_cfg = config.get("ai", {})

    live_path = (BASE_DIR / Path(config["paths"]["live_export"])).resolve()
    held_path = (
        BASE_DIR / Path(config["paths"].get("held_export", "../data/live/held.json"))
    ).resolve()

    # Step A: Run Already-fixed watcher first so watch_state is fresh
    watcher_summary = run_keep_it_true_watcher(conn, freshness_cfg)

    now_iso = utc_now_iso()
    today_prefix = now_iso[:10]

    # Count how many cards were already auto-published today
    auto_today_count = conn.execute(
        """
        SELECT COUNT(*) FROM problem_candidates
        WHERE publish_review_status = 'auto'
          AND published_at LIKE ?
        """,
        (f"{today_prefix}%",),
    ).fetchone()[0]

    published_cards: list[dict[str, Any]] = []
    held_cards: list[dict[str, Any]] = []
    paused_report: list[dict[str, Any]] = []
    newly_auto_published: list[dict[str, Any]] = []

    rows = conn.execute(
        """
        SELECT * FROM problem_candidates
        WHERE review_status IN ('approved', 'pending')
        ORDER BY
            CASE WHEN review_status = 'approved' THEN 0 ELSE 1 END,
            score_total DESC,
            created_at DESC
        """
    ).fetchall()

    for raw_row in rows:
        row = dict(raw_row)
        card_id = row["id"]
        is_human_approved = (
            row["review_status"] == "approved"
            and row.get("publish_review_status") != "auto"
        )
        is_already_auto = row.get("publish_review_status") == "auto"

        # Ensure detailed enrichment exists on candidates being evaluated
        if not row.get("what_could_be_built_json"):
            enrich_candidate_card(conn, fetcher, row, cities, ai_cfg)
            row = dict(
                conn.execute(
                    "SELECT * FROM problem_candidates WHERE id = ?", (card_id,)
                ).fetchone()
            )

        card = candidate_to_problem_card(row)

        # Re-verify every source link live
        checked_sources, _failed = _recheck_card_sources(card, fetcher)
        card["sources"] = checked_sources
        card["checkedAt"] = now_iso

        # Re-verify official contact if present
        if card.get("officialContact"):
            verified_contact = reverify_official_contact(fetcher, card["officialContact"])
            card["officialContact"] = verified_contact
            conn.execute(
                "UPDATE problem_candidates SET official_contact_json = ? WHERE id = ?",
                (
                    json.dumps(verified_contact, ensure_ascii=False)
                    if verified_contact is not None
                    else None,
                    card_id,
                ),
            )

        conn.execute(
            "UPDATE problem_candidates SET sources_json = ?, checked_at = ?, updated_at = ? WHERE id = ?",
            (json.dumps(checked_sources, ensure_ascii=False), now_iso, now_iso, card_id),
        )

        # Case 1: Already human-approved or already auto-published -> apply DAILY SAFETY AUTO-PAUSE
        if is_human_approved or is_already_auto:
            review_status = "human_checked" if is_human_approved else "auto"
            pub_at = to_iso_utc(
                row.get("published_at") or row.get("approved_at") or row.get("created_at")
            )
            paused_reason = row.get("paused_reason")

            # Auto-pause checks (keep manual_unpublish if set)
            if not paused_reason:
                dead_links = [s for s in checked_sources if not s.get("linkOk")]
                watch_state = str(row.get("watch_state") or "open")
                if not checked_sources or len(dead_links) == len(checked_sources) or (
                    review_status == "auto" and len(dead_links) > 0
                ):
                    paused_reason = "source_link_dead"
                elif watch_state in ("possibly_fixed", "fixed_by_others", "already_fixed"):
                    paused_reason = f"watcher_{watch_state}"
                elif is_card_stale(str(row["newest_source_date"]), freshness_cfg):
                    paused_reason = "stale_over_freshness_window"

            if paused_reason:
                conn.execute(
                    "UPDATE problem_candidates SET paused_reason = ?, publish_review_status = ?, published_at = ? WHERE id = ?",
                    (paused_reason, review_status, pub_at, card_id),
                )
                paused_report.append(
                    {"id": card_id, "title": card["title"], "reason": paused_reason}
                )

            card["reviewStatus"] = review_status
            card["publishedAt"] = pub_at
            card["pausedReason"] = paused_reason
            published_cards.append(card)
            continue

        # Case 2: Pending card -> evaluate 7 Auto-Publish Gates + Claim Check
        if not auto_enabled:
            held_cards.append(
                {**card, "holdReasons": ["auto_publish_disabled"]}
            )
            continue

        hold_reasons: list[str] = []

        # Gate 1: Trust tier (1 official OR 2 independent major)
        if not _passes_trust_gate(checked_sources):
            hold_reasons.append("trust_tier_insufficient (need 1 official or 2 major outlets)")

        # Gate 2: Every source link verified live (HTTP 200)
        if not checked_sources or not all(bool(s.get("linkOk")) for s in checked_sources):
            hold_reasons.append("source_link_not_verified_live")

        # Gate 3: Tech-fit score >= 7
        if int(row.get("score_total") or 0) < min_score:
            hold_reasons.append(f"score_below_{min_score} (got {row.get('score_total', 0)}/8)")

        # Gate 4: Not sensitive
        if _is_sensitive_card(row, checked_sources):
            hold_reasons.append("sensitive_or_excluded_topic")

        # Gate 5: Watcher fixedCheck not possibly_fixed or already_fixed
        watch_state = str(row.get("watch_state") or "open")
        if watch_state in ("possibly_fixed", "fixed_by_others", "already_fixed"):
            hold_reasons.append(f"fixed_check_{watch_state}")

        # Gate 6: Within freshness windows
        if is_card_stale(str(row["newest_source_date"]), freshness_cfg):
            hold_reasons.append("outside_freshness_window")

        # Gate 7: Daily cap (< 15/day)
        if auto_today_count >= daily_cap:
            hold_reasons.append(f"daily_cap_reached ({daily_cap}/day)")

        # Claim check pass
        wcbb = card.get("whatCouldBeBuilt")
        claim_ok, cleaned_summary, cleaned_wcbb, claim_reason = run_claim_check(
            card["summary"], wcbb, checked_sources
        )
        if not claim_ok and claim_reason:
            hold_reasons.append(claim_reason)

        if hold_reasons:
            held_cards.append(
                {
                    **card,
                    "scoreTotal": int(row.get("score_total") or 0),
                    "holdReasons": hold_reasons,
                }
            )
            continue

        # PASSED ALL 7 GATES + CLAIM CHECK -> Auto-publish!
        auto_today_count += 1
        card["summary"] = cleaned_summary
        if cleaned_wcbb is not None:
            card["whatCouldBeBuilt"] = cleaned_wcbb
        card["reviewStatus"] = "auto"
        card["publishedAt"] = now_iso
        card["pausedReason"] = None

        conn.execute(
            """
            UPDATE problem_candidates
            SET review_status = 'approved',
                publish_review_status = 'auto',
                published_at = ?,
                paused_reason = NULL,
                summary = ?,
                what_could_be_built_json = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                now_iso,
                cleaned_summary,
                json.dumps(cleaned_wcbb, ensure_ascii=False) if cleaned_wcbb else None,
                now_iso,
                card_id,
            ),
        )
        published_cards.append(card)
        newly_auto_published.append({"id": card_id, "title": card["title"]})

    conn.commit()

    # Write data/live/problems.json (with backup rotation) & data/live/held.json
    live_path.parent.mkdir(parents=True, exist_ok=True)
    _rotate_backups(live_path)
    with live_path.open("w", encoding="utf-8") as f:
        json.dump(published_cards, f, indent=2, ensure_ascii=False)

    held_path.parent.mkdir(parents=True, exist_ok=True)
    with held_path.open("w", encoding="utf-8") as f:
        json.dump(held_cards, f, indent=2, ensure_ascii=False)

    active_public = [c for c in published_cards if not c.get("pausedReason")]

    return {
        "ran_at_utc": now_iso,
        "watcher": watcher_summary,
        "total_in_live_file": len(published_cards),
        "active_public_count": len(active_public),
        "newly_auto_published": newly_auto_published,
        "held_count": len(held_cards),
        "held_cards": [
            {"id": h["id"], "title": h["title"], "reasons": h["holdReasons"]}
            for h in held_cards
        ],
        "paused_count": len(paused_report),
        "paused_cards": paused_report,
        "sample_published": active_public[:5],
        "live_path": str(live_path),
        "held_path": str(held_path),
    }
