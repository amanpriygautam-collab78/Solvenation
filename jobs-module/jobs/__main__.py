"""Command line.

  python -m jobs fetch                    fetch from every source that has a key, and save
  python -m jobs fetch --source jooble    only one source (adzuna, jooble, jsearch, greenhouse, lever)
  python -m jobs fetch --sample           use the offline sample data (no API keys needed)
  python -m jobs usage                    API calls used this month, per source
  python -m jobs export                   check all saved jobs again for routine work and write jobs.json for the
                                          website (SITE_DATA_DIR). Uses no API call.
  python -m jobs check                    run the freshness check now (add --links to also check job links)
  python -m jobs serve                    start the API only           -> http://127.0.0.1:8000/docs
  python -m jobs run                      start the API + scheduler (fetch every 12h, check daily at 3:00 IST)
  python -m jobs stats                    print job counts
"""
from __future__ import annotations

import argparse
import json
import logging

from jobs.config import settings


def _print(data) -> None:
    print(json.dumps(data, indent=2, default=str, ensure_ascii=False))


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m jobs", description="Local jobs module")
    sub = parser.add_subparsers(dest="command", required=True)
    f = sub.add_parser("fetch", help="fetch and save jobs")
    f.add_argument("--sample", action="store_true", help="use offline sample data")
    f.add_argument("--source", action="append", help="only this source (can repeat)")
    c = sub.add_parser("check", help="run the freshness check")
    c.add_argument("--links", action="store_true", help="also open job links to find dead ones")
    for name in ("serve", "run"):
        s = sub.add_parser(name)
        s.add_argument("--host", default="127.0.0.1")
        s.add_argument("--port", type=int, default=8000)
        if name == "run":
            s.add_argument("--sample", action="store_true", help="scheduler uses sample data")
            s.add_argument("--no-initial-fetch", action="store_true")
    sub.add_parser("stats")
    sub.add_parser("usage")
    sub.add_parser("export")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    if args.command == "fetch":
        from jobs.service import run_refresh
        _print(run_refresh(sample=args.sample, only=args.source))
    elif args.command == "check":
        from jobs.service import run_daily_check
        _print(run_daily_check(check_links=args.links))
    elif args.command == "export":
        from jobs.service import run_site_sync
        _print(run_site_sync())
    elif args.command == "usage":
        from jobs.service import usage_report
        _print(usage_report())
    elif args.command == "stats":
        from jobs.api import stats
        from jobs.database import SessionLocal, init_db
        init_db()
        with SessionLocal() as db:
            _print(stats(db))
    elif args.command == "serve":
        import uvicorn
        uvicorn.run("jobs.api:app", host=args.host, port=args.port)
    elif args.command == "run":
        import uvicorn
        from apscheduler.schedulers.background import BackgroundScheduler

        from jobs.service import run_daily_check, run_refresh

        scheduler = BackgroundScheduler(timezone="Asia/Kolkata")
        scheduler.add_job(lambda: run_refresh(sample=args.sample, paced=True), "interval",
                          hours=settings.fetch_every_hours, id="fetch", max_instances=1, coalesce=True)
        scheduler.add_job(run_daily_check, "cron", hour=3, minute=0, id="check", max_instances=1, coalesce=True)
        if not args.no_initial_fetch:
            scheduler.add_job(lambda: run_refresh(sample=args.sample, paced=True), id="first_fetch")
        scheduler.start()
        logging.info("Scheduler started: fetch every %sh, freshness check daily at 03:00 IST",
                     settings.fetch_every_hours)
        try:
            uvicorn.run("jobs.api:app", host=args.host, port=args.port)
        finally:
            scheduler.shutdown()


if __name__ == "__main__":
    main()
