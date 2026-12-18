"""One-time 45-to-60 day backfill across ALL 28 configured Indian cities, civic RSS feeds,
software tenders, and challenges + Stage 2-5 AI verification on newly fetched items.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

from pipeline.config import BASE_DIR, load_config, load_env, update_source_last_fetched
from pipeline.db import connect_db, record_source_run, save_raw_items
from pipeline.fetcher import PoliteFetcher
from pipeline.generator import (
    bridge_verified_records_to_candidates,
    generate_problem_statement,
    generate_procurement_opportunity,
)
from pipeline.providers.registry import ProviderRouter
from pipeline.source_analysis import analyze_raw_item
from pipeline.sources.base import utc_now_iso
from pipeline.sources.google_news_rss import fetch_google_news_rss
from pipeline.sources.india_challenges import fetch_india_gov_challenges
from pipeline.sources.indian_rss import fetch_indian_rss
from pipeline.sources.pib_rss import fetch_pib_rss
from pipeline.sources.prs_parliament import fetch_prs_and_parliament
from pipeline.sources.tenders_rss import fetch_india_software_tenders_rss
from pipeline.triage import triage_raw_item
from pipeline.verifier import verify_generated_record


def main(max_ai_items: int = 12) -> None:
    load_env()
    config = load_config()
    cities = config["region"]["cities"]
    freshness_cfg = config.get("freshness", {})
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    fetcher = PoliteFetcher(
        user_agent=config["fetcher"]["user_agent"],
        timeout_seconds=int(config["fetcher"]["timeout_seconds"]),
        default_delay_seconds=1.2,
        jitter_max_seconds=0.4,
        http_cache_conn=conn,
    )

    print("=" * 74)
    print(f"Solvenation 60-Day Backfill across all {len(cities)} Indian cities")
    print("=" * 74)

    jobs = [
        ("google_news_rss", lambda: fetch_google_news_rss(fetcher, cities, rate_limit=1.5, max_items=90, window_days=60)),
        ("indian_outlet_rss", lambda: fetch_indian_rss(fetcher, cities, rate_limit=1.5, max_items=60)),
        ("pib_rss", lambda: fetch_pib_rss(fetcher, cities, rate_limit=1.5, max_items=25)),
        ("india_software_tenders_rss", lambda: fetch_india_software_tenders_rss(fetcher, cities, rate_limit=2.0, max_items=40)),
        ("sih_and_gov_challenges", lambda: fetch_india_gov_challenges(fetcher, cities, rate_limit=2.0, max_items=30)),
        ("prs_and_sansad", lambda: fetch_prs_and_parliament(fetcher, cities, freshness_cfg, 2.0, 20)),
    ]

    total_new = 0
    for src_id, fn in jobs:
        started = utc_now_iso()
        try:
            items = fn()
            tot, ins = save_raw_items(conn, items)
            finished = utc_now_iso()
            record_source_run(conn, src_id, started, finished, "ok", tot, ins)
            update_source_last_fetched(src_id, finished)
            total_new += ins
            print(f"[ OK ] {src_id:<28} fetched={tot:<3} new={ins}")
        except Exception as exc:
            finished = utc_now_iso()
            record_source_run(conn, src_id, started, finished, "error", 0, 0, str(exc))
            print(f"[FAIL] {src_id:<28} error={exc}")

    print(f"\nTotal new unique raw items added: {total_new}")

    # Run Stages 2-5 on un-triaged recent items if either Gemini or OpenRouter key is set
    has_gemini = bool(os.getenv("GEMINI_API_KEY", "").strip())
    has_or = bool(os.getenv("OPENROUTER_API_KEY", "").strip())

    if has_gemini or has_or:
        if not has_gemini and has_or:
            config.setdefault("ai", {})
            config["ai"]["writer_provider"] = "openrouter"
            config["ai"]["verifier_provider"] = "openrouter"
            config["ai"]["gemini_main_model"] = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free"
            config["ai"]["gemini_fast_model"] = "nvidia/nemotron-3.5-lightning:free"
            config["ai"]["openrouter_verify_model"] = "openrouter/free"
            config["ai"]["fallbacks"] = {
                "gemini_main": ["openrouter/free"],
                "gemini_fast": ["openrouter/free"],
                "openrouter_verify": ["nvidia/nemotron-3-ultra-550b-a55b:free", "openrouter/free"],
            }
            config["ai"]["max_retries"] = 1

        router = ProviderRouter(conn, config)
        router.startup_model_check()

        untriaged = [
            dict(r)
            for r in conn.execute(
                """
                SELECT r.* FROM raw_items r
                LEFT JOIN triage_results t ON t.raw_item_id = r.id
                WHERE t.id IS NULL
                ORDER BY r.id DESC
                LIMIT ?
                """,
                (max_ai_items,),
            ).fetchall()
        ]
        print(f"\nRunning Stages 2-5 on {len(untriaged)} un-triaged items...")
        verified_here = 0
        for row in untriaged:
            tr = triage_raw_item(conn, router, row)
            if tr["category"] not in (
                "potential_problem",
                "recurring_complaint",
                "procurement_opportunity",
                "public_dataset_or_record",
            ):
                print(f"  [DROP {tr['category']}] #{row['id']} :: {row['headline'][:58]}")
                continue

            an = analyze_raw_item(conn, router, fetcher, row, is_sensitive=False)
            if an["status"] != "ok":
                print(f"  [HOLD analysis] #{row['id']} :: {an.get('error')}")
                continue

            if tr["category"] == "procurement_opportunity":
                gen = generate_procurement_opportunity(conn, router, row, an["analysis"])
            else:
                gen = generate_problem_statement(conn, router, row, an["analysis"])

            if not gen.get("ok") or gen.get("status") in ("rejected", "held"):
                print(f"  [HOLD gen] #{row['id']} :: {gen.get('reject_reason') or gen.get('error')}")
                continue

            rec_row = dict(
                conn.execute("SELECT * FROM generated_records WHERE id = ?", (gen["record_id"],)).fetchone()
            )
            src_text = f"{row['headline']} {row['short_summary']} {json.dumps(an['analysis'], ensure_ascii=False)}"
            ver = verify_generated_record(conn, router, rec_row, src_text)
            print(f"  [VERIFIED={ver['status']}] #{row['id']} -> {gen['record_id']} :: {row['headline'][:52]}")
            if ver["status"] == "passed":
                verified_here += 1

        print(f"Newly verified in this backfill batch: {verified_here}")

    bridged = bridge_verified_records_to_candidates(conn)
    print(f"Bridged {bridged} verified record(s) into Admin Review queue (problem_candidates).")
    conn.close()


if __name__ == "__main__":
    main(12)
