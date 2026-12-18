"""Stage 1 optional source: NewsData.io (India).

Requires NEWSDATA_API_KEY in solvenation-pipeline/.env.
If no key is set, skips cleanly without error.
"""

from __future__ import annotations

import json
import os
from typing import Any
from urllib.parse import quote_plus

from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import (
    RawItem,
    clean_snippet,
    detect_city_state,
    normalize_date,
    utc_now_iso,
)


def fetch_newsdata_india(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    rate_limit: float = 2.0,
    max_items: int = 10,
) -> list[RawItem]:
    api_key = os.getenv("NEWSDATA_API_KEY", "").strip()
    if not api_key:
        return []

    query = quote_plus("municipal OR grievance OR hospital OR farmer OR water")
    url = (
        f"https://newsdata.io/api/1/latest?apikey={quote_plus(api_key)}"
        f"&country=in&language=en&q={query}"
    )

    res = fetcher.get(url, min_delay_seconds=rate_limit, check_robots=False)
    if not res.ok:
        raise RuntimeError(f"NewsData.io fetch failed: {res.error}")

    payload = json.loads(res.text)
    results = payload.get("results") or []
    now_iso = utc_now_iso()
    items: list[RawItem] = []

    for art in results[:max_items]:
        link = str(art.get("link") or "").strip()
        headline = clean_snippet(str(art.get("title") or ""), max_chars=220)
        outlet = str(art.get("source_name") or art.get("source_id") or "NewsData.io").strip()
        if not link or not headline:
            continue

        summary = clean_snippet(str(art.get("description") or ""))
        city_hint, state_hint = detect_city_state(
            f"{headline} {summary}", cities
        )
        pub_date = normalize_date(str(art.get("pubDate") or ""))

        items.append(
            RawItem(
                source_id="newsdata_api",
                source_type="news",
                url=link,
                headline=headline,
                outlet=outlet,
                published_date=pub_date,
                short_summary=summary or headline,
                city_hint=city_hint,
                state_hint=state_hint,
                language=str(art.get("language") or "en")[:8].lower(),
                http_status=res.status_code,
                fetched_at=now_iso,
            )
        )

    return items
