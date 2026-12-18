"""Phase 7: Export an UNLABELLED 40-item CSV from real sourced items in pipeline.db
for human labelling. Includes known bad cases (share buybacks, court rulings,
announcements, crime) plus real tenders, records, and civic news.

IMPORTANT: Leaves all human label columns blank — never auto-labels!
"""

from __future__ import annotations

import csv
from pathlib import Path

from pipeline.config import BASE_DIR, load_config
from pipeline.db import connect_db


def main(target_count: int = 40) -> None:
    config = load_config()
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    # Ensure known bad cases are included alongside real civic items & tenders
    must_include = [
        dict(r)
        for r in conn.execute(
            """
            SELECT * FROM raw_items
            WHERE headline LIKE '%buyback%'
               OR headline LIKE '%Supreme Court%'
               OR headline LIKE '%CJI%'
               OR headline LIKE '%Xi Jinping%'
               OR headline LIKE '%Muse AI%'
               OR headline LIKE '%Arrest%'
               OR headline LIKE '%geriatric%'
               OR headline LIKE '%UIDAI%'
               OR headline LIKE '%Digital India%'
               OR headline LIKE '%AI platform%'
            LIMIT 18
            """
        ).fetchall()
    ]
    seen = {r["id"] for r in must_include}

    # Add diverse items across source types (news, tender, challenge, record)
    rest = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM raw_items ORDER BY id DESC LIMIT ?", (target_count * 3,)
        ).fetchall()
        if r["id"] not in seen
    ]

    rows = (must_include + rest)[:target_count]
    out_dir = BASE_DIR / "eval"
    out_dir.mkdir(parents=True, exist_ok=True)
    csv_path = out_dir / "labelling_sheet.csv"

    fieldnames = [
        "raw_item_id",
        "source_id",
        "source_type",
        "outlet",
        "published_date",
        "headline",
        "short_summary",
        "url",
        # Blank columns for YOU to fill in:
        # human_label: potential_problem | recurring_complaint | procurement_opportunity | public_dataset_or_record | irrelevant | duplicate | sensitive
        "human_label",
        # yes | no — mark "yes" for share buybacks, stock/finance, court rulings
        "is_finance_or_legal_reject",
        # resolved | partially_resolved | being_implemented | announced_not_implemented | unresolved | uncertain (optional)
        "expected_already_fixed",
        "human_notes",
    ]

    with csv_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        for r in rows:
            writer.writerow(
                {
                    "raw_item_id": r["id"],
                    "source_id": r["source_id"],
                    "source_type": r["source_type"],
                    "outlet": r["outlet"],
                    "published_date": r["published_date"],
                    "headline": r["headline"],
                    "short_summary": r["short_summary"],
                    "url": r.get("final_url") or r["url"],
                    "human_label": "",
                    "is_finance_or_legal_reject": "",
                    "expected_already_fixed": "",
                    "human_notes": "",
                }
            )

    print(f"Exported {len(rows)} unlabelled real items to {csv_path}")
    conn.close()


if __name__ == "__main__":
    main(40)
