"""Daily freshness check: decide for every job if it is active, possibly closed, or expired."""
from __future__ import annotations

import logging
import time
from datetime import timedelta

import httpx
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from jobs.config import settings
from jobs.database import ACTIVE, EXPIRED, POSSIBLY_CLOSED, Job, utcnow

log = logging.getLogger(__name__)
COMPANY_FEEDS = ("greenhouse", "lever", "smartrecruiters")
FEED_MAX_DAYS = 180
CLOSED_WORDS = ("no longer available", "no longer accepting", "this job has expired", "job not found",
                "position has been filled")


def decide_status(job: Job, now=None) -> tuple[str, str | None]:
    """The rules. Returns (status, reason). Order matters: the strongest reason wins."""
    now = now or utcnow()
    # A company feed is the live list of open jobs, so an older job in it is still open.
    max_days = FEED_MAX_DAYS if job.source in COMPANY_FEEDS else settings.expire_after_days
    if job.posted_at and now - job.posted_at > timedelta(days=max_days):
        return EXPIRED, f"older than {max_days} days"
    if job.report_count >= settings.reports_to_hide:
        return EXPIRED, f"reported closed by {job.report_count} users"
    if job.missed_refreshes >= settings.missed_refreshes_to_expire:
        return EXPIRED, f"missing from source for {job.missed_refreshes} refreshes"
    if job.status == EXPIRED and job.status_reason and job.status_reason.startswith("link"):
        return EXPIRED, job.status_reason  # dead link stays dead until the job is seen again
    if job.missed_refreshes >= 1:
        return POSSIBLY_CLOSED, f"missing from last {job.missed_refreshes} refresh(es)"
    if job.report_count >= 1:
        return POSSIBLY_CLOSED, f"reported closed by {job.report_count} user(s)"
    return ACTIVE, None


def check_link(client: httpx.Client, url: str) -> str | None:
    """Return a reason if the job page looks closed, else None. Errors count as 'unknown' (None)."""
    try:
        response = client.get(url, follow_redirects=True, timeout=15)
    except httpx.HTTPError:
        return None
    if response.status_code in (404, 410):
        return f"link dead (HTTP {response.status_code})"
    if response.status_code == 200:
        page = response.text[:200_000].lower()
        for words in CLOSED_WORDS:
            if words in page:
                return f"link says '{words}'"
    return None


def run_freshness(session: Session, check_links: bool | None = None, link_limit: int = 200) -> dict[str, int]:
    """Apply the rules to every job that is not deleted. Returns counts of changes."""
    now = utcnow()
    check_links = settings.check_links if check_links is None else check_links
    counts = {"active": 0, "possibly_closed": 0, "expired": 0, "changed": 0, "links_checked": 0, "deleted": 0}

    if check_links:
        jobs = session.scalars(select(Job).where(Job.status == ACTIVE)
                               .order_by(Job.link_checked_at.is_(None).desc(), Job.link_checked_at)
                               .limit(link_limit)).all()
        with httpx.Client(headers={"User-Agent": "local-jobs-module/1.0 (freshness check)"}) as client:
            for job in jobs:
                reason = check_link(client, job.url)
                job.link_checked_at = now
                counts["links_checked"] += 1
                if reason:
                    job.status, job.status_reason, job.status_changed_at = EXPIRED, reason, now
                time.sleep(1.0)  # be polite to other websites

    for job in session.scalars(select(Job)):
        status, reason = decide_status(job, now)
        if status != job.status or reason != job.status_reason:
            if status != job.status:
                counts["changed"] += 1
                job.status_changed_at = now
            job.status, job.status_reason = status, reason
        counts[status] += 1

    from jobs.store import link_duplicates
    session.flush()
    link_duplicates(session)  # a closed job's duplicate from another source can now be shown

    cutoff = now - timedelta(days=settings.delete_expired_after_days)
    result = session.execute(delete(Job).where(Job.status == EXPIRED, Job.status_changed_at < cutoff))
    counts["deleted"] = result.rowcount or 0
    session.commit()
    log.info("Freshness check: %s", counts)
    return counts
