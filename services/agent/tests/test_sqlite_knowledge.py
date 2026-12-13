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


def test_sqlite_knowledge_prefers_semantically_closest_document(tmp_path: Path):
    store = SQLiteKnowledgeBase(tmp_path / "knowledge.db")
    store.upsert(KnowledgeDocument(id="billing", title="Billing", text="Invoice workflow", metadata={}), embedding=[0.0, 1.0])
    store.upsert(KnowledgeDocument(id="checkout", title="Checkout", text="Guest payment flow", metadata={}), embedding=[1.0, 0.0])

    results = store.search("unrelated wording", query_embedding=[0.9, 0.1])

    assert results[0]["id"] == "checkout:0"


def test_sqlite_knowledge_falls_back_to_keywords_when_no_vector_exists(tmp_path: Path):
    store = SQLiteKnowledgeBase(tmp_path / "knowledge.db")
    store.upsert(KnowledgeDocument(id="checkout", title="Checkout", text="Returning customer payment", metadata={}))

    assert store.search("checkout", query_embedding=[1.0, 0.0])[0]["id"] == "checkout:0"


def test_sqlite_knowledge_lists_indexed_documents(tmp_path: Path):
    store = SQLiteKnowledgeBase(tmp_path / "knowledge.db")
    store.upsert(KnowledgeDocument(id="checkout", title="Checkout", text="Payment flow", metadata={"source": "upload"}))

    assert store.documents() == [KnowledgeDocument(id="checkout", title="Checkout", text="Payment flow", metadata={"source": "upload"})]
