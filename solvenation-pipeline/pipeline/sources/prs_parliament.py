"""Stage 3 source: PRS India & Parliament Q&A / CAG / eCourts / NCRB public reports.

Free, no API key required. Respects freshness.parliament.max_months (default 12 months).
"""

from __future__ import annotations

from typing import Any
from urllib.parse import quote_plus

import feedparser

from pipeline.fetcher import PoliteFetcher
from pipeline.freshness import is_within_days
from pipeline.sources.base import (
    RawItem,
    clean_snippet,
    detect_city_state,
    normalize_date,
    utc_now_iso,
)

PARLIAMENT_AND_RECORD_QUERIES: list[tuple[str, str]] = [
    (
        "Parliament Q&A / PRS India",
        '("Lok Sabha" OR "Rajya Sabha" OR "PRS India") (grievance OR portal OR hospital OR eCourts OR digitization OR scholarship) India when:180d',
    ),
    (
        "CAG / eCourts / Public Audits",
        '("CAG audit" OR "eCourts" OR "CPGRAMS" OR "National Consumer Helpline") (portal OR pendency OR complaint OR digital OR app) India when:180d',
    ),
]


def fetch_prs_and_parliament(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    freshness_cfg: dict[str, Any],
    rate_limit: float = 2.5,
    max_items: int = 20,
) -> list[RawItem]:
    items: list[RawItem] = []
    seen_urls: set[str] = set()
    now_iso = utc_now_iso()
    max_days = int(freshness_cfg.get("parliament", {}).get("max_months", 12)) * 30

    for default_outlet, query in PARLIAMENT_AND_RECORD_QUERIES:
        if len(items) >= max_items:
            break
        feed_url = (
            f"https://news.google.com/rss/search?q={quote_plus(query)}"
            "&hl=en-IN&gl=IN&ceid=IN:en"
        )
        res = fetcher.get(feed_url, min_delay_seconds=rate_limit, check_robots=False)
        if not res.ok:
            continue

        parsed = feedparser.parse(res.text)
        for entry in parsed.entries:
            if len(items) >= max_items:
                break
            link = getattr(entry, "link", "").strip()
            raw_title = getattr(entry, "title", "").strip()
            if not link or not raw_title or link in seen_urls:
                continue

            pub_date = normalize_date(getattr(entry, "published", None))
            if not is_within_days(pub_date, max_days):
                continue

            outlet = default_outlet
            headline = raw_title
            if " - " in raw_title:
                parts = raw_title.rsplit(" - ", 1)
                if len(parts[1]) <= 60:
                    headline, outlet = parts[0].strip(), parts[1].strip()

            summary = clean_snippet(getattr(entry, "summary", ""))
            city_hint, state_hint = detect_city_state(f"{headline} {summary}", cities)
            seen_urls.add(link)

            items.append(
                RawItem(
                    source_id="prs_and_sansad",
                    source_type="record",
                    url=link,
                    headline=headline,
                    outlet=outlet,
                    published_date=pub_date,
                    short_summary=summary or headline,
                    city_hint=city_hint,
                    state_hint=state_hint or "India",
                    language="en",
                    http_status=res.status_code,
                    fetched_at=now_iso,
                )
            )

    return items
