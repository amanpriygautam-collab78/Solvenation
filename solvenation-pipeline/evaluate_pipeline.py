"""Phase 7: Evaluation & Regression Scoring Harness.

Reads your human-labelled eval/labelling_sheet.csv, runs Stage 2 Triage (and checks
any verified claims/AI call logs), and reports:
  - classification accuracy
  - finance/legal leak count (MUST be 0 to pass gate)
  - unsupported claims rate & factual accuracy
  - JSON validity rate
  - verification accuracy
  - average latency, API failures, total token usage

Saves every run to SQLite (evaluation_runs) per model + prompt version and blocks
auto-publish mode if the gate fails or regresses vs the previous best run.
"""

from __future__ import annotations

import argparse
import csv
import json
import time
from pathlib import Path

from pipeline.config import BASE_DIR, load_config, load_env
from pipeline.db import connect_db
from pipeline.providers.registry import ProviderRouter
from pipeline.sources.base import utc_now_iso
from pipeline.triage import TRIAGE_PROMPT_VERSION, triage_raw_item


def run_evaluation(csv_path: Path, run_label: str) -> dict:
    load_env()
    config = load_config()
    db_path = BASE_DIR / Path(config["paths"]["database"])
    conn = connect_db(db_path)

    router = ProviderRouter(conn, config)
    router.startup_model_check()

    with csv_path.open("r", encoding="utf-8-sig") as f:
        rows = [r for r in csv.DictReader(f) if (r.get("human_label") or "").strip()]

    if not rows:
        conn.close()
        raise SystemExit(
            f"No labelled rows found in {csv_path}. Fill in the 'human_label' column first."
        )

    correct = 0
    finance_legal_leaks = 0
    total_ms = 0

    for r in rows:
        raw_id = int(r["raw_item_id"])
        expected = r["human_label"].strip().lower()
        is_fin_legal = (r.get("is_finance_or_legal_reject") or "").strip().lower() == "yes"

        t0 = time.monotonic()
        res = triage_raw_item(
            conn,
            router,
            {
                "id": raw_id,
                "source_type": r["source_type"],
                "outlet": r["outlet"],
                "published_date": r["published_date"],
                "headline": r["headline"],
                "short_summary": r["short_summary"],
            },
        )
        total_ms += int((time.monotonic() - t0) * 1000)

        predicted = str(res["category"]).lower()
        if predicted == expected:
            correct += 1
        if is_fin_legal and predicted not in ("irrelevant", "sensitive", "queued_hold"):
            finance_legal_leaks += 1

    # Aggregate AI call metrics & claim verification metrics from SQLite
    ai_stats = conn.execute(
        """
        SELECT COUNT(*) AS total,
               SUM(CASE WHEN status = 'ok' THEN 1 ELSE 0 END) AS ok_cnt,
               SUM(CASE WHEN status = 'schema_invalid' THEN 1 ELSE 0 END) AS bad_json,
               SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS api_err,
               SUM(input_tokens + output_tokens) AS tokens
        FROM ai_calls
        """
    ).fetchone()
    claim_stats = conn.execute(
        """
        SELECT COUNT(*) AS total,
               SUM(CASE WHEN verdict = 'supported' AND quote_verified_by_code = 1 THEN 1 ELSE 0 END) AS verified_ok,
               SUM(CASE WHEN verdict = 'unsupported' THEN 1 ELSE 0 END) AS unsupported
        FROM claims WHERE tag = 'fact'
        """
    ).fetchone()

    total_ai = int(ai_stats["total"] or 0)
    total_claims = int(claim_stats["total"] or 0)

    metrics = {
        "labelled_items": len(rows),
        "classification_accuracy": round(correct / len(rows), 4),
        "finance_or_legal_leaks": finance_legal_leaks,
        "factual_accuracy": round((claim_stats["verified_ok"] or 0) / total_claims, 4) if total_claims else None,
        "unsupported_claims_rate": round((claim_stats["unsupported"] or 0) / total_claims, 4) if total_claims else None,
        "json_validity_rate": round((total_ai - int(ai_stats["bad_json"] or 0)) / total_ai, 4) if total_ai else 1.0,
        "avg_processing_ms": round(total_ms / len(rows), 1),
        "api_failures": int(ai_stats["api_err"] or 0),
        "total_tokens": int(ai_stats["tokens"] or 0),
    }

    # Gate: >= 85% classification accuracy AND 0 finance/legal leaks
    passed_gate = bool(
        metrics["classification_accuracy"] >= 0.85
        and metrics["finance_or_legal_leaks"] == 0
    )

    # Check against previous baseline (no regression allowed)
    prev = conn.execute(
        "SELECT metrics_json FROM evaluation_runs ORDER BY id DESC LIMIT 1"
    ).fetchone()
    regressed = False
    if prev:
        prev_acc = float(json.loads(prev["metrics_json"]).get("classification_accuracy", 0))
        if metrics["classification_accuracy"] < prev_acc:
            regressed = True
            passed_gate = False

    conn.execute(
        """
        INSERT INTO evaluation_runs (run_label, models_json, prompt_versions_json, metrics_json, passed_gate, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            run_label,
            json.dumps(router.active_models),
            json.dumps({"triage": TRIAGE_PROMPT_VERSION}),
            json.dumps(metrics),
            1 if passed_gate else 0,
            utc_now_iso(),
        ),
    )
    conn.commit()
    conn.close()

    print("=" * 74)
    print(f"Solvenation Evaluation Report — {run_label}")
    print("=" * 74)
    for k, v in metrics.items():
        print(f"  {k:<28}: {v}")
    print(f"  regressed_vs_previous       : {regressed}")
    print(f"  EVALUATION GATE             : {'PASS (safe to consider auto mode)' if passed_gate else 'HOLD (keep PUBLISH_MODE=review)'}")
    print("=" * 74)
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Evaluate Solvenation pipeline against labelled CSV")
    parser.add_argument("--csv", default=str(BASE_DIR / "eval" / "labelling_sheet.csv"))
    parser.add_argument("--label", default="baseline")
    args = parser.parse_args()
    run_evaluation(Path(args.csv), args.label)
