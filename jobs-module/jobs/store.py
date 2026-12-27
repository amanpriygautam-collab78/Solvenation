"""Save normalised jobs (upsert), track missing jobs, and link duplicates across sources."""
from __future__ import annotations

import logging
from collections import defaultdict
from datetime import datetime, timezone

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from jobs.database import ACTIVE, EXPIRED, POSSIBLY_CLOSED, VISIBLE_STATUSES, Job, utcnow
from jobs.pipeline.normalize import SOURCE_PRIORITY

log = logging.getLogger(__name__)

UPDATABLE = ["title", "company", "description", "city", "locality", "area", "pincode", "area_method",
             "location_text", "latitude", "longitude", "category", "category_label", "job_type",
             "contract_type", "salary_min", "salary_max", "salary_is_estimate", "salary_text", "publisher",
             "url", "posted_at", "searched_city", "dedupe_key"]
MIN_DT = datetime.min.replace(tzinfo=timezone.utc)


def _by_source(fetched) -> dict[str, dict[str, bool]]:
    """Accept {source: {city: complete}} or the old {city: complete} (= adzuna)."""
    if fetched and all(isinstance(v, bool) for v in fetched.values()):
        return {"adzuna": fetched}
    return fetched or {}


def save_jobs(session: Session, jobs: list[dict], fetched) -> tuple[int, int]:
    """Insert new jobs, update known ones, mark missed jobs, link duplicates. Returns (new, updated)."""
    now = utcnow()
    new_count = updated_count = 0
    seen_ids: set[int] = set()

    for data in jobs:
        existing = session.scalar(
            select(Job).where(Job.source == data["source"]).where(
                or_(Job.external_id == data["external_id"], Job.dedupe_key == data["dedupe_key"])
            ).order_by(Job.id).limit(1))
        if existing is None:
            job = Job(**{k: v for k, v in data.items() if hasattr(Job, k)},
                      first_seen_at=now, last_seen_at=now, status=ACTIVE, status_changed_at=now)
            session.add(job)
            session.flush()
            new_count += 1
        else:
            job = existing
            for key in UPDATABLE:
                setattr(job, key, data.get(key))
            job.external_id = data["external_id"]
            job.last_seen_at = now
            job.missed_refreshes = 0
            if job.status in (POSSIBLY_CLOSED, EXPIRED) and job.report_count == 0:
                job.status, job.status_reason, job.status_changed_at = ACTIVE, None, now
            updated_count += 1
        seen_ids.add(job.id)

    for source, keys in _by_source(fetched).items():
        _mark_missed(session, source, jobs, keys, seen_ids)
    session.flush()
    link_duplicates(session)
    session.commit()
    log.info("Saved jobs: %s new, %s updated", new_count, updated_count)
    return new_count, updated_count


def _mark_missed(session: Session, source: str, jobs: list[dict], keys: dict[str, bool],
                 seen_ids: set[int]) -> None:
    """+1 missed_refreshes for jobs of this source that should have been in this fetch but were not.

    Partial fetch (complete=False): with results sorted newest first (Adzuna), only jobs newer than the oldest
    fetched job "should" have appeared. Jooble and JSearch sort by relevance, so a partial fetch says nothing
    about the other jobs and we do not count them. Failed searches are not in `keys` at all.
    """
    from jobs.fetchers import get_source  # local import: avoid a circular import

    newest_first = getattr(get_source(source), "NEWEST_FIRST", False)
    for key, complete in keys.items():
        if not complete and not newest_first:
            continue
        dates = [j["posted_at"] for j in jobs
                 if j["source"] == source and j.get("searched_city") == key and j.get("posted_at")]
        if not complete and not dates:
            continue
        cutoff = MIN_DT if complete else min(dates)
        for job in session.scalars(select(Job).where(Job.source == source, Job.searched_city == key,
                                                     Job.status != EXPIRED)):
            if job.id not in seen_ids and (job.posted_at or MIN_DT) >= cutoff:
                job.missed_refreshes += 1


def link_duplicates(session: Session) -> None:
    """Among visible jobs with the same dedupe_key, show one (best source, then newest); hide the rest."""
    groups: dict[str, list[Job]] = defaultdict(list)
    for job in session.scalars(select(Job).where(Job.status.in_(VISIBLE_STATUSES))):
        groups[job.dedupe_key].append(job)
    for group in groups.values():
        group.sort(key=lambda j: (SOURCE_PRIORITY.get(j.source, 9), j.status != ACTIVE,
                                  -(j.posted_at or MIN_DT).timestamp(), j.id))
        primary = group[0]
        primary.duplicate_of = None
        for other in group[1:]:
            other.duplicate_of = primary.id
    # Only visible jobs are grouped. If a primary closes, the next run picks a new primary from the
    # remaining visible copies, so a hidden duplicate becomes visible again automatically.
