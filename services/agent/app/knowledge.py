import re
import json
import sqlite3
import math
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class KnowledgeDocument:
    id: str
    title: str
    text: str
    metadata: dict[str, str]


def _terms(value: str) -> set[str]:
    latin_terms = {term for term in re.findall(r"[a-z0-9]+", value.lower()) if len(term) > 2}
    chinese = "".join(re.findall(r"[\u4e00-\u9fff]", value))
    chinese_terms = {chinese[index:index + 2] for index in range(len(chinese) - 1)}
    return latin_terms | chinese_terms


class KnowledgeBase:
    """In-memory development backend; replace with pgvector in production."""

    def __init__(self) -> None:
        self._documents: dict[str, tuple[KnowledgeDocument, list[float] | None]] = {}

    def upsert(self, document: KnowledgeDocument, embedding: list[float] | None = None) -> None:
        self._documents[document.id] = (document, embedding)

    def search(self, query: str, limit: int = 5, query_embedding: list[float] | None = None) -> list[dict[str, str]]:
        if query_embedding:
            semantic = [(_cosine(query_embedding, embedding), document) for document, embedding in self._documents.values() if embedding and len(embedding) == len(query_embedding)]
            if semantic:
                semantic.sort(key=lambda item: (-item[0], item[1].id))
                return [_result(document) for _, document in semantic[:limit]]
        query_terms = _terms(query)
        ranked: list[tuple[int, KnowledgeDocument]] = []
        for document, _ in self._documents.values():
            score = len(query_terms & _terms(f"{document.title} {document.text}"))
            if score:
                ranked.append((score, document))
        ranked.sort(key=lambda item: (-item[0], item[1].id))
        return [_result(document) for _, document in ranked[:limit]]

    def documents(self) -> list[KnowledgeDocument]:
        return [document for document, _ in self._documents.values()]

    def document_summaries(self) -> list[dict[str, str]]:
        return [
            {"id": document.id, "title": document.title, "index_status": "vectorized" if embedding else "keyword"}
            for document, embedding in self._documents.values()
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
                    metadata text not null,
                    embedding text
                )
                """
            )
            columns = {row[1] for row in connection.execute("pragma table_info(documents)")}
            if "embedding" not in columns:
                connection.execute("alter table documents add column embedding text")

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.database)

    def upsert(self, document: KnowledgeDocument, embedding: list[float] | None = None) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                insert into documents (id, title, text, metadata, embedding) values (?, ?, ?, ?, ?)
                on conflict(id) do update set title = excluded.title, text = excluded.text, metadata = excluded.metadata, embedding = excluded.embedding
                """,
                (document.id, document.title, document.text, json.dumps(document.metadata), json.dumps(embedding) if embedding else None),
            )

    def search(self, query: str, limit: int = 5, query_embedding: list[float] | None = None) -> list[dict[str, str]]:
        query_terms = _terms(query)
        with self._connect() as connection:
            rows = connection.execute("select id, title, text, embedding from documents").fetchall()
        if query_embedding:
            semantic: list[tuple[float, str, str, str]] = []
            for document_id, title, text, embedding in rows:
                if not embedding:
                    continue
                vector = json.loads(embedding)
                if len(vector) == len(query_embedding):
                    semantic.append((_cosine(query_embedding, vector), document_id, title, text))
            if semantic:
                semantic.sort(key=lambda item: (-item[0], item[1]))
                return [{"id": f"{document_id}:0", "document_id": document_id, "title": title, "text": text} for _, document_id, title, text in semantic[:limit]]
        ranked = []
        for document_id, title, text, _ in rows:
            score = len(query_terms & _terms(f"{title} {text}"))
            if score:
                ranked.append((score, document_id, title, text))
        ranked.sort(key=lambda item: (-item[0], item[1]))
        return [
            {"id": f"{document_id}:0", "document_id": document_id, "title": title, "text": text}
            for _, document_id, title, text in ranked[:limit]
        ]

    def documents(self) -> list[KnowledgeDocument]:
        with self._connect() as connection:
            rows = connection.execute("select id, title, text, metadata from documents order by id").fetchall()
        return [KnowledgeDocument(id=item[0], title=item[1], text=item[2], metadata=json.loads(item[3])) for item in rows]

    def document_summaries(self) -> list[dict[str, str]]:
        with self._connect() as connection:
            rows = connection.execute("select id, title, embedding from documents order by id").fetchall()
        return [
            {"id": item[0], "title": item[1], "index_status": "vectorized" if item[2] else "keyword"}
            for item in rows
        ]


def _result(document: KnowledgeDocument) -> dict[str, str]:
    return {"id": f"{document.id}:0", "document_id": document.id, "title": document.title, "text": document.text}


def _cosine(left: list[float], right: list[float]) -> float:
    denominator = math.sqrt(sum(value * value for value in left)) * math.sqrt(sum(value * value for value in right))
    return sum(a * b for a, b in zip(left, right)) / denominator if denominator else 0.0
