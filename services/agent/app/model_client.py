import json
from typing import Any, Callable

import httpx

from app.providers import ProviderConfig


TEMPLATE_RULES = {
    "standard": "Use a standard feature PRD with background, goals, scope, user stories, acceptance criteria, metrics, risks, and open questions.",
    "seo-feature": "Write an SEO feature-page PRD and omit a selling-points section unless the supplied evidence explicitly requires one.",
    "experiment": "Write an experiment PRD with hypothesis, variants, guardrails, sample assumptions, metrics, and rollout criteria.",
}


class OpenAICompatibleClient:
    def __init__(self, post: Callable[..., Any] = httpx.post) -> None:
        self._post = post

    def generate(self, provider: ProviderConfig, state: dict[str, Any], template: str) -> str:
        instruction = TEMPLATE_RULES.get(template, TEMPLATE_RULES["standard"])
        evidence = json.dumps(state.get("evidence", []), ensure_ascii=False)
        response = self._post(
            f"{provider.base_url}/chat/completions",
            headers={"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"},
            json={
                "model": provider.model,
                "temperature": 0.2,
                "messages": [
                    {"role": "system", "content": f"You are a senior product manager. {instruction} Ground every claim in supplied evidence; label assumptions and write Markdown."},
                    {"role": "user", "content": f"Problem: {state.get('problem', '')}\nUsers: {state.get('users', '')}\nMetric: {state.get('metric', '')}\nEvidence: {evidence}"},
                ],
            },
            timeout=60,
        )
        response.raise_for_status()
        return str(response.json()["choices"][0]["message"]["content"])

    def verify(self, provider: ProviderConfig) -> None:
        response = self._post(
            f"{provider.base_url}/chat/completions",
            headers={"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"},
            json={"model": provider.model, "messages": [{"role": "user", "content": "ping"}], "max_tokens": 1},
            timeout=20,
        )
        response.raise_for_status()
