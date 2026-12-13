from typing import Any, Callable

import httpx

from app.providers import ProviderConfig


class TongyiRerankClient:
    def __init__(self, post: Callable[..., Any] = httpx.post) -> None:
        self._post = post

    def rerank(self, provider: ProviderConfig, query: str, documents: list[dict[str, Any]], limit: int = 5) -> list[dict[str, Any]]:
        response = self._post(
            provider.base_url,
            headers={"Authorization": f"Bearer {provider.api_key}", "Content-Type": "application/json"},
            json={"model": provider.model, "input": {"query": query, "documents": [str(document["text"]) for document in documents]}, "parameters": {"top_n": limit, "return_documents": False}},
            timeout=30,
        )
        response.raise_for_status()
        results = response.json().get("output", {}).get("results", [])
        return [documents[int(item["index"])] for item in results if isinstance(item.get("index"), int) and 0 <= item["index"] < len(documents)]
