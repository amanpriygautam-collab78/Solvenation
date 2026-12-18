"""Stage 1 source: Google News RSS (India), rotating cleanly across ALL configured cities.

No API key required. Uses official public RSS search feeds (hl=en-IN&gl=IN&ceid=IN:en).
Rotates 7 cities per hourly run (full 28-city sweep every 4 hours) or queries all cities
during a historical backfill.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import quote_plus

import feedparser

from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import (
    RawItem,
    clean_snippet,
    normalize_date,
    utc_now_iso,
)

# Civic / public-service terms that often surface software-fixable local bottlenecks
CIVIC_TERMS = "(portal OR app OR helpline OR complaint OR hospital OR water OR scholarship OR mandi OR grievance)"
MUNICIPAL_TERMS = '(municipal OR "smart city" OR digital OR digitization OR e-governance OR traffic OR waste OR sanitation)'


def fetch_google_news_rss(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    rate_limit: float = 2.0,
    max_items: int = 60,
    *,
    slice_index: int | None = None,
    batch_size: int = 7,
    window_days: int = 14,
) -> list[RawItem]:
    items: list[RawItem] = []
    seen_urls: set[str] = set()
    now_iso = utc_now_iso()

    if slice_index is not None and len(cities) > batch_size:
        total_batches = max(1, (len(cities) + batch_size - 1) // batch_size)
        b_idx = slice_index % total_batches
        start = b_idx * batch_size
        selected_cities = cities[start : start + batch_size]
    else:
        selected_cities = cities

    for idx, entry in enumerate(selected_cities):
        if len(items) >= max_items:
            break
        city = str(entry["name"])
        state = str(entry.get("state", ""))
        terms = CIVIC_TERMS if idx % 2 == 0 else f"({CIVIC_TERMS} OR {MUNICIPAL_TERMS})"
        query = quote_plus(f"{city} {terms} when:{window_days}d")
        feed_url = (
            f"https://news.google.com/rss/search?q={query}"
            "&hl=en-IN&gl=IN&ceid=IN:en"
        )

        res = fetcher.get(feed_url, min_delay_seconds=rate_limit, check_robots=False)
        if not res.ok:
            continue

        parsed = feedparser.parse(res.text)
        for feed_item in parsed.entries[:6]:
            if len(items) >= max_items:
                break
            link = getattr(feed_item, "link", "").strip()
            raw_title = getattr(feed_item, "title", "").strip()
            if not link or not raw_title or link in seen_urls:
                continue
            seen_urls.add(link)

            outlet = "Google News India"
            headline = raw_title
            if " - " in raw_title:
                parts = raw_title.rsplit(" - ", 1)
                if len(parts[1]) <= 60:
                    headline, outlet = parts[0].strip(), parts[1].strip()

            source_obj = getattr(feed_item, "source", None)
            if isinstance(source_obj, dict) and source_obj.get("title"):
                outlet = str(source_obj["title"]).strip()

            summary = clean_snippet(getattr(feed_item, "summary", ""))
            pub_date = normalize_date(getattr(feed_item, "published", None))

            items.append(
                RawItem(
                    source_id="google_news_rss",
                    source_type="news",
                    url=link,
                    headline=headline,
                    outlet=outlet,
                    published_date=pub_date,
                    short_summary=summary or headline,
                    city_hint=city,
                    state_hint=state,
                    language="en",
                    http_status=res.status_code,
                    fetched_at=now_iso,
                )
            )

    return items
