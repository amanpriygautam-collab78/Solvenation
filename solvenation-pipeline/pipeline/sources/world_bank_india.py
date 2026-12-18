"""Stage 3 source: World Bank Open Data API (India).

Completely free, no API key required, CC-BY 4.0 license (production allowed).
Pulls latest editions of key Indian public-service indicators and flags any
record older than freshness.records.flag_over_months (default 24 months).
"""

from __future__ import annotations

import json
from typing import Any

from pipeline.fetcher import PoliteFetcher
from pipeline.freshness import is_record_stale_flag
from pipeline.sources.base import RawItem, clean_snippet, utc_now_iso

INDICATORS: list[tuple[str, str]] = [
    ("SH.H2O.SMDW.ZS", "Safely managed drinking water services (% of population)"),
    ("SH.MED.BEDS.ZS", "Hospital beds (per 1,000 people)"),
    ("IT.NET.USER.ZS", "Individuals using the Internet (% of population)"),
    ("SE.ADT.LITR.ZS", "Adult literacy rate (% of people ages 15+)"),
]


def fetch_world_bank_india(
    fetcher: PoliteFetcher,
    freshness_cfg: dict[str, Any],
    rate_limit: float = 1.5,
) -> list[RawItem]:
    items: list[RawItem] = []
    now_iso = utc_now_iso()
    backfill_editions = int(freshness_cfg.get("records", {}).get("backfill_editions", 2))

    for code, label in INDICATORS:
        url = (
            f"https://api.worldbank.org/v2/country/IND/indicator/{code}"
            "?format=json&mrnev=2"
        )
        res = fetcher.get(url, min_delay_seconds=rate_limit, check_robots=False)
        if not res.ok:
            continue

        try:
            payload = json.loads(res.text)
            rows = payload[1] if isinstance(payload, list) and len(payload) > 1 else []
        except Exception:
            continue

        for row in (rows or [])[:backfill_editions]:
            value = row.get("value")
            year = str(row.get("date") or "").strip()
            if value is None or not year:
                continue

            pub_date = f"{year}-12-31"
            stale_flag = is_record_stale_flag(pub_date, freshness_cfg)
            flag_note = " [Flagged: record older than 24 months]" if stale_flag else ""

            headline = f"India {label}: {round(float(value), 2)} ({year})"
            summary = clean_snippet(
                f"World Bank Open Data (CC-BY 4.0) reports India {label} at {round(float(value), 2)} for {year}.{flag_note}"
            )
            record_url = f"https://data.worldbank.org/indicator/{code}?locations=IN&year={year}"

            items.append(
                RawItem(
                    source_id="world_bank_india",
                    source_type="record",
                    url=record_url,
                    headline=headline,
                    outlet="World Bank Open Data",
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
