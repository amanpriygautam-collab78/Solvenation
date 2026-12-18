"""SQLite storage for fetched public items, HTTP ETag cache, schedule state, and run logs.

Stores only headline, outlet, date, verified URL/finalUrl, and a short summary snippet
(never full article text and never personal data).
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any, Iterable

from pipeline.sources.base import RawItem, utc_now_iso


def connect_db(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    init_schema(conn)
    return conn


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS raw_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_id TEXT NOT NULL,
            source_type TEXT NOT NULL,
            url TEXT NOT NULL UNIQUE,
            final_url TEXT,
            link_ok INTEGER NOT NULL DEFAULT 1,
            checked_at TEXT,
            headline TEXT NOT NULL,
            outlet TEXT NOT NULL,
            published_date TEXT NOT NULL,
            short_summary TEXT NOT NULL,
            city_hint TEXT,
            state_hint TEXT,
            language TEXT DEFAULT 'en',
            http_status INTEGER NOT NULL,
            fetched_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS http_cache (
            url TEXT PRIMARY KEY,
            etag TEXT,
            last_modified TEXT,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS schedule_state (
            job_name TEXT PRIMARY KEY,
            last_run_at TEXT,
            last_status TEXT,
            consecutive_errors INTEGER NOT NULL DEFAULT 0,
            next_allowed_at TEXT,
            cursor_index INTEGER NOT NULL DEFAULT 0,
            summary_json TEXT DEFAULT '{}'
        );

        CREATE TABLE IF NOT EXISTS pipeline_run_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            job_name TEXT NOT NULL,
            started_at TEXT NOT NULL,
            finished_at TEXT NOT NULL,
            status TEXT NOT NULL,
            summary_json TEXT NOT NULL DEFAULT '{}',
            error_message TEXT
        );

        CREATE TABLE IF NOT EXISTS ai_calls (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            provider TEXT NOT NULL,
            requested_model TEXT NOT NULL,
            actual_model TEXT,
            prompt_version TEXT NOT NULL,
            stage TEXT NOT NULL,
            record_id TEXT,
            status TEXT NOT NULL, -- ok | error | quota_exceeded | schema_invalid
            latency_ms INTEGER NOT NULL DEFAULT 0,
            input_tokens INTEGER NOT NULL DEFAULT 0,
            output_tokens INTEGER NOT NULL DEFAULT 0,
            error_message TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS model_quotas (
            date_utc TEXT NOT NULL,
            provider TEXT NOT NULL,
            model_id TEXT NOT NULL,
            calls_used INTEGER NOT NULL DEFAULT 0,
            daily_limit INTEGER NOT NULL DEFAULT 200,
            tokens_in INTEGER NOT NULL DEFAULT 0,
            tokens_out INTEGER NOT NULL DEFAULT 0,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (date_utc, provider, model_id)
        );

        CREATE TABLE IF NOT EXISTS system_warnings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            code TEXT NOT NULL,
            severity TEXT NOT NULL DEFAULT 'warning', -- warning | error | info
            message TEXT NOT NULL,
            resolved INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS triage_results (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            raw_item_id INTEGER NOT NULL UNIQUE,
            category TEXT NOT NULL, -- potential_problem | recurring_complaint | procurement_opportunity | public_dataset_or_record | irrelevant | duplicate | sensitive | queued_hold
            reject_reason TEXT,
            is_software_fixable INTEGER NOT NULL DEFAULT 0,
            confidence TEXT NOT NULL DEFAULT 'low',
            provider TEXT NOT NULL,
            requested_model TEXT NOT NULL,
            actual_model TEXT,
            prompt_version TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS source_analyses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            raw_item_id INTEGER NOT NULL UNIQUE,
            analysis_json TEXT NOT NULL,
            used_full_text INTEGER NOT NULL DEFAULT 0,
            confidence TEXT NOT NULL DEFAULT 'low',
            status TEXT NOT NULL DEFAULT 'ok', -- ok | hold
            provider TEXT NOT NULL,
            requested_model TEXT NOT NULL,
            actual_model TEXT,
            prompt_version TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS generated_records (
            id TEXT PRIMARY KEY,
            raw_item_id INTEGER NOT NULL,
            record_type TEXT NOT NULL, -- problem_statement | procurement_opportunity
            status TEXT NOT NULL DEFAULT 'pending', -- pending | verified | held | approved | rejected | archived
            reject_reason TEXT,
            payload_json TEXT NOT NULL,
            provider TEXT NOT NULL,
            requested_model TEXT NOT NULL,
            actual_model TEXT,
            prompt_version TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS claims (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id TEXT NOT NULL,
            claim_key TEXT NOT NULL,
            text TEXT NOT NULL,
            tag TEXT NOT NULL, -- fact | suggestion
            source_url TEXT,
            verdict TEXT, -- supported | partially_supported | unsupported | contradictory | pending
            exact_quote TEXT,
            quote_verified_by_code INTEGER NOT NULL DEFAULT 0,
            entity_match_ok INTEGER NOT NULL DEFAULT 0,
            verifier_model TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS verification_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            record_id TEXT NOT NULL,
            status TEXT NOT NULL, -- passed | hold | rejected
            core_claim_supported INTEGER NOT NULL DEFAULT 0,
            supported_ratio REAL NOT NULL DEFAULT 0.0,
            flags_json TEXT NOT NULL DEFAULT '[]',
            provider TEXT NOT NULL,
            requested_model TEXT NOT NULL,
            actual_model TEXT,
            prompt_version TEXT NOT NULL,
            error_message TEXT,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS record_scores (
            record_id TEXT PRIMARY KEY,
            evidence_quality INTEGER NOT NULL DEFAULT 0,
            evidence_quality_reason TEXT NOT NULL DEFAULT '',
            problem_clarity INTEGER NOT NULL DEFAULT 0,
            problem_clarity_reason TEXT NOT NULL DEFAULT '',
            current_relevance INTEGER NOT NULL DEFAULT 0,
            current_relevance_reason TEXT NOT NULL DEFAULT '',
            recurrence INTEGER NOT NULL DEFAULT 0,
            recurrence_reason TEXT NOT NULL DEFAULT '',
            solution_feasibility INTEGER NOT NULL DEFAULT 0,
            solution_feasibility_reason TEXT NOT NULL DEFAULT '',
            digital_suitability INTEGER NOT NULL DEFAULT 0,
            digital_suitability_reason TEXT NOT NULL DEFAULT '',
            verification_confidence INTEGER NOT NULL DEFAULT 0,
            verification_confidence_reason TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS evaluation_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            run_label TEXT NOT NULL,
            models_json TEXT NOT NULL,
            prompt_versions_json TEXT NOT NULL,
            metrics_json TEXT NOT NULL,
            passed_gate INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_ai_calls_stage ON ai_calls(stage);
        CREATE INDEX IF NOT EXISTS idx_ai_calls_created ON ai_calls(created_at);
        CREATE INDEX IF NOT EXISTS idx_warnings_open ON system_warnings(resolved);
        CREATE INDEX IF NOT EXISTS idx_triage_category ON triage_results(category);
        CREATE INDEX IF NOT EXISTS idx_analyses_status ON source_analyses(status);
        CREATE INDEX IF NOT EXISTS idx_generated_type ON generated_records(record_type);
        CREATE INDEX IF NOT EXISTS idx_claims_record ON claims(record_id);
        CREATE INDEX IF NOT EXISTS idx_verif_record ON verification_runs(record_id);

        CREATE TABLE IF NOT EXISTS source_runs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_id TEXT NOT NULL,
            started_at TEXT NOT NULL,
            finished_at TEXT NOT NULL,
            status TEXT NOT NULL,
            items_fetched INTEGER NOT NULL DEFAULT 0,
            items_new INTEGER NOT NULL DEFAULT 0,
            error_message TEXT
        );

        CREATE TABLE IF NOT EXISTS problem_candidates (
            id TEXT PRIMARY KEY,
            slug TEXT NOT NULL,
            review_status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected | stale
            problem_status TEXT NOT NULL DEFAULT 'Spotted',
            title TEXT NOT NULL,
            summary TEXT NOT NULL,
            topic TEXT NOT NULL,
            city TEXT NOT NULL,
            state TEXT NOT NULL,
            who_pays TEXT NOT NULL,
            one_line_idea TEXT NOT NULL,
            what_counts_as_fixed_json TEXT NOT NULL,
            brief_json TEXT NOT NULL,
            sources_json TEXT NOT NULL,
            score_digital INTEGER NOT NULL DEFAULT 0,
            score_buildable INTEGER NOT NULL DEFAULT 0,
            score_payable INTEGER NOT NULL DEFAULT 0,
            score_confirmed INTEGER NOT NULL DEFAULT 0,
            score_total INTEGER NOT NULL DEFAULT 0,
            verified INTEGER NOT NULL DEFAULT 0,
            sensitive INTEGER NOT NULL DEFAULT 0,
            reject_reason TEXT,
            newest_source_date TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            approved_at TEXT
        );

        CREATE TABLE IF NOT EXISTS suggestions_inbox (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            problem_id TEXT NOT NULL,
            problem_title TEXT NOT NULL,
            suggestion_type TEXT NOT NULL, -- possibly_fixed | stale
            reason TEXT NOT NULL,
            evidence_url TEXT,
            status TEXT NOT NULL DEFAULT 'open', -- open | confirmed | dismissed
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS watch_needs_checking (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            problem_id TEXT NOT NULL,
            problem_title TEXT NOT NULL,
            confidence TEXT NOT NULL DEFAULT 'Medium', -- High | Medium | Low
            reason TEXT NOT NULL,
            evidence_json TEXT NOT NULL DEFAULT '[]',
            status TEXT NOT NULL DEFAULT 'open', -- open | still_problem | fixed_by_others | dismissed
            checker_question TEXT DEFAULT 'Is this still a problem?',
            checker_todo_asked_at TEXT,
            checker_answer TEXT,
            checker_answered_at TEXT,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_raw_items_source ON raw_items(source_id);
        CREATE INDEX IF NOT EXISTS idx_raw_items_city ON raw_items(city_hint);
        CREATE INDEX IF NOT EXISTS idx_candidates_review ON problem_candidates(review_status);
        CREATE INDEX IF NOT EXISTS idx_watch_status ON watch_needs_checking(status);
        """
    )

    # Safe migrations on raw_items (final_url, link_ok, checked_at)
    raw_cols = {
        row[1] for row in conn.execute("PRAGMA table_info(raw_items)").fetchall()
    }
    for col_name, col_def in [
        ("final_url", "TEXT"),
        ("link_ok", "INTEGER NOT NULL DEFAULT 1"),
        ("checked_at", "TEXT"),
    ]:
        if col_name not in raw_cols:
            conn.execute(f"ALTER TABLE raw_items ADD COLUMN {col_name} {col_def}")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_raw_items_final_url ON raw_items(final_url)")

    # Safe column migrations for Stage 6 ("Keep it true" watcher)
    existing_cols = {
        row[1]
        for row in conn.execute("PRAGMA table_info(problem_candidates)").fetchall()
    }
    stage6_columns = [
        ("watch_terms_json", "TEXT DEFAULT '[]'"),
        ("watch_state", "TEXT NOT NULL DEFAULT 'open'"),
        ("checked_at", "TEXT"),
        ("human_confirmed_at", "TEXT"),
        ("watch_evidence_json", "TEXT DEFAULT '[]'"),
        ("fixed_by_others_note", "TEXT"),
        ("fixed_by_others_proof_url", "TEXT"),
        ("what_could_be_built_json", "TEXT"),
        ("location_json", "TEXT"),
        ("official_contact_json", "TEXT"),
        ("publish_review_status", "TEXT"),
        ("published_at", "TEXT"),
        ("paused_reason", "TEXT"),
    ]
    for col_name, col_def in stage6_columns:
        if col_name not in existing_cols:
            conn.execute(f"ALTER TABLE problem_candidates ADD COLUMN {col_name} {col_def}")

    conn.commit()


