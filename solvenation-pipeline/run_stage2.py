"""Stage 2 runner: runs all enabled automated Stage 2 tender & challenge sources
and lists which portals use manual import (import_manual.py).
"""

from __future__ import annotations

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
from pipeline.sources.global_challenges import fetch_global_challenges
from pipeline.sources.india_challenges import fetch_india_gov_challenges
from pipeline.sources.tenders_rss import fetch_india_software_tenders_rss

SourceFn = Callable[..., list[RawItem]]

STAGE2_MODULES: dict[str, SourceFn] = {
    "india_software_tenders_rss": fetch_india_software_tenders_rss,
    "sih_and_gov_challenges": fetch_india_gov_challenges,
    "global_challenges": fetch_global_challenges,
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
    print("Solvenation Pipeline — Stage 2 (Tenders & Challenges Test Run)")
    print(f"Cities configured: {len(cities)} Tier 1 & Tier 2 Indian cities")
    print("=" * 72)

    stage2_sources = [s for s in registry if s.get("stage") == 2]

    for src in stage2_sources:
        src_id = src["id"]
        name = src["name"]

        if src.get("auth") == "manual_import":
            print(f"[MANUAL] {name:<44} (use import_manual.py)")
            continue

        if not src.get("enabled", False):
            print(f"[SKIP]   {name} (disabled)")
            continue

        fn = STAGE2_MODULES.get(src_id)
        if fn is None:
            continue

        started_at = utc_now_iso()
        rate_limit = float(src.get("rate_limit_seconds", 2.5))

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
            print(f"[ OK ]   {name:<44} fetched={total:<3} new={inserted}")
        except Exception as exc:
            finished_at = utc_now_iso()
            record_source_run(conn, src_id, started_at, finished_at, "error", 0, 0, str(exc))
            print(f"[FAIL]   {name:<44} error={exc}")

    # Show sample Stage 2 rows saved
    rows = conn.execute(
        """
        SELECT source_id, source_type, published_date, outlet, city_hint, headline
        FROM raw_items
        WHERE source_type IN ('tender', 'challenge')
        ORDER BY id DESC
        LIMIT 8
        """
    ).fetchall()
    total_s2 = conn.execute(
        "SELECT COUNT(*) FROM raw_items WHERE source_type IN ('tender', 'challenge')"
    ).fetchone()[0]
    total_all = conn.execute("SELECT COUNT(*) FROM raw_items").fetchone()[0]

    print("-" * 72)
    print(f"Stage 2 items in SQLite: {total_s2} | Total items in SQLite: {total_all}")
    print("Latest Stage 2 software tenders & challenges:")
    for r in rows:
        city_tag = f"[{r['city_hint']}] " if r["city_hint"] else ""
        print(
            f"  - ({r['source_type']} | {r['outlet']} | {r['published_date']}) "
            f"{city_tag}{r['headline'][:82]}"
        )
    print("=" * 72)
    conn.close()


if __name__ == "__main__":
    main()
