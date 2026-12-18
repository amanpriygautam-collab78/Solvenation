"""Shared dataclasses and text helpers for all source modules."""

from __future__ import annotations

import html
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any


@dataclass
class RawItem:
    source_id: str
    source_type: str  # news | tender | complaint | record | challenge
    url: str
    headline: str
    outlet: str
    published_date: str  # YYYY-MM-DD
    short_summary: str  # Short plain-text snippet only, never full article text
    city_hint: str | None
    state_hint: str | None
    language: str
    http_status: int
    fetched_at: str
    final_url: str | None = None
    link_ok: bool = True
    checked_at: str | None = None


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def to_iso_utc(raw_date: str | None) -> str:
    """Convert YYYY-MM-DD or ISO timestamp into strict ISO UTC (YYYY-MM-DDTHH:MM:SSZ)."""
    if not raw_date:
        return utc_now_iso()
    s = str(raw_date).strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$", s):
        return s
    if re.match(r"^\d{4}-\d{2}-\d{2}$", s):
        return f"{s}T00:00:00Z"
    if re.match(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}", s):
        return f"{s[:10]}T{s[11:19]}Z"
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except Exception:
        norm = normalize_date(s)
        return f"{norm}T00:00:00Z"


def strip_personal_data(text: str) -> str:
    """Redact emails, phone numbers, and social handles so no personal data is stored."""
    cleaned = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "[redacted]", text)
    cleaned = re.sub(r"(?:\+91[\s-]?)?\b[6-9]\d{9}\b", "[redacted]", cleaned)
    cleaned = re.sub(r"@[A-Za-z0-9_]{2,}", "[redacted]", cleaned)
    return cleaned


def clean_snippet(raw_text: str | None, max_chars: int = 260) -> str:
    """Strip HTML tags/entities, redact personal info, and trim to a short summary."""
    if not raw_text:
        return ""
    text = html.unescape(raw_text)
    text = re.sub(r"<[^>]+>", " ", text)
    text = strip_personal_data(text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_chars:
        text = text[: max_chars - 1].rstrip() + "…"
    return text


def normalize_date(raw_date: str | None) -> str:
    """Convert RSS/RFC-2822 or ISO date strings into YYYY-MM-DD."""
    if not raw_date:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")
    raw_date = raw_date.strip()
    # Already YYYY-MM-DD or ISO
    if re.match(r"^\d{4}-\d{2}-\d{2}", raw_date):
        return raw_date[:10]
    # GDELT format: YYYYMMDDTHHMMSSZ
    if re.match(r"^\d{8}T\d{6}Z$", raw_date):
        return f"{raw_date[0:4]}-{raw_date[4:6]}-{raw_date[6:8]}"
    try:
        dt = parsedate_to_datetime(raw_date)
        return dt.strftime("%Y-%m-%d")
    except Exception:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def detect_city_state(
    text: str, cities_config: list[dict[str, Any]]
) -> tuple[str | None, str | None]:
    """Match a configured Indian city/state in headline or summary."""
    haystack = text.lower()
    for entry in cities_config:
        city = str(entry.get("name", ""))
        state = str(entry.get("state", ""))
        if city and re.search(rf"\b{re.escape(city.lower())}\b", haystack):
            return city, state
    return None, None
