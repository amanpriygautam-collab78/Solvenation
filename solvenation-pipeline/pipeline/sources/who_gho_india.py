"""Stage 3 source: WHO Global Health Observatory OData API (India).

Free, no API key required. Pulls latest health access statistics for India
and flags records older than freshness.records.flag_over_months (24 months).
"""

from __future__ import annotations

import json
from typing import Any

from pipeline.fetcher import PoliteFetcher
from pipeline.freshness import is_record_stale_flag
from pipeline.sources.base import RawItem, clean_snippet, utc_now_iso

WHO_INDICATORS: list[tuple[str, str]] = [
    ("HWF_0001", "Medical doctors (per 10,000 population)"),
    ("UHC_INDEX_REPORTED", "Universal Health Coverage service index"),
]


def fetch_who_gho_india(
    fetcher: PoliteFetcher,
    freshness_cfg: dict[str, Any],
    rate_limit: float = 1.5,
) -> list[RawItem]:
    items: list[RawItem] = []
    now_iso = utc_now_iso()

    for code, label in WHO_INDICATORS:
        url = (
            f"https://ghoapi.azureedge.net/api/{code}"
            "?$filter=SpatialDim%20eq%20'IND'&$orderby=TimeDim%20desc&$top=1"
        )
        res = fetcher.get(url, min_delay_seconds=rate_limit, check_robots=False)
        if not res.ok:
            continue

        try:
            payload = json.loads(res.text)
            rows = payload.get("value") or []
        except Exception:
            continue

        for row in rows[:1]:
            val = row.get("NumericValue")
            year = str(row.get("TimeDim") or "").strip()
            if val is None or not year:
                continue

            pub_date = f"{year}-12-31"
            stale_flag = is_record_stale_flag(pub_date, freshness_cfg)
            flag_note = " [Flagged: record older than 24 months]" if stale_flag else ""

            headline = f"WHO India — {label}: {round(float(val), 2)} ({year})"
            summary = clean_snippet(
                f"WHO Global Health Observatory latest edition for India reports {label} = {round(float(val), 2)} ({year}).{flag_note}"
            )
            items.append(
                RawItem(
                    source_id="who_gho_india",
                    source_type="record",
                    url=f"https://www.who.int/data/gho/data/indicators/indicator-details/GHO/{code}?year={year}",
                    headline=headline,
                    outlet="WHO Global Health Observatory",
                    published_date=pub_date,
                    short_summary=summary,
                    city_hint=None,
                    state_hint="India",
                    language="en",
                    http_status=res.status_code,
                    fetched_at=now_iso,
                )
            )

    return items
