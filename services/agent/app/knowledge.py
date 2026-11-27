import re
from dataclasses import dataclass


@dataclass(frozen=True)
class KnowledgeDocument:
    id: str
    title: str
    text: str
    metadata: dict[str, str]


def _terms(value: str) -> set[str]:
    return {term for term in re.findall(r"[a-z0-9]+", value.lower()) if len(term) > 2}


class KnowledgeBase:
    """In-memory development backend; replace with pgvector in production."""

    def __init__(self) -> None:
        self._documents: dict[str, KnowledgeDocument] = {}

    def upsert(self, document: KnowledgeDocument) -> None:
        self._documents[document.id] = document

    def search(self, query: str, limit: int = 5) -> list[dict[str, str]]:
        query_terms = _terms(query)
        ranked: list[tuple[int, KnowledgeDocument]] = []
        for document in self._documents.values():
            score = len(query_terms & _terms(f"{document.title} {document.text}"))
            if score:
                ranked.append((score, document))
        ranked.sort(key=lambda item: (-item[0], item[1].id))
        return [
            {
                "id": f"{document.id}:0",
                "document_id": document.id,
                "title": document.title,
                "text": document.text,
            }
            for _, document in ranked[:limit]
        ]
