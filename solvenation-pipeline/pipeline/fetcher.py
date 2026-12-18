"""Polite HTTP fetcher with robots.txt checks, jitter, ETag/If-Modified-Since, and per-domain rate limiting.

Rules enforced:
- Respects robots.txt per domain (cached in memory).
- Enforces per-domain minimum delay + polite jitter, one request at a time per domain.
- Supports conditional GET (ETag / If-Modified-Since) so RSS feeds only download new items.
- Identifies itself with an honest User-Agent.
- Never logs in, never bypasses CAPTCHAs or paywalls.
"""

from __future__ import annotations

import random
import time
from dataclasses import dataclass
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import requests


@dataclass
class FetchResult:
    ok: bool
    status_code: int
    url: str
    text: str = ""
    error: str | None = None
    not_modified: bool = False
    etag: str | None = None
    last_modified: str | None = None
    final_url: str | None = None


def compute_backoff_seconds(
    consecutive_errors: int,
    base_seconds: int = 300,
    max_seconds: int = 21600,
) -> int:
    """Exponential backoff (e.g. 5m, 10m, 20m, 40m ... capped at 6h)."""
    if consecutive_errors <= 0:
        return 0
    return min(max_seconds, base_seconds * (2 ** (consecutive_errors - 1)))


class PoliteFetcher:
    def __init__(
        self,
        user_agent: str,
        timeout_seconds: int = 15,
        default_delay_seconds: float = 1.5,
        jitter_max_seconds: float = 0.6,
        http_cache_conn: object | None = None,
    ) -> None:
        self.user_agent = user_agent
        self.timeout_seconds = timeout_seconds
        self.default_delay_seconds = default_delay_seconds
        self.jitter_max_seconds = jitter_max_seconds
        self.http_cache_conn = http_cache_conn
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": user_agent,
                "Accept": "application/rss+xml, application/xml, application/json, text/xml;q=0.9, */*;q=0.8",
            }
        )
        self._last_request_by_domain: dict[str, float] = {}
        self._robots_cache: dict[str, RobotFileParser | None] = {}

    def _is_allowed_by_robots(self, url: str) -> bool:
        parsed = urlparse(url)
        domain_key = f"{parsed.scheme}://{parsed.netloc}"
        if domain_key not in self._robots_cache:
            robots_url = f"{domain_key}/robots.txt"
            rp = RobotFileParser()
            try:
                resp = self.session.get(robots_url, timeout=8)
                if resp.status_code == 200:
                    rp.parse(resp.text.splitlines())
                    self._robots_cache[domain_key] = rp
                else:
                    # No robots.txt (404/403) -> allow standard public RSS/API reads
                    self._robots_cache[domain_key] = None
            except Exception:
                self._robots_cache[domain_key] = None

        cached = self._robots_cache[domain_key]
        if cached is None:
            return True
        return cached.can_fetch(self.user_agent, url)

    def _respect_delay(self, domain: str, min_delay: float) -> None:
        last = self._last_request_by_domain.get(domain)
        if last is not None:
            jitter = random.uniform(0.1, self.jitter_max_seconds) if self.jitter_max_seconds > 0 else 0.0
            elapsed = time.monotonic() - last
            wait_for = (min_delay + jitter) - elapsed
            if wait_for > 0:
                time.sleep(wait_for)
        self._last_request_by_domain[domain] = time.monotonic()

    def _load_cache_headers(self, url: str) -> tuple[str | None, str | None]:
        if self.http_cache_conn is None:
            return None, None
        try:
            row = self.http_cache_conn.execute(  # type: ignore[attr-defined]
                "SELECT etag, last_modified FROM http_cache WHERE url = ?", (url,)
            ).fetchone()
            if row:
                return row["etag"], row["last_modified"]
        except Exception:
            pass
        return None, None

    def _save_cache_headers(
        self, url: str, etag: str | None, last_modified: str | None
    ) -> None:
        if self.http_cache_conn is None or (not etag and not last_modified):
            return
        try:
            from pipeline.sources.base import utc_now_iso

            self.http_cache_conn.execute(  # type: ignore[attr-defined]
                """
                INSERT INTO http_cache (url, etag, last_modified, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(url) DO UPDATE SET
                    etag = COALESCE(excluded.etag, http_cache.etag),
                    last_modified = COALESCE(excluded.last_modified, http_cache.last_modified),
                    updated_at = excluded.updated_at
                """,
                (url, etag, last_modified, utc_now_iso()),
            )
            self.http_cache_conn.commit()  # type: ignore[attr-defined]
        except Exception:
            pass

    def get(
        self,
        url: str,
        *,
        min_delay_seconds: float | None = None,
        check_robots: bool = True,
        use_conditional_get: bool = True,
    ) -> FetchResult:
        parsed = urlparse(url)
        domain = parsed.netloc.lower()
        delay = (
            min_delay_seconds
            if min_delay_seconds is not None
            else self.default_delay_seconds
        )

        if check_robots and not self._is_allowed_by_robots(url):
            return FetchResult(
                ok=False,
                status_code=0,
                url=url,
                error=f"Disallowed by robots.txt on {domain}",
            )

        self._respect_delay(domain, delay)

        req_headers: dict[str, str] = {}
        if use_conditional_get:
            cached_etag, cached_lm = self._load_cache_headers(url)
            if cached_etag:
                req_headers["If-None-Match"] = cached_etag
            if cached_lm:
                req_headers["If-Modified-Since"] = cached_lm

        try:
            resp = self.session.get(
                url,
                headers=req_headers or None,
                timeout=self.timeout_seconds,
                allow_redirects=True,
            )
            resp_etag = resp.headers.get("ETag")
            resp_lm = resp.headers.get("Last-Modified")

            if resp.status_code == 304:
                return FetchResult(
                    ok=True,
                    status_code=304,
                    url=resp.url,
                    final_url=resp.url,
                    text="",
                    not_modified=True,
                    etag=resp_etag,
                    last_modified=resp_lm,
                )

            if resp.status_code != 200:
                return FetchResult(
                    ok=False,
                    status_code=resp.status_code,
                    url=url,
                    final_url=resp.url,
                    error=f"HTTP {resp.status_code}",
                )

            if use_conditional_get:
                self._save_cache_headers(url, resp_etag, resp_lm)

            return FetchResult(
                ok=True,
                status_code=resp.status_code,
                url=resp.url,
                final_url=resp.url,
                text=resp.text,
                etag=resp_etag,
                last_modified=resp_lm,
            )
        except Exception as exc:
            return FetchResult(
                ok=False,
                status_code=0,
                url=url,
                error=str(exc),
            )
