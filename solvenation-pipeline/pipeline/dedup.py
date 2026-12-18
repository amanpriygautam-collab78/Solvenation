"""Stage 4: Grouping and de-duplication of raw fetched items.

Same city + similar title words -> grouped into one candidate cluster with
multiple sources, respecting freshness windows from config.yaml.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from pipeline.freshness import age_in_days, is_source_too_old

STOPWORDS = {
    "the", "and", "for", "with", "from", "that", "this", "into", "over",
    "after", "under", "about", "india", "indian", "says", "said", "will",
    "gets", "amid", "near", "more", "than", "have", "been", "their",
    "there", "which", "when", "where", "what", "why", "how", "city",
    "state", "govt", "government", "new", "plan", "news", "report",
}


@dataclass
class ItemCluster:
    city: str
    state: str
    items: list[dict[str, Any]] = field(default_factory=list)
    tokens: set[str] = field(default_factory=set)

    @property
    def newest_date(self) -> str:
        return max(str(i["published_date"]) for i in self.items)

    @property
    def independent_outlets(self) -> int:
        return len({str(i["outlet"]).lower().strip() for i in self.items})


def tokenize(text: str) -> set[str]:
    words = re.findall(r"[a-z]{3,}", text.lower())
    return {w for w in words if w not in STOPWORDS}


def jaccard_similarity(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    inter = len(a & b)
    union = len(a | b)
    return inter / union if union else 0.0


def group_raw_items(
    raw_rows: list[dict[str, Any]], freshness_cfg: dict[str, Any]
) -> list[ItemCluster]:
    """Filter out sources older than 12 months and cluster similar items."""
    clusters: list[ItemCluster] = []
    seen_final_urls: set[str] = set()
    oldest_displayed_days = int(
        freshness_cfg.get("news", {}).get(
            "card_oldest_displayed_source_max_days", 180
        )
    )

    for row in raw_rows:
        # De-duplicate by finalUrl (falling back to url)
        canon_url = str(row.get("final_url") or row.get("url") or "").strip().lower()
        if canon_url and canon_url in seen_final_urls:
            continue
        if canon_url:
            seen_final_urls.add(canon_url)

        pub_date = str(row.get("published_date") or "")
        # Never show sources over 12 months (records keep their own 24-month flag)
        if row.get("source_type") != "record" and is_source_too_old(
            pub_date, freshness_cfg
        ):
            continue
        if (
            row.get("source_type") == "news"
            and age_in_days(pub_date) > oldest_displayed_days
        ):
            continue

        city = (row.get("city_hint") or "India").strip()
        state = (row.get("state_hint") or "India").strip()
        tokens = tokenize(f"{row.get('headline', '')} {row.get('short_summary', '')}")

        matched_cluster: ItemCluster | None = None
        for cluster in clusters:
            same_city = cluster.city.lower() == city.lower()
            if not same_city:
                continue
            if jaccard_similarity(cluster.tokens, tokens) >= 0.30:
                matched_cluster = cluster
                break

        if matched_cluster is not None:
            matched_cluster.items.append(row)
            matched_cluster.tokens |= tokens
        else:
            clusters.append(
                ItemCluster(city=city, state=state, items=[row], tokens=tokens)
            )

    return clusters
