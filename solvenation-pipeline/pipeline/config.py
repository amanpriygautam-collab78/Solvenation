"""Configuration loader for config.yaml, sources.yaml, and .env."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent


def load_env() -> None:
    """Load secrets from solvenation-pipeline/.env if present."""
    env_path = BASE_DIR / ".env"
    if env_path.exists():
        load_dotenv(env_path)


def load_config() -> dict[str, Any]:
    """Read config.yaml with target cities, AI settings, and paths."""
    with (BASE_DIR / "config.yaml").open("r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def load_sources_registry() -> list[dict[str, Any]]:
    """Read the source registry from sources.yaml."""
    with (BASE_DIR / "sources.yaml").open("r", encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}
    return data.get("sources", [])


def update_source_last_fetched(source_id: str, timestamp_iso: str) -> None:
    """Record the last successful fetch timestamp in sources.yaml."""
    path = BASE_DIR / "sources.yaml"
    with path.open("r", encoding="utf-8") as f:
        data = yaml.safe_load(f) or {}

    for src in data.get("sources", []):
        if src.get("id") == source_id:
            src["last_fetched"] = timestamp_iso
            break

    with path.open("w", encoding="utf-8") as f:
        yaml.safe_dump(data, f, sort_keys=False, allow_unicode=True)
