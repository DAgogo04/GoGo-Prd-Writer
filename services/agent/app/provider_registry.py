import base64
import hashlib
import sqlite3
from pathlib import Path

from cryptography.fernet import Fernet

from app.providers import ProviderConfig


class ProviderRegistry:
    """Encrypted, local persistence for user-supplied model credentials."""

    def __init__(self, database: str | Path, encryption_secret: str) -> None:
        if not encryption_secret.strip():
            raise ValueError("an encryption secret is required")
        self.database = Path(database)
        self.database.parent.mkdir(parents=True, exist_ok=True)
        key = base64.urlsafe_b64encode(hashlib.sha256(encryption_secret.encode()).digest())
        self._cipher = Fernet(key)
        with self._connect() as connection:
            connection.execute(
                """
                create table if not exists providers (
                    id text primary key,
                    kind text not null,
                    model text not null,
                    base_url text not null,
                    encrypted_api_key text not null
                )
                """
            )

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.database)

    def save(self, provider_id: str, config: ProviderConfig) -> None:
        encrypted = self._cipher.encrypt(config.api_key.encode()).decode()
        with self._connect() as connection:
            connection.execute(
                """
                insert into providers (id, kind, model, base_url, encrypted_api_key)
                values (?, ?, ?, ?, ?)
                on conflict(id) do update set
                    kind = excluded.kind,
                    model = excluded.model,
                    base_url = excluded.base_url,
                    encrypted_api_key = excluded.encrypted_api_key
                """,
                (provider_id, config.kind, config.model, config.base_url, encrypted),
            )

    def get(self, provider_id: str) -> ProviderConfig:
        with self._connect() as connection:
            row = connection.execute(
                "select kind, model, base_url, encrypted_api_key from providers where id = ?",
                (provider_id,),
            ).fetchone()
        if not row:
            raise KeyError(provider_id)
        kind, model, base_url, encrypted = row
        return ProviderConfig(
            kind=kind,
            model=model,
            base_url=base_url,
            api_key=self._cipher.decrypt(encrypted.encode()).decode(),
        )

    def list_public(self) -> list[dict[str, str]]:
        with self._connect() as connection:
            rows = connection.execute(
                "select id, kind, model, base_url from providers order by id"
            ).fetchall()
        return [
            {"id": provider_id, "kind": kind, "model": model, "base_url": base_url}
            for provider_id, kind, model, base_url in rows
        ]
