"""Simple, transparent software-only pre-filter for tenders and challenges.

Keeps items that are mainly software/digital (apps, portals, dashboards, AI,
SMS/WhatsApp bots, automation) and drops physical-only construction or hardware.
"""

from __future__ import annotations

SOFTWARE_KEYWORDS = (
    "software",
    "portal",
    "mobile app",
    "web app",
    "application",
    "dashboard",
    "gis",
    "ai ",
    "artificial intelligence",
    "machine learning",
    "ocr",
    "chatbot",
    "whatsapp",
    "sms",
    "automation",
    "api",
    "erp",
    "mis ",
    "digitiz",
    "digitis",
    "grievance",
    "helpline",
    "tracking system",
    "e-governance",
    "hackathon",
    "open data",
    "analytics",
    "platform",
    "registry",
)

PHYSICAL_ONLY_KEYWORDS = (
    "road construction",
    "asphalt",
    "bitumen",
    "bridge construction",
    "flyover",
    "water tanker",
    "civil work",
    "building construction",
    "boundary wall",
    "drainage line",
    "sewerage pipeline",
    "street light pole",
    "furniture supply",
    "housekeeping",
    "security guard",
    "catering",
    "printing of",
)


def is_software_opportunity(text: str) -> bool:
    """Return True if the tender/challenge looks software-fixable and not physical-only."""
    lower = f" {text.lower()} "
    if any(bad in lower for bad in PHYSICAL_ONLY_KEYWORDS):
        return False
    return any(good in lower for good in SOFTWARE_KEYWORDS)
