"""Stage 2 source: Public RSS discovery of Indian municipal & state software tenders/RFPs.

Filters strictly to software-type tenders (apps, portals, dashboards, AI/OCR,
grievance systems) and drops physical construction or supply tenders.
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

TENDER_QUERIES = [
    '(tender OR RFP OR "invites bids") ("mobile app" OR "web portal" OR dashboard OR software OR AI) India when:30d',
    '(municipal OR "smart city" OR "state government") (tender OR RFP) (grievance OR GIS OR digitization OR automation) India when:30d',
    '(tender OR RFP OR "expression of interest") (HMIS OR "hospital management" OR "e-governance" OR "land records" OR "water billing") India when:45d',
    '(NIC OR MeitY OR eGov OR "municipal corporation" OR "scholarship portal" OR "mandi") (tender OR RFP OR software) India when:45d',
]


def fetch_india_software_tenders_rss(
    fetcher: PoliteFetcher,
    cities: list[dict[str, Any]],
    rate_limit: float = 2.5,
    max_items: int = 20,
) -> list[RawItem]:
    items: list[RawItem] = []
    seen_urls: set[str] = set()
    now_iso = utc_now_iso()

    for query in TENDER_QUERIES:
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

            outlet = "India Tender Notice"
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
                    source_id="india_software_tenders_rss",
                    source_type="tender",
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
