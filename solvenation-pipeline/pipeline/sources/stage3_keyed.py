"""Stage 3 optional sources requiring free keys/appname:
- data.gov.in (DATA_GOV_IN_API_KEY)
- ReliefWeb UN OCHA (RELIEFWEB_APPNAME)
- Reddit city communities (REDDIT_CLIENT_ID + REDDIT_CLIENT_SECRET)

Each skips cleanly when its key is not present in solvenation-pipeline/.env.
"""

from __future__ import annotations

import json
import os
from typing import Any

import requests

from pipeline.fetcher import PoliteFetcher
from pipeline.freshness import is_within_days
from pipeline.sources.base import RawItem, clean_snippet, normalize_date, utc_now_iso


def fetch_reliefweb_india(
    fetcher: PoliteFetcher,
    rate_limit: float = 2.0,
    max_items: int = 10,
) -> list[RawItem]:
    appname = os.getenv("RELIEFWEB_APPNAME", "").strip()
    if not appname:
        return []

    url = (
        f"https://api.reliefweb.int/v1/reports?appname={appname}"
        f"&filter[field]=country&filter[value]=India&limit={max_items}"
        "&sort[]=date:desc&fields[include][]=title&fields[include][]=url&fields[include][]=date.created"
    )
    res = fetcher.get(url, min_delay_seconds=rate_limit, check_robots=False)
    if not res.ok:
        raise RuntimeError(f"ReliefWeb fetch failed: {res.error}")

    payload = json.loads(res.text)
    now_iso = utc_now_iso()
    items: list[RawItem] = []

    for row in payload.get("data") or []:
        fields = row.get("fields") or {}
        title = clean_snippet(str(fields.get("title") or ""), max_chars=220)
        link = str(fields.get("url") or "").strip()
        created = str((fields.get("date") or {}).get("created") or "")
        if not title or not link:
            continue
        items.append(
            RawItem(
                source_id="reliefweb_india",
                source_type="record",
                url=link,
                headline=title,
                outlet="ReliefWeb (UN OCHA)",
                published_date=normalize_date(created),
                short_summary=title,
                city_hint=None,
                state_hint="India",
                language="en",
                http_status=res.status_code,
                fetched_at=now_iso,
            )
        )
    return items


def fetch_reddit_city_complaints(
    freshness_cfg: dict[str, Any],
    max_items: int = 15,
) -> list[RawItem]:
    client_id = os.getenv("REDDIT_CLIENT_ID", "").strip()
    client_secret = os.getenv("REDDIT_CLIENT_SECRET", "").strip()
    user_agent = os.getenv("REDDIT_USER_AGENT", "SolvenationPipeline/0.1").strip()
    if not client_id or not client_secret:
        return []

    # Obtain official OAuth app-only token
    token_resp = requests.post(
        "https://www.reddit.com/api/v1/access_token",
        auth=(client_id, client_secret),
        data={"grant_type": "client_credentials"},
        headers={"User-Agent": user_agent},
        timeout=15,
    )
    if token_resp.status_code != 200:
        raise RuntimeError(f"Reddit OAuth failed: HTTP {token_resp.status_code}")

    token = token_resp.json().get("access_token")
    headers = {"Authorization": f"bearer {token}", "User-Agent": user_agent}
    theme_days = int(freshness_cfg.get("complaints", {}).get("theme_window_days", 90))
    now_iso = utc_now_iso()
    items: list[RawItem] = []

    subreddits = [
        ("pune", "Pune", "Maharashtra"),
        ("mumbai", "Mumbai", "Maharashtra"),
        ("bangalore", "Bengaluru", "Karnataka"),
        ("hyderabad", "Hyderabad", "Telangana"),
    ]

    for sub, city, state in subreddits:
        if len(items) >= max_items:
            break
        resp = requests.get(
            f"https://oauth.reddit.com/r/{sub}/search",
            params={"q": "portal OR app OR helpline OR water OR garbage OR bus", "restrict_sr": "on", "t": "month", "limit": 5},
            headers=headers,
            timeout=15,
        )
        if resp.status_code != 200:
            continue
        children = (resp.json().get("data") or {}).get("children") or []
        for child in children:
            post = child.get("data") or {}
            title = clean_snippet(str(post.get("title") or ""), max_chars=200)
            permalink = str(post.get("permalink") or "").strip()
            created_utc = post.get("created_utc")
            if not title or not permalink:
                continue
            from datetime import datetime, timezone

            pub_date = (
                datetime.fromtimestamp(float(created_utc), tz=timezone.utc).strftime("%Y-%m-%d")
                if created_utc
                else normalize_date(None)
            )
            if not is_within_days(pub_date, theme_days):
                continue

            # Never store Reddit author usernames or personal details
            items.append(
                RawItem(
                    source_id="reddit_india_cities",
                    source_type="complaint",
                    url=f"https://www.reddit.com{permalink}",
                    headline=title,
                    outlet=f"Reddit r/{sub}",
                    published_date=pub_date,
                    short_summary=clean_snippet(str(post.get("selftext") or title)),
                    city_hint=city,
                    state_hint=state,
                    language="en",
                    http_status=200,
                    fetched_at=now_iso,
                )
            )
    return items
