from typing import Any, Callable

import httpx

from app.providers import ProviderConfig


class OpenAICompatibleEmbeddingClient:
    def __init__(self, post: Callable[..., Any] = httpx.post) -> None:
        self._post = post

    def embed(self, provider: ProviderConfig, text: str) -> list[float]:
        response = self._post(
            f"{provider.base_url}/embeddings",
            headers={"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"},
            json={"model": provider.model, "input": text},
            timeout=30,
        )
        response.raise_for_status()
        values = response.json()["data"][0]["embedding"]
        if not isinstance(values, list) or not values:
            raise ValueError("Embedding response did not contain a vector")
        return [float(value) for value in values]
