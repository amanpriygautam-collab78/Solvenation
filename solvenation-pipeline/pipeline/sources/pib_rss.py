"""Stage 1 source: Press Information Bureau (PIB) India official RSS.

No API key required. Official Government of India press releases.
"""

from __future__ import annotations

from typing import Any

import feedparser

from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import (
    RawItem,
    clean_snippet,
    detect_city_state,
    normalize_date,
    utc_now_iso,
)

PIB_RSS_URLS = [
    "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3",
]

# Public Google News RSS mirror of official pib.gov.in releases when direct RSS returns 403
PIB_FALLBACK_RSS = (
    "https://news.google.com/rss/search?q=site%3Apib.gov.in+when%3A14d"
    "&hl=en-IN&gl=IN&ceid=IN:en"
)


def fetch_pib_rss(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    rate_limit: float = 2.0,
    max_items: int = 20,
) -> list[RawItem]:
    items: list[RawItem] = []
    now_iso = utc_now_iso()

    res = fetcher.get(PIB_RSS_URLS[0], min_delay_seconds=rate_limit)
    if not res.ok:
        # Polite fallback to public Google News RSS indexing pib.gov.in
        res = fetcher.get(PIB_FALLBACK_RSS, min_delay_seconds=rate_limit, check_robots=False)
        if not res.ok:
            raise RuntimeError(f"PIB RSS fetch failed: {res.error}")

    parsed = feedparser.parse(res.text)
    for entry in parsed.entries[:max_items]:
        link = getattr(entry, "link", "").strip()
        headline = clean_snippet(getattr(entry, "title", ""), max_chars=220)
        if not link or not headline:
            continue

        summary = clean_snippet(getattr(entry, "summary", ""))
        city_hint, state_hint = detect_city_state(
            f"{headline} {summary}", cities
        )
        pub_date = normalize_date(getattr(entry, "published", None))

        items.append(
            RawItem(
                source_id="pib_rss",
                source_type="news",
                url=link,
                headline=headline,
                outlet="Press Information Bureau (PIB)",
                published_date=pub_date,
                short_summary=summary or headline,
                city_hint=city_hint,
                state_hint=state_hint,
                language="en",
                http_status=res.status_code,
                fetched_at=now_iso,
            )
        )

    return items
