"""Polite link resolver and HTTP 200 verifier.

- Resolves news-aggregator redirect URLs (e.g. news.google.com/rss/articles/...)
  to the final publisher URL when possible via standard HTTP redirects or safe
  canonical/refresh meta tags (never bypassing CAPTCHAs or paywalls).
- Strips noisy tracking query parameters (utm_*, oc, fbclid, gclid) for clean
  finalUrl de-duplication.
- Records finalUrl, linkOk (HTTP 200), and checkedAt (ISO UTC).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from pipeline.fetcher import PoliteFetcher
from pipeline.sources.base import utc_now_iso

TRACKING_PARAMS = {
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "fbclid",
    "gclid",
    "oc",
}


@dataclass
class LinkCheckResult:
    original_url: str
    final_url: str
    link_ok: bool
    status_code: int
    checked_at: str
    error: str | None = None


def clean_canonical_url(url: str) -> str:
    """Strip common tracking params and fragment for reliable finalUrl de-duplication."""
    raw = (url or "").strip()
    if not raw:
        return ""
    try:
        parsed = urlparse(raw)
        clean_qs = [
            (k, v)
            for k, v in parse_qsl(parsed.query, keep_blank_values=True)
            if k.lower() not in TRACKING_PARAMS
        ]
        return urlunparse(
            (
                parsed.scheme.lower(),
                parsed.netloc.lower(),
                parsed.path,
                parsed.params,
                urlencode(clean_qs),
                "",
            )
        )
    except Exception:
        return raw


def _extract_meta_or_canonical_url(html_text: str, current_url: str) -> str | None:
    """Safely check for <meta http-equiv='refresh'> or <link rel='canonical'> on redirect pages."""
    if not html_text:
        return None
    sample = html_text[:20000]
    m_refresh = re.search(
        r'<meta[^>]+http-equiv=["\']refresh["\'][^>]+content=["\'][^"\']*url=([^"\';>\s]+)',
        sample,
        re.IGNORECASE,
    )
    if m_refresh:
        cand = m_refresh.group(1).strip()
        if cand.startswith("http"):
            return cand

    # On Google News wrapper pages, only follow an explicit publisher link if present in href
    if "news.google.com" in current_url.lower():
        m_link = re.search(
            r'<a[^>]+href=["\'](https?://(?!news\.google\.com|accounts\.google\.com|policies\.google\.com|support\.google\.com)[^"\']+)["\']',
            sample,
            re.IGNORECASE,
        )
        if m_link:
            return m_link.group(1).strip()

    return None


def resolve_and_check_link(
    fetcher: PoliteFetcher,
    url: str,
    *,
    min_delay_seconds: float = 0.8,
) -> LinkCheckResult:
    """Follow standard redirects, verify HTTP 200, and return finalUrl + linkOk + checkedAt."""
    checked_at = utc_now_iso()
    cleaned_input = (url or "").strip()
    if not cleaned_input:
        return LinkCheckResult(
            original_url="",
            final_url="",
            link_ok=False,
            status_code=0,
            checked_at=checked_at,
            error="Empty URL",
        )

    res = fetcher.get(
        cleaned_input,
        min_delay_seconds=min_delay_seconds,
        check_robots=False,
        use_conditional_get=False,
    )

    resolved_url = res.final_url or res.url or cleaned_input

    # If still on an aggregator wrapper and we got HTML, check for a direct meta/link target
    if res.ok and "news.google.com" in resolved_url.lower() and res.text:
        meta_target = _extract_meta_or_canonical_url(res.text, resolved_url)
        if meta_target and meta_target != resolved_url:
            res2 = fetcher.get(
                meta_target,
                min_delay_seconds=min_delay_seconds,
                check_robots=False,
                use_conditional_get=False,
            )
            if res2.final_url:
                resolved_url = res2.final_url
            res = res2

    final_clean = clean_canonical_url(resolved_url) or cleaned_input
    link_ok = bool(res.ok and res.status_code == 200)

    return LinkCheckResult(
        original_url=cleaned_input,
        final_url=final_clean,
        link_ok=link_ok,
        status_code=res.status_code,
        checked_at=checked_at,
        error=res.error,
    )
