"""Call budget: never use more API calls per month than the limit you set in .env.

Every real API call goes through CallBudget.spend(). When the monthly limit is reached, the fetcher stops
for that source and the rest of the system keeps working with the jobs already saved.
"""
from __future__ import annotations

from calendar import monthrange
from datetime import datetime, timezone

from sqlalchemy import select

from jobs.database import ApiUsage, SessionLocal, init_db


class QuotaReached(RuntimeError):
    pass


def this_month() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m")


class CallBudget:
    def __init__(self, source: str, monthly_limit: int):
        self.source = source
        self.monthly_limit = monthly_limit
        init_db()

    def used(self) -> int:
        with SessionLocal() as s:
            row = s.scalar(select(ApiUsage).where(ApiUsage.source == self.source, ApiUsage.month == this_month()))
            return row.calls if row else 0

    def remaining(self) -> int:
        return max(0, self.monthly_limit - self.used())

    def share_until_today(self) -> float:
        """The part of the monthly limit that may be used by today, so that the calls last the whole month."""
        now = datetime.now(timezone.utc)
        return self.monthly_limit * now.day / monthrange(now.year, now.month)[1]

    def spend(self, n: int = 1) -> None:
        """Count n calls. Raise QuotaReached if this would go over the monthly limit."""
        with SessionLocal() as s:
            row = s.scalar(select(ApiUsage).where(ApiUsage.source == self.source, ApiUsage.month == this_month()))
            if row is None:
                row = ApiUsage(source=self.source, month=this_month(), calls=0)
                s.add(row)
            if row.calls + n > self.monthly_limit:
                raise QuotaReached(f"{self.source}: monthly limit of {self.monthly_limit} calls reached "
                                   f"({row.calls} used). Change {self.source.upper()}_MONTHLY_CALL_LIMIT in .env "
                                   "only if your plan allows more.")
            row.calls += n
            s.commit()


class UnlimitedBudget(CallBudget):
    """For free feeds with no call limit (Greenhouse, Lever) and for tests."""

    def __init__(self, source: str = "unlimited"):  # noqa: D401 - no DB needed
        self.source, self.monthly_limit = source, 10**9

    def used(self) -> int:
        return 0

    def spend(self, n: int = 1) -> None:
        return None
