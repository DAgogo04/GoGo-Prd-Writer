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
                    encrypted_api_key text not null,
                    purpose text not null default 'chat',
                    verified integer not null default 0,
                    active integer not null default 0
                )
                """
            )
            columns = {row[1] for row in connection.execute("pragma table_info(providers)")}
            if "purpose" not in columns:
                connection.execute("alter table providers add column purpose text not null default 'chat'")
            if "verified" not in columns:
                connection.execute("alter table providers add column verified integer not null default 0")
            if "active" not in columns:
                connection.execute("alter table providers add column active integer not null default 0")

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.database)

    def save(self, provider_id: str, config: ProviderConfig) -> None:
        encrypted = self._cipher.encrypt(config.api_key.encode()).decode()
        with self._connect() as connection:
            connection.execute(
                """
                insert into providers (id, kind, model, base_url, encrypted_api_key, purpose, verified, active)
                values (?, ?, ?, ?, ?, ?, 0, 0)
                on conflict(id) do update set
                    kind = excluded.kind,
                    model = excluded.model,
                    base_url = excluded.base_url,
                    encrypted_api_key = excluded.encrypted_api_key,
                    purpose = excluded.purpose,
                    verified = 0,
                    active = 0
                """,
                (provider_id, config.kind, config.model, config.base_url, encrypted, config.purpose),
            )

    def save_verified(self, provider_id: str, config: ProviderConfig) -> dict[str, object]:
        self.save(provider_id, config)
        return self.mark_verified(provider_id)

    def mark_verified(self, provider_id: str) -> dict[str, object]:
        with self._connect() as connection:
            row = connection.execute("select purpose from providers where id = ?", (provider_id,)).fetchone()
            if not row:
                raise KeyError(provider_id)
            purpose = row[0]
            connection.execute("update providers set active = 0 where purpose = ?", (purpose,))
            connection.execute("update providers set verified = 1, active = 1 where id = ?", (provider_id,))
        return next(item for item in self.list_public() if item["id"] == provider_id)

    def get(self, provider_id: str) -> ProviderConfig:
        with self._connect() as connection:
            row = connection.execute(
                "select kind, model, base_url, encrypted_api_key, purpose from providers where id = ?",
                (provider_id,),
            ).fetchone()
        if not row:
            raise KeyError(provider_id)
        kind, model, base_url, encrypted, purpose = row
        return ProviderConfig(
            kind=kind,
            model=model,
            base_url=base_url,
            api_key=self._cipher.decrypt(encrypted.encode()).decode(),
            purpose=purpose,
        )

    def active(self, purpose: str = "chat") -> ProviderConfig | None:
        with self._connect() as connection:
            row = connection.execute("select id from providers where purpose = ? and active = 1", (purpose,)).fetchone()
        return self.get(row[0]) if row else None

    def list_public(self) -> list[dict[str, str]]:
        with self._connect() as connection:
            rows = connection.execute(
                "select id, kind, model, base_url, purpose, verified, active from providers order by id"
            ).fetchall()
        return [
            {"id": provider_id, "kind": kind, "model": model, "base_url": base_url, "purpose": purpose, "verified": bool(verified), "active": bool(active)}
            for provider_id, kind, model, base_url, purpose, verified, active in rows
        ]
