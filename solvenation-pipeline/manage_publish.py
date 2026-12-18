"""CLI for Solvenation Auto-Publish Mode.

Commands:
  python manage_publish.py run             Run 7-gate auto-publish + daily safety check + report
  python manage_publish.py unpublish <id>  Pause/hide a card from the public feed
  python manage_publish.py republish <id>  Re-check links and unpause a card
  python manage_publish.py list-today      List cards auto-published today
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from pipeline.auto_publish import run_auto_publish_and_safety
from pipeline.config import BASE_DIR, load_config, load_env
from pipeline.db import connect_db
from pipeline.fetcher import PoliteFetcher
from pipeline.links import resolve_and_check_link
from pipeline.sources.base import utc_now_iso


def _make_fetcher(config: dict, conn) -> PoliteFetcher:
    return PoliteFetcher(
        user_agent=config["fetcher"]["user_agent"],
        timeout_seconds=int(config["fetcher"]["timeout_seconds"]),
        default_delay_seconds=0.8,
        jitter_max_seconds=0.3,
        http_cache_conn=conn,
    )


def cmd_run(conn, config) -> None:
    fetcher = _make_fetcher(config, conn)
    rep = run_auto_publish_and_safety(conn, fetcher, config)

    log_path = BASE_DIR / "logs" / "daily_auto_publish_report.json"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with log_path.open("w", encoding="utf-8") as f:
        json.dump(rep, f, indent=2, ensure_ascii=False)

    print("=" * 76)
    print(f"Solvenation Daily Auto-Publish Report ({rep['ran_at_utc']})")
    print("=" * 76)
    print(f"Active public cards:      {rep['active_public_count']} (total in problems.json: {rep['total_in_live_file']})")
    print(f"Newly auto-published:     {len(rep['newly_auto_published'])}")
    for item in rep["newly_auto_published"]:
        print(f"  + [{item['id']}] {item['title']}")

    print(f"\nPaused (hidden from public, kept in file): {rep['paused_count']}")
    for p in rep["paused_cards"][:15]:
        print(f"  ! [{p['id']}] ({p['reason']}) {p['title']}")

    print(f"\nHeld (written to held.json, not public):   {rep['held_count']}")
    for h in rep["held_cards"][:15]:
        print(f"  - [{h['id']}] {', '.join(h['reasons'])} :: {h['title'][:65]}")

    print("\n5 Active Published Cards & Their Sources:")
    for idx, c in enumerate(rep["sample_published"], 1):
        print(f"  [{idx}] {c['id']} ({c['reviewStatus']} | {c['status']}) — {c['title']}")
        print(f"      Published: {c['publishedAt']} | Location: {c.get('location', {}).get('text')}")
        for s in c.get("sources", []):
            print(f"      * [{s['type']}] {s['outlet']} ({s['date'][:10]}) linkOk={s['linkOk']} -> {s['finalUrl']}")
    print("=" * 76)


def cmd_unpublish(conn, config, card_id: str) -> None:
    now = utc_now_iso()
    cur = conn.execute(
        "UPDATE problem_candidates SET paused_reason = 'manual_unpublish', updated_at = ? WHERE id = ?",
        (now, card_id),
    )
    conn.commit()
    if cur.rowcount == 0:
        print(f"Card not found: {card_id}")
        sys.exit(1)
    # Re-export so problems.json reflects the pause immediately
    fetcher = _make_fetcher(config, conn)
    run_auto_publish_and_safety(conn, fetcher, config)
    print(f"Unpublished (paused) {card_id} -> hidden from public feed.")


def cmd_republish(conn, config, card_id: str) -> None:
    row = conn.execute(
        "SELECT id, sources_json FROM problem_candidates WHERE id = ?", (card_id,)
    ).fetchone()
    if not row:
        print(f"Card not found: {card_id}")
        sys.exit(1)

    fetcher = _make_fetcher(config, conn)
    sources = json.loads(row["sources_json"] or "[]")
    all_ok = True
    for s in sources:
        chk = resolve_and_check_link(fetcher, s.get("finalUrl") or s.get("url") or "")
        s["finalUrl"] = chk.final_url
        s["linkOk"] = chk.link_ok
        s["checkedAt"] = chk.checked_at
        if not chk.link_ok:
            all_ok = False

    if not all_ok:
        print(f"Cannot republish {card_id}: one or more source links failed HTTP 200.")
        sys.exit(1)

    now = utc_now_iso()
    conn.execute(
        "UPDATE problem_candidates SET paused_reason = NULL, sources_json = ?, updated_at = ? WHERE id = ?",
        (json.dumps(sources, ensure_ascii=False), now, card_id),
    )
    conn.commit()
    run_auto_publish_and_safety(conn, fetcher, config)
    print(f"Republished {card_id} -> live on public feed.")


def cmd_list_today(conn) -> None:
    today = utc_now_iso()[:10]
    rows = conn.execute(
        """
        SELECT id, title, publish_review_status, published_at, paused_reason
        FROM problem_candidates
        WHERE published_at LIKE ?
        ORDER BY published_at DESC
        """,
        (f"{today}%",),
    ).fetchall()
    print(f"Cards published today ({today} UTC): {len(rows)}")
    for r in rows:
        paused = f" [PAUSED: {r['paused_reason']}]" if r["paused_reason"] else ""
        print(f"  - {r['id']} ({r['publish_review_status']}) {r['published_at']}{paused} — {r['title']}")


def main() -> None:
    load_env()
    config = load_config()
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    parser = argparse.ArgumentParser(description="Solvenation Auto-Publish Manager")
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("run")
    p_un = sub.add_parser("unpublish")
    p_un.add_argument("id")
    p_re = sub.add_parser("republish")
    p_re.add_argument("id")
    sub.add_parser("list-today")

    args = parser.parse_args()
    if args.cmd == "run":
        cmd_run(conn, config)
    elif args.cmd == "unpublish":
        cmd_unpublish(conn, config, args.id)
    elif args.cmd == "republish":
        cmd_republish(conn, config, args.id)
    elif args.cmd == "list-today":
        cmd_list_today(conn)
    conn.close()


if __name__ == "__main__":
    main()
