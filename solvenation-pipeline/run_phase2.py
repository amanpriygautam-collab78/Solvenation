"""Phase 2 live runner: executes Stage 2 Triage + Stage 3 Source Analysis on real raw_items from pipeline.db."""

from __future__ import annotations

from collections import Counter
from pathlib import Path

from pipeline.config import BASE_DIR, load_config, load_env
from pipeline.db import connect_db
from pipeline.fetcher import PoliteFetcher
from pipeline.providers.registry import ProviderRouter
from pipeline.source_analysis import analyze_raw_item
from pipeline.triage import triage_raw_item


def main(limit: int = 20) -> None:
    load_env()
    config = load_config()
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    router = ProviderRouter(conn, config)
    router.startup_model_check()

    fetcher = PoliteFetcher(
        user_agent=config["fetcher"]["user_agent"],
        timeout_seconds=int(config["fetcher"]["timeout_seconds"]),
        default_delay_seconds=0.8,
        jitter_max_seconds=0.2,
        http_cache_conn=conn,
    )

    # Pull a realistic mix of 20 items from raw_items (latest + known noisy items)
    rows = [
        dict(r)
        for r in conn.execute(
            """
            SELECT * FROM raw_items
            WHERE headline LIKE '%buyback%'
               OR headline LIKE '%Supreme Court%'
               OR headline LIKE '%Xi Jinping%'
               OR headline LIKE '%Arrest%'
               OR headline LIKE '%UIDAI%'
               OR headline LIKE '%Digital India%'
               OR headline LIKE '%AI platform%'
               OR headline LIKE '%Muse AI%'
               OR headline LIKE '%geriatric%'
            LIMIT 10
            """
        ).fetchall()
    ]
    seen_ids = {r["id"] for r in rows}
    more = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM raw_items ORDER BY id DESC LIMIT ?", (limit * 2,)
        ).fetchall()
        if r["id"] not in seen_ids
    ]
    sample = (rows + more)[:limit]

    triage_counts: Counter[str] = Counter()
    triage_out: list[dict] = []
    analysis_out: list[dict] = []

    for row in sample:
        tr = triage_raw_item(conn, router, row)
        triage_counts[tr["category"]] += 1
        triage_out.append(tr)
        if tr["category"] in (
            "potential_problem",
            "recurring_complaint",
            "procurement_opportunity",
            "public_dataset_or_record",
            "sensitive",
        ):
            an = analyze_raw_item(
                conn,
                router,
                fetcher,
                row,
                is_sensitive=(tr["category"] == "sensitive"),
            )
            analysis_out.append(an)

    print("=" * 76)
    print(f"Phase 2 Real-Item Run Report ({len(sample)} raw_items from pipeline.db)")
    print("=" * 76)
    print("Triage category breakdown:")
    for cat, cnt in triage_counts.most_common():
        print(f"  - {cat:<26}: {cnt}")

    print("\nSample Rejected / Sensitive items (saved in triage_results with reasons):")
    for t in [x for x in triage_out if x["category"] in ("irrelevant", "sensitive")][:10]:
        print(f"  x [{t['category']:<10}] #{t['raw_item_id']} :: {t['headline'][:62]}")
        print(f"      Reason: {t['reject_reason']}")

    held_items = [x for x in triage_out if x["category"] == "queued_hold"]
    if held_items:
        print(f"\nQueued / Held for LLM triage ({len(held_items)} items):")
        for h in held_items[:5]:
            print(f"  ? #{h['raw_item_id']} :: {h['headline'][:62]} ({h['reject_reason']})")

    print(f"\nStage 3 Source Analyses run: {len(analysis_out)}")
    for a in analysis_out[:5]:
        print(f"  - raw_item #{a['raw_item_id']}: status={a['status']} full_text={a['used_full_text']} conf={a['confidence']} err={a.get('error')}")
    print("=" * 76)
    conn.close()


if __name__ == "__main__":
    main(20)
