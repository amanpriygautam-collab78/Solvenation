"""Stage 1 source: GDELT Doc 2.0 API filtered to Indian sources.

No API key required.
- Strictly enforces >= 5.2 seconds between requests per GDELT rules.
- Supports rotating query slices (3 slices -> 1 slice per hour, full sweep every 3 hours).
"""

from __future__ import annotations

import json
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


def fetch_gdelt_india(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    rate_limit: float = 5.5,
    max_items: int = 20,
    slice_index: int | None = None,
    total_slices: int = 3,
) -> list[RawItem]:
    # Enforce GDELT's strict 1 request per 5 seconds minimum
    safe_delay = max(5.2, rate_limit)

    all_names = [str(c["name"]) for c in cities if c.get("name")]
    if slice_index is not None and total_slices > 1 and len(all_names) >= total_slices:
        idx = slice_index % total_slices
        selected_names = [
            name for i, name in enumerate(all_names) if i % total_slices == idx
        ][:6]
    else:
        selected_names = all_names[:6]

    city_clause = " OR ".join(selected_names) if selected_names else "India"
    query = (
        f"sourcecountry:IN ({city_clause}) "
        "(portal OR grievance OR hospital OR water OR municipal OR farmer)"
    )

    url = (
        "https://api.gdeltproject.org/api/v2/doc/doc"
        f"?query={quote_plus(query)}"
        f"&mode=ArtList&maxrecords={max_items}&format=json&sort=DateDesc"
    )

    res = fetcher.get(
        url,
        min_delay_seconds=safe_delay,
        check_robots=False,
        use_conditional_get=False,
    )
    if not res.ok and res.status_code == 429:
        # Polite single retry after GDELT's 5+ second cooldown
        res = fetcher.get(
            url,
            min_delay_seconds=6.5,
            check_robots=False,
            use_conditional_get=False,
        )
    if not res.ok:
        raise RuntimeError(f"GDELT fetch failed: {res.error}")

    try:
        payload = json.loads(res.text)
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"GDELT returned non-JSON response: {exc}") from exc

    articles = payload.get("articles") or []
    now_iso = utc_now_iso()
    items: list[RawItem] = []

    for art in articles[:max_items]:
        link = str(art.get("url") or "").strip()
        headline = clean_snippet(str(art.get("title") or ""), max_chars=220)
        outlet = str(art.get("domain") or "GDELT India").strip()
        if not link or not headline:
            continue

        city_hint, state_hint = detect_city_state(headline, cities)
        pub_date = normalize_date(str(art.get("seendate") or ""))

        items.append(
            RawItem(
                source_id="gdelt_india",
                source_type="news",
                url=link,
                headline=headline,
                outlet=outlet,
                published_date=pub_date,
                short_summary=headline,
                city_hint=city_hint,
                state_hint=state_hint,
                language=str(art.get("language") or "en")[:8].lower(),
                http_status=res.status_code,
                fetched_at=now_iso,
            )
        )

    return items
