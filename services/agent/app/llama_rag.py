from collections.abc import Callable

from app.knowledge import KnowledgeDocument
from app.providers import ProviderConfig


class LlamaIndexRetriever:
    def __init__(self, index_factory: Callable[[list[KnowledgeDocument], ProviderConfig], object] | None = None) -> None:
        self._index_factory = index_factory or self._create_index

    def search(self, documents: list[KnowledgeDocument], query: str, provider: ProviderConfig, limit: int = 5) -> list[dict[str, str]]:
        if not documents:
            return []
        index = self._index_factory(documents, provider)
        nodes = index.as_retriever(similarity_top_k=limit).retrieve(query)
        results: list[dict[str, str]] = []
        for node_with_score in nodes:
            node = node_with_score.node
            metadata = node.metadata
            document_id = str(metadata.get("document_id", ""))
            results.append({"id": f"{document_id}:0", "document_id": document_id, "title": str(metadata.get("title", "")), "text": str(node.text)})
        return results

    @staticmethod
    def _create_index(documents: list[KnowledgeDocument], provider: ProviderConfig) -> object:
        try:
            from llama_index.core import Document, VectorStoreIndex
            from llama_index.embeddings.openai_like import OpenAILikeEmbedding
        except ImportError as error:
            raise RuntimeError("LlamaIndex is not installed") from error
        embedding = OpenAILikeEmbedding(model_name=provider.model, api_key=provider.api_key, api_base=provider.base_url)
        source_documents = [Document(text=item.text, metadata={"document_id": item.id, "title": item.title, **item.metadata}) for item in documents]
        return VectorStoreIndex.from_documents(source_documents, embed_model=embedding)
