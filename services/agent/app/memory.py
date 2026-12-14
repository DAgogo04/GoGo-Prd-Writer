from collections import defaultdict
from typing import Any, Protocol

import httpx


class PreferenceStore(Protocol):
    def remember(self, workspace_id: str, user_id: str, project_id: str, fact: str) -> None: ...


class InMemoryPreferenceStore:
    """Deterministic local store used for development and tests."""

    def __init__(self) -> None:
        self._facts: dict[tuple[str, str, str], list[tuple[str, str]]] = defaultdict(list)

    def remember(
        self,
        workspace_id: str,
        user_id: str,
        project_id: str,
        fact: str,
        status: str = "confirmed",
    ) -> None:
        self._facts[(workspace_id, user_id, project_id)].append((fact, status))

    def recall(self, workspace_id: str, user_id: str, project_id: str) -> list[str]:
        return [fact for fact, _ in self._facts[(workspace_id, user_id, project_id)]]

    def instructions_for(self, workspace_id: str, user_id: str, project_id: str) -> list[str]:
        scoped = self._facts[(workspace_id, user_id, project_id)]
        confirmed = [fact for fact, status in scoped if status == "confirmed"]
        if confirmed:
            return confirmed
        return [
            fact
            for fact, status in self._facts[(workspace_id, user_id, "*")]
            if status == "confirmed"
        ]


class Mem0PreferenceStore:
    """Adapter for Mem0's durable, per-user preference memory."""

    def __init__(self, client: Any) -> None:
        self._client = client

    def test_connection(self) -> bool:
        self._client.search("connection check", filters={"user_id": "prd-writer"})
        return True

    @staticmethod
    def _scope(workspace_id: str, user_id: str) -> str:
        return f"{workspace_id}:{user_id}"

    def remember(self, workspace_id: str, user_id: str, project_id: str, fact: str) -> None:
        self._client.add(
            [{"role": "user", "content": fact}],
            user_id=self._scope(workspace_id, user_id),
            metadata={"workspace_id": workspace_id, "project_id": project_id},
        )

    def search(self, workspace_id: str, user_id: str, project_id: str, query: str) -> list[str]:
        response = self._client.search(
            query,
            filters={"user_id": self._scope(workspace_id, user_id), "project_id": project_id},
        )
        results = response.get("results", response) if isinstance(response, dict) else response
        return [
            item["memory"]
            for item in results
            if item.get("metadata", {}).get("project_id") == project_id
        ]


class Mem0PlatformClient:
    """Small Mem0 Platform client that avoids bringing a second vector stack into the agent image."""

    def __init__(self, api_key: str, post: Any = httpx.post) -> None:
        self._api_key = api_key
        self._post = post

    def _post_json(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        response = self._post(
            f"https://api.mem0.ai/v3/memories/{path}/",
            headers={"Authorization": f"Token {self._api_key}", "Content-Type": "application/json"},
            json=payload,
            timeout=20,
        )
        response.raise_for_status()
        body = response.json()
        return body if isinstance(body, dict) else {"results": body}

    def add(self, messages: list[dict[str, str]], **kwargs: Any) -> dict[str, Any]:
        return self._post_json("add", {"messages": messages, **kwargs})

    def search(self, query: str, **kwargs: Any) -> dict[str, Any]:
        return self._post_json("search", {"query": query, **kwargs})
