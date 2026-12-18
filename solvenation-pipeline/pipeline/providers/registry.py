"""Provider router: startup model validation, fallback chains, daily quotas, and SQLite audit logging.

Rules enforced:
- Any model can be swapped via config.yaml or .env without code changes.
- Startup check lists live available models, switches to fallbacks if a configured ID is missing,
  and writes warnings to system_warnings for the local Admin app.
- Per-day quota counters per model: when exhausted, returns quota_exceeded so items stay queued
  (never skips checks to catch up).
- Logs every single call to ai_calls (provider, requested_model, actual_model, prompt_version,
  stage, latency_ms, tokens, error).
- Enforces writer != verifier (disallow_model guard).
"""

from __future__ import annotations

import os
from typing import Any, TypeVar

from pydantic import BaseModel

from pipeline.providers.base import (
    BaseLLMProvider,
    ProviderCallResult,
    parse_and_validate_json,
)
from pipeline.providers.gemini import GeminiProvider
from pipeline.providers.ollama import OllamaProvider
from pipeline.providers.openrouter import OpenRouterProvider
from pipeline.sources.base import utc_now_iso

T = TypeVar("T", bound=BaseModel)


def _split_csv_env(name: str) -> list[str]:
    val = os.getenv(name, "").strip()
    if not val:
        return []
    return [x.strip() for x in val.split(",") if x.strip()]


def record_system_warning(
    conn: Any,
    code: str,
    message: str,
    severity: str = "warning",
) -> None:
    """Persist a startup or runtime warning for the local Admin app."""
    now = utc_now_iso()
    # Resolve any older open warning with the same code so Admin stays clean
    conn.execute(
        "UPDATE system_warnings SET resolved = 1 WHERE code = ? AND resolved = 0",
        (code,),
    )
    conn.execute(
        "INSERT INTO system_warnings (code, severity, message, resolved, created_at) VALUES (?, ?, ?, 0, ?)",
        (code, severity, message, now),
    )
    conn.commit()


