from pathlib import Path

from app.knowledge import KnowledgeDocument, SQLiteKnowledgeBase


def test_sqlite_knowledge_survives_restart(tmp_path: Path):
    database = tmp_path / "knowledge.db"
    SQLiteKnowledgeBase(database).upsert(
        KnowledgeDocument(
            id="doc-1",
            title="SEO feature rules",
            text="Feature pages omit selling points and follow the approved template.",
            metadata={"source": "upload"},
        )
    )

    results = SQLiteKnowledgeBase(database).search("feature template")

    assert results[0]["document_id"] == "doc-1"
    assert "omit selling points" in results[0]["text"]
