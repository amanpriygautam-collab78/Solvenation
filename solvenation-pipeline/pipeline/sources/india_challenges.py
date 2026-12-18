"""Stage 2 source: Indian public innovation challenges
(Smart India Hackathon, iDEX, Startup India, MeitY, Atal Innovation Mission).

Uses polite public RSS queries and filters strictly to software-fixable challenges.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import quote_plus

import feedparser

from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import (
    RawItem,
    clean_snippet,
    detect_city_state,
    normalize_date,
    utc_now_iso,
)
from pipeline.sources.software_filter import is_software_opportunity

CHALLENGE_QUERIES = [
    '("Smart India Hackathon" OR "MeitY" OR "Atal Innovation Mission") ("problem statement" OR challenge OR hackathon) (software OR AI OR app OR portal) when:45d',
    '("Startup India" OR "iDEX") (challenge OR "grand challenge") (software OR digital OR AI OR civic OR agri OR health) when:45d',
]


def fetch_india_gov_challenges(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    rate_limit: float = 2.5,
    max_items: int = 20,
) -> list[RawItem]:
    items: list[RawItem] = []
    seen_urls: set[str] = set()
    now_iso = utc_now_iso()

    for query in CHALLENGE_QUERIES:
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

            outlet = "India GovTech Challenge"
            headline = raw_title
            if " - " in raw_title:
                parts = raw_title.rsplit(" - ", 1)
                if len(parts[1]) <= 60:
                    headline, outlet = parts[0].strip(), parts[1].strip()

            summary = clean_snippet(getattr(entry, "summary", ""))
            combined = f"{headline} {summary}"
            if not is_software_opportunity(combined):
                continue

            seen_urls.add(link)
            city_hint, state_hint = detect_city_state(combined, cities)
            pub_date = normalize_date(getattr(entry, "published", None))

            items.append(
                RawItem(
                    source_id="sih_and_gov_challenges",
                    source_type="challenge",
                    url=link,
                    headline=headline,
                    outlet=outlet,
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
