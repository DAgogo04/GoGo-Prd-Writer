import sqlite3
from pathlib import Path

from app.intake import DEFAULT_INTAKE_PROMPT


class AgentSettingsStore:
    def __init__(self, database: Path) -> None:
        self._database = database
        self._database.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(
                "CREATE TABLE IF NOT EXISTS agent_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
            )

    def intake_prompt(self) -> str:
        with self._connect() as connection:
            row = connection.execute("SELECT value FROM agent_settings WHERE key = 'intake_prompt'").fetchone()
        return str(row[0]) if row else DEFAULT_INTAKE_PROMPT

    def set_intake_prompt(self, prompt: str) -> str:
        with self._connect() as connection:
            connection.execute(
                "INSERT INTO agent_settings(key, value) VALUES ('intake_prompt', ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (prompt,),
            )
        return prompt

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self._database)
