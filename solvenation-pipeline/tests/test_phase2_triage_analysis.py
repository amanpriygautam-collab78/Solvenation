"""Phase 2 tests: Stage 2 Triage (hard-reject + fast LLM) and Stage 3 Source Analysis."""

from __future__ import annotations

import json
import sqlite3

from pipeline.db import init_schema
from pipeline.fetcher import FetchResult, PoliteFetcher
from pipeline.providers.base import BaseLLMProvider
from pipeline.providers.registry import ProviderRouter
from pipeline.source_analysis import analyze_raw_item
from pipeline.triage import hard_reject_check, triage_raw_item


class StubProvider(BaseLLMProvider):
    provider_name = "gemini"

    def __init__(self, responses: dict[str, tuple[bool, str, str | None, int, int, int, str | None]]):
        super().__init__()
        self._responses = responses

    def is_configured(self) -> bool:
        return True

    def list_models(self):
        return list(self._responses.keys()), None

    def raw_generate(self, *, model: str, system_prompt: str, user_prompt: str):
        return self._responses.get(model, (False, "", None, 10, 0, 0, "No stub response"))


class StubFetcher(PoliteFetcher):
    def __init__(self, html_map: dict[str, FetchResult]):
        super().__init__(user_agent="TestAgent/1.0")
        self._map = html_map

    def get(self, url: str, **kwargs) -> FetchResult:
        return self._map.get(url, FetchResult(ok=False, status_code=403, url=url, error="Blocked"))


def _make_db() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    init_schema(conn)
    return conn


def _cfg() -> dict:
    return {
        "ai": {
            "writer_provider": "gemini",
            "verifier_provider": "openrouter",
            "gemini_main_model": "gemini-3.8-flash",
            "gemini_fast_model": "gemini-3.5-flash-lite",
            "openrouter_verify_model": "openrouter/free",
            "fallbacks": {"gemini_main": [], "gemini_fast": [], "openrouter_verify": []},
            "daily_quotas": {"default": 100},
        }
    }


def test_hard_rejects_catch_all_known_bad_cases():
    bad_cases = [
        "Oricon Enterprises Limited proposes Rs 167.75 crore tender buyback",
        "Medi Assist sets Rs 49.27 crore tender buyback at Rs 425",
        "Supreme Court: Seclink Dharavi Adani Tender Challenge Dismissed",
        "CJI said using AI to draft court replies was ‘absolutely uncalled for’",
        "Why is Xi Jinping alarmed about China's AI investment boom",
        "Pune Cyber Police Arrest Man For Blackmailing Woman With Fake Identity",
        "Meta’s Muse AI agent launched in India: Check pricing, availability and features",
        "Nanavati Max Hospital opens 16-bed geriatric ward in Mumbai",
        "ભાવનગરમાં કાળાનાળા - મોતીબાગ આઇકોનિક રોડ બનશે",
    ]
    for title in bad_cases:
        res = hard_reject_check(title, title)
        assert res is not None, f"Should have rejected: {title}"
        assert res[0] in ("irrelevant", "sensitive")


def test_triage_passes_valid_tender_via_fast_model_and_holds_on_failure():
    conn = _make_db()
    stub = StubProvider(
        {
            "gemini-3.5-flash-lite": (
                True,
                json.dumps(
                    {
                        "category": "procurement_opportunity",
                        "reject_reason": None,
                        "is_software_fixable": True,
                        "confidence": "high",
                    }
                ),
                "gemini-3.5-flash-lite-001",
                85,
                40,
                18,
                None,
            )
        }
    )
    router = ProviderRouter(conn, _cfg(), providers={"gemini": stub, "openrouter": stub})

    out = triage_raw_item(
        conn,
        router,
        {
            "id": 101,
            "source_type": "tender",
            "outlet": "UIDAI",
            "published_date": "2026-12-10",
            "headline": "UIDAI invites bids to manage Aadhaar applications and IT infrastructure",
            "short_summary": "Official RFP for software application management.",
        },
    )
    assert out["category"] == "procurement_opportunity"
    assert out["is_software_fixable"] is True

    # Now test failed AI call -> MUST be queued_hold (never silently passed)
    broken = StubProvider({})
    router_broken = ProviderRouter(conn, _cfg(), providers={"gemini": broken, "openrouter": broken})
    out_hold = triage_raw_item(
        conn,
        router_broken,
        {
            "id": 102,
            "source_type": "news",
            "outlet": "The Hindu",
            "published_date": "2026-12-12",
            "headline": "Ward water supply schedule portal offline in Nashik",
            "short_summary": "Residents unable to check daily timings.",
        },
    )
    assert out_hold["category"] == "queued_hold"


def test_source_analysis_strips_india_city_and_lowers_confidence_when_blocked():
    conn = _make_db()
    stub = StubProvider(
        {
            "gemini-3.8-flash": (
                True,
                json.dumps(
                    {
                        "main_issue": "State departments lack a unified citizen data portal.",
                        "who_is_affected": ["State residents", "Department clerks"],
                        "location_text": "India",  # MUST be stripped to None!
                        "location_level": "state",
                        "dates_mentioned": ["2026-11-18"],
                        "evidence_and_statistics": ["Tender covers state departments."],
                        "existing_initiatives": ["Family ID"],
                        "uncertainties_and_contradictions": [],
                        "confidence": "high",  # MUST be lowered to 'low' since full text blocked!
                    }
                ),
                "gemini-3.8-flash-001",
                140,
                120,
                60,
                None,
            )
        }
    )
    router = ProviderRouter(conn, _cfg(), providers={"gemini": stub, "openrouter": stub})
    fetcher = StubFetcher({})  # All URLs blocked (403)

    res = analyze_raw_item(
        conn,
        router,
        fetcher,
        {
            "id": 201,
            "url": "https://example.org/article",
            "final_url": "https://example.org/article",
            "outlet": "ThePrint",
            "source_type": "tender",
            "published_date": "2026-11-18",
            "headline": "UP AI platform tender sets rules on government data use",
            "short_summary": "Tender for unified state AI platform.",
        },
    )

    assert res["status"] == "ok"
    assert res["used_full_text"] is False
    assert res["confidence"] == "low"
    assert res["analysis"]["location_text"] is None
    assert res["analysis"]["location_level"] is None
