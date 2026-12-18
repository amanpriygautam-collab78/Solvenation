"""Stage 4 runner: dedup, AI/rule filter, save pending candidates, weekly check, and export."""

from __future__ import annotations

from pathlib import Path

from pipeline.ai_filter import evaluate_cluster, upsert_candidate
from pipeline.config import BASE_DIR, load_config, load_env
from pipeline.db import connect_db
from pipeline.dedup import group_raw_items
from pipeline.exporter import export_live_problems
from pipeline.weekly_check import run_weekly_suggestions


def main() -> None:
    load_env()
    config = load_config()
    freshness_cfg = config.get("freshness", {})
    ai_cfg = config.get("ai", {})

    db_path = BASE_DIR / Path(config["paths"]["database"])
    live_path = (BASE_DIR / Path(config["paths"]["live_export"])).resolve()
    conn = connect_db(db_path)

    raw_rows = [
        dict(r)
        for r in conn.execute("SELECT * FROM raw_items ORDER BY id DESC").fetchall()
    ]
    clusters = group_raw_items(raw_rows, freshness_cfg)

    kept = 0
    newly_queued = 0
    rejected = 0

    for cluster in clusters:
        cand = evaluate_cluster(cluster, ai_cfg)
        if cand.keep:
            kept += 1
            if upsert_candidate(conn, cand):
                newly_queued += 1
        else:
            rejected += 1

    suggestions_added = run_weekly_suggestions(conn, freshness_cfg)
    export_res = export_live_problems(conn, live_path, freshness_cfg)

    pending_total = conn.execute(
        "SELECT COUNT(*) FROM problem_candidates WHERE review_status = 'pending'"
    ).fetchone()[0]
    approved_total = conn.execute(
        "SELECT COUNT(*) FROM problem_candidates WHERE review_status = 'approved'"
    ).fetchone()[0]

    print("=" * 72)
    print("Solvenation Pipeline — Stage 4 (Dedup, Filter, Weekly Check & Export)")
    print("=" * 72)
    print(f"Raw items scanned:      {len(raw_rows)}")
    print(f"Grouped clusters:       {len(clusters)}")
    print(f"Kept (score >= 6):      {kept} (newly queued: {newly_queued})")
    print(f"Rejected (noise/low):   {rejected}")
    print(f"Pending human review:   {pending_total}")
    print(f"Approved live cards:    {approved_total} -> exported to {export_res['live_path']}")
    print(f"Weekly suggestions:     +{suggestions_added} new")
    print("-" * 72)
    print("Sample pending cards ready for review in /solvenation-admin (Stage 5):")
    for row in conn.execute(
        """
        SELECT id, topic, city, score_total, verified, sensitive, title
        FROM problem_candidates
        WHERE review_status = 'pending'
        ORDER BY score_total DESC, created_at DESC
        LIMIT 8
        """
    ).fetchall():
        flags = []
        if row["verified"]:
            flags.append("verified")
        if row["sensitive"]:
            flags.append("SENSITIVE")
        flag_str = f" [{', '.join(flags)}]" if flags else ""
        print(
            f"  - ({row['score_total']}/8 | {row['topic']} | {row['city']}){flag_str} "
            f"{row['title'][:75]}"
        )
    print("=" * 72)
    conn.close()


if __name__ == "__main__":
    main()
