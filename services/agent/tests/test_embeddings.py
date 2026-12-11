from app.embeddings import OpenAICompatibleEmbeddingClient
from app.providers import ProviderConfig


def test_embedding_client_posts_to_the_selected_openai_compatible_endpoint():
    captured = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"data": [{"embedding": [0.1, 0.2]}]}

    def fake_post(url, **kwargs):
        captured.update({"url": url, **kwargs})
        return FakeResponse()

    vector = OpenAICompatibleEmbeddingClient(post=fake_post).embed(
        ProviderConfig("custom", "text-embedding-3-small", "secret", "https://ai.company.test/v1", purpose="embedding"),
        "checkout conversion",
    )

    assert vector == [0.1, 0.2]
    assert captured["url"] == "https://ai.company.test/v1/embeddings"
    assert captured["headers"]["Authorization"] == "Bearer secret"
    assert captured["json"] == {"model": "text-embedding-3-small", "input": "checkout conversion"}
