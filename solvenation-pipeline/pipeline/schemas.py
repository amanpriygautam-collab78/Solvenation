"""Typed Pydantic schemas for Problem Statement, Procurement Opportunity,
Verification, and AI-scored metrics.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

ValidTopic = Literal[
    "Health",
    "Farming",
    "Education",
    "Small business",
    "City services",
    "Safety and transparency",
]

LocationLevel = Literal["ward", "locality", "village", "town", "district", "state"]


class ClaimItem(BaseModel):
    claim_key: str = Field(description="Short unique key like c1, c2, c3")
    text: str = Field(min_length=5)
    tag: Literal["fact", "suggestion"]
    source_url: str | None = None


class ProblemStatementOutput(BaseModel):
    rejected_not_software: bool = Field(
        default=False,
        description="Set true if software cannot mainly fix this problem",
    )
    reject_reason: str | None = None
    title: str = Field(min_length=5, max_length=160)
    description: str = Field(min_length=15)
    topic: ValidTopic | None = Field(
        default=None,
        description="Exact matching topic, or null if unclear (never default)",
    )
    who_is_affected: list[str] = Field(default_factory=list)
    location_text: str | None = Field(
        default=None,
        description="Exact location stated in source; NEVER 'India' as a city; null if unstated",
    )
    location_level: LocationLevel | None = None
    supporting_evidence: list[str] = Field(default_factory=list)
    why_it_matters: str = ""
    one_line_idea: str = Field(
        default="",
        description="Story-specific software idea with concrete details from the source (never generic)",
    )
    potential_digital_solutions: list[str] = Field(default_factory=list)
    concrete_source_details_used: list[str] = Field(
        default_factory=list,
        description="At least 2 concrete details from the source used to tailor the solution",
    )
    suggested_deliverables: list[str] = Field(default_factory=list)
    existing_solutions: list[str] = Field(default_factory=list)
    technical_feasibility: str = ""
    constraints_and_dependencies: list[str] = Field(default_factory=list)
    uncertainties: list[str] = Field(default_factory=list)
    evidence_confidence: Literal["low", "medium", "high"] = "low"
    evidence_confidence_reason: str = ""
    what_counts_as_fixed: list[str] = Field(default_factory=list)
    claims: list[ClaimItem] = Field(default_factory=list)


class ProcurementOpportunityOutput(BaseModel):
    is_software_tender: bool = Field(
        default=True,
        description="False if not a software/IT tender (word 'tender' alone is not enough)",
    )
    reject_reason: str | None = None
    title: str = Field(min_length=5, max_length=160)
    authority: str = Field(description="Issuing government/public authority as stated")
    scope: str = Field(min_length=10)
    requirements: list[str] = Field(default_factory=list)
    estimated_value_as_stated: str | None = None
    deadline: str | None = None
    eligibility: list[str] = Field(default_factory=list)
    submission_process: str | None = None
    document_link: str | None = None
    topic: ValidTopic | None = None
    location_text: str | None = None
    location_level: LocationLevel | None = None
    claims: list[ClaimItem] = Field(default_factory=list)


class ClaimVerdict(BaseModel):
    claim_key: str
    verdict: Literal["supported", "partially_supported", "unsupported", "contradictory"]
    exact_quote: str | None = Field(
        default=None,
        description="Verbatim substring copied from the source text supporting this claim",
    )
    reason: str = ""


class VerificationOutput(BaseModel):
    claim_verdicts: list[ClaimVerdict] = Field(default_factory=list)
    core_claim_supported: bool = False
    invented_location: bool = False
    invented_organisation: bool = False
    misleading_conclusion: bool = False
    contradictions_found: list[str] = Field(default_factory=list)


class AIScoreBandItem(BaseModel):
    score: int = Field(ge=0, le=100)
    reason: str = Field(min_length=3, max_length=180)


class AIScoresOutput(BaseModel):
    problem_clarity: AIScoreBandItem
    solution_feasibility: AIScoreBandItem
    digital_suitability: AIScoreBandItem
