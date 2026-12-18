"""Solvenation IST Scheduler & Catch-Up Runner.

Designed to be triggered every 60 minutes (and at system startup with --catchup)
by Windows Task Scheduler. Reads all intervals and quotas from config.yaml.

Features:
- Times evaluated in IST (Asia/Kolkata).
- News RSS: every 60 min (06:00-23:00 IST) with ETag / If-Modified-Since.
- GDELT: 1 rotating slice per hour (full sweep every 3 hours), >= 5.2s per request.
- AI drafting: 3 batches/day (09:00, 14:00, 20:00 IST), capped by free quota.
- Open tenders: every 4 hours; tender awards, complaints, challenges: daily.
- Records & already-fixed watcher: weekly.
- Catch-up on startup (--catchup): runs any missed jobs from the last 24 hours.
- Exponential backoff on errors per job.
- Appends every run to SQLite (pipeline_run_logs) and logs/pipeline_runs.jsonl.
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

from pipeline.ai_filter import evaluate_cluster, upsert_candidate
from pipeline.auto_publish import run_auto_publish_and_safety
from pipeline.config import (
    BASE_DIR,
    load_config,
    load_env,
    load_sources_registry,
    update_source_last_fetched,
)
from pipeline.db import (
    connect_db,
    record_pipeline_run_log,
    record_source_run,
    save_raw_items,
    update_schedule_state,
)
from pipeline.dedup import group_raw_items
from pipeline.enricher import enrich_candidate_card, reverify_official_contact
from pipeline.exporter import export_live_problems
from pipeline.fetcher import PoliteFetcher, compute_backoff_seconds
from pipeline.links import resolve_and_check_link
from pipeline.sources.base import RawItem, utc_now_iso
from pipeline.sources.gdelt_india import fetch_gdelt_india
from pipeline.sources.global_challenges import fetch_global_challenges
from pipeline.sources.google_news_rss import fetch_google_news_rss
from pipeline.sources.india_challenges import fetch_india_gov_challenges
from pipeline.sources.indian_rss import fetch_indian_rss
from pipeline.sources.newsdata_api import fetch_newsdata_india
from pipeline.sources.pib_rss import fetch_pib_rss
from pipeline.sources.prs_parliament import fetch_prs_and_parliament
from pipeline.sources.tenders_rss import fetch_india_software_tenders_rss
from pipeline.sources.who_gho_india import fetch_who_gho_india
from pipeline.sources.world_bank_india import fetch_world_bank_india
from pipeline.watcher import run_keep_it_true_watcher

IST = timezone(timedelta(hours=5, minutes=30))
LOGS_DIR = BASE_DIR / "logs"


def _now_ist() -> datetime:
    return datetime.now(IST)


def _parse_utc(iso_str: str | None) -> datetime | None:
    if not iso_str:
        return None
    try:
        return datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
    except Exception:
        return None


def _append_jsonl_log(entry: dict[str, Any]) -> None:
    LOGS_DIR.mkdir(parents=True, exist_ok=True)
    log_file = LOGS_DIR / "pipeline_runs.jsonl"
    with log_file.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


def _get_job_state(conn: Any, job_name: str) -> dict[str, Any]:
    row = conn.execute(
        "SELECT * FROM schedule_state WHERE job_name = ?", (job_name,)
    ).fetchone()
    if not row:
        return {
            "last_run_at": None,
            "consecutive_errors": 0,
            "next_allowed_at": None,
            "cursor_index": 0,
        }
    return dict(row)


def _is_in_backoff(state: dict[str, Any], now_utc: datetime) -> bool:
    next_allowed = _parse_utc(state.get("next_allowed_at"))
    return bool(next_allowed and now_utc < next_allowed)


def _is_due_interval(
    state: dict[str, Any], now_utc: datetime, interval_minutes: int
) -> bool:
    last_dt = _parse_utc(state.get("last_run_at"))
    if last_dt is None:
        return True
    return (now_utc - last_dt) >= timedelta(minutes=interval_minutes)


def _enrich_item_links(
    fetcher: PoliteFetcher,
    items: list[RawItem],
    *,
    max_checks: int = 15,
) -> tuple[list[RawItem], list[dict[str, Any]]]:
    """Resolve redirect URLs to finalUrl and verify HTTP 200 on newly fetched items."""
    failed: list[dict[str, Any]] = []
    for idx, item in enumerate(items):
        if idx >= max_checks:
            item.final_url = item.url
            item.link_ok = True
            item.checked_at = item.fetched_at
            continue
        chk = resolve_and_check_link(fetcher, item.url, min_delay_seconds=0.5)
        item.final_url = chk.final_url
        item.link_ok = chk.link_ok
        item.checked_at = chk.checked_at
        if not chk.link_ok:
            failed.append(
                {
                    "source_id": item.source_id,
                    "url": item.url,
                    "finalUrl": chk.final_url,
                    "status": chk.status_code,
                    "error": chk.error,
                }
            )
    return items, failed


def _run_source_safe(
    conn: Any,
    sources_cfg: list[dict[str, Any]],
    source_id: str,
    fetcher: PoliteFetcher,
    fn: Callable[[], list[RawItem]],
    *,
    resolve_links: bool = True,
) -> dict[str, Any]:
    started = utc_now_iso()
    try:
        items = fn()
        failed_links: list[dict[str, Any]] = []
        if resolve_links and items:
            items, failed_links = _enrich_item_links(fetcher, items, max_checks=12)
        total, inserted = save_raw_items(conn, items)
        finished = utc_now_iso()
        record_source_run(conn, source_id, started, finished, "ok", total, inserted)
        update_source_last_fetched(source_id, finished)
        return {
            "source_id": source_id,
            "status": "ok",
            "fetched": total,
            "new": inserted,
            "failed_links": failed_links,
        }
    except Exception as exc:
        finished = utc_now_iso()
        record_source_run(conn, source_id, started, finished, "error", 0, 0, str(exc))
        return {
            "source_id": source_id,
            "status": "error",
            "fetched": 0,
            "new": 0,
            "error": str(exc),
            "failed_links": [],
        }


def run_scheduled_tick(*, catchup: bool = False, force_all: bool = False) -> dict[str, Any]:
    load_env()
    config = load_config()
    sources_cfg = load_sources_registry()
    sched = config.get("schedule", {})
    cities = config["region"]["cities"]
    freshness_cfg = config.get("freshness", {})
    ai_cfg = config.get("ai", {})

    db_path = BASE_DIR / Path(config["paths"]["database"])
    live_path = (BASE_DIR / Path(config["paths"]["live_export"])).resolve()
    conn = connect_db(db_path)

    fetcher = PoliteFetcher(
        user_agent=config["fetcher"]["user_agent"],
        timeout_seconds=int(config["fetcher"]["timeout_seconds"]),
        default_delay_seconds=float(config["fetcher"]["default_delay_seconds"]),
        jitter_max_seconds=float(config["fetcher"].get("jitter_max_seconds", 0.6)),
        http_cache_conn=conn,
    )

    enabled_ids = {s["id"] for s in sources_cfg if s.get("enabled")}
    now_ist = _now_ist()
    now_utc = datetime.now(timezone.utc)
    backoff_base = int(sched.get("backoff_base_seconds", 300))
    backoff_max = int(sched.get("backoff_max_seconds", 21600))

    report: dict[str, Any] = {
        "ran_at_utc": utc_now_iso(),
        "ran_at_ist": now_ist.strftime("%Y-%m-%d %H:%M IST"),
        "mode": "force_all" if force_all else ("catchup" if catchup else "hourly_tick"),
        "sources": [],
        "jobs_run": [],
        "jobs_skipped": [],
        "cards_created": 0,
        "export": None,
        "failed_links": [],
        "anomalies": [],
    }

    def run_job(
        job_name: str,
        due: bool,
        work_fn: Callable[[dict[str, Any]], dict[str, Any]],
    ) -> None:
        st = _get_job_state(conn, job_name)
        if not force_all and _is_in_backoff(st, now_utc):
            report["jobs_skipped"].append(f"{job_name} (backoff)")
            return
        if not force_all and not due:
            report["jobs_skipped"].append(f"{job_name} (not due)")
            return

        started = utc_now_iso()
        try:
            summary = work_fn(st)
            finished = utc_now_iso()
            next_cursor = summary.pop("_next_cursor", None)
            update_schedule_state(
                conn,
                job_name,
                "ok",
                consecutive_errors=0,
                next_allowed_at=None,
                cursor_index=next_cursor,
                summary=summary,
            )
            record_pipeline_run_log(conn, job_name, started, finished, "ok", summary)
            _append_jsonl_log(
                {
                    "job": job_name,
                    "started_at": started,
                    "finished_at": finished,
                    "status": "ok",
                    "summary": summary,
                }
            )
            report["jobs_run"].append({"job": job_name, "summary": summary})
        except Exception as exc:
            finished = utc_now_iso()
            errs = int(st.get("consecutive_errors") or 0) + 1
            wait_s = compute_backoff_seconds(errs, backoff_base, backoff_max)
            next_ok = (now_utc + timedelta(seconds=wait_s)).strftime("%Y-%m-%dT%H:%M:%SZ")
            update_schedule_state(
                conn,
                job_name,
                "error",
                consecutive_errors=errs,
                next_allowed_at=next_ok,
                summary={"error": str(exc)},
            )
            record_pipeline_run_log(
                conn, job_name, started, finished, "error", {}, str(exc)
            )
            _append_jsonl_log(
                {
                    "job": job_name,
                    "started_at": started,
                    "finished_at": finished,
                    "status": "error",
                    "error": str(exc),
                    "next_allowed_at": next_ok,
                }
            )
            report["anomalies"].append(f"Job {job_name} failed ({exc}); backoff {wait_s}s.")

    # 1. News RSS (every 60 min, 06:00-23:00 IST, ETag/If-Modified-Since)
    news_cfg = sched.get("news_rss", {})
    in_news_window = (
        int(news_cfg.get("start_hour_ist", 6))
        <= now_ist.hour
        <= int(news_cfg.get("end_hour_ist", 23))
    )
    news_due = (in_news_window or catchup) and _is_due_interval(
        _get_job_state(conn, "news_rss"),
        now_utc,
        int(news_cfg.get("interval_minutes", 60)),
    )

    def _job_news_rss(st: dict[str, Any]) -> dict[str, Any]:
        results = []
        cursor = int(st.get("cursor_index") or 0)
        batch_size = 7
        total_batches = max(1, (len(cities) + batch_size - 1) // batch_size)
        if "google_news_rss" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "google_news_rss",
                    fetcher,
                    lambda: fetch_google_news_rss(
                        fetcher, cities, max_items=60, slice_index=cursor, batch_size=batch_size
                    ),
                )
            )
        if "indian_outlet_rss" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "indian_outlet_rss",
                    fetcher,
                    lambda: fetch_indian_rss(fetcher, cities, max_items=60),
                )
            )
        if "pib_rss" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "pib_rss",
                    fetcher,
                    lambda: fetch_pib_rss(fetcher, cities, max_items=25),
                )
            )
        if "newsdata_api" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "newsdata_api",
                    fetcher,
                    lambda: fetch_newsdata_india(fetcher, cities, max_items=20),
                )
            )
        for r in results:
            report["sources"].append(r)
            report["failed_links"].extend(r.get("failed_links", []))
        return {
            "fetched": sum(r["fetched"] for r in results),
            "new": sum(r["new"] for r in results),
            "city_batch": f"{(cursor % total_batches) + 1}/{total_batches}",
            "_next_cursor": (cursor + 1) % total_batches,
        }

    run_job("news_rss", news_due, _job_news_rss)

    # 2. GDELT (rotating slice each hour, full sweep every 3 hours, >= 5.2s/req)
    gdelt_cfg = sched.get("gdelt", {})
    gdelt_due = "gdelt_india" in enabled_ids and _is_due_interval(
        _get_job_state(conn, "gdelt_india"),
        now_utc,
        int(gdelt_cfg.get("interval_minutes", 60)),
    )

    def _job_gdelt(st: dict[str, Any]) -> dict[str, Any]:
        slices = int(gdelt_cfg.get("slices_per_sweep", 3))
        cursor = int(st.get("cursor_index") or 0)
        res = _run_source_safe(
            conn,
            sources_cfg,
            "gdelt_india",
            fetcher,
            lambda: fetch_gdelt_india(
                fetcher,
                cities,
                rate_limit=float(gdelt_cfg.get("min_delay_seconds", 5.5)),
                max_items=15,
                slice_index=cursor,
                total_slices=slices,
            ),
        )
        report["sources"].append(res)
        report["failed_links"].extend(res.get("failed_links", []))
        return {
            "slice": f"{(cursor % slices) + 1}/{slices}",
            "fetched": res["fetched"],
            "new": res["new"],
            "_next_cursor": (cursor + 1) % slices,
        }

    run_job("gdelt_india", gdelt_due, _job_gdelt)

    # 3. Open Tenders (every 4 hours) & Challenges (daily)
    tenders_due = "india_software_tenders_rss" in enabled_ids and _is_due_interval(
        _get_job_state(conn, "tenders_open"),
        now_utc,
        int(sched.get("tenders_open", {}).get("interval_hours", 4)) * 60,
    )

    def _job_tenders(_st: dict[str, Any]) -> dict[str, Any]:
        res = _run_source_safe(
            conn,
            sources_cfg,
            "india_software_tenders_rss",
            fetcher,
            lambda: fetch_india_software_tenders_rss(
                fetcher=fetcher, cities=cities, rate_limit=2.0, max_items=15
            ),
        )
        report["sources"].append(res)
        report["failed_links"].extend(res.get("failed_links", []))
        return {"fetched": res["fetched"], "new": res["new"]}

    run_job("tenders_open", tenders_due, _job_tenders)

    challenges_due = _is_due_interval(
        _get_job_state(conn, "challenges_daily"),
        now_utc,
        int(sched.get("challenges", {}).get("interval_hours", 24)) * 60,
    )

    def _job_challenges(_st: dict[str, Any]) -> dict[str, Any]:
        results = []
        if "sih_and_gov_challenges" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "sih_and_gov_challenges",
                    fetcher,
                    lambda: fetch_india_gov_challenges(
                        fetcher=fetcher, cities=cities, rate_limit=2.0, max_items=15
                    ),
                )
            )
        if "global_challenges" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "global_challenges",
                    fetcher,
                    lambda: fetch_global_challenges(
                        fetcher=fetcher, cities=cities, rate_limit=2.0, max_items=15
                    ),
                )
            )
        for r in results:
            report["sources"].append(r)
            report["failed_links"].extend(r.get("failed_links", []))
        return {"fetched": sum(r["fetched"] for r in results), "new": sum(r["new"] for r in results)}

    run_job("challenges_daily", challenges_due, _job_challenges)

    # 4. Records & Parliament (weekly)
    records_due = _is_due_interval(
        _get_job_state(conn, "records_weekly"),
        now_utc,
        int(sched.get("records", {}).get("interval_days", 7)) * 24 * 60,
    )

    def _job_records(_st: dict[str, Any]) -> dict[str, Any]:
        results = []
        if "world_bank_india" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "world_bank_india",
                    fetcher,
                    lambda: fetch_world_bank_india(fetcher, freshness_cfg, 1.5),
                    resolve_links=False,
                )
            )
        if "who_gho_india" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "who_gho_india",
                    fetcher,
                    lambda: fetch_who_gho_india(fetcher, freshness_cfg, 1.5),
                    resolve_links=False,
                )
            )
        if "prs_and_sansad" in enabled_ids:
            results.append(
                _run_source_safe(
                    conn,
                    sources_cfg,
                    "prs_and_sansad",
                    fetcher,
                    lambda: fetch_prs_and_parliament(
                        fetcher, cities, freshness_cfg, 2.0, 10
                    ),
                )
            )
        for r in results:
            report["sources"].append(r)
            report["failed_links"].extend(r.get("failed_links", []))
        return {"fetched": sum(r["fetched"] for r in results), "new": sum(r["new"] for r in results)}

    run_job("records_weekly", records_due, _job_records)

    # 5. AI Drafting (3 batches/day: ~09:00, 14:00, 20:00 IST, capped by free quota)
    ai_sched = sched.get("ai_drafting", {})
    batch_hours = set(int(h) for h in ai_sched.get("batch_hours_ist", [9, 14, 20]))
    max_per_batch = int(ai_sched.get("max_clusters_per_batch", 15))
    ai_due = (
        (now_ist.hour in batch_hours or catchup)
        and _is_due_interval(_get_job_state(conn, "ai_drafting"), now_utc, 180)
    )

    def _job_ai_drafting(_st: dict[str, Any]) -> dict[str, Any]:
        raw_rows = [
            dict(r)
            for r in conn.execute("SELECT * FROM raw_items ORDER BY id DESC").fetchall()
        ]
        clusters = group_raw_items(raw_rows, freshness_cfg)
        created = 0
        evaluated = 0
        for cluster in clusters[:max_per_batch]:
            evaluated += 1
            cand = evaluate_cluster(cluster, ai_cfg)
            if cand.keep and upsert_candidate(conn, cand):
                created += 1

        # Second step: enrich cards missing detailed whatCouldBeBuilt / location / officialContact
        unenriched = conn.execute(
            """
            SELECT * FROM problem_candidates
            WHERE what_could_be_built_json IS NULL
              AND review_status IN ('pending', 'approved')
            ORDER BY review_status ASC, created_at DESC
            LIMIT ?
            """,
            (max_per_batch,),
        ).fetchall()
        enriched_count = 0
        for row in unenriched:
            enrich_candidate_card(conn, fetcher, dict(row), cities, ai_cfg)
            enriched_count += 1

        report["cards_created"] = created
        return {
            "clusters_total": len(clusters),
            "evaluated": evaluated,
            "cards_created": created,
            "cards_enriched": enriched_count,
        }

    run_job("ai_drafting", ai_due, _job_ai_drafting)

    # 6. Already-fixed watcher (weekly)
    watcher_due = _is_due_interval(
        _get_job_state(conn, "already_fixed_watcher"),
        now_utc,
        int(sched.get("already_fixed_watcher", {}).get("interval_days", 7)) * 24 * 60,
    )

    def _job_watcher(_st: dict[str, Any]) -> dict[str, Any]:
        res = run_keep_it_true_watcher(conn, freshness_cfg)
        # Weekly re-check of verified official contacts on published cards
        contacts_checked = 0
        for row in conn.execute(
            "SELECT id, official_contact_json FROM problem_candidates WHERE review_status = 'approved' AND official_contact_json IS NOT NULL"
        ).fetchall():
            try:
                contact = json.loads(row["official_contact_json"])
            except Exception:
                continue
            verified = reverify_official_contact(fetcher, contact)
            conn.execute(
                "UPDATE problem_candidates SET official_contact_json = ?, updated_at = ? WHERE id = ?",
                (
                    json.dumps(verified, ensure_ascii=False) if verified is not None else None,
                    utc_now_iso(),
                    row["id"],
                ),
            )
            contacts_checked += 1
        conn.commit()
        res["official_contacts_rechecked"] = contacts_checked
        return res

    run_job("already_fixed_watcher", watcher_due, _job_watcher)

    # 7. Auto-publish (7 gates + Claim Check) + Daily safety link/watcher re-check -> problems.json & held.json
    if config.get("auto_publish", False):
        ap_res = run_auto_publish_and_safety(conn, fetcher, config)
        report["export"] = {
            "exported_count": ap_res["active_public_count"],
            "skipped_stale": 0,
            "rejected_no_working_link": ap_res["paused_count"],
            "live_path": ap_res["live_path"],
            "held_path": ap_res["held_path"],
            "newly_auto_published": len(ap_res["newly_auto_published"]),
            "held_count": ap_res["held_count"],
            "paused_count": ap_res["paused_count"],
        }
    else:
        export_res = export_live_problems(
            conn, live_path, freshness_cfg, fetcher=fetcher
        )
        report["export"] = export_res
        if export_res.get("failed_links"):
            report["failed_links"].extend(export_res["failed_links"])

    conn.close()
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Solvenation IST Scheduler")
    parser.add_argument(
        "--catchup",
        action="store_true",
        help="Run catch-up for any jobs missed in the last 24 hours",
    )
    parser.add_argument(
        "--force-all",
        action="store_true",
        help="Run all scheduled jobs immediately and print a full report",
    )
    args = parser.parse_args()

    rep = run_scheduled_tick(catchup=args.catchup, force_all=args.force_all)

    print("=" * 74)
    print(f"Solvenation Pipeline Run Report — {rep['ran_at_ist']} ({rep['mode']})")
    print("=" * 74)
    print("Items fetched per source:")
    if rep["sources"]:
        for s in rep["sources"]:
            err = f" | ERROR: {s['error']}" if s.get("error") else ""
            print(
                f"  - {s['source_id']:<22} [{s['status']:<5}] "
                f"fetched={s['fetched']:<3} new={s['new']:<3}{err}"
            )
    else:
        print("  (No sources were due in this tick.)")

    print("-" * 74)
    print(f"New pending cards made: {rep['cards_created']}")
    exp = rep.get("export") or {}
    print(
        f"Live export:            {exp.get('exported_count', 0)} approved cards -> {exp.get('live_path', '')}"
    )
    print(
        f"Skipped on publish:     stale={exp.get('skipped_stale', 0)}, no_working_link={exp.get('rejected_no_working_link', 0)}"
    )
    print(f"Links that failed:      {len(rep['failed_links'])}")
    for fl in rep["failed_links"][:10]:
        print(f"  - [{fl.get('source_id', fl.get('problem_id', '?'))}] {fl.get('url')} -> {fl.get('error') or fl.get('status')}")
    if rep["anomalies"]:
        print("Anomalies / warnings:")
        for a in rep["anomalies"]:
            print(f"  ! {a}")
    print("=" * 74)


if __name__ == "__main__":
    main()
