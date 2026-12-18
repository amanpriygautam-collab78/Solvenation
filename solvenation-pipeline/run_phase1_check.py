"""Phase 1 live verification runner:
- Runs startup_model_check() against real provider endpoints (OpenRouter public model list, Gemini if key set).
- Verifies PII redaction + untrusted-text wrapping on 3 real raw_items from pipeline.db.
- Prints active models, warnings, and daily quota status.
"""

from __future__ import annotations

from pathlib import Path

from pipeline.config import BASE_DIR, load_config, load_env
from pipeline.db import connect_db
from pipeline.providers.base import prepare_untrusted_source_text
from pipeline.providers.registry import ProviderRouter


def main() -> None:
    load_env()
    config = load_config()
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    router = ProviderRouter(conn, config)
    rep = router.startup_model_check()

    print("=" * 74)
    print("Phase 1 Live Startup Model Check & Provider Verification")
    print("=" * 74)
    for pname, info in rep["providers"].items():
        print(
            f"Provider: {pname:<12} configured={info['configured']} "
            f"live_models={info['available_count']} error={info['error']}"
        )
        if info["sample_models"]:
            print(f"  Sample models: {', '.join(info['sample_models'][:5])}")

    print("\nResolved Roles:")
    for role, rinfo in rep["resolved_roles"].items():
        print(
            f"  - {role:<8} provider={rinfo['provider']:<10} "
            f"requested={rinfo['requested']:<24} active={rinfo['active']} "
            f"(fallback={rinfo['switched_to_fallback']})"
        )

    print(f"\nStartup Warnings recorded in SQLite (system_warnings): {len(rep['warnings'])}")
    for w in rep["warnings"]:
        print(f"  ! {w}")

    print("\nReal raw_items PII Redaction + Untrusted Delimiter Smoke Check (3 items):")
    rows = conn.execute(
        "SELECT id, source_id, outlet, headline FROM raw_items ORDER BY id DESC LIMIT 3"
    ).fetchall()
    for r in rows:
        wrapped = prepare_untrusted_source_text(f"{r['headline']} ({r['outlet']})", max_chars=140)
        first_line = wrapped.splitlines()[2] if len(wrapped.splitlines()) > 2 else wrapped
        print(f"  - raw_item #{r['id']} [{r['source_id']}]: {first_line[:90]}")

    print("=" * 74)
    conn.close()


if __name__ == "__main__":
    main()
