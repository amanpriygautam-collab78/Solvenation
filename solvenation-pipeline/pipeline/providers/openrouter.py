"""OpenRouter API provider (used for independent verification).

Always records the ACTUAL model returned in response['model'], which is essential
when using the openrouter/free router.
"""

from __future__ import annotations

import os
import time

import requests

from pipeline.providers.base import BaseLLMProvider


class OpenRouterProvider(BaseLLMProvider):
    provider_name = "openrouter"
    BASE_URL = "https://openrouter.ai/api/v1"

    def __init__(
        self,
        *,
        api_key: str | None = None,
        timeout_seconds: int = 35,
        max_retries: int = 2,
        retry_backoff_base: float = 2.0,
    ) -> None:
        super().__init__(
            timeout_seconds=timeout_seconds,
            max_retries=max_retries,
            retry_backoff_base=retry_backoff_base,
        )
        self.api_key = (
            api_key if api_key is not None else os.getenv("OPENROUTER_API_KEY", "")
        ).strip()

    def is_configured(self) -> bool:
        return bool(self.api_key)

    def list_models(self) -> tuple[list[str], str | None]:
        # OpenRouter's /models endpoint is publicly readable even without a key
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        try:
            resp = requests.get(
                f"{self.BASE_URL}/models",
                headers=headers,
                timeout=min(15, self.timeout_seconds),
            )
            if resp.status_code != 200:
                return [], f"OpenRouter list_models HTTP {resp.status_code}"
            items = resp.json().get("data", [])
            ids = [str(m.get("id")) for m in items if m.get("id")]
            # openrouter/free is a built-in router alias accepted by chat/completions
            if "openrouter/free" not in ids:
                ids.append("openrouter/free")
            return ids, None
        except Exception as exc:
            return [], f"OpenRouter list_models error: {exc}"

    def raw_generate(
        self,
        *,
        model: str,
        system_prompt: str,
        user_prompt: str,
    ) -> tuple[bool, str, str | None, int, int, int, str | None]:
        if not self.is_configured():
            return False, "", None, 0, 0, 0, "OPENROUTER_API_KEY is not set"

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://solvenation.local",
            "X-Title": "Solvenation Pipeline",
        }
        body = {
            "model": model,
            "temperature": 0.0,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }

        last_err = "Unknown OpenRouter error"
        for attempt in range(self.max_retries + 1):
            t0 = time.monotonic()
            try:
                resp = requests.post(
                    f"{self.BASE_URL}/chat/completions",
                    headers=headers,
                    json=body,
                    timeout=self.timeout_seconds,
                )
                latency_ms = int((time.monotonic() - t0) * 1000)

                if resp.status_code == 200:
                    data = resp.json()
                    actual_model = str(data.get("model") or model)
                    usage = data.get("usage") or {}
                    in_tok = int(usage.get("prompt_tokens") or 0)
                    out_tok = int(usage.get("completion_tokens") or 0)
                    choices = data.get("choices") or []
                    if not choices:
                        return False, "", actual_model, latency_ms, in_tok, out_tok, "OpenRouter returned no choices"
                    content = str(choices[0].get("message", {}).get("content") or "")
                    return True, content, actual_model, latency_ms, in_tok, out_tok, None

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
