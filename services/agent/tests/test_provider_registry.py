import sqlite3
from pathlib import Path

from app.provider_registry import ProviderRegistry
from app.providers import ProviderConfig


def test_provider_registry_persists_secret_encrypted_and_lists_only_public_fields(tmp_path: Path):
    database = tmp_path / "settings.db"
    registry = ProviderRegistry(database, encryption_secret="test-encryption-secret")
    registry.save(
        "deepseek-main",
        ProviderConfig(
            kind="deepseek",
            model="deepseek-chat",
            api_key="private-api-key",
            base_url="https://api.deepseek.com/v1",
        ),
    )

    assert registry.list_public() == [
        {
            "id": "deepseek-main",
            "kind": "deepseek",
            "model": "deepseek-chat",
            "base_url": "https://api.deepseek.com/v1",
        }
    ]
    assert registry.get("deepseek-main").api_key == "private-api-key"
    raw_secret = sqlite3.connect(database).execute("select encrypted_api_key from providers").fetchone()[0]
    assert "private-api-key" not in raw_secret


def test_provider_registry_rejects_an_empty_encryption_secret(tmp_path: Path):
    try:
        ProviderRegistry(tmp_path / "settings.db", encryption_secret="")
    except ValueError as error:
        assert "encryption" in str(error)
    else:
        raise AssertionError("registry must reject an empty encryption secret")
