"""Stage 3 runner: Complaints, Public Records, and Parliament Q&A sources."""

from __future__ import annotations

import os
from pathlib import Path

from pipeline.config import (
    BASE_DIR,
    load_config,
    load_env,
    load_sources_registry,
    update_source_last_fetched,
)
from pipeline.db import connect_db, record_source_run, save_raw_items
from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import utc_now_iso
from pipeline.sources.prs_parliament import fetch_prs_and_parliament
from pipeline.sources.stage3_keyed import (
    fetch_reddit_city_complaints,
    fetch_reliefweb_india,
)
from pipeline.sources.who_gho_india import fetch_who_gho_india
from pipeline.sources.world_bank_india import fetch_world_bank_india


def main() -> None:
    load_env()
    config = load_config()
    registry = load_sources_registry()

    cities = config["region"]["cities"]
    freshness_cfg = config.get("freshness", {})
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
    print("Solvenation Pipeline — Stage 3 (Complaints, Records & Parliament)")
    print("=" * 72)

    stage3_sources = [s for s in registry if s.get("stage") == 3]

    for src in stage3_sources:
        src_id = src["id"]
        name = src["name"]

        if src.get("auth") == "manual_import":
            print(f"[MANUAL] {name:<48} (use import_manual.py)")
            continue
        if not src.get("enabled", False):
            print(f"[SKIP]   {name} (disabled)")
            continue

        started_at = utc_now_iso()
        rate_limit = float(src.get("rate_limit_seconds", 2.0))

        try:
            if src_id == "world_bank_india":
                items = fetch_world_bank_india(fetcher, freshness_cfg, rate_limit)
            elif src_id == "who_gho_india":
                items = fetch_who_gho_india(fetcher, freshness_cfg, rate_limit)
            elif src_id == "prs_and_sansad":
                items = fetch_prs_and_parliament(
                    fetcher, cities, freshness_cfg, rate_limit, max_items
                )
            elif src_id == "reliefweb_india":
                if not os.getenv("RELIEFWEB_APPNAME", "").strip():
                    print(f"[SKIP]   {name:<48} (no RELIEFWEB_APPNAME)")
                    continue
                items = fetch_reliefweb_india(fetcher, rate_limit, max_items)
            elif src_id == "reddit_india_cities":
                if not os.getenv("REDDIT_CLIENT_ID", "").strip():
                    print(f"[SKIP]   {name:<48} (no REDDIT_CLIENT_ID)")
                    continue
                items = fetch_reddit_city_complaints(freshness_cfg, max_items)
            elif src_id == "data_gov_in":
                if not os.getenv("DATA_GOV_IN_API_KEY", "").strip():
                    print(f"[SKIP]   {name:<48} (no DATA_GOV_IN_API_KEY)")
                    continue
                items = []
            else:
                continue

            total, inserted = save_raw_items(conn, items)
            finished_at = utc_now_iso()
            record_source_run(conn, src_id, started_at, finished_at, "ok", total, inserted)
            update_source_last_fetched(src_id, finished_at)
            print(f"[ OK ]   {name:<48} fetched={total:<3} new={inserted}")
        except Exception as exc:
            finished_at = utc_now_iso()
            record_source_run(conn, src_id, started_at, finished_at, "error", 0, 0, str(exc))
            print(f"[FAIL]   {name:<48} error={exc}")

    rows = conn.execute(
        """
        SELECT source_type, outlet, published_date, headline
        FROM raw_items
        WHERE source_type IN ('record', 'complaint')
        ORDER BY id DESC
        LIMIT 8
        """
    ).fetchall()
    total_s3 = conn.execute(
        "SELECT COUNT(*) FROM raw_items WHERE source_type IN ('record', 'complaint')"
    ).fetchone()[0]
    total_all = conn.execute("SELECT COUNT(*) FROM raw_items").fetchone()[0]

    print("-" * 72)
    print(f"Stage 3 items in SQLite: {total_s3} | Total items in SQLite: {total_all}")
    for r in rows:
        print(f"  - ({r['source_type']} | {r['outlet']} | {r['published_date']}) {r['headline'][:78]}")
    print("=" * 72)
    conn.close()


if __name__ == "__main__":
    main()
