"""REST API for the friend's website. Open /docs in the browser to try every endpoint."""
from __future__ import annotations

import hashlib
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import case, desc, func, or_, select
from sqlalchemy.orm import Session

from jobs.config import settings
from jobs.database import (ACTIVE, POSSIBLY_CLOSED, VISIBLE_STATUSES, FetchRun, Job, JobReport, SessionLocal,
                           init_db, utcnow)
from jobs.freshness import decide_status
from jobs.attribution import ATTRIBUTION  # what each source requires us to show
from jobs.pipeline.areas import LOCALITIES
from jobs.pipeline.automation import TASKS_BY_KEY
from jobs.routine import routine_work, task_summary

SHOWN = (Job.status.in_(VISIBLE_STATUSES), Job.duplicate_of.is_(None))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Local Jobs API", version="1.3.0", lifespan=lifespan,
              description="Jobs in Mumbai, Thane and Navi Mumbai: which work could software do? Searchable by area.")
app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins,
                   allow_methods=["GET", "POST"], allow_headers=["*"])


def get_db():
    with SessionLocal() as session:
        yield session


# ---------- Response models (the API contract) ----------
class RoutineWorkOut(BaseModel):
    level: Literal["most", "part"] = Field(description="how much of the work looks routine")
    tasks: list[str] = Field(description="task keys, the main one first (see /tasks)")
    evidence: list[str] = Field(description="words from the ad")


class TaskOut(BaseModel):
    key: str
    label: str
    idea: str = Field(description="'What could be built', one line")
    jobs: int
    companies: int


class JobOut(BaseModel):
    id: int
    title: str
    company: str
    city: str
    locality: str | None = Field(None, description="e.g. 'Bhandup'. null = only the city is known")
    area: str | None = Field(None, description="e.g. 'Bhandup West'")
    is_city_wide: bool = Field(description="true when only the city is known")
    location_text: str
    category: str | None
    category_label: str | None
    job_type: str | None
    contract_type: str | None
    salary_min: float | None
    salary_max: float | None
    salary_text: str | None = Field(None, description="salary as written by the source, e.g. '₹15,000 - ₹22,000 per month'")
    posted_at: datetime | None
    posted_days_ago: int | None
    status: Literal["active", "possibly_closed"]
    status_note: str | None
    apply_url: str
    source: str = Field(description="adzuna, jooble, jsearch, greenhouse or lever")
    publisher: str | None = Field(None, description="original site, e.g. 'Naukri.com' (when known)")
    attribution: str = Field(description="REQUIRED: show this text with the job, e.g. 'Jobs by Adzuna'")
    attribution_url: str | None
    automation: RoutineWorkOut | None = Field(None, description="work that software could do; null = none found")


class JobDetailOut(JobOut):
    description: str
    last_seen_at: datetime


