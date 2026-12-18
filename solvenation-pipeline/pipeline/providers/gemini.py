"""Google Gemini official REST API provider."""

from __future__ import annotations

import os
import time

import requests

from pipeline.providers.base import BaseLLMProvider


class GeminiProvider(BaseLLMProvider):
    provider_name = "gemini"
    BASE_URL = "https://generativelanguage.googleapis.com/v1beta"

    def __init__(
        self,
        *,
        api_key: str | None = None,
        timeout_seconds: int = 30,
        max_retries: int = 2,
        retry_backoff_base: float = 2.0,
    ) -> None:
        super().__init__(
            timeout_seconds=timeout_seconds,
            max_retries=max_retries,
            retry_backoff_base=retry_backoff_base,
        )
        self.api_key = (api_key if api_key is not None else os.getenv("GEMINI_API_KEY", "")).strip()

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def list_models(self) -> tuple[list[str], str | None]:
        if not self.is_configured():
            return [], "GEMINI_API_KEY is not set"
        try:
            resp = requests.get(
                f"{self.BASE_URL}/models",
                params={"key": self.api_key},
                timeout=min(15, self.timeout_seconds),
            )
            if resp.status_code != 200:
                return [], f"Gemini list_models HTTP {resp.status_code}"
            models = resp.json().get("models", [])
            ids: list[str] = []
            for m in models:
                methods = m.get("supportedGenerationMethods") or []
                if "generateContent" not in methods:
                    continue
                name = str(m.get("name") or "")
                if name.startswith("models/"):
                    name = name[len("models/") :]
                if name:
                    ids.append(name)
            return ids, None
        except Exception as exc:
            return [], f"Gemini list_models error: {exc}"

    def raw_generate(
        self,
        *,
        model: str,
        system_prompt: str,
        user_prompt: str,
    ) -> tuple[bool, str, str | None, int, int, int, str | None]:
        if not self.is_configured():
            return False, "", None, 0, 0, 0, "GEMINI_API_KEY is not set"

        url = f"{self.BASE_URL}/models/{model}:generateContent"
        body = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "temperature": 0.1,
            },
        }

        last_err = "Unknown Gemini error"
        for attempt in range(self.max_retries + 1):
            t0 = time.monotonic()
            try:
                resp = requests.post(
                    url,
                    params={"key": self.api_key},
                    json=body,
                    timeout=self.timeout_seconds,
                )
                latency_ms = int((time.monotonic() - t0) * 1000)

                if resp.status_code == 200:
                    data = resp.json()
                    usage = data.get("usageMetadata") or {}
                    in_tok = int(usage.get("promptTokenCount") or 0)
                    out_tok = int(usage.get("candidatesTokenCount") or 0)
                    actual = str(data.get("modelVersion") or model)
                    candidates = data.get("candidates") or []
                    if not candidates:
                        return False, "", actual, latency_ms, in_tok, out_tok, "Gemini returned no candidates"
                    parts = candidates[0].get("content", {}).get("parts") or []
                    text = "".join(str(p.get("text") or "") for p in parts)
                    return True, text, actual, latency_ms, in_tok, out_tok, None

                last_err = f"HTTP {resp.status_code}: {resp.text[:180]}"
                if resp.status_code in (429, 500, 502, 503, 504) and attempt < self.max_retries:
                    time.sleep(self.retry_backoff_base * (2**attempt))
                    continue
                return False, "", None, latency_ms, 0, 0, last_err
            except Exception as exc:
                latency_ms = int((time.monotonic() - t0) * 1000)
                last_err = str(exc)
                if attempt < self.max_retries:
                    time.sleep(self.retry_backoff_base * (2**attempt))
                    continue
                return False, "", None, latency_ms, 0, 0, last_err

        return False, "", None, 0, 0, 0, last_err
