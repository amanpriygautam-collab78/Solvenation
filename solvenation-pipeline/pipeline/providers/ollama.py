"""Local Ollama provider (optional, zero API key needed)."""

from __future__ import annotations

import os
import time

import requests

from pipeline.providers.base import BaseLLMProvider


class OllamaProvider(BaseLLMProvider):
    provider_name = "ollama"

    def __init__(
        self,
        *,
        base_url: str | None = None,
        timeout_seconds: int = 45,
        max_retries: int = 1,
        retry_backoff_base: float = 1.5,
    ) -> None:
        super().__init__(
            timeout_seconds=timeout_seconds,
            max_retries=max_retries,
            retry_backoff_base=retry_backoff_base,
        )
        self.base_url = (
            base_url or os.getenv("OLLAMA_BASE_URL") or "http://localhost:11434"
        ).rstrip("/")

    def is_configured(self) -> bool:
        return bool(self.base_url)

    def list_models(self) -> tuple[list[str], str | None]:
        try:
            resp = requests.get(f"{self.BASE_URL}/api/tags", timeout=5)
            if resp.status_code != 200:
                return [], f"Ollama /api/tags HTTP {resp.status_code}"
            models = resp.json().get("models", [])
            return [str(m.get("name")) for m in models if m.get("name")], None
        except Exception as exc:
            return [], f"Ollama not reachable: {exc}"

    def raw_generate(
        self,
        *,
        model: str,
        system_prompt: str,
        user_prompt: str,
    ) -> tuple[bool, str, str | None, int, int, int, str | None]:
        t0 = time.monotonic()
        try:
            resp = requests.post(
                f"{self.BASE_URL}/api/generate",
                json={
                    "model": model,
                    "system": system_prompt,
                    "prompt": user_prompt,
                    "format": "json",
                    "stream": False,
                },
                timeout=self.timeout_seconds,
            )
            latency_ms = int((time.monotonic() - t0) * 1000)
            if resp.status_code != 200:
                return False, "", None, latency_ms, 0, 0, f"HTTP {resp.status_code}"
            data = resp.json()
            text = str(data.get("response") or "")
            in_tok = int(data.get("prompt_eval_count") or 0)
            out_tok = int(data.get("eval_count") or 0)
            return True, text, str(data.get("model") or model), latency_ms, in_tok, out_tok, None
        except Exception as exc:
            latency_ms = int((time.monotonic() - t0) * 1000)
            return False, "", None, latency_ms, 0, 0, str(exc)
