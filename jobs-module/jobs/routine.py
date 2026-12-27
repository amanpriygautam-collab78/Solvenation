"""Which saved jobs have work that software could do, and how many jobs ask for the same task.

The rules are in jobs/pipeline/automation.py. The answer is worked out when it is needed and not saved in the
database, so a change in the rules counts for all saved jobs at once.
"""
from __future__ import annotations

from functools import lru_cache

from jobs.config import settings
from jobs.database import Job
from jobs.pipeline.automation import TASKS, TASKS_BY_KEY, Match, find_routine_work
from jobs.pipeline.normalize import NO_COMPANY

ADZUNA_REMINDER = ("Adzuna jobs are used for 'work software could do'. That is fine while you test on your computer. "
                   "Before the website is public: ask Adzuna for a licence (api-partnerships@adzuna.com), "
                   "or remove adzuna from AUTOMATION_SOURCES in .env.")


@lru_cache(maxsize=20_000)
def _match(title: str, description: str) -> Match | None:
    return find_routine_work(title, description)


def routine_work(job: Job) -> Match | None:
    """The routine work in this job. None = nothing found, or this source may not be used for it."""
    if job.source not in settings.automation_sources:
        return None
    return _match(job.title, job.description or "")


def task_list() -> list[dict]:
    return [{"key": t.key, "label": t.label, "idea": t.idea} for t in TASKS]


def task_summary(jobs: list[Job]) -> list[dict]:
    """For every task: how many of these jobs ask for it, at how many companies. Most jobs first."""
    found: dict[str, list[Job]] = {}
    for job in jobs:
        match = routine_work(job)
        for key in match.tasks if match else ():
            found.setdefault(key, []).append(job)
    rows = [{"key": key, "label": TASKS_BY_KEY[key].label, "idea": TASKS_BY_KEY[key].idea, "jobs": len(group),
             "companies": len({j.company.casefold() for j in group if j.company != NO_COMPANY})}
            for key, group in found.items()]
    return sorted(rows, key=lambda r: (-r["jobs"], -r["companies"], r["label"]))


def needs_adzuna_reminder(jobs: list[Job]) -> bool:
    return "adzuna" in settings.automation_sources and any(j.source == "adzuna" for j in jobs)
