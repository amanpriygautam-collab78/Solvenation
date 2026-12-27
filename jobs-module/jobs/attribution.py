"""What each source requires us to show next to its jobs. Used by the API and the site export."""

ATTRIBUTION = {
    "adzuna": {"text": "Jobs by Adzuna", "url": "https://www.adzuna.in"},
    "jooble": {"text": "via Jooble", "url": "https://in.jooble.org"},
    "jsearch": {"text": "via Google for Jobs", "url": None},
    "greenhouse": {"text": "From the company's careers page", "url": None},
    "lever": {"text": "From the company's careers page", "url": None},
    "smartrecruiters": {"text": "From the company's careers page", "url": None},
}


def attribution_for(source: str) -> tuple[str, str | None]:
    info = ATTRIBUTION.get(source, {})
    return info.get("text", f"via {source}"), info.get("url")
