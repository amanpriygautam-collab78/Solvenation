"""Stage 1 source: Official public RSS feeds from major Indian outlets (national + city civic editions).

No API key required. Stores headline, outlet, date, link, and a short snippet only.
Direct publisher URLs enable higher full-text verification rates in Stage 3 & Stage 5.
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

INDIAN_RSS_FEEDS: list[tuple[str, str, str | None, str | None]] = [
    ("The Hindu (National)", "https://www.thehindu.com/news/national/feeder/default.rss", None, None),
    ("The Hindu (Bengaluru)", "https://www.thehindu.com/news/cities/bangalore/feeder/default.rss", "Bengaluru", "Karnataka"),
    ("The Hindu (Chennai)", "https://www.thehindu.com/news/cities/chennai/feeder/default.rss", "Chennai", "Tamil Nadu"),
    ("The Hindu (Hyderabad)", "https://www.thehindu.com/news/cities/Hyderabad/feeder/default.rss", "Hyderabad", "Telangana"),
    ("The Hindu (Delhi)", "https://www.thehindu.com/news/cities/Delhi/feeder/default.rss", "Delhi", "Delhi"),
    ("The Indian Express (India)", "https://indianexpress.com/section/india/feed/", None, None),
    ("The Indian Express (Cities)", "https://indianexpress.com/section/cities/feed/", None, None),
    ("The Indian Express (Pune)", "https://indianexpress.com/section/cities/pune/feed/", "Pune", "Maharashtra"),
    ("The Indian Express (Mumbai)", "https://indianexpress.com/section/cities/mumbai/feed/", "Mumbai", "Maharashtra"),
    ("Livemint (News)", "https://www.livemint.com/rss/news", None, None),
    ("Down To Earth", "https://www.downtoearth.org.in/rss/news", None, None),
]


def fetch_indian_rss(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    rate_limit: float = 2.0,
    max_items: int = 60,
) -> list[RawItem]:
    items: list[RawItem] = []
    seen_urls: set[str] = set()
    now_iso = utc_now_iso()
    per_feed_limit = max(4, max_items // len(INDIAN_RSS_FEEDS))

    for outlet_name, feed_url, default_city, default_state in INDIAN_RSS_FEEDS:
        res = fetcher.get(feed_url, min_delay_seconds=rate_limit)
        if not res.ok:
            continue

        parsed = feedparser.parse(res.text)
        added_here = 0
        for entry in parsed.entries:
            if added_here >= per_feed_limit or len(items) >= max_items:
                break
            link = getattr(entry, "link", "").strip()
            headline = clean_snippet(getattr(entry, "title", ""), max_chars=220)
            if not link or not headline or link in seen_urls:
                continue
            seen_urls.add(link)

            summary = clean_snippet(getattr(entry, "summary", ""))
            city_hint, state_hint = detect_city_state(f"{headline} {summary}", cities)
            if not city_hint and default_city:
                city_hint, state_hint = default_city, default_state

            pub_date = normalize_date(getattr(entry, "published", None))

            items.append(
                RawItem(
                    source_id="indian_outlet_rss",
                    source_type="news",
                    url=link,
                    headline=headline,
                    outlet=outlet_name,
                    published_date=pub_date,
                    short_summary=summary or headline,
                    city_hint=city_hint,
                    state_hint=state_hint,
                    language="en",
                    http_status=res.status_code,
                    fetched_at=now_iso,
                )
            )
            added_here += 1

    return items
