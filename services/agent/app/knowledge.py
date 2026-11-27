import re
import json
import sqlite3
from dataclasses import dataclass
from pathlib import Path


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


class SQLiteKnowledgeBase(KnowledgeBase):
    """Small-installation RAG store that survives restarts without another service."""

    def __init__(self, database: str | Path) -> None:
        self.database = Path(database)
        self.database.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(
                """
                create table if not exists documents (
                    id text primary key,
                    title text not null,
                    text text not null,
                    metadata text not null
                )
                """
            )

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.database)

    def upsert(self, document: KnowledgeDocument) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                insert into documents (id, title, text, metadata) values (?, ?, ?, ?)
                on conflict(id) do update set title = excluded.title, text = excluded.text, metadata = excluded.metadata
                """,
                (document.id, document.title, document.text, json.dumps(document.metadata)),
            )

    def search(self, query: str, limit: int = 5) -> list[dict[str, str]]:
        query_terms = _terms(query)
        with self._connect() as connection:
            rows = connection.execute("select id, title, text from documents").fetchall()
        ranked = []
        for document_id, title, text in rows:
            score = len(query_terms & _terms(f"{title} {text}"))
            if score:
                ranked.append((score, document_id, title, text))
        ranked.sort(key=lambda item: (-item[0], item[1]))
        return [
            {"id": f"{document_id}:0", "document_id": document_id, "title": title, "text": text}
            for _, document_id, title, text in ranked[:limit]
        ]
