"""Solvenation Local Admin Dashboard (127.0.0.1:4100 ONLY).

Separate local-only app reading and writing solvenation-pipeline/pipeline.db,
config.yaml, sources.yaml, and data/live/problems.json.
No link from the public site; binds strictly to 127.0.0.1.
"""

from __future__ import annotations

import csv
import io
import json
import os
import secrets
import subprocess
import sys
from datetime import datetime, timezone
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

# Reuse solvenation-pipeline helpers directly
ROOT_DIR = Path(__file__).resolve().parent.parent
PIPELINE_DIR = ROOT_DIR / "solvenation-pipeline"
if str(PIPELINE_DIR) not in sys.path:
    sys.path.insert(0, str(PIPELINE_DIR))

import yaml  # noqa: E402

from pipeline.config import load_config, load_env, load_sources_registry  # noqa: E402
from pipeline.db import connect_db, save_raw_items  # noqa: E402
from pipeline.exporter import export_live_problems, undo_last_publish  # noqa: E402
from pipeline.sources.base import (  # noqa: E402
    RawItem,
    clean_snippet,
    normalize_date,
    utc_now_iso,
)

HOST = "127.0.0.1"
PORT = 4100

# Demo local login credentials requested by user
DEMO_EMAIL = "solvenation@gmail.com"
DEMO_PASS = "123456"
ACTIVE_SESSIONS: set[str] = set()

UI_HTML_PATH = Path(__file__).resolve().parent / "ui.html"


def get_db():
    cfg = load_config()
    db_path = PIPELINE_DIR / Path(cfg["paths"]["database"])
    return connect_db(db_path), cfg


def get_live_path(cfg: dict[str, Any]) -> Path:
    return (PIPELINE_DIR / Path(cfg["paths"]["live_export"])).resolve()


def get_key_status() -> dict[str, bool]:
    """Return whether each key is set in solvenation-pipeline/.env (never returns values)."""
    load_env()
    keys = [
        "GEMINI_API_KEY",
        "OPENROUTER_API_KEY",
        "NEWSDATA_API_KEY",
        "DATA_GOV_IN_API_KEY",
        "RELIEFWEB_APPNAME",
    ]
    return {k: bool(os.getenv(k, "").strip()) for k in keys}


