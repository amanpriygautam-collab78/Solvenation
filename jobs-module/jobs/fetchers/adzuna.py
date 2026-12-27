"""Adzuna API (India).  Docs: https://developer.adzuna.com
Terms (https://developer.adzuna.com/docs/terms_of_service, read in December 2026):
  - show an "Adzuna" label of at least 116 x 23 pixels with each job, linked to adzuna.in
  - send users through redirect_url
  - Adzuna's own salary estimates need an extra "Adzuna Jobsworth" label, so we do not show them
  - ANALYSIS and published counts (this is what "work software could do" is) need a commercial licence;
    without one, a company may only evaluate the API for up to 14 days -> see AUTOMATION_SOURCES in .env
"""
from __future__ import annotations

import httpx

from jobs.config import settings
from jobs.fetchers.common import (AuthError, SourceError, fetch_pages, load_sample_file, new_client, request_json,
                                  search_all, shift_dates)
from jobs.pipeline.normalize import build_job
from jobs.quota import CallBudget, UnlimitedBudget

NAME = "adzuna"
NEWEST_FIRST = True  # sort_by=date
BASE_URL = "https://api.adzuna.com/v1/api/jobs/in/search/{page}"
AdzunaError = SourceError  # old name, kept for compatibility
JOB_TYPES = {"full_time": "Full-time", "part_time": "Part-time"}
CONTRACT_TYPES = {"permanent": "Permanent", "contract": "Contract"}


def is_configured() -> tuple[bool, str]:
    return (True, "") if settings.has_adzuna_keys else (False, "ADZUNA_APP_ID / ADZUNA_APP_KEY missing in .env")


def monthly_limit() -> int:
    return settings.adzuna_monthly_call_limit


def fetch_city(city: str, client: httpx.Client | None = None, max_pages: int | None = None,
               budget: CallBudget | None = None, phrase: str = "") -> tuple[list[dict], bool]:
    """Return (raw jobs, complete) for one search. complete=False means the page limit stopped us early."""
    if not settings.has_adzuna_keys:
        raise AuthError("ADZUNA_APP_ID / ADZUNA_APP_KEY are missing. Add them to your .env file, "
                        "or run with --sample to use the offline sample data.")
    budget = budget or UnlimitedBudget(NAME)
    own_client = client is None
    client = client or new_client()

    def get_page(page: int, have: int):
        params = {"app_id": settings.adzuna_app_id, "app_key": settings.adzuna_app_key,
                  "results_per_page": settings.results_per_page, "where": city,
                  "max_days_old": settings.max_days_old, "sort_by": "date",
                  "content-type": "application/json"}
        if phrase:
            params["what_phrase"] = phrase
        data = request_json(client, "GET", BASE_URL.format(page=page), budget, source=NAME, params=params)
        results = data.get("results", [])
        return results, len(results) < settings.results_per_page or have + len(results) >= data.get("count", 0)

    try:
        return fetch_pages(NAME, city, phrase, max_pages or settings.max_pages_per_city, get_page)
    finally:
        if own_client:
            client.close()


def fetch_all(budget: CallBudget) -> tuple[list[dict], dict[str, bool]]:
    return search_all(NAME, budget, fetch_city)


def normalize(raw: dict):
    location = raw.get("location") or {}
    category = raw.get("category") or {}
    label = (category.get("label") or "").replace(" Jobs", "")
    return build_job(
        source=NAME, external_id=raw.get("id"), title=raw.get("title"),
        company=(raw.get("company") or {}).get("display_name"), url=raw.get("redirect_url"),
        location_text=location.get("display_name"), area_parts=location.get("area"),
        searched_city=raw.get("_search_key") or raw.get("_searched_city"), description=raw.get("description"),
        posted_at=raw.get("created"), category=category.get("tag"), category_label=label,
        job_type=JOB_TYPES.get(raw.get("contract_time") or ""),
        contract_type=CONTRACT_TYPES.get(raw.get("contract_type") or ""),
        salary_min=raw.get("salary_min"), salary_max=raw.get("salary_max"),
        salary_is_estimate=str(raw.get("salary_is_predicted", "0")) == "1",
        latitude=raw.get("latitude"), longitude=raw.get("longitude"))


def load_sample():
    jobs = shift_dates(load_sample_file("adzuna_sample.json"), "created")
    for j in jobs:
        j["_source"] = NAME
    return jobs, {j["_searched_city"]: True for j in jobs if j.get("_searched_city")}
