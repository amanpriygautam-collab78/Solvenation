"""Shared cleaning helpers, the common job format, and duplicate removal across all sources."""
from __future__ import annotations

import hashlib
import html
import logging
import re
from datetime import datetime, timezone

from jobs.pipeline.areas import find_area
from jobs.pipeline.automation import looks_like_scam

log = logging.getLogger(__name__)

TAG_RE = re.compile(r"<[^>]+>")
SPACE_RE = re.compile(r"\s+")
MIN_DT = datetime.min.replace(tzinfo=timezone.utc)

# When the same job comes from two sources, keep the one with the lowest number.
# Direct company feeds first (best link), then sources with full data.
SOURCE_PRIORITY = {"greenhouse": 0, "lever": 0, "smartrecruiters": 0, "adzuna": 1, "jsearch": 2, "jooble": 3}


def clean_text(value) -> str:
    if not value:
        return ""
    text = TAG_RE.sub(" ", html.unescape(html.unescape(str(value))))
    return SPACE_RE.sub(" ", text).strip()


def parse_date(value) -> datetime | None:
    """Accept ISO text (any number of decimals, with or without Z) or epoch milliseconds."""
    if value in (None, ""):
        return None
    if isinstance(value, (int, float)):
        seconds = value / 1000 if value > 10**11 else value
        return datetime.fromtimestamp(seconds, tz=timezone.utc)
    text = str(value).strip().replace("Z", "+00:00")
    text = re.sub(r"(\.\d{6})\d+", r"\1", text)  # 7 decimals -> 6
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def number(value) -> float | None:
    try:
        return float(value) if value not in (None, "") else None
    except (TypeError, ValueError):
        return None


_NUM_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(k|lakh|lakhs|lac|lpa|l)?\b", re.I)


def parse_salary_text(text: str) -> tuple[float | None, float | None]:
    """'₹25,000 - ₹35,000 per month' -> (300000, 420000) yearly. Returns (None, None) if unsure."""
    if not text:
        return None, None
    t = text.lower().replace(",", "")
    values = []
    for amount, unit in _NUM_RE.findall(t):
        v = float(amount)
        if unit in ("k",):
            v *= 1_000
        elif unit in ("lakh", "lakhs", "lac", "lpa", "l"):
            v *= 100_000
        values.append(v)
    values = [v for v in values if v >= 1_000]
    if not values:
        return None, None
    if any(w in t for w in ("month", "/mo", "pm", "p.m")):
        values = [v * 12 for v in values]
    elif any(w in t for w in ("hour", "/hr")):
        return None, None  # too unsure to convert
    return min(values), max(values)


NO_COMPANY = "Company not disclosed"


def make_dedupe_key(title: str, company: str, place: str) -> str:
    """Same title + company + place = same job, from any source."""
    norm = "|".join(re.sub(r"[^a-z0-9]+", " ", s.lower()).strip() for s in (title, company, place))
    return hashlib.sha1(norm.encode()).hexdigest()


_TITLE_NOISE = re.compile(r"\b(urgent(?:ly)?|immediate(?:ly)?|hiring|required|requirement|openings?|vacancy|vacancies|"
                          r"jobs?|wanted|needed|male|female|freshers?|walk ?in|interview|joining|joiners?|for|an?|the)\b")
_COMPANY_NOISE = re.compile(r"\b(pvt|private|ltd|limited|llp|inc|india|co|company)\b")


def make_group_key(title: str, company: str) -> str | None:
    """Same work at the same company, in any area and from any site. The website shows it as one card.

    "Urgent Hiring: Data Entry Operator (Thane)" at "Acme Pvt Ltd" = "Data Entry Operator" at "ACME".
    None when the company is not known: two unknown companies are not the same company.
    """
    def plain(text: str, noise: re.Pattern) -> str:
        words = re.sub(r"[^a-z0-9]+", " ", re.sub(r"\([^)]*\)", " ", text.lower()))
        return " ".join(noise.sub(" ", words).split()) or " ".join(words.split())

    if not company or company == NO_COMPANY:
        return None
    return f"{plain(title, _TITLE_NOISE)}|{plain(company, _COMPANY_NOISE)}"


def build_job(*, source: str, external_id, title, company, url, location_text="", area_parts=None,
              searched_city=None, description="", posted_at=None, category=None, category_label=None,
              job_type=None, contract_type=None, salary_min=None, salary_max=None, salary_is_estimate=False,
              salary_text=None, latitude=None, longitude=None, publisher=None) -> tuple[dict | None, str | None]:
    """The one common job format. Returns (job, None) or (None, reason to skip)."""
    title = clean_text(title)
    url = (url or "").strip()
    external_id = str(external_id or "").strip()
    if not title:
        return None, "missing title"
    if not url:
        return None, "missing link"
    if not external_id:
        return None, "missing id"

    if looks_like_scam(title, clean_text(description)):
        return None, "possible scam ad"

    location_text = clean_text(location_text)
    match = find_area(location_text, area_parts, searched_city)
    if match.city is None:
        return None, f"outside region ({location_text or 'no location'})"

    company = clean_text(company) or NO_COMPANY
    job = {
        "source": source,
        "external_id": external_id[:100],
        "title": title[:300],
        "company": company[:200],
        "description": clean_text(description)[:2000],
        "city": match.city,
        "locality": match.locality,
        "area": match.area,
        "pincode": match.pincode,
        "area_method": match.method,
        "location_text": location_text[:300],
        "latitude": number(latitude),
        "longitude": number(longitude),
        "category": category,
        "category_label": clean_text(category_label) or None,
        "job_type": job_type,
        "contract_type": contract_type,
        "salary_min": number(salary_min),
        "salary_max": number(salary_max),
        "salary_is_estimate": bool(salary_is_estimate),
        "salary_text": (clean_text(salary_text)[:120] or None) if salary_text else None,
        "publisher": clean_text(publisher)[:100] or None if publisher else None,
        "url": url[:1000],
        "posted_at": posted_at if isinstance(posted_at, datetime) or posted_at is None else parse_date(posted_at),
        "searched_city": searched_city,
    }
    job["dedupe_key"] = make_dedupe_key(job["title"], company, match.locality or match.city)
    return job, None


def normalize_batch(raw_jobs: list[dict]) -> tuple[list[dict], dict[str, int]]:
    """Normalise raw jobs from any source, drop bad ones, and remove duplicates.

    Each raw job carries "_source". Duplicates: the job from the higher-priority source wins;
    with the same priority, the newer one wins.
    """
    from jobs.fetchers import get_source  # local import: avoid a circular import

    good: dict[str, dict] = {}
    skipped: dict[str, int] = {}

    def skip(reason: str) -> None:
        key = reason.split(" (")[0]
        skipped[key] = skipped.get(key, 0) + 1

    for raw in raw_jobs:
        source = get_source(raw.get("_source", "adzuna"))
        job, reason = source.normalize(raw)
        if job is None:
            skip(reason)
            continue
        old = good.get(job["dedupe_key"])
        if old is None:
            good[job["dedupe_key"]] = job
            continue
        skip("duplicate")
        new_rank = (SOURCE_PRIORITY.get(job["source"], 9), -(job["posted_at"] or MIN_DT).timestamp())
        old_rank = (SOURCE_PRIORITY.get(old["source"], 9), -(old["posted_at"] or MIN_DT).timestamp())
        if new_rank < old_rank:
            good[job["dedupe_key"]] = job
    return list(good.values()), skipped
