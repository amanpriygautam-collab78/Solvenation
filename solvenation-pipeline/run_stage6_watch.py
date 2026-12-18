"""Stage 6 runner: 'Keep it true' watcher."""

from __future__ import annotations

from pathlib import Path

from pipeline.config import BASE_DIR, load_config, load_env
from pipeline.db import connect_db
from pipeline.watcher import run_keep_it_true_watcher


def main() -> None:
    load_env()
    config = load_config()
    freshness_cfg = config.get("freshness", {})
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    res = run_keep_it_true_watcher(conn, freshness_cfg)
    print("=" * 72)
    print("Solvenation Pipeline — Stage 6 ('Keep it true' Watcher)")
    print("=" * 72)
    print(f"Published problems re-checked: {res['checked']}")
    print(f"New 'Needs checking' alerts:   {res['flagged_needs_checking']}")
    print(f"Imported public reports:       {res['imported_public_reports']}")
    print(f"Stale cards detected (>60d):   {res['stale_detected']}")
    print("=" * 72)
    conn.close()


if __name__ == "__main__":
    main()
