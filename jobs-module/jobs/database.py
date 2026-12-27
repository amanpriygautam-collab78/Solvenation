"""Database tables (SQLAlchemy). Works with SQLite (default) and PostgreSQL."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text,
                        UniqueConstraint, create_engine)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker
from sqlalchemy.types import TypeDecorator

from jobs.config import settings


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class UTCDateTime(TypeDecorator):
    """Always store and return timezone-aware UTC datetimes (SQLite forgets the timezone)."""
    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value

    def process_result_value(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value


class Base(DeclarativeBase):
    pass


# Job status values
ACTIVE = "active"                    # shown
POSSIBLY_CLOSED = "possibly_closed"  # shown at the bottom, with a warning
EXPIRED = "expired"                  # hidden
VISIBLE_STATUSES = (ACTIVE, POSSIBLY_CLOSED)


class Job(Base):
    __tablename__ = "jobs"
    __table_args__ = (
        UniqueConstraint("source", "external_id", name="uq_job_source_external"),
        Index("ix_jobs_visible", "status", "city", "locality"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(String(30))
    external_id: Mapped[str] = mapped_column(String(100))
    dedupe_key: Mapped[str] = mapped_column(String(40), index=True)

    title: Mapped[str] = mapped_column(String(300))
    company: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")

    city: Mapped[str] = mapped_column(String(50), index=True)
    locality: Mapped[str | None] = mapped_column(String(80), index=True)
    area: Mapped[str | None] = mapped_column(String(100))
    pincode: Mapped[str | None] = mapped_column(String(6))
    area_method: Mapped[str | None] = mapped_column(String(20))
    location_text: Mapped[str] = mapped_column(String(300), default="")
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)

    category: Mapped[str | None] = mapped_column(String(80), index=True)
    category_label: Mapped[str | None] = mapped_column(String(120))
    job_type: Mapped[str | None] = mapped_column(String(30))
    contract_type: Mapped[str | None] = mapped_column(String(30))
    salary_min: Mapped[float | None] = mapped_column(Float)
    salary_max: Mapped[float | None] = mapped_column(Float)
    salary_is_estimate: Mapped[bool] = mapped_column(Boolean, default=False)
    salary_text: Mapped[str | None] = mapped_column(String(120))
    publisher: Mapped[str | None] = mapped_column(String(100))  # e.g. "Naukri" for a JSearch job
    url: Mapped[str] = mapped_column(String(1000))
    searched_city: Mapped[str | None] = mapped_column(String(50))  # which search found it: "Thane|data entry"

    posted_at: Mapped[datetime | None] = mapped_column(UTCDateTime, index=True)
    first_seen_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    last_seen_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    missed_refreshes: Mapped[int] = mapped_column(Integer, default=0)
    report_count: Mapped[int] = mapped_column(Integer, default=0)
    link_checked_at: Mapped[datetime | None] = mapped_column(UTCDateTime)

    # Same job from another source that we already show: hidden, linked to the job we show.
    duplicate_of: Mapped[int | None] = mapped_column(Integer, index=True)

    status: Mapped[str] = mapped_column(String(20), default=ACTIVE, index=True)
    status_reason: Mapped[str | None] = mapped_column(String(200))
    status_changed_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class JobReport(Base):
    """A user said "This job is closed"."""
    __tablename__ = "job_reports"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("jobs.id", ondelete="CASCADE"), index=True)
    reason: Mapped[str] = mapped_column(String(300), default="closed")
    reporter: Mapped[str | None] = mapped_column(String(64))  # hashed IP, to count different users
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class ApiUsage(Base):
    """API calls used per source per month (for the call budget)."""
    __tablename__ = "api_usage"
    __table_args__ = (UniqueConstraint("source", "month", name="uq_usage_source_month"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(String(30))
    month: Mapped[str] = mapped_column(String(7))  # "2026-12"
    calls: Mapped[int] = mapped_column(Integer, default=0)


class SearchState(Base):
    """Which search phrase comes next for each source."""
    __tablename__ = "search_state"
    source: Mapped[str] = mapped_column(String(30), primary_key=True)
    next_phrase: Mapped[int] = mapped_column(Integer, default=0)


class FetchRun(Base):
    """One run of the fetcher, for logs and the /stats endpoint."""
    __tablename__ = "fetch_runs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    started_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    ok: Mapped[bool] = mapped_column(Boolean, default=False)
    cities: Mapped[str] = mapped_column(Text, default="")
    raw_count: Mapped[int] = mapped_column(Integer, default=0)
    new_count: Mapped[int] = mapped_column(Integer, default=0)
    updated_count: Mapped[int] = mapped_column(Integer, default=0)
    skipped: Mapped[str] = mapped_column(Text, default="")
    error: Mapped[str | None] = mapped_column(Text)


_connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=_connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def init_db() -> None:
    Base.metadata.create_all(engine)