def save_raw_items(conn: sqlite3.Connection, items: Iterable[RawItem]) -> tuple[int, int]:
    """Insert fetched items, de-duplicating by BOTH url and final_url. Returns (total_seen, newly_inserted)."""
    total = 0
    inserted = 0
    cur = conn.cursor()
    for item in items:
        total += 1
        final_url = getattr(item, "final_url", None) or item.url
        link_ok = 1 if getattr(item, "link_ok", True) else 0
        checked_at = getattr(item, "checked_at", None) or item.fetched_at

        # De-duplicate by final_url if already stored
        dup = cur.execute(
            "SELECT 1 FROM raw_items WHERE url = ? OR (final_url IS NOT NULL AND final_url = ?) LIMIT 1",
            (item.url, final_url),
        ).fetchone()
        if dup:
            continue

        cur.execute(
            """
            INSERT OR IGNORE INTO raw_items (
                source_id, source_type, url, final_url, link_ok, checked_at,
                headline, outlet, published_date, short_summary,
                city_hint, state_hint, language, http_status, fetched_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item.source_id,
                item.source_type,
                item.url,
                final_url,
                link_ok,
                checked_at,
                item.headline,
                item.outlet,
                item.published_date,
                item.short_summary,
                item.city_hint,
                item.state_hint,
                item.language,
                item.http_status,
                item.fetched_at,
            ),
        )
        if cur.rowcount > 0:
            inserted += 1
    conn.commit()
    return total, inserted


def record_source_run(
    conn: sqlite3.Connection,
    source_id: str,
    started_at: str,
    finished_at: str,
    status: str,
    items_fetched: int,
    items_new: int,
    error_message: str | None = None,
) -> None:
    conn.execute(
        """
        INSERT INTO source_runs (
            source_id, started_at, finished_at, status,
            items_fetched, items_new, error_message
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            source_id,
            started_at,
            finished_at,
            status,
            items_fetched,
            items_new,
            error_message,
        ),
    )
    conn.commit()


