"""Shared HTTP helper for all fetchers: retries, clear errors, call budget, raw file backup."""
from __future__ import annotations

import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

from jobs.config import settings
from jobs.database import SearchState, SessionLocal, init_db
from jobs.quota import CallBudget, QuotaReached

log = logging.getLogger(__name__)
USER_AGENT = "solvenation-jobs-module/1.1"
SAMPLE_DIR = Path(__file__).resolve().parents[2] / "sample_data"


class SourceError(RuntimeError):
    """A problem with one source. Other sources keep working."""


class AuthError(SourceError):
    """Wrong or missing key: stop this source completely."""


def new_client() -> httpx.Client:
    return httpx.Client(headers={"User-Agent": USER_AGENT})


def request_json(client: httpx.Client, method: str, url: str, budget: CallBudget, *, source: str,
                 tries: int = 3, **kwargs):
    """Send one request, counting it against the budget. Retry network errors, 429 and 5xx."""
    wait = 2.0
    for attempt in range(1, tries + 1):
        budget.spend(1)  # raises QuotaReached before going over the limit
        try:
            response = client.request(method, url, timeout=30, **kwargs)
        except httpx.HTTPError as exc:
            log.warning("%s: network error (attempt %s/%s): %s", source, attempt, tries, exc)
        else:
            if response.status_code == 200:
                try:
                    return response.json()
                except ValueError as exc:
                    raise SourceError(f"{source}: the answer was not JSON") from exc
            if response.status_code in (401, 403):
                raise AuthError(f"{source} refused the key (HTTP {response.status_code}). "
                                "Check the key in your .env file and that your plan/subscription is active.")
            if response.status_code == 404:
                raise SourceError(f"{source}: not found (HTTP 404) for {url}")
            if response.status_code not in (429, 500, 502, 503, 504):
                raise SourceError(f"{source} error HTTP {response.status_code}: {response.text[:200]}")
            log.warning("%s: HTTP %s (attempt %s/%s), waiting %.0fs", source, response.status_code,
                        attempt, tries, wait)
        time.sleep(wait)
        wait *= 2
    raise SourceError(f"{source} did not answer after {tries} tries.")


def save_raw(source: str, jobs: list[dict]) -> None:
    folder = Path("data/raw")
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{source}_{datetime.now(timezone.utc):%Y%m%d_%H%M%S}.json"
    path.write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding="utf-8")
    log.info("%s: saved %s raw jobs to %s", source, len(jobs), path)


def load_sample_file(name: str) -> list[dict]:
    path = SAMPLE_DIR / name
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []


# ---------------- Searches: phrase x city ----------------
def search_key(city: str, phrase: str = "") -> str:
    """Name of one search, e.g. "Thane|data entry". The freshness check compares jobs of the same search."""
    return f"{city}|{phrase}"[:50] if phrase else city


def fetch_pages(source: str, city: str, phrase: str, max_pages: int, get_page) -> tuple[list[dict], bool]:
    """Get the pages of one search. get_page(page, have) returns (results, is_last_page).

    Returns (raw jobs, complete). When the call limit is reached after page 1, the jobs of page 1 are kept.
    """
    jobs: list[dict] = []
    for page in range(1, max_pages + 1):
        try:
            results, last = get_page(page, len(jobs))
        except QuotaReached:
            if jobs:
                return jobs, False
            raise
        for job in results:
            job["_source"], job["_searched_city"], job["_search_key"] = source, city, search_key(city, phrase)
        jobs.extend(results)
        log.info("%s %s: page %s -> %s jobs", source, search_key(city, phrase), page, len(results))
        if last:
            return jobs, True
        time.sleep(settings.request_delay_seconds)
    return jobs, False


def next_phrases(source: str) -> list[str]:
    """The phrases for this run. Every run continues where the last one stopped."""
    phrases = settings.search_phrases
    if not phrases:
        return [""]
    init_db()
    with SessionLocal() as s:
        state = s.get(SearchState, source)
        start = state.next_phrase if state else 0
    return [phrases[(start + i) % len(phrases)] for i in range(min(settings.phrases_per_run, len(phrases)))]


def _phrase_done(source: str) -> None:
    with SessionLocal() as s:
        state = s.get(SearchState, source)
        if state is None:
            state = SearchState(source=source, next_phrase=0)
            s.add(state)
        state.next_phrase = (state.next_phrase + 1) % max(1, len(settings.search_phrases))
        s.commit()


def search_all(source: str, budget: CallBudget, fetch_city) -> tuple[list[dict], dict[str, bool]]:
    """Run the next phrases in every city. Returns (raw jobs, {search key: complete})."""
    all_jobs: list[dict] = []
    fetched: dict[str, bool] = {}
    with new_client() as client:
        for phrase in next_phrases(source):
            for city in settings.cities:
                try:
                    jobs, complete = fetch_city(city, client, budget=budget, phrase=phrase)
                except AuthError:
                    raise
                except QuotaReached as exc:
                    log.warning("%s (keeping the jobs fetched so far)", exc)
                    save_raw(source, all_jobs)
                    return all_jobs, fetched  # the same phrase is tried again next time
                except SourceError as exc:
                    log.error("%s: could not fetch %s: %s", source, search_key(city, phrase), exc)
                    continue
                all_jobs.extend(jobs)
                fetched[search_key(city, phrase)] = complete
                time.sleep(settings.request_delay_seconds)
            if phrase:
                _phrase_done(source)
    save_raw(source, all_jobs)
    return all_jobs, fetched


def shift_dates(jobs: list[dict], *fields: str) -> list[dict]:
    """Move the dates of the sample jobs so that the newest is from today. Sample data then never gets too old."""
    def parse(value):
        return datetime.fromisoformat(str(value)[:19]).replace(tzinfo=timezone.utc)

    dates = [parse(j[f]) for j in jobs for f in fields if j.get(f)]
    if not dates:
        return jobs
    move = datetime.now(timezone.utc) - max(dates)
    for job in jobs:
        for f in fields:
            if job.get(f):
                job[f] = (parse(job[f]) + move).strftime("%Y-%m-%dT%H:%M:%SZ")
    return jobs