class JobPage(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[JobOut]


class ReportIn(BaseModel):
    reason: str = Field("closed", max_length=300)


def _to_out(job: Job, detail: bool = False):
    days = max(0, (utcnow() - job.posted_at).days) if job.posted_at else None
    match = routine_work(job)
    real_salary = not job.salary_is_estimate  # Adzuna's own estimates need an extra label: we leave them out
    data = dict(id=job.id, title=job.title, company=job.company, city=job.city, locality=job.locality,
                area=job.area, is_city_wide=job.locality is None, location_text=job.location_text,
                category=job.category, category_label=job.category_label, job_type=job.job_type,
                contract_type=job.contract_type, salary_min=job.salary_min if real_salary else None,
                salary_max=job.salary_max if real_salary else None,
                salary_text=job.salary_text if real_salary else None,
                posted_at=job.posted_at, posted_days_ago=days,
                status=job.status,
                status_note="This job may be closed" if job.status == POSSIBLY_CLOSED else None,
                apply_url=job.url, source=job.source, publisher=job.publisher,
                attribution=ATTRIBUTION.get(job.source, {}).get("text", f"via {job.source}"),
                attribution_url=ATTRIBUTION.get(job.source, {}).get("url"),
                automation=RoutineWorkOut(level=match.level, tasks=list(match.tasks), evidence=list(match.evidence))
                if match else None)
    if detail:
        return JobDetailOut(**data, description=job.description, last_seen_at=job.last_seen_at)
    return JobOut(**data)


# ---------- Endpoints ----------
@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/docs")


@app.get("/health", tags=["system"])
def health(db: Session = Depends(get_db)):
    visible = db.scalar(select(func.count()).select_from(Job).where(*SHOWN))
    last = db.scalar(select(FetchRun).order_by(desc(FetchRun.id)).limit(1))
    return {"status": "ok", "visible_jobs": visible,
            "last_fetch": None if last is None else {"at": last.finished_at, "ok": last.ok}}


@app.get("/jobs", response_model=JobPage, tags=["jobs"])
def list_jobs(
    city: str | None = Query(None, description="Mumbai, Thane or Navi Mumbai"),
    locality: str | None = Query(None, description="e.g. Bhandup (matches Bhandup West and East)"),
    category: str | None = Query(None, description="category tag, e.g. it-jobs"),
    q: str | None = Query(None, min_length=2, description="search in title and company"),
    job_type: str | None = Query(None, description="Full-time or Part-time"),
    include_city_wide: bool = Query(True, description="with locality: also show jobs where only the city is known"),
    posted_within_days: int | None = Query(None, ge=1, le=60),
    routine: bool = Query(False, description="true = only jobs with work that software could do"),
    task: str | None = Query(None, description="only this kind of routine work, e.g. data_entry (see /tasks)"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """List visible jobs. With a locality, jobs in that area come first, then city-wide jobs.
    Active jobs come before 'possibly closed' ones; newest first inside each group."""
    stmt = select(Job).where(*SHOWN)
    if city:
        stmt = stmt.where(func.lower(Job.city) == city.lower())
    if locality:
        in_area = func.lower(Job.locality) == locality.lower()
        stmt = stmt.where(or_(in_area, Job.locality.is_(None)) if include_city_wide else in_area)
    if category:
        stmt = stmt.where(or_(Job.category == category, Job.category_label == category))
    if job_type:
        stmt = stmt.where(func.lower(Job.job_type) == job_type.lower())
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Job.title).like(like), func.lower(Job.company).like(like)))
    if posted_within_days:
        stmt = stmt.where(Job.posted_at >= utcnow() - timedelta(days=posted_within_days))

    order = []
    if locality:
        order.append(case((func.lower(Job.locality) == locality.lower(), 0), else_=1))
    order += [case((Job.status == ACTIVE, 0), else_=1), desc(Job.posted_at), desc(Job.id)]
    stmt, start = stmt.order_by(*order), (page - 1) * page_size
    if routine or task:
        if task and task not in TASKS_BY_KEY:
            raise HTTPException(422, f"Unknown task. Use one of: {', '.join(TASKS_BY_KEY)}")
        found = [(j, routine_work(j)) for j in db.scalars(stmt)]
        jobs = [j for j, m in found if m and (task is None or task in m.tasks)]
        total, rows = len(jobs), jobs[start:start + page_size]
    else:
        total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
        rows = db.scalars(stmt.offset(start).limit(page_size)).all()
    return JobPage(total=total, page=page, page_size=page_size, items=[_to_out(j) for j in rows])


@app.get("/jobs/{job_id}", response_model=JobDetailOut, tags=["jobs"])
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if job is not None and job.duplicate_of is not None:
        job = db.get(Job, job.duplicate_of)  # show the copy we display
    if job is None or job.status not in VISIBLE_STATUSES:
        raise HTTPException(404, "Job not found or closed")
    return _to_out(job, detail=True)


