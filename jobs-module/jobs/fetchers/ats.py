"""Company career feeds: Greenhouse, Lever and SmartRecruiters. Free, no key, no call limit.

These are PUBLIC feeds that companies publish so that others can show their jobs.
List the companies in companies.json (see companies.example.json):

  [
    {"name": "Example Tech", "ats": "greenhouse", "board": "exampletech"},
    {"name": "Another Co",   "ats": "lever",      "board": "anotherco"}
  ]

How to find "board": open the company's Careers page and click a job.
  boards.greenhouse.io/<board>/jobs/...   or   job-boards.greenhouse.io/<board>/...  -> Greenhouse
  jobs.lever.co/<board>/...                                                         -> Lever
  jobs.smartrecruiters.com/<board>/...   or   careers.smartrecruiters.com/<board>    -> SmartRecruiters
Only jobs located in Mumbai / Thane / Navi Mumbai are kept.
"""
from __future__ import annotations

import json
import logging
import time
from pathlib import Path
from types import SimpleNamespace

from jobs.config import settings
from jobs.fetchers.common import AuthError, SourceError, new_client, request_json, save_raw
from jobs.pipeline.areas import find_area
from jobs.pipeline.normalize import build_job
from jobs.quota import CallBudget, QuotaReached

log = logging.getLogger(__name__)
LEVER_TYPES = {"full-time": "Full-time", "full time": "Full-time", "part-time": "Part-time",
               "intern": "Internship", "internship": "Internship", "contract": "Contract"}


def load_companies(ats: str | None = None) -> list[dict]:
    path = Path(settings.companies_file)
    if not path.exists():
        return []
    try:
        companies = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SourceError(f"{path} is not valid JSON: {exc}") from exc
    return [c for c in companies if c.get("board") and (ats is None or c.get("ats") == ats)]


def _fetch(ats: str, url_for, parse, budget: CallBudget):
    all_jobs, fetched = [], {}
    with new_client() as client:
        for company in load_companies(ats):
            key = f"{ats}:{company['board']}"
            try:
                data = request_json(client, "GET", url_for(company), budget, source=ats)
            except AuthError:
                raise
            except QuotaReached as exc:
                log.warning("%s", exc)
                break
            except SourceError as exc:
                log.error("%s: could not fetch %s: %s", ats, company.get("name") or company["board"], exc)
                continue
            jobs = parse(data)
            for job in jobs:
                job["_source"], job["_searched_city"] = ats, key
                job["_company_name"] = company.get("name")
            all_jobs.extend(jobs)
            fetched[key] = True  # the feed is the full list, so it is always complete
            log.info("%s %s: %s jobs (all locations)", ats, company["board"], len(jobs))
            time.sleep(0.5)
    if all_jobs:
        save_raw(ats, all_jobs)
    return all_jobs, fetched


# ---------------- Greenhouse ----------------
def _gh_url(company):
    return f"https://boards-api.greenhouse.io/v1/boards/{company['board']}/jobs?content=true"


def _gh_normalize(raw: dict):
    departments = [d.get("name") for d in raw.get("departments") or [] if d.get("name")]
    offices = [o.get("name") for o in raw.get("offices") or [] if o.get("name")]
    return build_job(
        source="greenhouse", external_id=raw.get("id"), title=raw.get("title"),
        company=raw.get("company_name") or raw.get("_company_name"), url=raw.get("absolute_url"),
        location_text=(raw.get("location") or {}).get("name"), area_parts=offices,
        searched_city=raw.get("_searched_city"), description=raw.get("content"),
        posted_at=raw.get("first_published") or raw.get("updated_at"),
        category_label=departments[0] if departments else None, publisher="Company careers page")


greenhouse = SimpleNamespace(
    NAME="greenhouse",
    is_configured=lambda: (bool(load_companies("greenhouse")),
                           "no Greenhouse companies in " + settings.companies_file),
    monthly_limit=lambda: 10**9,
    fetch_all=lambda budget: _fetch("greenhouse", _gh_url, lambda d: d.get("jobs") or [], budget),
    normalize=_gh_normalize,
    load_sample=lambda: ([], {}),
)


# ---------------- Lever ----------------
def _lever_url(company):
    host = "api.eu.lever.co" if company.get("region") == "eu" else "api.lever.co"
    return f"https://{host}/v0/postings/{company['board']}?mode=json"


