"""Manual importer (CSV or paste-a-link) for portals without allowed free scraping.

Use this for CAPTCHA-gated or login-gated sources such as CPPP, GeM, MahaTenders,
NGO Darpan, GiveIndia, and CSR project lists.

Examples:
  # Import from a CSV file:
  python import_manual.py --csv manual_imports/my_tenders.csv

  # Paste a single real link:
  python import_manual.py --source cppp_tenders --type tender --outlet "CPPP" ^
    --city "Pune" --state "Maharashtra" ^
    --title "Municipal water alert WhatsApp portal RFP" ^
    --url "https://eprocure.gov.in/..."
"""

from __future__ import annotations

import argparse
import csv
from pathlib import Path

from pipeline.config import BASE_DIR, load_config
from pipeline.db import connect_db, record_source_run, save_raw_items
from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import RawItem, clean_snippet, normalize_date, utc_now_iso
from pipeline.sources.software_filter import is_software_opportunity


def verify_url_or_default(
    fetcher: PoliteFetcher, url: str, skip_http_check: bool
) -> tuple[bool, int, str | None]:
    if skip_http_check:
        return True, 200, None
    res = fetcher.get(url, min_delay_seconds=1.0, check_robots=False)
    return res.ok, res.status_code, res.error


def import_csv(
    csv_path: Path,
    fetcher: PoliteFetcher,
    skip_http_check: bool,
) -> list[RawItem]:
    items: list[RawItem] = []
    now_iso = utc_now_iso()

    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for idx, row in enumerate(reader, start=2):
            url = (row.get("url") or "").strip()
            headline = clean_snippet(row.get("headline") or "", max_chars=220)
            summary = clean_snippet(row.get("short_summary") or headline)
            source_id = (row.get("source_id") or "manual_import").strip()
            source_type = (row.get("source_type") or "tender").strip()
            outlet = (row.get("outlet") or source_id).strip()

            if not url or not headline:
                print(f"  [SKIP row {idx}] Missing url or headline.")
                continue

            if not is_software_opportunity(f"{headline} {summary}"):
                print(f"  [DROP row {idx}] Not software-type: {headline[:65]}")
                continue

            ok, status, err = verify_url_or_default(fetcher, url, skip_http_check)
            if not ok:
                print(f"  [SKIP row {idx}] URL check failed ({err}): {url}")
                continue

            items.append(
                RawItem(
                    source_id=source_id,
                    source_type=source_type,
                    url=url,
                    headline=headline,
                    outlet=outlet,
                    published_date=normalize_date(row.get("published_date")),
                    short_summary=summary,
                    city_hint=(row.get("city") or "").strip() or None,
                    state_hint=(row.get("state") or "").strip() or None,
                    language="en",
                    http_status=status,
                    fetched_at=now_iso,
                )
            )
    return items


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Manual CSV or paste-a-link importer for Solvenation Pipeline."
    )
    parser.add_argument("--csv", type=Path, help="Path to CSV file to import.")
    parser.add_argument("--url", type=str, help="Single real URL to import.")
    parser.add_argument("--title", type=str, help="Headline/title for single URL.")
    parser.add_argument("--summary", type=str, default="", help="Short summary.")
    parser.add_argument("--source", type=str, default="manual_import", help="Source ID.")
    parser.add_argument(
        "--type",
        dest="source_type",
        type=str,
        default="tender",
        choices=["news", "tender", "complaint", "record", "challenge"],
    )
    parser.add_argument("--outlet", type=str, default="Manual Import")
    parser.add_argument("--city", type=str, default="")
    parser.add_argument("--state", type=str, default="")
    parser.add_argument(
        "--skip-http-check",
        action="store_true",
        help="Use only if you already verified the URL in a browser (e.g. CAPTCHA portal).",
    )
    args = parser.parse_args()

    config = load_config()
    fetcher = PoliteFetcher(
        user_agent=config["fetcher"]["user_agent"],
        timeout_seconds=int(config["fetcher"].get("timeout_seconds", 15)),
    )
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    started_at = utc_now_iso()
    items: list[RawItem] = []

    if args.csv:
        items = import_csv(args.csv, fetcher, args.skip_http_check)
        source_id = "manual_csv_import"
    elif args.url and args.title:
        combined = f"{args.title} {args.summary}"
        if not is_software_opportunity(combined):
            print("Rejected: item does not appear to be a software-type tender/challenge.")
            conn.close()
            return
        ok, status, err = verify_url_or_default(fetcher, args.url, args.skip_http_check)
        if not ok:
            print(f"Rejected: URL did not return HTTP 200 ({err}).")
            conn.close()
            return
        items = [
            RawItem(
                source_id=args.source,
                source_type=args.source_type,
                url=args.url.strip(),
                headline=clean_snippet(args.title, max_chars=220),
                outlet=args.outlet.strip(),
                published_date=normalize_date(None),
                short_summary=clean_snippet(args.summary or args.title),
                city_hint=args.city.strip() or None,
                state_hint=args.state.strip() or None,
                language="en",
                http_status=status,
                fetched_at=started_at,
            )
        ]
        source_id = args.source
    else:
        parser.print_help()
        conn.close()
        return

    total, inserted = save_raw_items(conn, items)
    finished_at = utc_now_iso()
    record_source_run(conn, source_id, started_at, finished_at, "ok", total, inserted)
    print(f"Manual import complete: accepted={total}, newly_saved={inserted}")
    conn.close()


if __name__ == "__main__":
    main()
