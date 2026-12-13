import pytest

from app.providers import ProviderConfig, provider_from_payload


def test_deepseek_preset_supplies_the_openai_compatible_endpoint():
    provider = provider_from_payload({"kind": "deepseek", "model": "deepseek-chat", "api_key": "test"})

    assert provider.base_url == "https://api.deepseek.com/v1"
    assert provider.model == "deepseek-chat"


def test_custom_provider_requires_a_https_or_localhost_base_url():
    with pytest.raises(ValueError, match="base_url"):
        provider_from_payload({"kind": "custom", "model": "team-model", "api_key": "test", "base_url": "ftp://bad"})


def test_provider_never_serializes_its_api_key():
    provider = ProviderConfig(kind="custom", model="team-model", api_key="private", base_url="https://llm.example.com/v1")

    assert provider.public_dict() == {"kind": "custom", "model": "team-model", "base_url": "https://llm.example.com/v1", "purpose": "chat"}


def test_provider_accepts_rerank_purpose():
    provider = provider_from_payload({"kind": "tongyi", "model": "qwen3-rerank", "api_key": "key", "base_url": "https://dashscope.aliyuncs.com/api/v1/services/rerank/text-rerank", "purpose": "rerank"})

    assert provider.purpose == "rerank"
