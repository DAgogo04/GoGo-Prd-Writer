from app.knowledge import KnowledgeDocument
from app.llama_rag import LlamaIndexRetriever
from app.providers import ProviderConfig


def test_llama_index_retriever_returns_the_top_historical_prd():
    captured = {}

    class FakeNode:
        def __init__(self):
            self.node = type("Node", (), {"text": "Checkout PRD", "metadata": {"document_id": "checkout", "title": "Checkout"}})()

    class FakeIndex:
        def as_retriever(self, similarity_top_k):
            captured["limit"] = similarity_top_k
            return type("Retriever", (), {"retrieve": lambda _, query: [FakeNode()]})()

    def index_factory(documents, provider):
        captured["documents"] = documents
        captured["provider"] = provider
        return FakeIndex()

    retriever = LlamaIndexRetriever(index_factory=index_factory)
    results = retriever.search(
        [KnowledgeDocument(id="checkout", title="Checkout", text="Checkout PRD", metadata={})],
        "one click payment",
        ProviderConfig("custom", "embedding", "key", "https://ai.company.test/v1", purpose="embedding"),
    )

    assert results == [{"id": "checkout:0", "document_id": "checkout", "title": "Checkout", "text": "Checkout PRD"}]
    assert captured["limit"] == 5
