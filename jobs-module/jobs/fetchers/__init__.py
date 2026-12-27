"""All job sources. Each source module has the same functions:

  NAME                      short name, e.g. "jooble"
  is_configured() -> (bool, reason)   has its key / company list?
  monthly_limit() -> int    call budget per month
  fetch_all(budget) -> (raw_jobs, fetched)   fetched = {city_or_company: complete?}
  normalize(raw) -> (job, None) or (None, reason)
  load_sample() -> (raw_jobs, fetched)       offline sample data (optional)
"""
from jobs.fetchers import adzuna, ats, jooble, jsearch

SOURCES = {
    "adzuna": adzuna,
    "jooble": jooble,
    "jsearch": jsearch,
    "greenhouse": ats.greenhouse,
    "lever": ats.lever,
    "smartrecruiters": ats.smartrecruiters,
}


def get_source(name: str):
    return SOURCES[name]
