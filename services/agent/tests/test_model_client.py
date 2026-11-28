from app.model_client import OpenAICompatibleClient
from app.providers import ProviderConfig


def test_openai_compatible_client_uses_selected_provider_and_template():
    captured = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {"choices": [{"message": {"content": "# Generated PRD"}}]}

    def fake_post(url, **kwargs):
        captured.update({"url": url, **kwargs})
        return FakeResponse()

    client = OpenAICompatibleClient(post=fake_post)
    result = client.generate(
        ProviderConfig("custom", "company-model", "secret", "https://ai.company.test/v1"),
        {"problem": "Write a feature page", "users": "SEO PM", "metric": "Traffic", "evidence": []},
        "seo-feature",
    )

    assert result == "# Generated PRD"
    assert captured["url"] == "https://ai.company.test/v1/chat/completions"
    assert captured["headers"]["Authorization"] == "Bearer secret"
    assert captured["json"]["model"] == "company-model"
    assert "omit a selling-points section" in captured["json"]["messages"][0]["content"]


def test_openai_compatible_client_verifies_a_provider_without_returning_the_key():
    captured = {}

    class FakeResponse:
        def raise_for_status(self):
            return None

    def fake_post(url, **kwargs):
        captured.update({"url": url, **kwargs})
        return FakeResponse()

    OpenAICompatibleClient(post=fake_post).verify(
        ProviderConfig("custom", "company-model", "secret", "https://ai.company.test/v1")
    )

    assert captured["url"] == "https://ai.company.test/v1/chat/completions"
    assert captured["headers"]["Authorization"] == "Bearer secret"
    assert captured["json"]["max_tokens"] == 1
