"""Stage 1 runner: initializes SQLite and runs all enabled Stage 1 news sources.

Each source fails safely on its own without stopping the rest.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Callable

from pipeline.config import (
    BASE_DIR,
    load_config,
    load_env,
    load_sources_registry,
    update_source_last_fetched,
)
from pipeline.db import connect_db, record_source_run, save_raw_items
from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import RawItem, utc_now_iso
from pipeline.sources.gdelt_india import fetch_gdelt_india
from pipeline.sources.google_news_rss import fetch_google_news_rss
from pipeline.sources.indian_rss import fetch_indian_rss
from pipeline.sources.newsdata_api import fetch_newsdata_india
from pipeline.sources.pib_rss import fetch_pib_rss

SourceFn = Callable[..., list[RawItem]]

STAGE1_MODULES: dict[str, SourceFn] = {
    "google_news_rss": fetch_google_news_rss,
    "gdelt_india": fetch_gdelt_india,
    "pib_rss": fetch_pib_rss,
    "indian_outlet_rss": fetch_indian_rss,
    "newsdata_api": fetch_newsdata_india,
}


def main() -> None:
    load_env()
    config = load_config()
    registry = load_sources_registry()

    cities = config["region"]["cities"]
    fetcher_cfg = config["fetcher"]
    max_items = int(fetcher_cfg.get("max_items_per_source", 25))

    fetcher = PoliteFetcher(
        user_agent=fetcher_cfg["user_agent"],
        timeout_seconds=int(fetcher_cfg.get("timeout_seconds", 15)),
        default_delay_seconds=float(fetcher_cfg.get("default_delay_seconds", 1.5)),
    )

    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    print("=" * 72)
    print("Solvenation Pipeline — Stage 1 (News Sources Test Run)")
    print(f"Database: {db_path}")
    print(f"Cities configured: {', '.join(c['name'] for c in cities)}")
    print("=" * 72)

    stage1_sources = [s for s in registry if s.get("stage") == 1]

    for src in stage1_sources:
        src_id = src["id"]
        name = src["name"]
        if not src.get("enabled", False):
            print(f"[SKIP] {name} (disabled in sources.yaml)")
            continue

        fn = STAGE1_MODULES.get(src_id)
        if fn is None:
            continue

        if src_id == "newsdata_api" and not os.getenv("NEWSDATA_API_KEY", "").strip():
            print(f"[SKIP] {name} (no NEWSDATA_API_KEY in .env — optional)")
            continue

        started_at = utc_now_iso()
        rate_limit = float(src.get("rate_limit_seconds", 2.0))

        try:
            items = fn(
                fetcher=fetcher,
                cities=cities,
                rate_limit=rate_limit,
                max_items=max_items,
            )
            total, inserted = save_raw_items(conn, items)
            finished_at = utc_now_iso()
            record_source_run(conn, src_id, started_at, finished_at, "ok", total, inserted)
            update_source_last_fetched(src_id, finished_at)
            print(f"[ OK ] {name:<42} fetched={total:<3} new={inserted}")
        except Exception as exc:
            finished_at = utc_now_iso()
            record_source_run(conn, src_id, started_at, finished_at, "error", 0, 0, str(exc))
            print(f"[FAIL] {name:<42} error={exc}")

    # Show sample rows stored in SQLite
    cur = conn.execute(
        """
        SELECT source_id, published_date, outlet, city_hint, headline, url
        FROM raw_items
        ORDER BY id DESC
        LIMIT 8
        """
    )
    rows = cur.fetchall()
    total_in_db = conn.execute("SELECT COUNT(*) FROM raw_items").fetchone()[0]

    print("-" * 72)
    print(f"Total unique real items stored in SQLite: {total_in_db}")
    print("Latest 8 fetched headlines:")
    for row in rows:
        city_tag = f"[{row['city_hint']}] " if row["city_hint"] else ""
        print(
            f"  - ({row['source_id']} | {row['published_date']} | {row['outlet']}) "
            f"{city_tag}{row['headline'][:85]}"
        )
    print("=" * 72)
    conn.close()


if __name__ == "__main__":
    main()
