"""Phases 3-7 automated tests:
- ProblemStatement & ProcurementOpportunity generation + live card mapping (no 'India' city)
- Independent OpenRouter verifier with code-level exact-quote & number checks
- Safety checks (80% title-summary & cross-card idea similarity, PII, trust tier, sensitive)
- 7 separate 0-100 scores & 6-class Already-Fixed taxonomy (announcement != resolution)
"""

from __future__ import annotations

import json
import sqlite3

from pipeline.db import init_schema
from pipeline.generator import (
    generate_problem_statement,
    generate_procurement_opportunity,
    map_record_to_live_card,
)
from pipeline.providers.base import BaseLLMProvider
from pipeline.providers.registry import ProviderRouter
from pipeline.safety_and_scores import compute_seven_scores, run_safety_checks, score_to_band
from pipeline.verifier import entities_match_source, quote_exists_in_source, verify_generated_record
from pipeline.watcher import classify_already_fixed_status


class MockProvider(BaseLLMProvider):
    def __init__(self, name: str, responses: dict[str, tuple]):
        super().__init__()
        self.provider_name = name
        self._responses = responses

    def is_configured(self) -> bool:
        return True

    def list_models(self):
        return list(self._responses.keys()), None

    def raw_generate(self, *, model: str, system_prompt: str, user_prompt: str):
        return self._responses.get(model, (False, "", None, 10, 0, 0, f"No mock for {model}"))


def _make_db():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    init_schema(conn)
    return conn


def _cfg():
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


def test_problem_generation_and_code_level_quote_verification():
    conn = _make_db()
    source_text = (
        "Pune Municipal Corporation reports 42% of ward water supply complaints "
        "in Kothrud take over 9 days to reach the water engineering desk."
    )

    writer_payload = {
        "rejected_not_software": False,
        "title": "Water supply complaints in Kothrud take over 9 days to route",
        "description": "42% of ward water complaints in Kothrud take over 9 days to reach the engineering desk.",
        "topic": "City services",
        "who_is_affected": ["Kothrud residents", "PMC ward clerks"],
        "location_text": "Kothrud, Pune",
        "location_level": "locality",
        "supporting_evidence": ["42% take over 9 days"],
        "why_it_matters": "Delayed routing leaves leaks unaddressed.",
        "one_line_idea": "Auto-routing intake form for PMC Kothrud water desk with 9-day SLA alerts",
        "potential_digital_solutions": ["Ward complaint router with SLA timers"],
        "concrete_source_details_used": [
            "42% of Kothrud water complaints delayed",
            "9-day handoff delay to water engineering desk",
        ],
        "what_counts_as_fixed": ["Routing under 24 hours", "Public status board", "30-day trial"],
        "evidence_confidence": "high",
        "evidence_confidence_reason": "Direct civic figure reported.",
        "claims": [
            {
                "claim_key": "c1",
                "text": "42% of ward water complaints in Kothrud take over 9 days to reach the engineering desk.",
                "tag": "fact",
            },
            {
                "claim_key": "c2",
                "text": "Residents lose 500 litres daily due to billing errors.",
                "tag": "fact",
            },
        ],
    }

    # Verifier returns real quote for c1, and a HALLUCINATED quote for c2
    verifier_payload = {
        "claim_verdicts": [
            {
                "claim_key": "c1",
                "verdict": "supported",
                "exact_quote": "42% of ward water supply complaints in Kothrud take over 9 days",
                "reason": "Direct match.",
            },
            {
                "claim_key": "c2",
                "verdict": "supported",  # Even if verifier wrongly says supported...
                "exact_quote": "500 litres lost daily due to billing",  # NOT in source_text -> code MUST downgrade!
                "reason": "Hallucinated quote.",
            },
        ],
        "core_claim_supported": True,
        "invented_location": False,
        "invented_organisation": False,
        "misleading_conclusion": False,
        "contradictions_found": [],
    }

    gemini = MockProvider(
        "gemini",
        {
            "gemini-3.8-flash": (True, json.dumps(writer_payload), "gemini-3.8-flash", 100, 80, 60, None),
        },
    )
    openrouter = MockProvider(
        "openrouter",
        {
            "openrouter/free": (True, json.dumps(verifier_payload), "meta-llama/llama-3.3-70b-instruct:free", 130, 90, 50, None),
        },
    )
    router = ProviderRouter(conn, _cfg(), providers={"gemini": gemini, "openrouter": openrouter})

    raw_row = {
        "id": 1,
        "url": "https://example.org/pmc-water",
        "final_url": "https://example.org/pmc-water",
        "outlet": "The Hindu",
        "source_type": "news",
        "published_date": "2026-12-15",
        "headline": "PMC Kothrud water complaint delays",
        "short_summary": source_text,
    }

    gen = generate_problem_statement(conn, router, raw_row, {"main_issue": "routing delay"})
    assert gen["ok"] is True and gen["status"] == "pending"

    rec_row = dict(conn.execute("SELECT * FROM generated_records WHERE id = ?", (gen["record_id"],)).fetchone())
    ver = verify_generated_record(conn, router, rec_row, source_text)
    assert ver["actual_model"] == "meta-llama/llama-3.3-70b-instruct:free"

    claims = {
        r["claim_key"]: dict(r)
        for r in conn.execute("SELECT * FROM claims WHERE record_id = ?", (gen["record_id"],)).fetchall()
    }
    assert claims["c1"]["verdict"] == "supported" and claims["c1"]["quote_verified_by_code"] == 1
    # Code MUST have overridden hallucinated quote on c2 to 'unsupported'
    assert claims["c2"]["verdict"] == "unsupported" and claims["c2"]["quote_verified_by_code"] == 0


