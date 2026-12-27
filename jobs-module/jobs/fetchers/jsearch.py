"""JSearch on RapidAPI (jobs from Google for Jobs).  Sign up at rapidapi.com, subscribe to JSearch (free Basic plan).
Request: GET https://jsearch.p.rapidapi.com/search?query=data entry jobs in Mumbai, India&page=1&num_pages=1&country=in
Each call returns about 10 jobs. The free plan has a small monthly limit, so the budget is strict.
"""
from __future__ import annotations

from jobs.config import settings
from jobs.fetchers.common import SourceError, fetch_pages, load_sample_file, request_json, search_all, shift_dates
from jobs.pipeline.normalize import build_job
from jobs.quota import CallBudget

NAME = "jsearch"
NEWEST_FIRST = False  # sorted by relevance
HOST = "jsearch.p.rapidapi.com"
TYPES = {"FULLTIME": "Full-time", "PARTTIME": "Part-time", "INTERN": "Internship", "CONTRACTOR": "Contract",
         "FULL-TIME": "Full-time", "PART-TIME": "Part-time", "INTERNSHIP": "Internship", "CONTRACT": "Contract"}
PERIOD_TO_YEAR = {"YEAR": 1, "MONTH": 12, "WEEK": 52}


def is_configured() -> tuple[bool, str]:
    return (True, "") if settings.rapidapi_key else (False, "RAPIDAPI_KEY missing in .env")


def monthly_limit() -> int:
    return settings.jsearch_monthly_call_limit


def fetch_city(city: str, client, budget: CallBudget, max_pages: int | None = None,
               phrase: str = "") -> tuple[list[dict], bool]:
    headers = {"X-RapidAPI-Key": settings.rapidapi_key, "X-RapidAPI-Host": HOST}

    def get_page(page: int, have: int):
        params = {"query": f"{phrase} jobs in {city}, India".strip(), "page": page, "num_pages": 1, "country": "in",
                  "date_posted": settings.jsearch_date_posted}
        data = request_json(client, "GET", f"https://{HOST}/search", budget, source=NAME,
                            params=params, headers=headers)
        if str(data.get("status", "OK")).upper() != "OK":
            raise SourceError(f"jsearch: status {data.get('status')}: {str(data.get('error'))[:200]}")
        results = data.get("data") or []
        return results, len(results) < 10

    return fetch_pages(NAME, city, phrase, max_pages or settings.jsearch_pages_per_city, get_page)


def fetch_all(budget: CallBudget) -> tuple[list[dict], dict[str, bool]]:
    return search_all(NAME, budget, fetch_city)


def normalize(raw: dict):
    if (raw.get("job_country") or "IN").upper() not in ("IN", "INDIA"):
        return None, "outside region (not India)"
    location = raw.get("job_location") or ", ".join(
        p for p in (raw.get("job_city"), raw.get("job_state")) if p)
    factor = PERIOD_TO_YEAR.get((raw.get("job_salary_period") or "").upper())
    smin = raw.get("job_min_salary") if factor else None
    smax = raw.get("job_max_salary") if factor else None
    if factor:
        smin = smin * factor if smin else None
        smax = smax * factor if smax else None
    job_type = TYPES.get((raw.get("job_employment_type") or "").upper().replace(" ", ""))
    return build_job(
        source=NAME, external_id=raw.get("job_id"), title=raw.get("job_title"), company=raw.get("employer_name"),
        url=raw.get("job_apply_link") or raw.get("job_google_link"), location_text=location,
        searched_city=raw.get("_search_key") or raw.get("_searched_city"), description=raw.get("job_description"),
        posted_at=raw.get("job_posted_at_datetime_utc") or raw.get("job_posted_at_timestamp"),
        job_type=job_type, salary_min=smin, salary_max=smax,
        latitude=raw.get("job_latitude"), longitude=raw.get("job_longitude"), publisher=raw.get("job_publisher"))


def load_sample():
    jobs = shift_dates(load_sample_file("jsearch_sample.json"), "job_posted_at_datetime_utc")
    for j in jobs:
        j["_source"] = NAME
    return jobs, {j["_searched_city"]: True for j in jobs if j.get("_searched_city")}