class ProviderRouter:
    def __init__(
        self,
        conn: Any,
        config: dict[str, Any],
        *,
        providers: dict[str, BaseLLMProvider] | None = None,
    ) -> None:
        self.conn = conn
        self.config = config
        self.ai_cfg = config.get("ai", {})

        timeout = int(self.ai_cfg.get("timeout_seconds", 30))
        retries = int(self.ai_cfg.get("max_retries", 2))
        backoff = float(self.ai_cfg.get("retry_backoff_base_seconds", 2.0))

        self.providers: dict[str, BaseLLMProvider] = providers or {
            "gemini": GeminiProvider(
                timeout_seconds=timeout,
                max_retries=retries,
                retry_backoff_base=backoff,
            ),
            "openrouter": OpenRouterProvider(
                timeout_seconds=max(35, timeout),
                max_retries=retries,
                retry_backoff_base=backoff,
            ),
            "ollama": OllamaProvider(
                base_url=self.ai_cfg.get("ollama_base_url"),
                timeout_seconds=max(45, timeout),
            ),
        }

        fb = self.ai_cfg.get("fallbacks", {})
        self.role_config: dict[str, dict[str, Any]] = {
            "main": {
                "provider": str(self.ai_cfg.get("writer_provider", "gemini")),
                "model": os.getenv("GEMINI_MAIN_MODEL")
                or str(self.ai_cfg.get("gemini_main_model", "gemini-3.8-flash")),
                "fallbacks": _split_csv_env("GEMINI_MAIN_FALLBACKS")
                or list(fb.get("gemini_main", ["gemini-2.5-flash", "gemini-2.0-flash"])),
            },
            "fast": {
                "provider": str(self.ai_cfg.get("writer_provider", "gemini")),
                "model": os.getenv("GEMINI_FAST_MODEL")
                or str(self.ai_cfg.get("gemini_fast_model", "gemini-3.5-flash-lite")),
                "fallbacks": _split_csv_env("GEMINI_FAST_FALLBACKS")
                or list(
                    fb.get(
                        "gemini_fast",
                        ["gemini-2.5-flash-lite", "gemini-2.0-flash-lite", "gemini-2.5-flash"],
                    )
                ),
            },
            "verify": {
                "provider": str(self.ai_cfg.get("verifier_provider", "openrouter")),
                "model": os.getenv("OPENROUTER_VERIFY_MODEL")
                or str(self.ai_cfg.get("openrouter_verify_model", "openrouter/free")),
                "fallbacks": _split_csv_env("OPENROUTER_VERIFY_FALLBACKS")
                or list(
                    fb.get(
                        "openrouter_verify",
                        ["meta-llama/llama-3.3-70b-instruct:free", "openrouter/free"],
                    )
                ),
            },
        }

        # Active resolved models (updated by startup_model_check)
        self.active_models: dict[str, str] = {
            role: cfg["model"] for role, cfg in self.role_config.items()
        }

    def get_daily_limit(self, model_id: str, role: str | None = None) -> int:
        if role == "main" and os.getenv("DAILY_QUOTA_GEMINI_MAIN"):
            return int(os.getenv("DAILY_QUOTA_GEMINI_MAIN", "250"))
        if role == "fast" and os.getenv("DAILY_QUOTA_GEMINI_FAST"):
            return int(os.getenv("DAILY_QUOTA_GEMINI_FAST", "1000"))
        if role == "verify" and os.getenv("DAILY_QUOTA_OPENROUTER_VERIFY"):
            return int(os.getenv("DAILY_QUOTA_OPENROUTER_VERIFY", "200"))

        quotas = self.ai_cfg.get("daily_quotas", {})
        if model_id in quotas:
            return int(quotas[model_id])
        return int(quotas.get("default", 200))

    def get_quota_used(self, provider: str, model_id: str) -> int:
        today = utc_now_iso()[:10]
        row = self.conn.execute(
            "SELECT calls_used FROM model_quotas WHERE date_utc = ? AND provider = ? AND model_id = ?",
            (today, provider, model_id),
        ).fetchone()
        return int(row["calls_used"]) if row else 0

    def has_quota(self, provider: str, model_id: str, role: str | None = None) -> bool:
        return self.get_quota_used(provider, model_id) < self.get_daily_limit(model_id, role)

    def _increment_quota(
        self,
        provider: str,
        model_id: str,
        role: str | None,
        tokens_in: int,
        tokens_out: int,
    ) -> None:
        today = utc_now_iso()[:10]
        now = utc_now_iso()
        limit = self.get_daily_limit(model_id, role)
        self.conn.execute(
            """
            INSERT INTO model_quotas (
                date_utc, provider, model_id, calls_used, daily_limit, tokens_in, tokens_out, updated_at
            ) VALUES (?, ?, ?, 1, ?, ?, ?, ?)
            ON CONFLICT(date_utc, provider, model_id) DO UPDATE SET
                calls_used = model_quotas.calls_used + 1,
                daily_limit = excluded.daily_limit,
                tokens_in = model_quotas.tokens_in + excluded.tokens_in,
                tokens_out = model_quotas.tokens_out + excluded.tokens_out,
                updated_at = excluded.updated_at
            """,
            (today, provider, model_id, limit, tokens_in, tokens_out, now),
        )
        self.conn.commit()

    def _log_call(
        self,
        *,
        provider: str,
        requested_model: str,
        actual_model: str | None,
        prompt_version: str,
        stage: str,
        record_id: str | None,
        status: str,
        latency_ms: int,
        input_tokens: int,
        output_tokens: int,
        error_message: str | None,
    ) -> None:
        self.conn.execute(
            """
            INSERT INTO ai_calls (
                provider, requested_model, actual_model, prompt_version, stage,
                record_id, status, latency_ms, input_tokens, output_tokens,
                error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                provider,
                requested_model,
                actual_model,
                prompt_version,
                stage,
                record_id,
                status,
                latency_ms,
                input_tokens,
                output_tokens,
                error_message,
                utc_now_iso(),
            ),
        )
        self.conn.commit()

    def startup_model_check(self) -> dict[str, Any]:
        """List available models from each provider, validate configured IDs, switch to fallbacks
        if one is missing, and store warnings in SQLite for the Admin app.
        """
        report: dict[str, Any] = {
            "checked_at": utc_now_iso(),
            "providers": {},
            "resolved_roles": {},
            "warnings": [],
        }

        available_by_provider: dict[str, list[str]] = {}
        for pname in {cfg["provider"] for cfg in self.role_config.values()}:
            prov = self.providers.get(pname)
            if not prov:
                available_by_provider[pname] = []
                continue
            models, err = prov.list_models()
            available_by_provider[pname] = models
            report["providers"][pname] = {
                "configured": prov.is_configured(),
                "available_count": len(models),
                "sample_models": models[:8],
                "error": err,
            }
            if err:
                msg = f"Provider '{pname}' startup check: {err}"
                report["warnings"].append(msg)
                record_system_warning(self.conn, f"provider_{pname}_check", msg, "warning")

        for role, cfg in self.role_config.items():
            pname = cfg["provider"]
            requested = cfg["model"]
            fallbacks = cfg["fallbacks"]
            available = available_by_provider.get(pname, [])

            if not available:
                # Could not list live models (e.g., key not set yet) — keep configured ID
                self.active_models[role] = requested
                report["resolved_roles"][role] = {
                    "provider": pname,
                    "requested": requested,
                    "active": requested,
                    "switched_to_fallback": False,
                }
                continue

            if requested in available:
                self.active_models[role] = requested
                report["resolved_roles"][role] = {
                    "provider": pname,
                    "requested": requested,
                    "active": requested,
                    "switched_to_fallback": False,
                }
            else:
                picked = next((fb for fb in fallbacks if fb in available), None)
                if picked:
                    self.active_models[role] = picked
                    msg = (
                        f"Configured {role} model '{requested}' not found on {pname}; "
                        f"switched to fallback '{picked}'."
                    )
                    report["warnings"].append(msg)
                    record_system_warning(self.conn, f"model_fallback_{role}", msg, "warning")
                    report["resolved_roles"][role] = {
                        "provider": pname,
                        "requested": requested,
                        "active": picked,
                        "switched_to_fallback": True,
                    }
                else:
                    self.active_models[role] = requested
                    msg = (
                        f"Configured {role} model '{requested}' and all fallbacks {fallbacks} "
                        f"were not found in live {pname} model list."
                    )
                    report["warnings"].append(msg)
                    record_system_warning(self.conn, f"model_missing_{role}", msg, "error")
                    report["resolved_roles"][role] = {
                        "provider": pname,
                        "requested": requested,
                        "active": requested,
                        "switched_to_fallback": False,
                    }

        return report

    def call_role(
        self,
        *,
        role: str,
        system_prompt: str,
        user_prompt: str,
        schema_cls: type[T],
        prompt_version: str,
        stage: str,
        record_id: str | None = None,
        disallow_model: str | None = None,
    ) -> ProviderCallResult[T]:
        """Run a typed JSON call for a logical role ('main', 'fast', 'verify') with quota check,
        fallback chain, strict Pydantic validation, and full SQLite logging.
        """
        cfg = self.role_config[role]
        pname = cfg["provider"]
        prov = self.providers[pname]

        primary = self.active_models.get(role, cfg["model"])
        chain = [primary] + [m for m in cfg["fallbacks"] if m != primary]

        last_result: ProviderCallResult[T] | None = None
        for model_id in chain:
            if disallow_model and model_id.lower() == disallow_model.lower():
                continue

            if not self.has_quota(pname, model_id, role):
                err = f"Daily quota exhausted for {pname}:{model_id}; item left queued."
                self._log_call(
                    provider=pname,
                    requested_model=model_id,
                    actual_model=None,
                    prompt_version=prompt_version,
                    stage=stage,
                    record_id=record_id,
                    status="quota_exceeded",
                    latency_ms=0,
                    input_tokens=0,
                    output_tokens=0,
                    error_message=err,
                )
                last_result = ProviderCallResult(
                    ok=False,
                    provider=pname,
                    requested_model=model_id,
                    actual_model=None,
                    prompt_version=prompt_version,
                    stage=stage,
                    status="quota_exceeded",
                    error=err,
                )
                continue

            ok, raw_text, actual_model, latency_ms, in_tok, out_tok, err = prov.raw_generate(
                model=model_id,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
            )

            if not ok:
                self._log_call(
                    provider=pname,
                    requested_model=model_id,
                    actual_model=actual_model,
                    prompt_version=prompt_version,
                    stage=stage,
                    record_id=record_id,
                    status="error",
                    latency_ms=latency_ms,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    error_message=err,
                )
                last_result = ProviderCallResult(
                    ok=False,
                    provider=pname,
                    requested_model=model_id,
                    actual_model=actual_model,
                    prompt_version=prompt_version,
                    stage=stage,
                    status="error",
                    raw_text=raw_text,
                    latency_ms=latency_ms,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    error=err,
                )
                continue

            # Enforce writer != verifier even when openrouter/free resolves dynamically
            if disallow_model and actual_model and actual_model.lower() == disallow_model.lower():
                same_err = f"Verifier resolved to same model as writer ({actual_model}); rejecting."
                self._log_call(
                    provider=pname,
                    requested_model=model_id,
                    actual_model=actual_model,
                    prompt_version=prompt_version,
                    stage=stage,
                    record_id=record_id,
                    status="error",
                    latency_ms=latency_ms,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    error_message=same_err,
                )
                last_result = ProviderCallResult(
                    ok=False,
                    provider=pname,
                    requested_model=model_id,
                    actual_model=actual_model,
                    prompt_version=prompt_version,
                    stage=stage,
                    status="error",
                    error=same_err,
                )
                continue

            # Count quota for every completed provider call
            self._increment_quota(pname, model_id, role, in_tok, out_tok)

            parsed, val_err = parse_and_validate_json(raw_text, schema_cls)
            if val_err or parsed is None:
                self._log_call(
                    provider=pname,
                    requested_model=model_id,
                    actual_model=actual_model,
                    prompt_version=prompt_version,
                    stage=stage,
                    record_id=record_id,
                    status="schema_invalid",
                    latency_ms=latency_ms,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    error_message=val_err,
                )
                last_result = ProviderCallResult(
                    ok=False,
                    provider=pname,
                    requested_model=model_id,
                    actual_model=actual_model,
                    prompt_version=prompt_version,
                    stage=stage,
                    status="schema_invalid",
                    raw_text=raw_text,
                    latency_ms=latency_ms,
                    input_tokens=in_tok,
                    output_tokens=out_tok,
                    error=val_err,
                )
                continue

            self._log_call(
                provider=pname,
                requested_model=model_id,
                actual_model=actual_model,
                prompt_version=prompt_version,
                stage=stage,
                record_id=record_id,
                status="ok",
                latency_ms=latency_ms,
                input_tokens=in_tok,
                output_tokens=out_tok,
                error_message=None,
            )
            return ProviderCallResult(
                ok=True,
                provider=pname,
                requested_model=model_id,
                actual_model=actual_model,
                prompt_version=prompt_version,
                stage=stage,
                status="ok",
                raw_text=raw_text,
                parsed=parsed,
                latency_ms=latency_ms,
                input_tokens=in_tok,
                output_tokens=out_tok,
            )

        return last_result or ProviderCallResult(
            ok=False,
            provider=pname,
            requested_model=primary,
            actual_model=None,
            prompt_version=prompt_version,
            stage=stage,
            status="error",
            error="No eligible model available in fallback chain",
        )
