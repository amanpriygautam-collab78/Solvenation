"""Connect the jobs module to the Solvenation website (same pattern as solvenation-pipeline).

  export:  write SITE_DATA_DIR/jobs.json  -> the website reads it through src/lib/api.ts
  import:  read  SITE_DATA_DIR/local_queues/job_reports.json  <- "This job is closed" clicks from the site

SITE_DATA_DIR is the website's data/live folder, e.g.  ../Solvenation/data/live
If it is empty, nothing is exported (the REST API still works on its own).
"""
from __future__ import annotations

import json
import logging
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from jobs.attribution import attribution_for
from jobs.config import settings
from jobs.database import ACTIVE, POSSIBLY_CLOSED, VISIBLE_STATUSES, Job, JobReport, utcnow
from jobs.freshness import decide_status
from jobs.pipeline.areas import LOCALITIES
from jobs.pipeline.normalize import make_group_key
from jobs.routine import routine_work, task_list

log = logging.getLogger(__name__)
EXPORT_FILE = "jobs.json"
# How the links of the made-up jobs in sample_data/ end. (The last one: a sample job of version 1.2 had no mark.)
SAMPLE_ENDINGS = ("?sample", "?se=sample", "www.adzuna.in/land/ad/4600190600")
QUEUE_FILE = Path("local_queues") / "job_reports.json"


def site_dir() -> Path | None:
    return Path(settings.site_data_dir).expanduser() if settings.site_data_dir else None


def public_id(job: Job) -> str:
    """Stable id for the website: survives a database reset (unlike the numeric id)."""
    return f"{job.source}:{job.external_id}"


def _write_atomic(path: Path, data) -> None:
    """Write to a temp file, then rename, so the website never reads a half-written file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def _iso(dt: datetime | None) -> str | None:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z") if dt else None


def job_to_site(job: Job) -> dict:
    text, url = attribution_for(job.source)
    match = routine_work(job)
    # Adzuna's own salary estimates need an extra "Adzuna Jobsworth" label, so we leave them out.
    real_salary = not job.salary_is_estimate
    return {
        "id": public_id(job),
        "title": job.title,
        "company": job.company,
        "city": job.city,
        "locality": job.locality,
        "area": job.area,
        "isCityWide": job.locality is None,
        "locationText": job.location_text,
        "categoryLabel": job.category_label,
        "jobType": job.job_type,
        "salaryMin": job.salary_min if real_salary else None,
        "salaryMax": job.salary_max if real_salary else None,
        "salaryText": job.salary_text if real_salary else None,
        "postedAt": _iso(job.posted_at),
        "lastSeenAt": _iso(job.last_seen_at),
        "status": job.status,
        "statusNote": "This job may be closed" if job.status == POSSIBLY_CLOSED else None,
        "applyUrl": job.url,
        "source": job.source,
        "publisher": job.publisher,
        "attribution": text,
        "attributionUrl": url,
        # Jobs with the same key are one card on the website (same work, same company).
        "groupKey": make_group_key(job.title, job.company),
        # Work in this job that software could do (null = none found).
        "automation": {"level": match.level, "tasks": list(match.tasks), "evidence": list(match.evidence)}
        if match else None,
    }


def is_sample(job: Job) -> bool:
    """The made-up jobs in sample_data/ have "sample" at the end of their link."""
    return job.url.endswith(SAMPLE_ENDINGS)


def visible_jobs(session: Session) -> list[Job]:
    return list(session.scalars(select(Job).where(Job.status.in_(VISIBLE_STATUSES), Job.duplicate_of.is_(None))))


def export_site_file(session: Session) -> Path | None:
    folder = site_dir()
    if folder is None:
        return None
    # The website shows only jobs with work that software could do. The database and the REST API keep all jobs.
    jobs = [j for j in visible_jobs(session) if routine_work(j)]
    jobs.sort(key=lambda j: (j.status != ACTIVE, -(j.posted_at or datetime.min.replace(tzinfo=timezone.utc))
                             .timestamp()))
    counts: dict[tuple[str, str | None], int] = {}
    for j in jobs:
        counts[(j.city, j.locality)] = counts.get((j.city, j.locality), 0) + 1
    areas = [{"city": city,
              "totalJobs": sum(n for (c, _), n in counts.items() if c == city),
              "cityWideJobs": counts.get((city, None), 0),
              "localities": [{"name": loc, "jobs": counts.get((city, loc), 0)} for loc in sorted(locs)]}
             for city, locs in LOCALITIES.items()]
    data = {
        "generatedAt": _iso(utcnow()),
        "note": "Generated by the Solvenation jobs module. Do not edit by hand.",
        "isSample": any(is_sample(j) for j in jobs),
        "total": len(jobs),
        "tasks": task_list(),
        "areas": areas,
        "jobs": [job_to_site(j) for j in jobs],
    }
    path = folder / EXPORT_FILE
    _write_atomic(path, data)
    log.info("Exported %s jobs to %s", len(jobs), path)
    return path


def import_site_reports(session: Session) -> int:
    """Apply "This job is closed" reports from the website, then empty the queue. Returns reports applied."""
    folder = site_dir()
    if folder is None:
        return 0
    path = folder / QUEUE_FILE
    if not path.exists():
        return 0
    try:
        queue = json.loads(path.read_text(encoding="utf-8") or "[]")
    except json.JSONDecodeError:
        log.error("%s is not valid JSON; leaving it for a person to check", path)
        return 0
    applied = 0
    for item in queue if isinstance(queue, list) else []:
        source, _, external_id = str(item.get("jobId", "")).partition(":")
        job = session.scalar(select(Job).where(Job.source == source, Job.external_id == external_id))
        if job is None:
            continue
        reporter = str(item.get("reporter") or "site")[:64]
        if session.scalar(select(JobReport).where(JobReport.job_id == job.id, JobReport.reporter == reporter)):
            continue
        session.add(JobReport(job_id=job.id, reason=str(item.get("reason") or "closed")[:300], reporter=reporter))
        job.report_count += 1
        status, reason = decide_status(job)
        if status != job.status:
            job.status_changed_at = utcnow()
        job.status, job.status_reason = status, reason
        applied += 1
    session.commit()
    _write_atomic(path, [])
    if applied:
        log.info("Applied %s job reports from the website", applied)
    return applied


def sync_site(session: Session) -> dict:
    """Import reports, then export. Safe to call often."""
    applied = import_site_reports(session)
    path = export_site_file(session)
    return {"reports_imported": applied, "exported_to": str(path) if path else "SITE_DATA_DIR not set"}
