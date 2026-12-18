"""Shared freshness helpers driven by config.yaml -> freshness."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


def age_in_days(date_str: str, now: datetime | None = None) -> int:
    """Return whole days since YYYY-MM-DD (returns 9999 if unparseable)."""
    ref = now or datetime.now(timezone.utc)
    try:
        dt = datetime.strptime(date_str[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        return max(0, (ref - dt).days)
    except Exception:
        return 9999


def is_within_days(date_str: str, max_days: int, now: datetime | None = None) -> bool:
    return age_in_days(date_str, now) <= max_days


def is_source_too_old(date_str: str, freshness_cfg: dict[str, Any]) -> bool:
    max_days = int(freshness_cfg.get("news", {}).get("never_show_source_over_days", 365))
    return age_in_days(date_str) > max_days


def is_record_stale_flag(date_str: str, freshness_cfg: dict[str, Any]) -> bool:
    max_months = int(freshness_cfg.get("records", {}).get("flag_over_months", 24))
    return age_in_days(date_str) > max_months * 30


def is_card_stale(newest_source_date: str, freshness_cfg: dict[str, Any]) -> bool:
    stale_days = int(freshness_cfg.get("news", {}).get("stale_after_days", 60))
    return age_in_days(newest_source_date) > stale_days