def build_state_payload() -> dict[str, Any]:
    conn, cfg = get_db()
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    pending = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM problem_candidates WHERE review_status = 'pending' ORDER BY score_total DESC, created_at DESC"
        ).fetchall()
    ]
    live = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM problem_candidates WHERE review_status IN ('approved', 'stale') ORDER BY approved_at DESC, created_at DESC"
        ).fetchall()
    ]
    suggestions = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM suggestions_inbox WHERE status = 'open' ORDER BY created_at DESC"
        ).fetchall()
    ]
    needs_checking = []
    for r in conn.execute(
        "SELECT * FROM watch_needs_checking WHERE status = 'open' ORDER BY created_at DESC"
    ).fetchall():
        d = dict(r)
        p_row = conn.execute(
            "SELECT human_confirmed_at, checked_at FROM problem_candidates WHERE id=?",
            (d["problem_id"],),
        ).fetchone()
        human_at = p_row["human_confirmed_at"] if p_row else None
        if human_at:
            try:
                dt = datetime.strptime(str(human_at)[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
                d["days_since_human"] = max(0, (datetime.now(timezone.utc) - dt).days)
            except Exception:
                d["days_since_human"] = None
        else:
            d["days_since_human"] = None
        needs_checking.append(d)

    approved_today = conn.execute(
        "SELECT COUNT(*) FROM problem_candidates WHERE review_status = 'approved' AND approved_at LIKE ?",
        (f"{today}%",),
    ).fetchone()[0]

    # Per-source stats from source_runs & raw_items
    registry = load_sources_registry()
    sources_info = []
    failing_count = 0
    last_run_overall = None

    raw_counts = {
        r["source_id"]: r["cnt"]
        for r in conn.execute(
            "SELECT source_id, COUNT(*) AS cnt FROM raw_items GROUP BY source_id"
        ).fetchall()
    }
    latest_runs = {}
    for r in conn.execute(
        "SELECT * FROM source_runs ORDER BY id DESC"
    ).fetchall():
        sid = r["source_id"]
        if sid not in latest_runs:
            latest_runs[sid] = dict(r)
        if last_run_overall is None:
            last_run_overall = r["finished_at"]

    # Approximate accepted rate per source from candidates
    all_cands = conn.execute(
        "SELECT review_status, sources_json FROM problem_candidates"
    ).fetchall()
    cand_hits: dict[str, list[int]] = {}  # [accepted, total]
    for c in all_cands:
        try:
            srcs = json.loads(c["sources_json"])
        except Exception:
            srcs = []
        for s in srcs:
            pub = str(s.get("type") or "")
            cand_hits.setdefault(pub, [0, 0])
            cand_hits[pub][1] += 1
            if c["review_status"] == "approved":
                cand_hits[pub][0] += 1

    for src in registry:
        sid = src["id"]
        last_r = latest_runs.get(sid)
        err = last_r["error_message"] if last_r and last_r["status"] == "error" else None
        if err:
            failing_count += 1
        fetched_total = raw_counts.get(sid, 0)
        stype = src.get("type", "news")
        acc, tot = cand_hits.get(stype, [0, 0])
        acc_rate = f"{round((acc / tot) * 100)}%" if tot else "—"
        sources_info.append(
            {
                **src,
                "items_fetched": fetched_total,
                "accepted_rate": acc_rate,
                "last_error": err,
            }
        )

    backups_dir = PIPELINE_DIR / "backups"
    backup_count = (
        len(list(backups_dir.glob("problems_*.json")))
        if backups_dir.exists()
        else 0
    )

    warnings = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM system_warnings WHERE resolved = 0 ORDER BY id DESC LIMIT 10"
        ).fetchall()
    ]
    quotas = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM model_quotas WHERE date_utc = ? ORDER BY provider, model_id",
            (utc_now_iso()[:10],),
        ).fetchall()
    ]
    triage_rows = [
        dict(r)
        for r in conn.execute(
            """
            SELECT t.*, r.headline, r.outlet, r.source_type, r.url
            FROM triage_results t
            JOIN raw_items r ON r.id = t.raw_item_id
            ORDER BY t.id DESC
            LIMIT 40
            """
        ).fetchall()
    ]
    gen_rows = [
        dict(r)
        for r in conn.execute(
            "SELECT * FROM generated_records ORDER BY updated_at DESC LIMIT 30"
        ).fetchall()
    ]
    for g in gen_rows:
        g["claims"] = [
            dict(c)
            for c in conn.execute(
                "SELECT * FROM claims WHERE record_id = ? ORDER BY id ASC", (g["id"],)
            ).fetchall()
        ]
        ver_row = conn.execute(
            "SELECT * FROM verification_runs WHERE record_id = ? ORDER BY id DESC LIMIT 1",
            (g["id"],),
        ).fetchone()
        g["verification"] = dict(ver_row) if ver_row else None
        sc_row = conn.execute(
            "SELECT * FROM record_scores WHERE record_id = ?", (g["id"],)
        ).fetchone()
        g["scores"] = dict(sc_row) if sc_row else None

    ai_calls_summary = [
        dict(r)
        for r in conn.execute(
            """
            SELECT provider, requested_model, COALESCE(actual_model, requested_model) AS actual_model,
                   COUNT(*) AS calls,
                   SUM(CASE WHEN status = 'ok' THEN 1 ELSE 0 END) AS ok_calls,
                   ROUND(AVG(latency_ms)) AS avg_latency_ms,
                   SUM(input_tokens) AS total_in,
                   SUM(output_tokens) AS total_out
            FROM ai_calls
            GROUP BY provider, requested_model, actual_model
            ORDER BY calls DESC
            """
        ).fetchall()
    ]
    rejected_audit = [
        dict(r)
        for r in conn.execute(
            "SELECT id, title, topic, city, reject_reason, updated_at FROM problem_candidates WHERE review_status = 'rejected' ORDER BY updated_at DESC LIMIT 30"
        ).fetchall()
    ]

    held_path = (
        PIPELINE_DIR / Path(cfg["paths"].get("held_export", "../data/live/held.json"))
    ).resolve()
    needs_second_source: list[dict[str, Any]] = []
    if held_path.exists():
        try:
            held_all = json.loads(held_path.read_text(encoding="utf-8"))
            for h in held_all:
                reasons = h.get("holdReasons", [])
                if (
                    len(reasons) == 1
                    and "trust_tier_insufficient" in reasons[0]
                ):
                    needs_second_source.append(h)
        except Exception:
            pass

    conn.close()
    return {
        "top": {
            "pending_count": len(pending),
            "approved_today": approved_today,
            "sources_failing": failing_count,
            "last_run": last_run_overall or "Not run yet",
            "backup_count": backup_count,
        },
        "warnings": warnings,
        "quotas": quotas,
        "triage": triage_rows,
        "generated": gen_rows,
        "ai_usage": ai_calls_summary,
        "rejected": rejected_audit,
        "needs_second_source": needs_second_source,
        "pending": pending,
        "live": live,
        "suggestions": suggestions,
        "needs_checking": needs_checking,
        "sources": sources_info,
        "config": {
            "freshness": cfg.get("freshness", {}),
            "cities": cfg.get("region", {}).get("cities", []),
            "ai": cfg.get("ai", {}),
        },
        "keys": get_key_status(),
    }


class AdminHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        return  # Keep terminal output quiet

    def _is_authed(self) -> bool:
        raw_cookie = self.headers.get("Cookie", "")
        jar = cookies.SimpleCookie()
        jar.load(raw_cookie)
        morsel = jar.get("solvenation_admin_sid")
        return bool(morsel and morsel.value in ACTIVE_SESSIONS)

    def _send_json(self, data: Any, status: int = 200, extra_cookie: str | None = None) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if extra_cookie:
            self.send_header("Set-Cookie", extra_cookie)
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or "0")
        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        return json.loads(raw or "{}")

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/":
            html = UI_HTML_PATH.read_text(encoding="utf-8").encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return

        if parsed.path == "/api/me":
            self._send_json({"authenticated": self._is_authed(), "email": DEMO_EMAIL if self._is_authed() else None})
            return

        if parsed.path == "/api/state":
            if not self._is_authed():
                self._send_json({"error": "Unauthorized"}, 401)
                return
            self._send_json(build_state_payload())
            return

        self._send_json({"error": "Not found"}, 404)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        body = self._read_json()

        if parsed.path == "/api/login":
            email = str(body.get("email") or "").strip().lower()
            password = str(body.get("password") or "").strip()
            if email == DEMO_EMAIL and password == DEMO_PASS:
                sid = secrets.token_hex(24)
                ACTIVE_SESSIONS.add(sid)
                self._send_json(
                    {"ok": True},
                    extra_cookie=f"solvenation_admin_sid={sid}; HttpOnly; SameSite=Lax; Path=/",
                )
            else:
                self._send_json({"ok": False, "error": "Invalid email or password."}, 401)
            return

        if parsed.path == "/api/logout":
            self._send_json(
                {"ok": True},
                extra_cookie="solvenation_admin_sid=; HttpOnly; Max-Age=0; Path=/",
            )
            return

        if not self._is_authed():
            self._send_json({"error": "Unauthorized"}, 401)
            return

        conn, cfg = get_db()
        now = utc_now_iso()

        try:
            if parsed.path == "/api/candidate/approve":
                cid = str(body["id"])
                conn.execute(
                    """
                    UPDATE problem_candidates
                    SET review_status = 'approved',
                        publish_review_status = 'human_checked',
                        paused_reason = NULL,
                        approved_at = ?,
                        published_at = NULL,
                        updated_at = ?
                    WHERE id = ?
                    """,
                    (now, now, cid),
                )
                conn.commit()
                pending_pub = conn.execute(
                    """
                    SELECT COUNT(*) FROM problem_candidates
                    WHERE review_status = 'approved'
                      AND (published_at IS NULL OR updated_at > published_at)
                    """
                ).fetchone()[0]
                self._send_json(
                    {
                        "ok": True,
                        "status": "approved_not_published",
                        "unpublished_count": pending_pub,
                        "message": "Approved, not published yet. Click Publish live JSON to update the website.",
                    }
                )
                return

            if parsed.path == "/api/candidate/edit":
                cid = str(body["id"])
                conn.execute(
                    """
                    UPDATE problem_candidates
                    SET title=?, summary=?, topic=?, city=?, who_pays=?, one_line_idea=?, sensitive=?, updated_at=?
                    WHERE id=?
                    """,
                    (
                        str(body["title"]).strip(),
                        str(body["summary"]).strip(),
                        str(body["topic"]).strip(),
                        str(body["city"]).strip(),
                        str(body["who_pays"]).strip(),
                        str(body["one_line_idea"]).strip(),
                        1 if body.get("sensitive") else 0,
                        now,
                        cid,
                    ),
                )
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/candidate/reject":
                cid = str(body["id"])
                reason = str(body.get("reason") or "not fixable by software").strip()
                conn.execute(
                    "UPDATE problem_candidates SET review_status='rejected', reject_reason=?, updated_at=? WHERE id=?",
                    (reason, now, cid),
                )
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/candidate/merge":
                src_id = str(body["source_id"])
                tgt_id = str(body["target_id"])
                src_row = conn.execute("SELECT sources_json FROM problem_candidates WHERE id=?", (src_id,)).fetchone()
                tgt_row = conn.execute("SELECT sources_json FROM problem_candidates WHERE id=?", (tgt_id,)).fetchone()
                if not src_row or not tgt_row:
                    self._send_json({"error": "Candidate not found"}, 404)
                    return
                merged = json.loads(tgt_row["sources_json"]) + json.loads(src_row["sources_json"])
                # Deduplicate by URL
                deduped = []
                seen = set()
                for s in merged:
                    if s["url"] not in seen:
                        seen.add(s["url"])
                        deduped.append(s)
                conn.execute(
                    "UPDATE problem_candidates SET sources_json=?, verified=1, updated_at=? WHERE id=?",
                    (json.dumps(deduped, ensure_ascii=False), now, tgt_id),
                )
                conn.execute(
                    "UPDATE problem_candidates SET review_status='rejected', reject_reason='duplicate', updated_at=? WHERE id=?",
                    (now, src_id),
                )
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/live/status":
                cid = str(body["id"])
                status = str(body["problem_status"])
                conn.execute(
                    "UPDATE problem_candidates SET problem_status=?, updated_at=? WHERE id=?",
                    (status, now, cid),
                )
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/live/archive":
                cid = str(body["id"])
                conn.execute(
                    "UPDATE problem_candidates SET review_status='stale', updated_at=? WHERE id=?",
                    (now, cid),
                )
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/suggestion/resolve":
                sid = int(body["id"])
                action = str(body["action"])  # confirm | dismiss
                row = conn.execute("SELECT * FROM suggestions_inbox WHERE id=?", (sid,)).fetchone()
                if row and action == "confirm":
                    if row["suggestion_type"] == "possibly_fixed":
                        conn.execute(
                            "UPDATE problem_candidates SET problem_status='Fixed', updated_at=? WHERE id=?",
                            (now, row["problem_id"]),
                        )
                    elif row["suggestion_type"] == "stale":
                        conn.execute(
                            "UPDATE problem_candidates SET review_status='stale', updated_at=? WHERE id=?",
                            (now, row["problem_id"]),
                        )
                conn.execute(
                    "UPDATE suggestions_inbox SET status=? WHERE id=?",
                    ("confirmed" if action == "confirm" else "dismissed", sid),
                )
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/sources/toggle":
                sid = str(body["id"])
                enabled = bool(body["enabled"])
                src_path = PIPELINE_DIR / "sources.yaml"
                with src_path.open("r", encoding="utf-8") as f:
                    data = yaml.safe_load(f) or {}
                for s in data.get("sources", []):
                    if s.get("id") == sid:
                        s["enabled"] = enabled
                        break
                with src_path.open("w", encoding="utf-8") as f:
                    yaml.safe_dump(data, f, sort_keys=False, allow_unicode=True)
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/watch/resolve":
                wid = int(body["id"])
                action = str(body["action"])  # still_problem | fixed_by_others | dismiss
                row = conn.execute("SELECT * FROM watch_needs_checking WHERE id=?", (wid,)).fetchone()
                if not row:
                    self._send_json({"error": "Not found"}, 404)
                    return
                pid = row["problem_id"]
                if action == "still_problem":
                    conn.execute(
                        "UPDATE problem_candidates SET watch_state='open', human_confirmed_at=?, updated_at=? WHERE id=?",
                        (now, now, pid),
                    )
                    conn.execute("UPDATE watch_needs_checking SET status='still_problem' WHERE id=?", (wid,))
                elif action == "fixed_by_others":
                    note = str(body.get("note") or "Confirmed fixed independently.").strip()
                    proof_url = str(body.get("proof_url") or "").strip()
                    conn.execute(
                        """
                        UPDATE problem_candidates
                        SET watch_state='fixed_by_others', problem_status='Fixed by others',
                            fixed_by_others_note=?, fixed_by_others_proof_url=?,
                            human_confirmed_at=?, updated_at=?
                        WHERE id=?
                        """,
                        (note, proof_url, now, now, pid),
                    )
                    conn.execute("UPDATE watch_needs_checking SET status='fixed_by_others' WHERE id=?", (wid,))
                else:
                    conn.execute("UPDATE watch_needs_checking SET status='dismissed' WHERE id=?", (wid,))
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/watch/ask-checker":
                wid = int(body["id"])
                conn.execute(
                    "UPDATE watch_needs_checking SET checker_question='Is this still a problem?', checker_todo_asked_at=? WHERE id=?",
                    (now, wid),
                )
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/watch/log-checker-answer":
                wid = int(body["id"])
                answer = str(body.get("answer") or "").strip()
                row = conn.execute("SELECT problem_id FROM watch_needs_checking WHERE id=?", (wid,)).fetchone()
                conn.execute(
                    "UPDATE watch_needs_checking SET checker_answer=?, checker_answered_at=? WHERE id=?",
                    (answer, now, wid),
                )
                if row:
                    conn.execute(
                        "UPDATE problem_candidates SET human_confirmed_at=?, updated_at=? WHERE id=?",
                        (now, now, row["problem_id"]),
                    )
                conn.commit()
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/sources/run":
                scope = str(body.get("scope") or "all")
                py = str(PIPELINE_DIR / ".venv" / "Scripts" / "python.exe")
                if not Path(py).exists():
                    py = sys.executable
                script_map = {
                    "stage1": "run_stage1.py",
                    "stage2": "run_stage2.py",
                    "stage3": "run_stage3.py",
                    "stage4": "run_stage4.py",
                    "stage6": "run_stage6_watch.py",
                    "all": "run_daily.py",
                }
                script = script_map.get(scope, "run_daily.py")
                proc = subprocess.run(
                    [py, str(PIPELINE_DIR / script)],
                    cwd=str(PIPELINE_DIR),
                    capture_output=True,
                    text=True,
                    timeout=120,
                )
                self._send_json(
                    {
                        "ok": proc.returncode == 0,
                        "output": (proc.stdout + "\n" + proc.stderr).strip()[-2000:],
                    }
                )
                return

            if parsed.path == "/api/record/reverify":
                rec_id = str(body.get("id") or "").strip()
                rec = conn.execute(
                    "SELECT * FROM generated_records WHERE id = ?", (rec_id,)
                ).fetchone()
                if not rec:
                    self._send_json({"ok": False, "error": "Record not found"}, 404)
                    return
                raw = conn.execute(
                    "SELECT headline, short_summary FROM raw_items WHERE id = ?",
                    (rec["raw_item_id"],),
                ).fetchone()
                src_text = f"{raw['headline']} {raw['short_summary']}" if raw else ""
                from pipeline.providers.registry import ProviderRouter
                from pipeline.verifier import verify_generated_record

                router = ProviderRouter(conn, cfg)
                out = verify_generated_record(conn, router, dict(rec), src_text)
                self._send_json({"ok": True, "result": out})
                return

            if parsed.path == "/api/leads/add":
                url = str(body.get("url") or "").strip()
                title = clean_snippet(str(body.get("title") or ""), max_chars=220)
                outlet = str(body.get("outlet") or "").strip()
                host = urlparse(url).netloc.lower()
                if not url or not title or not outlet:
                    self._send_json(
                        {"ok": False, "error": "URL, headline, and official/major outlet name are required."},
                        400,
                    )
                    return
                if any(bad in host for bad in ("reddit.com", "redd.it", "quora.com")):
                    self._send_json(
                        {
                            "ok": False,
                            "error": "Reddit and Quora links are never stored or cited. Paste only the confirming OFFICIAL or MAJOR source URL.",
                        },
                        400,
                    )
                    return
                item = RawItem(
                    source_id="manual_lead_confirmed",
                    source_type=str(body.get("source_type") or "news"),
                    url=url,
                    headline=title,
                    outlet=outlet,
                    published_date=normalize_date(body.get("date")),
                    short_summary=clean_snippet(str(body.get("summary") or title)),
                    city_hint=str(body.get("city") or "").strip() or None,
                    state_hint=str(body.get("state") or "").strip() or None,
                    language="en",
                    http_status=200,
                    fetched_at=now,
                )
                _, inserted = save_raw_items(conn, [item])
                self._send_json({"ok": True, "inserted": inserted})
                return

            if parsed.path == "/api/import/link":
                item = RawItem(
                    source_id=str(body.get("source_id") or "manual_import"),
                    source_type=str(body.get("source_type") or "tender"),
                    url=str(body["url"]).strip(),
                    headline=clean_snippet(str(body["title"]), max_chars=220),
                    outlet=str(body.get("outlet") or "Manual Import").strip(),
                    published_date=normalize_date(body.get("date")),
                    short_summary=clean_snippet(str(body.get("summary") or body["title"])),
                    city_hint=str(body.get("city") or "").strip() or None,
                    state_hint=str(body.get("state") or "").strip() or None,
                    language="en",
                    http_status=200,
                    fetched_at=now,
                )
                _, inserted = save_raw_items(conn, [item])
                self._send_json({"ok": True, "inserted": inserted})
                return

            if parsed.path == "/api/import/csv":
                csv_text = str(body.get("csv") or "")
                reader = csv.DictReader(io.StringIO(csv_text))
                items = []
                for row in reader:
                    url = (row.get("url") or "").strip()
                    headline = clean_snippet(row.get("headline") or "", max_chars=220)
                    if not url or not headline:
                        continue
                    items.append(
                        RawItem(
                            source_id=(row.get("source_id") or "manual_csv").strip(),
                            source_type=(row.get("source_type") or "tender").strip(),
                            url=url,
                            headline=headline,
                            outlet=(row.get("outlet") or "Manual CSV").strip(),
                            published_date=normalize_date(row.get("published_date")),
                            short_summary=clean_snippet(row.get("short_summary") or headline),
                            city_hint=(row.get("city") or "").strip() or None,
                            state_hint=(row.get("state") or "").strip() or None,
                            language="en",
                            http_status=200,
                            fetched_at=now,
                        )
                    )
                total, inserted = save_raw_items(conn, items)
                self._send_json({"ok": True, "total": total, "inserted": inserted})
                return

            if parsed.path == "/api/config/save":
                cfg_path = PIPELINE_DIR / "config.yaml"
                if "freshness" in body:
                    cfg["freshness"] = body["freshness"]
                if "ai" in body:
                    cfg["ai"] = body["ai"]
                if "cities_text" in body:
                    parsed_cities = []
                    for line in str(body["cities_text"]).splitlines():
                        line = line.strip()
                        if not line:
                            continue
                        parts = [p.strip() for p in line.split(",")]
                        parsed_cities.append(
                            {"name": parts[0], "state": parts[1] if len(parts) > 1 else "India"}
                        )
                    if parsed_cities:
                        cfg["region"]["cities"] = parsed_cities
                with cfg_path.open("w", encoding="utf-8") as f:
                    yaml.safe_dump(cfg, f, sort_keys=False, allow_unicode=True)
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/publish":
                res = export_live_problems(
                    conn,
                    get_live_path(cfg),
                    cfg.get("freshness", {}),
                    mark_published=True,
                )
                self._send_json({"ok": True, **res})
                return

            if parsed.path == "/api/publish/undo":
                ok, msg = undo_last_publish(get_live_path(cfg))
                self._send_json({"ok": ok, "message": msg})
                return

            self._send_json({"error": "Not found"}, 404)
        finally:
            conn.close()


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), AdminHandler)
    print(f"Solvenation Local Admin running at http://{HOST}:{PORT} (local only)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Solvenation Local Admin.")
        server.server_close()


if __name__ == "__main__":
    main()