def record_pipeline_run_log(
    conn: sqlite3.Connection,
    job_name: str,
    started_at: str,
    finished_at: str,
    status: str,
    summary: dict[str, Any],
    error_message: str | None = None,
) -> None:
    conn.execute(
        """
        INSERT INTO pipeline_run_logs (
            job_name, started_at, finished_at, status, summary_json, error_message
        ) VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            job_name,
            started_at,
            finished_at,
            status,
            json.dumps(summary, ensure_ascii=False),
            error_message,
        ),
    )
    conn.commit()


def update_schedule_state(
    conn: sqlite3.Connection,
    job_name: str,
    status: str,
    *,
    consecutive_errors: int = 0,
    next_allowed_at: str | None = None,
    cursor_index: int | None = None,
    summary: dict[str, Any] | None = None,
) -> None:
    now = utc_now_iso()
    existing = conn.execute(
        "SELECT cursor_index FROM schedule_state WHERE job_name = ?", (job_name,)
    ).fetchone()
    next_cursor = (
        cursor_index
        if cursor_index is not None
        else (int(existing["cursor_index"]) if existing else 0)
    )
    conn.execute(
        """
        INSERT INTO schedule_state (
            job_name, last_run_at, last_status, consecutive_errors,
            next_allowed_at, cursor_index, summary_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(job_name) DO UPDATE SET
            last_run_at = excluded.last_run_at,
            last_status = excluded.last_status,
            consecutive_errors = excluded.consecutive_errors,
            next_allowed_at = excluded.next_allowed_at,
            cursor_index = excluded.cursor_index,
            summary_json = excluded.summary_json
        """,
        (
            job_name,
            now,
            status,
            consecutive_errors,
            next_allowed_at,
            next_cursor,
            json.dumps(summary or {}, ensure_ascii=False),
        ),
    )
    conn.commit()