def test_procurement_opportunity_maps_as_open_tender_and_never_india_city():
    conn = _make_db()
    tender_payload = {
        "is_software_tender": True,
        "title": "UIDAI Aadhaar Application Management RFP",
        "authority": "Unique Identification Authority of India (UIDAI)",
        "scope": "Manage and maintain Aadhaar citizen software applications.",
        "requirements": ["24x7 uptime SLA", "API gateway maintenance"],
        "estimated_value_as_stated": None,
        "deadline": "2027-01-15",
        "eligibility": ["Registered Indian IT firms"],
        "submission_process": "Via official e-procurement portal",
        "document_link": "https://uidai.gov.in/tender-123",
        "topic": "City services",
        "location_text": "India",  # MUST become Not specified in sources
        "location_level": "state",
        "claims": [{"claim_key": "c1", "text": "UIDAI invited bids for Aadhaar IT apps.", "tag": "fact"}],
    }
    gemini = MockProvider(
        "gemini",
        {"gemini-3.8-flash": (True, json.dumps(tender_payload), "gemini-3.8-flash", 90, 50, 40, None)},
    )
    router = ProviderRouter(conn, _cfg(), providers={"gemini": gemini, "openrouter": gemini})
    raw_row = {
        "id": 90,
        "url": "https://uidai.gov.in/tender-123",
        "final_url": "https://uidai.gov.in/tender-123",
        "outlet": "UIDAI",
        "source_type": "tender",
        "published_date": "2026-12-10",
        "headline": "UIDAI invites bids to manage Aadhaar applications",
        "short_summary": "Official RFP",
    }
    gen = generate_procurement_opportunity(conn, router, raw_row, {})
    assert gen["ok"] is True
    rec_row = dict(conn.execute("SELECT * FROM generated_records WHERE id = ?", (gen["record_id"],)).fetchone())
    card = map_record_to_live_card(rec_row, raw_row)
    assert card["recordType"] == "open_tender"
    assert card["city"] == "Not specified in sources"
    assert card["procurement"]["authority"] == "Unique Identification Authority of India (UIDAI)"


def test_safety_checks_80_percent_similarity_and_7_scores_and_6_class_watcher():
    # 80% title-summary similarity & cross-card idea similarity MUST fail
    safety = run_safety_checks(
        title="Ward water supply timings change without notice in Kolhapur",
        summary="Ward water supply timings change without notice in Kolhapur",
        one_line_idea="Resident reporting web app with ward status board",
        existing_ideas=["Resident reporting web app with ward status board"],
        sources=[{"outlet": "The Hindu", "linkOk": True, "url": "https://thehindu.com/a"}],
        official_contact=None,
        row_dict={"title": "Water timings", "summary": "Water timings", "sensitive": 0},
    )
    assert safety["passed"] is False
    assert any("summary_too_similar_to_title" in f for f in safety["failures"])
    assert any("idea_too_similar_to_existing_card" in f for f in safety["failures"])

    # 7 separate scores stored cleanly without merging
    conn = _make_db()
    scores = compute_seven_scores(
        conn,
        None,
        record_id="prob-123",
        title="Test",
        summary="Test summary",
        one_line_idea="Specific tool",
        sources=[{"outlet": "PIB", "linkOk": True, "url": "https://pib.gov.in/1"}],
        newest_source_date="2026-12-17",
        verified_claims_ratio=1.0,
        quote_match_ratio=1.0,
        recurrence_count=2,
    )
    assert len(scores) == 7
    assert scores["evidence_quality"]["band"] == score_to_band(scores["evidence_quality"]["score"])
    assert scores["verification_confidence"]["score"] == 100

    # 6-class Already-Fixed taxonomy: announcement is NEVER resolved!
    assert classify_already_fixed_status("Civic body plans to launch water app next year", has_live_proof=False) == "announced_not_implemented"
    assert classify_already_fixed_status("Tender awarded and work order issued for portal", has_live_proof=False) == "being_implemented"
    assert classify_already_fixed_status("Portal launched in pilot in phase 1 selected wards", has_live_proof=True) == "partially_resolved"
    assert classify_already_fixed_status("App is now live and operational across the city", has_live_proof=True) == "resolved"
    assert quote_exists_in_source("ward water supply", "PMC ward water supply desk") is True
    assert entities_match_source("Delay is 99 days", "Delay is 9 days") is False
