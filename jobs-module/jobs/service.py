"""One full refresh: fetch every source -> clean -> find area -> remove duplicates -> save -> freshness."""
from __future__ import annotations

import json
import logging

from sqlalchemy import delete, not_, or_, select
from sqlalchemy.orm import Session

from jobs.config import settings
from jobs.database import FetchRun, Job, JobReport, SessionLocal, init_db, utcnow
from jobs.fetchers import SOURCES
from jobs.fetchers.common import AuthError, SourceError
from jobs.freshness import run_freshness
from jobs.pipeline.normalize import normalize_batch
from jobs.quota import CallBudget, QuotaReached
from jobs.routine import ADZUNA_REMINDER, needs_adzuna_reminder, task_summary
from jobs.site_export import SAMPLE_ENDINGS, export_site_file, import_site_reports, sync_site, visible_jobs
from jobs.store import save_jobs

log = logging.getLogger(__name__)
IS_SAMPLE = or_(*(Job.url.like(f"%{ending}") for ending in SAMPLE_ENDINGS))
WAITING = "waiting: today's share of the monthly calls is used"


def fetch_sources(sample: bool = False, only: list[str] | None = None, paced: bool = False):
    """Fetch from every enabled source. One failing source never stops the others.

    paced=True (the scheduler): spread the calls over the month, so that they do not run out after two weeks.
    """
    names = only or settings.sources
    raw_all: list[dict] = []
    fetched: dict[str, dict[str, bool]] = {}
    report: dict[str, str] = {}
    for name in names:
        source = SOURCES.get(name)
        if source is None:
            report[name] = "unknown source"
            continue
        if sample:
            raw, keys = source.load_sample()
            if raw:
                raw_all += raw
                fetched[name] = keys
                report[name] = f"sample: {len(raw)} jobs"
            continue
        ok, why = source.is_configured()
        if not ok:
            report[name] = f"skipped ({why})"
            continue
        budget = CallBudget(name, source.monthly_limit())
        if budget.remaining() <= 0:
            report[name] = f"skipped (monthly limit of {budget.monthly_limit} calls used)"
            continue
        if paced and budget.used() >= budget.share_until_today():
            report[name] = WAITING
            continue
        try:
            raw, keys = source.fetch_all(budget)
        except (AuthError, SourceError, QuotaReached) as exc:
            report[name] = f"error: {exc}"
            log.error("%s", exc)
            continue
        raw_all += raw
        fetched[name] = keys
        report[name] = f"{len(raw)} jobs, calls used this month: {budget.used()}/{budget.monthly_limit}"
    return raw_all, fetched, report


def remove_sample_jobs(session: Session) -> int:
    """Made-up jobs must never stay next to real ones."""
    ids = list(session.scalars(select(Job.id).where(IS_SAMPLE)))
    session.execute(delete(JobReport).where(JobReport.job_id.in_(ids)))
    session.execute(delete(Job).where(Job.id.in_(ids)))
    return len(ids)


def routine_report(session: Session) -> dict:
    """What the website shows first: the jobs with work that software could do."""
    jobs = visible_jobs(session)
    out = {"jobs_by_task": {row["label"]: row["jobs"] for row in task_summary(jobs)}, "all_visible_jobs": len(jobs)}
    if needs_adzuna_reminder(jobs):
        out["before_the_site_is_public"] = ADZUNA_REMINDER
    return out


def run_refresh(sample: bool = False, only: list[str] | None = None, paced: bool = False) -> dict:
    init_db()
    with SessionLocal() as session:
        if sample and session.scalar(select(Job.id).where(not_(IS_SAMPLE)).limit(1)):
            return {"note": "Nothing changed: real jobs are already saved, and sample jobs must not mix with them. "
                            "To see the sample jobs, open /jobs?demo=1 on the website."}
        run = FetchRun(started_at=utcnow())
        session.add(run)
        session.commit()
        try:
            raw, fetched, report = fetch_sources(sample=sample, only=only, paced=paced)
            jobs, skipped = normalize_batch(raw)
            if jobs and not sample:
                removed = remove_sample_jobs(session)
                if removed:
                    report["sample jobs removed"] = str(removed)
            new, updated = save_jobs(session, jobs, fetched)
            reports = import_site_reports(session)
            fresh = run_freshness(session, check_links=False)
            exported = export_site_file(session)
            waiting = WAITING in report.values()
            run.ok = bool(fetched) or waiting
            run.cities = json.dumps(report)
            run.raw_count, run.new_count, run.updated_count = len(raw), new, updated
            run.skipped = json.dumps(skipped)
            summary = {"sources": report, "raw": len(raw), "saved": len(jobs), "new": new, "updated": updated,
                       "skipped": skipped, "freshness": fresh, "site_reports_imported": reports,
                       "work_software_could_do": routine_report(session),
                       "exported_to": str(exported) if exported else "SITE_DATA_DIR not set"}
            if not fetched and not waiting:
                summary["note"] = ("No source ran. Add at least one key to .env (see README), "
                                   "or use --sample for offline sample data.")
        except Exception as exc:
            session.rollback()
            run.ok, run.error = False, str(exc)[:2000]
            log.exception("Refresh failed")
            summary = {"error": str(exc)}
        finally:
            run.finished_at = utcnow()
            session.merge(run)
            session.commit()
    return summary


def run_daily_check(check_links: bool | None = None) -> dict:
    init_db()
    with SessionLocal() as session:
        reports = import_site_reports(session)
        result = run_freshness(session, check_links=check_links)
        exported = export_site_file(session)
        return {**result, "site_reports_imported": reports,
                "exported_to": str(exported) if exported else "SITE_DATA_DIR not set"}


def usage_report() -> dict:
    """Calls used this month for every source with a limit."""
    out = {}
    for name in settings.sources:
        source = SOURCES.get(name)
        if source and source.monthly_limit() < 10**9:
            b = CallBudget(name, source.monthly_limit())
            out[name] = {"used": b.used(), "limit": b.monthly_limit, "remaining": b.remaining()}
    return out


def run_site_sync() -> dict:
    init_db()
    with SessionLocal() as session:
        return {**sync_site(session), "work_software_could_do": routine_report(session)}
