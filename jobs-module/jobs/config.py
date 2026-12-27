"""All settings come from the .env file (or environment variables)."""
import os
from dataclasses import dataclass, field

from dotenv import load_dotenv

load_dotenv()


def _str(name: str, default: str = "") -> str:
    return os.getenv(name, "").strip() or default


def _int(name: str, default: int) -> int:
    value = os.getenv(name, "").strip()
    return int(value) if value else default


def _float(name: str, default: float) -> float:
    value = os.getenv(name, "").strip()
    return float(value) if value else default


def _list(name: str, default: str) -> list[str]:
    value = os.getenv(name, "").strip() or default
    return [item.strip() for item in value.split(",") if item.strip()]


ALL_SOURCES = "greenhouse,lever,smartrecruiters,jsearch,jooble,adzuna"
# Chosen with public job ads for Mumbai, Thane and Navi Mumbai: words that mostly find routine office work.
DEFAULT_PHRASES = ("data entry,back office,customer support,accounts executive,telecaller,MIS executive,receptionist,"
                   "BPO,sales coordinator,document verification,Tally,executive assistant,accounts payable,"
                   "ecommerce executive")


def _phrases() -> list[str]:
    phrases = _list("SEARCH_PHRASES", DEFAULT_PHRASES)
    return [] if [x.lower() for x in phrases] == ["all"] else phrases


@dataclass(frozen=True)
class Settings:
    database_url: str = field(default_factory=lambda: _str("DATABASE_URL", "sqlite:///./jobs.db"))
    cities: list[str] = field(default_factory=lambda: _list("CITIES", "Mumbai,Thane,Navi Mumbai"))
    request_delay_seconds: float = field(default_factory=lambda: _float("REQUEST_DELAY_SECONDS", 1.5))
    max_days_old: int = field(default_factory=lambda: _int("MAX_DAYS_OLD", 30))

    # What to search for: routine work that software could do. SEARCH_PHRASES=all searches every job instead.
    # Each run uses the next PHRASES_PER_RUN phrases, so a few API calls still cover the whole list over time.
    search_phrases: list[str] = field(default_factory=lambda: _phrases())
    phrases_per_run: int = field(default_factory=lambda: _int("PHRASES_PER_RUN", 2))

    # Which sources to use. A source also needs its key (ATS feeds need companies.json).
    sources: list[str] = field(default_factory=lambda: _list("SOURCES", ALL_SOURCES))

    # Sources that may be used for "work software could do" and its counts.
    # Adzuna asks for a licence for this (analysis): fine for a short test, not for a public website.
    automation_sources: list[str] = field(
        default_factory=lambda: _list("AUTOMATION_SOURCES", ALL_SOURCES))

    # --- Adzuna ---
    adzuna_app_id: str = field(default_factory=lambda: _str("ADZUNA_APP_ID"))
    adzuna_app_key: str = field(default_factory=lambda: _str("ADZUNA_APP_KEY"))
    max_pages_per_city: int = field(default_factory=lambda: _int("MAX_PAGES_PER_CITY", 1))
    results_per_page: int = field(default_factory=lambda: _int("RESULTS_PER_PAGE", 50))
    adzuna_monthly_call_limit: int = field(default_factory=lambda: _int("ADZUNA_MONTHLY_CALL_LIMIT", 20))

    # --- Jooble ---
    jooble_api_key: str = field(default_factory=lambda: _str("JOOBLE_API_KEY"))
    jooble_host: str = field(default_factory=lambda: _str("JOOBLE_HOST", "jooble.org"))
    jooble_keywords: str = field(default_factory=lambda: _str("JOOBLE_KEYWORDS", ""))
    jooble_pages_per_city: int = field(default_factory=lambda: _int("JOOBLE_PAGES_PER_CITY", 1))
    jooble_monthly_call_limit: int = field(default_factory=lambda: _int("JOOBLE_MONTHLY_CALL_LIMIT", 100))

    # --- JSearch (RapidAPI) ---
    rapidapi_key: str = field(default_factory=lambda: _str("RAPIDAPI_KEY"))
    jsearch_pages_per_city: int = field(default_factory=lambda: _int("JSEARCH_PAGES_PER_CITY", 1))
    jsearch_date_posted: str = field(default_factory=lambda: _str("JSEARCH_DATE_POSTED", "month"))
    jsearch_monthly_call_limit: int = field(default_factory=lambda: _int("JSEARCH_MONTHLY_CALL_LIMIT", 180))

    # --- Company career feeds (Greenhouse / Lever): free, no key, list of companies ---
    companies_file: str = field(default_factory=lambda: _str("COMPANIES_FILE", "companies.json"))

    # --- Freshness rules ---
    fetch_every_hours: int = field(default_factory=lambda: _int("FETCH_EVERY_HOURS", 12))
    expire_after_days: int = field(default_factory=lambda: _int("EXPIRE_AFTER_DAYS", 30))
    missed_refreshes_to_expire: int = field(default_factory=lambda: _int("MISSED_REFRESHES_TO_EXPIRE", 3))
    reports_to_hide: int = field(default_factory=lambda: _int("REPORTS_TO_HIDE", 3))
    delete_expired_after_days: int = field(default_factory=lambda: _int("DELETE_EXPIRED_AFTER_DAYS", 30))
    check_links: bool = field(default_factory=lambda: os.getenv("CHECK_LINKS", "false").lower() == "true")

    # The website's data/live folder. The module writes jobs.json there after every refresh.
    site_data_dir: str = field(default_factory=lambda: _str("SITE_DATA_DIR"))

    allowed_origins: list[str] = field(
        default_factory=lambda: _list("ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173"))

    @property
    def has_adzuna_keys(self) -> bool:
        return bool(self.adzuna_app_id and self.adzuna_app_key)


settings = Settings()
