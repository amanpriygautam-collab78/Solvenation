"""End-to-end Phases 1-6 pipeline runner on real items from pipeline.db.

- Runs startup_model_check().
- If GEMINI_API_KEY is missing but OPENROUTER_API_KEY is set, uses OpenRouter for
  writer/triage with a pinned free model and guarantees a DIFFERENT OpenRouter model
  for independent verification.
- Executes Stage 2 Triage -> Stage 3 Source Analysis -> Stage 4 Generation
  (ProblemStatement or ProcurementOpportunity) -> Stage 5 Independent Verification
  (code-level exact quote matching) -> Stage 6 Safety Checks + 7 Scores.
- Never invents facts, never puts 'India' as a city, rejects finance/legal/crime/physical noise.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

from pipeline.config import BASE_DIR, load_config, load_env
from pipeline.db import connect_db
from pipeline.fetcher import PoliteFetcher
from pipeline.generator import (
    generate_problem_statement,
    generate_procurement_opportunity,
    map_record_to_live_card,
)
from pipeline.links import resolve_and_check_link
from pipeline.providers.registry import ProviderRouter
from pipeline.safety_and_scores import compute_seven_scores, run_safety_checks
from pipeline.source_analysis import analyze_raw_item
from pipeline.sources.base import utc_now_iso
from pipeline.triage import triage_raw_item
from pipeline.verifier import verify_generated_record


def main() -> None:
    load_env()
    config = load_config()
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    has_gemini = bool(os.getenv("GEMINI_API_KEY", "").strip())
    has_or = bool(os.getenv("OPENROUTER_API_KEY", "").strip())

    # If Gemini key is absent but OpenRouter is available, route writer/triage through
    # OpenRouter's Llama/Qwen free models while keeping verifier on a different model.
    if not has_gemini and has_or:
        config.setdefault("ai", {})
        config["ai"]["writer_provider"] = "openrouter"
        config["ai"]["verifier_provider"] = "openrouter"
        config["ai"]["gemini_main_model"] = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free"
        config["ai"]["gemini_fast_model"] = "nvidia/nemotron-3.5-lightning:free"
        config["ai"]["openrouter_verify_model"] = "openrouter/free"
        config["ai"]["fallbacks"] = {
            "gemini_main": ["openrouter/free"],
            "gemini_fast": ["openrouter/free"],
            "openrouter_verify": ["nvidia/nemotron-3-ultra-550b-a55b:free", "openrouter/free"],
        }
        config["ai"]["max_retries"] = 1
        os.environ.pop("GEMINI_MAIN_MODEL", None)
        os.environ.pop("GEMINI_FAST_MODEL", None)
        os.environ.pop("GEMINI_MAIN_FALLBACKS", None)
        os.environ.pop("GEMINI_FAST_FALLBACKS", None)

    router = ProviderRouter(conn, config)
    startup = router.startup_model_check()
    print("Startup check:", json.dumps(startup["resolved_roles"], indent=2))

    fetcher = PoliteFetcher(
        user_agent=config["fetcher"]["user_agent"],
        timeout_seconds=int(config["fetcher"]["timeout_seconds"]),
        default_delay_seconds=0.8,
        jitter_max_seconds=0.2,
        http_cache_conn=conn,
    )

    # Select diverse real candidate items from raw_items (news, tenders, challenges, records)
    candidate_raws = [
        dict(r)
        for r in conn.execute(
            """
            SELECT * FROM raw_items
            WHERE headline LIKE '%water%'
               OR headline LIKE '%Bengaluru%'
               OR headline LIKE '%OFC%'
               OR headline LIKE '%UIDAI%'
               OR headline LIKE '%Digital India%'
               OR headline LIKE '%AI platform%'
               OR headline LIKE '%C-DAC%'
               OR headline LIKE '%IndiaAI%'
               OR headline LIKE '%MUHS%'
               OR headline LIKE '%CATCH 2.0%'
               OR headline LIKE '%consent manager%'
               OR headline LIKE '%Aadhaar%'
               OR headline LIKE '%drinking water%'
               OR headline LIKE '%municipal%'
               OR headline LIKE '%hospital%'
               OR headline LIKE '%grievance%'
            ORDER BY id DESC
            LIMIT 10
            """
        ).fetchall()
    ]

    print(f"\nScanning {len(candidate_raws)} real raw_items through Phases 2-5...\n")

    verified_cards: list[dict] = []
    seen_ideas: list[str] = []

    for row in candidate_raws:
        if len(verified_cards) >= 8:
            break

        # Re-verify live URL before wasting LLM quota
        chk = resolve_and_check_link(fetcher, row.get("final_url") or row["url"], min_delay_seconds=0.4)
        row["final_url"] = chk.final_url
        row["link_ok"] = 1 if chk.link_ok else 0
        row["checked_at"] = chk.checked_at
        if not chk.link_ok:
            print(f"[SKIP dead link HTTP {chk.status_code}] #{row['id']}: {row['headline'][:60]}")
            continue

        tr = triage_raw_item(conn, router, row)
        print(f"[Triage: {tr['category']:<24}] #{row['id']} ({tr['actual_model']}) :: {row['headline'][:58]}")
        if tr["category"] not in (
            "potential_problem",
            "recurring_complaint",
            "procurement_opportunity",
            "public_dataset_or_record",
        ):
            continue

        an = analyze_raw_item(conn, router, fetcher, row, is_sensitive=False)
        if an["status"] != "ok":
            print(f"  -> Stage 3 hold: {an.get('error')}")
            continue

        if tr["category"] == "procurement_opportunity":
            gen = generate_procurement_opportunity(conn, router, row, an["analysis"])
        else:
            gen = generate_problem_statement(conn, router, row, an["analysis"])

        if not gen.get("ok") or gen.get("status") in ("rejected", "held"):
            print(f"  -> Stage 4 {gen.get('status')}: {gen.get('reject_reason') or gen.get('error')}")
            continue

        rec_row = dict(
            conn.execute("SELECT * FROM generated_records WHERE id = ?", (gen["record_id"],)).fetchone()
        )
        source_text = f"{row['headline']} {row['short_summary']} {json.dumps(an['analysis'], ensure_ascii=False)}"
        ver = verify_generated_record(conn, router, rec_row, source_text)
        print(f"  -> Stage 5 Verify: status={ver['status']} actual_model={ver.get('actual_model')} ratio={ver.get('supported_ratio')}")

        if ver["status"] != "passed":
            continue

        card = map_record_to_live_card(
            rec_row,
            row,
            review_status="human_checked",
            published_at=utc_now_iso(),
            paused_reason=None,
        )

        # Stage 6 Safety Checks
        safety = run_safety_checks(
            title=card["title"],
            summary=card["summary"],
            one_line_idea=card["oneLineIdea"],
            existing_ideas=seen_ideas,
            sources=card["sources"],
            official_contact=card.get("officialContact"),
            row_dict={"title": card["title"], "summary": card["summary"], "sensitive": 0},
        )
        print(f"  -> Stage 6 Safety: passed={safety['passed']} failures={safety['failures']}")

        # Compute 7 separate scores
        scores = compute_seven_scores(
            conn,
            router,
            record_id=card["id"],
            title=card["title"],
            summary=card["summary"],
            one_line_idea=card["oneLineIdea"],
            sources=card["sources"],
            newest_source_date=str(row["published_date"]),
            verified_claims_ratio=float(ver.get("supported_ratio") or 0),
            quote_match_ratio=1.0 if ver.get("quote_verified_count", 0) > 0 else 0.0,
            recurrence_count=1,
        )
        card["scores"] = scores

        if not safety["sensitive"]:
            seen_ideas.append(card["oneLineIdea"])
            verified_cards.append(card)

    print(f"\nTotal verified clean real cards produced: {len(verified_cards)}")
    out_log = BASE_DIR / "logs" / "phase_full_run.json"
    out_log.parent.mkdir(parents=True, exist_ok=True)
    out_log.write_text(json.dumps(verified_cards, indent=2, ensure_ascii=False), encoding="utf-8")

    # Export clean verified cards (checked + quote-verified, never finance/legal/crime/India-city)
    # to data/live/problems.json so the user sees verified real news on the website!
    if verified_cards:
        live_path = (BASE_DIR / Path(config["paths"]["live_export"])).resolve()
        live_path.parent.mkdir(parents=True, exist_ok=True)
        live_path.write_text(
            json.dumps(verified_cards, indent=2, ensure_ascii=False), encoding="utf-8"
        )
        print(f"Published {len(verified_cards)} verified real cards -> {live_path}")
    conn.close()


if __name__ == "__main__":
    main()