def _lever_normalize(raw: dict):
    cat = raw.get("categories") or {}
    locations = cat.get("allLocations") or []
    commitment = (cat.get("commitment") or "").strip().lower()
    return build_job(
        source="lever", external_id=raw.get("id"), title=raw.get("text"), company=raw.get("_company_name"),
        url=raw.get("hostedUrl") or raw.get("applyUrl"), location_text=cat.get("location"), area_parts=locations,
        searched_city=raw.get("_searched_city"), description=raw.get("descriptionPlain") or raw.get("description"),
        posted_at=raw.get("createdAt"), category_label=cat.get("team") or cat.get("department"),
        job_type=LEVER_TYPES.get(commitment), publisher="Company careers page")


lever = SimpleNamespace(
    NAME="lever",
    is_configured=lambda: (bool(load_companies("lever")), "no Lever companies in " + settings.companies_file),
    monthly_limit=lambda: 10**9,
    fetch_all=lambda budget: _fetch("lever", _lever_url, lambda d: d if isinstance(d, list) else [], budget),
    normalize=_lever_normalize,
    load_sample=lambda: ([], {}),
)


# ---------------- SmartRecruiters ----------------
SR_URL = "https://api.smartrecruiters.com/v1/companies/{board}/postings"
SR_PAGE, SR_MAX_PAGES = 100, 10


def _sr_place(raw: dict) -> tuple[str, list[str]]:
    loc = raw.get("location") or {}
    parts = [str(loc[k]) for k in ("address", "city", "region") if loc.get(k)]
    return ", ".join(parts), parts


def _sr_fetch(budget: CallBudget):
    """The list has no ad text, so ask for the full ad too, but only for jobs in our three cities."""
    all_jobs, fetched = [], {}
    with new_client() as client:
        for company in load_companies("smartrecruiters"):
            board = company["board"]
            key, url = f"smartrecruiters:{board}", SR_URL.format(board=board)
            try:
                found: list[dict] = []
                complete = False
                for page in range(SR_MAX_PAGES):
                    data = request_json(client, "GET", url, budget, source="smartrecruiters",
                                        params={"country": "in", "limit": SR_PAGE, "offset": page * SR_PAGE})
                    items = data.get("content") or []
                    found += items
                    if len(items) < SR_PAGE or len(found) >= int(data.get("totalFound") or 0):
                        complete = True
                        break
                    time.sleep(0.3)
            except (AuthError, SourceError) as exc:  # one closed feed must not stop the other companies
                log.error("smartrecruiters: could not fetch %s: %s", company.get("name") or board, exc)
                continue
            here = [j for j in found if find_area(*_sr_place(j), None).city]
            for job in here:
                try:
                    detail = request_json(client, "GET", f"{url}/{job['id']}", budget, source="smartrecruiters")
                    job.update({k: detail[k] for k in ("jobAd", "postingUrl", "applyUrl") if detail.get(k)})
                except (AuthError, SourceError) as exc:
                    log.warning("smartrecruiters: no full ad for %s: %s", job.get("name"), exc)
                job["_source"], job["_searched_city"] = "smartrecruiters", key
                job["_company_name"], job["_board"] = company.get("name"), board
                time.sleep(0.2)
            all_jobs += here
            fetched[key] = complete
            log.info("smartrecruiters %s: %s jobs in India, %s in our cities", board, len(found), len(here))
    if all_jobs:
        save_raw("smartrecruiters", all_jobs)
    return all_jobs, fetched


def _sr_normalize(raw: dict):
    place, parts = _sr_place(raw)
    sections = (raw.get("jobAd") or {}).get("sections") or {}
    text = " ".join((sections.get(k) or {}).get("text") or "" for k in ("jobDescription", "qualifications"))
    kind = ((raw.get("typeOfEmployment") or {}).get("label") or "").strip().lower()
    return build_job(
        source="smartrecruiters", external_id=raw.get("id"), title=raw.get("name"),
        company=raw.get("_company_name") or (raw.get("company") or {}).get("name"),
        url=raw.get("postingUrl") or f"https://jobs.smartrecruiters.com/{raw.get('_board')}/{raw.get('id')}",
        location_text=place, area_parts=parts, searched_city=raw.get("_searched_city"), description=text,
        posted_at=raw.get("releasedDate"), category_label=(raw.get("department") or {}).get("label"),
        job_type=LEVER_TYPES.get(kind), publisher="Company careers page")


smartrecruiters = SimpleNamespace(
    NAME="smartrecruiters",
    is_configured=lambda: (bool(load_companies("smartrecruiters")),
                           "no SmartRecruiters companies in " + settings.companies_file),
    monthly_limit=lambda: 10**9,
    fetch_all=_sr_fetch,
    normalize=_sr_normalize,
    load_sample=lambda: ([], {}),
)
