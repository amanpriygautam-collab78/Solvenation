"""Run second-step enrichment (detailed whatCouldBeBuilt, location, officialContact)
on approved and pending cards, then re-export data/live/problems.json.
"""

from __future__ import annotations

import json
from pathlib import Path

from pipeline.config import BASE_DIR, load_config, load_env
from pipeline.db import connect_db
from pipeline.enricher import enrich_candidate_card
from pipeline.exporter import export_live_problems
from pipeline.fetcher import PoliteFetcher


def main(limit: int = 5) -> None:
    load_env()
    config = load_config()
    cities = config["region"]["cities"]
    freshness_cfg = config.get("freshness", {})
    ai_cfg = config.get("ai", {})

    db_path = BASE_DIR / Path(config["paths"]["database"])
    live_path = (BASE_DIR / Path(config["paths"]["live_export"])).resolve()
    conn = connect_db(db_path)

    fetcher = PoliteFetcher(
        user_agent=config["fetcher"]["user_agent"],
        timeout_seconds=int(config["fetcher"]["timeout_seconds"]),
        default_delay_seconds=0.8,
        jitter_max_seconds=0.3,
        http_cache_conn=conn,
    )

    # Pick up to 5 cards: approved non-stale first, then highest-scored pending
    rows = conn.execute(
        """
        SELECT * FROM problem_candidates
        WHERE review_status IN ('approved', 'pending')
        ORDER BY
            CASE WHEN review_status = 'approved' THEN 0 ELSE 1 END,
            score_total DESC,
            created_at DESC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()

    results = []
    for row in rows:
        res = enrich_candidate_card(conn, fetcher, dict(row), cities, ai_cfg)
        res["review_status"] = row["review_status"]
        results.append(res)

    export_res = export_live_problems(conn, live_path, freshness_cfg, fetcher=fetcher)

    out_path = BASE_DIR / "logs" / "enrich_5_cards_report.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as f:
        json.dump(
            {"enriched": results, "export": export_res},
            f,
            indent=2,
            ensure_ascii=False,
        )

    print("=" * 74)
    print(f"Enriched {len(results)} cards -> saved full JSON to {out_path}")
    print(f"Live export: {export_res['exported_count']} approved cards -> {export_res['live_path']}")
    print("=" * 74)
    for idx, r in enumerate(results, 1):
        wcbb = r["whatCouldBeBuilt"]
        loc = r["location"]
        oc = r["officialContact"]
        print(f"\n[{idx}] {r['id']} ({r['review_status']}): {r['title']}")
        print(f"    Location:         {loc['text']} (level={loc['level']}, sourceUrl={loc['sourceUrl']})")
        print(f"    Official contact: {oc if oc else 'null'}")
        print(f"    Solution name:    {wcbb['solutionName']}")
        print(f"    Confidence:       {wcbb['confidence']} (full_text_read={r['any_full_text_read']})")
        print(f"    Data needed:      {[d['text'] for d in wcbb['dataNeeded']]}")
        print(f"    Effort:           {wcbb['effortWeeks']}")
    conn.close()


if __name__ == "__main__":
    main(5)
