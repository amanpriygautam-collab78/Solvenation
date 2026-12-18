"""Stage 2 source: Global open software challenges (Devpost public API).

Fetches open public hackathons/challenges from Devpost's official JSON API
and keeps civic, social-good, health, education, or India-relevant software ones.
"""

from __future__ import annotations

import json
from typing import Any

from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import (
    RawItem,
    clean_snippet,
    detect_city_state,
    normalize_date,
    utc_now_iso,
)

DEVPOST_API_URL = (
    "https://devpost.com/api/hackathons?open_to[]=public&status[]=open&order_by=recently-added"
)

CIVIC_THEMES = (
    "social good",
    "civic",
    "health",
    "education",
    "climate",
    "agriculture",
    "accessibility",
    "public",
    "india",
    "community",
    "sustainability",
    "ai",
)


def fetch_global_challenges(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    rate_limit: float = 2.5,
    max_items: int = 15,
) -> list[RawItem]:
    res = fetcher.get(DEVPOST_API_URL, min_delay_seconds=rate_limit, check_robots=False)
    if not res.ok:
        raise RuntimeError(f"Devpost API fetch failed: {res.error}")

    payload = json.loads(res.text)
    hackathons = payload.get("hackathons") or []
    now_iso = utc_now_iso()
    items: list[RawItem] = []

    for hack in hackathons:
        if len(items) >= max_items:
            break
        title = clean_snippet(str(hack.get("title") or ""), max_chars=200)
        url = str(hack.get("url") or "").strip()
        if not title or not url:
            continue

        themes = [str(t.get("name", "")).lower() for t in (hack.get("themes") or [])]
        org = str(hack.get("organization_name") or "Devpost").strip()
        dates = str(hack.get("submission_period_dates") or "").strip()
        combined = f"{title} {' '.join(themes)} {org}".lower()

        if not any(kw in combined for kw in CIVIC_THEMES):
            continue

        city_hint, state_hint = detect_city_state(combined, cities)
        summary = clean_snippet(
            f"Open software challenge by {org}. Themes: {', '.join(themes[:4]) or 'software'}. Window: {dates}."
        )

        items.append(
            RawItem(
                source_id="global_challenges",
                source_type="challenge",
                url=url,
                headline=title,
                outlet=f"Devpost ({org})",
                published_date=normalize_date(None),
                short_summary=summary,
                city_hint=city_hint,
                state_hint=state_hint,
                language="en",
                http_status=res.status_code,
                fetched_at=now_iso,
            )
        )

    return items