@app.post("/jobs/{job_id}/report", tags=["jobs"])
def report_job(job_id: int, body: ReportIn, request: Request, db: Session = Depends(get_db)):
    """A user says the job is closed. Each user (by hashed IP) counts once per job."""
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(404, "Job not found")
    ip = request.client.host if request.client else "unknown"
    reporter = hashlib.sha256(f"{ip}|{job_id}".encode()).hexdigest()[:32]
    already = db.scalar(select(JobReport).where(JobReport.job_id == job_id, JobReport.reporter == reporter))
    if already is None:
        db.add(JobReport(job_id=job_id, reason=body.reason, reporter=reporter))
        job.report_count += 1
        status, reason = decide_status(job)
        if status != job.status:
            job.status_changed_at = utcnow()
        job.status, job.status_reason = status, reason
        db.commit()
    return {"ok": True, "job_status": job.status, "reports": job.report_count}


@app.get("/tasks", response_model=list[TaskOut], tags=["filters"])
def list_tasks(city: str | None = None, locality: str | None = None, db: Session = Depends(get_db)):
    """Kinds of work that software could do: how many jobs ask for it now, and at how many companies."""
    stmt = select(Job).where(*SHOWN)
    if city:
        stmt = stmt.where(func.lower(Job.city) == city.lower())
    if locality:
        stmt = stmt.where(func.lower(Job.locality) == locality.lower())
    return task_summary(list(db.scalars(stmt)))


@app.get("/areas", tags=["filters"])
def list_areas(db: Session = Depends(get_db)):
    """Supported cities and localities, with the number of visible jobs in each."""
    counts = {(c, l): n for c, l, n in db.execute(
        select(Job.city, Job.locality, func.count()).where(*SHOWN)
        .group_by(Job.city, Job.locality))}
    return [{"city": city,
             "city_wide_jobs": counts.get((city, None), 0),
             "total_jobs": sum(n for (c, _), n in counts.items() if c == city),
             "localities": [{"name": loc, "jobs": counts.get((city, loc), 0)} for loc in sorted(locs)]}
            for city, locs in LOCALITIES.items()]


@app.get("/categories", tags=["filters"])
def list_categories(city: str | None = None, db: Session = Depends(get_db)):
    stmt = (select(func.coalesce(Job.category, Job.category_label), Job.category_label, func.count())
            .where(*SHOWN).where(Job.category_label.is_not(None)))
    if city:
        stmt = stmt.where(func.lower(Job.city) == city.lower())
    rows = db.execute(stmt.group_by(func.coalesce(Job.category, Job.category_label), Job.category_label)
                      .order_by(desc(func.count()))).all()
    return [{"tag": tag, "label": label, "jobs": n} for tag, label, n in rows]


@app.get("/stats", tags=["system"])
def stats(db: Session = Depends(get_db)):
    """For you (the admin): job counts by status and the last 5 fetch runs."""
    from jobs.service import usage_report
    by_status = dict(db.execute(select(Job.status, func.count()).group_by(Job.status)).all())
    by_source = dict(db.execute(select(Job.source, func.count()).where(*SHOWN).group_by(Job.source)).all())
    hidden_duplicates = db.scalar(select(func.count()).select_from(Job).where(Job.duplicate_of.is_not(None)))
    by_method = dict(db.execute(select(Job.area_method, func.count()).group_by(Job.area_method)).all())
    runs = db.scalars(select(FetchRun).order_by(desc(FetchRun.id)).limit(5)).all()
    return {"jobs_by_status": by_status, "shown_jobs_by_source": by_source,
            "hidden_duplicates": hidden_duplicates, "api_calls_this_month": usage_report(),
            "area_found_by": by_method,
            "recent_fetches": [{"started_at": r.started_at, "ok": r.ok, "cities": r.cities, "raw": r.raw_count,
                                "new": r.new_count, "updated": r.updated_count, "error": r.error} for r in runs]}
