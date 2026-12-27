"""Jooble REST API.  Get a free key: https://jooble.org/api/about
Request: POST https://{JOOBLE_HOST}/api/{key} with JSON {"keywords", "location", "page", "ResultOnPage"}.
If your key was issued for the India site, set JOOBLE_HOST=in.jooble.org in .env.
"""
from __future__ import annotations

from jobs.config import settings
from jobs.fetchers.common import fetch_pages, load_sample_file, request_json, search_all, shift_dates
from jobs.pipeline.normalize import build_job, parse_salary_text
from jobs.quota import CallBudget

NAME = "jooble"
NEWEST_FIRST = False  # sorted by relevance
RESULTS_PER_PAGE = 50


def is_configured() -> tuple[bool, str]:
    return (True, "") if settings.jooble_api_key else (False, "JOOBLE_API_KEY missing in .env")


def monthly_limit() -> int:
    return settings.jooble_monthly_call_limit


def fetch_city(city: str, client, budget: CallBudget, max_pages: int | None = None,
               phrase: str = "") -> tuple[list[dict], bool]:
    url = f"https://{settings.jooble_host}/api/{settings.jooble_api_key}"

    def get_page(page: int, have: int):
        body = {"keywords": phrase or settings.jooble_keywords, "location": city,
                "page": str(page), "ResultOnPage": str(RESULTS_PER_PAGE)}
        data = request_json(client, "POST", url, budget, source=NAME, json=body)
        results = data.get("jobs") or []
        return results, not results or have + len(results) >= int(data.get("totalCount") or 0)

    return fetch_pages(NAME, city, phrase, max_pages or settings.jooble_pages_per_city, get_page)


def fetch_all(budget: CallBudget) -> tuple[list[dict], dict[str, bool]]:
    return search_all(NAME, budget, fetch_city)


def normalize(raw: dict):
    salary_text = raw.get("salary") or None
    smin, smax = parse_salary_text(salary_text or "")
    job_type = (raw.get("type") or "").strip() or None
    return build_job(
        source=NAME, external_id=raw.get("id"), title=raw.get("title"), company=raw.get("company"),
        url=raw.get("link"), location_text=raw.get("location"), searched_city=raw.get("_search_key") or raw.get("_searched_city"),
        description=raw.get("snippet"), posted_at=raw.get("updated"),
        job_type=job_type if job_type in ("Full-time", "Part-time", "Internship", "Contract", "Temporary") else None,
        salary_min=smin, salary_max=smax, salary_text=salary_text, publisher=raw.get("source"))


def load_sample():
    jobs = shift_dates(load_sample_file("jooble_sample.json"), "updated")
    for j in jobs:
        j["_source"] = NAME
    return jobs, {j["_searched_city"]: True for j in jobs if j.get("_searched_city")}
