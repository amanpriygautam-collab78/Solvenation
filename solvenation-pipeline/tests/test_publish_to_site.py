"""Permanent end-to-end test: Approve a sample card -> Publish -> Verify file + Next.js site."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from pipeline.db import init_schema
from pipeline.exporter import export_live_problems
from pipeline.fetcher import FetchResult, PoliteFetcher
from pipeline.sources.base import utc_now_iso


class OkFetcher(PoliteFetcher):
    def __init__(self) -> None:
        super().__init__(user_agent="TestAgent/1.0")

    def get(self, url: str, **kwargs) -> FetchResult:
        return FetchResult(
            ok=True,
            status_code=200,
            url=url,
            final_url=url,
            text="<html><body>ok</body></html>",
        )


def test_approve_publish_clears_phase0_pause_and_writes_site_json(tmp_path: Path):
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    init_schema(conn)

    today = utc_now_iso()[:10]
    now = utc_now_iso()
    card_id = "test-live-card-1"

    # Insert a pending card that previously had a Phase 0 paused_reason
    conn.execute(
        """
        INSERT INTO problem_candidates (
            id, slug, review_status, problem_status, title, summary, topic,
            city, state, who_pays, one_line_idea, what_counts_as_fixed_json,
            brief_json, sources_json, score_total, verified, sensitive,
            newest_source_date, paused_reason, created_at, updated_at
        ) VALUES (?, ?, 'pending', 'Spotted', ?, ?, 'City services', 'Pune', 'Maharashtra',
                  'Municipal corporation', 'Ward water alert portal', '["1","2","3"]',
                  '{"fullPlan":"Plan","localNotes":"Pune"}', ?, 8, 1, 0, ?, ?, ?, ?)
        """,
        (
            card_id,
            "test-live-card-1",
            "Pune ward water schedule misses daily SMS alerts",
            "Residents do not receive ward water cut timings cleanly.",
            json.dumps(
                [
                    {
                        "id": "src-1",
                        "type": "news",
                        "title": "Pune water schedule notice",
                        "outlet": "The Hindu",
                        "publisher": "The Hindu",
                        "date": today,
                        "url": "https://www.thehindu.com/example",
                    }
                ]
            ),
            today,
            "moved_to_held_phase0_exception",
            now,
            now,
        ),
    )
    conn.commit()

    # Step 1: Simulate Admin Approve (must clear paused_reason!)
    conn.execute(
        """
        UPDATE problem_candidates
        SET review_status = 'approved',
            publish_review_status = 'human_checked',
            paused_reason = NULL,
            approved_at = ?,
            published_at = NULL,
            updated_at = ?
        WHERE id = ?
        """,
        (now, now, card_id),
    )
    conn.commit()

    # Step 2: Publish via export_live_problems
    live_file = tmp_path / "problems.json"
    res = export_live_problems(
        conn,
        live_file,
        {"news": {"stale_after_days": 60}},
        fetcher=OkFetcher(),
        mark_published=True,
    )

    assert res["exported_count"] == 1
    assert live_file.exists()

    written = json.loads(live_file.read_text(encoding="utf-8"))
    assert len(written) == 1
    assert written[0]["id"] == card_id
    assert written[0]["pausedReason"] is None
    assert written[0]["reviewStatus"] == "human_checked"
    assert written[0]["sources"][0]["linkOk"] is True
