import sqlite3
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4


class RunHistoryStore:
    def __init__(self, database: str | Path) -> None:
        self.database = Path(database)
        self.database.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(
                """
                create table if not exists run_history (
                    id text primary key,
                    problem text not null,
                    draft text not null,
                    status text not null,
                    template text not null,
                    created_at text not null
                )
                """
            )

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.database)

    def save(self, problem: str, draft: str, status: str, template: str) -> dict[str, str]:
        item = {
            "id": str(uuid4()),
            "problem": problem,
            "draft": draft,
            "status": status,
            "template": template,
            "created_at": datetime.now(UTC).isoformat(),
        }
        with self._connect() as connection:
            connection.execute(
                "insert into run_history (id, problem, draft, status, template, created_at) values (?, ?, ?, ?, ?, ?)",
                tuple(item.values()),
            )
        return item

    def list(self, limit: int = 50) -> list[dict[str, str]]:
        with self._connect() as connection:
            rows = connection.execute(
                "select id, problem, draft, status, template, created_at from run_history order by created_at desc, rowid desc limit ?",
                (limit,),
            ).fetchall()
        fields = ("id", "problem", "draft", "status", "template", "created_at")
        return [dict(zip(fields, row, strict=True)) for row in rows]
