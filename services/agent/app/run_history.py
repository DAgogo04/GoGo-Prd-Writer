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

            if "prototype_png" not in {r[1] for r in connection.execute("pragma table_info(run_history)")}:
                connection.execute("alter table run_history add column prototype_png text not null default ''")

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.database)

    def save(self, problem: str, draft: str, status: str, template: str, prototype_png: str = "") -> dict[str, str]:
        item = {
            "id": str(uuid4()),
            "problem": problem,
            "draft": draft,
            "status": status,
            "template": template,
            "prototype_png": prototype_png,
            "created_at": datetime.now(UTC).isoformat(),
        }
        with self._connect() as connection:
            connection.execute(
                "insert into run_history (id, problem, draft, status, template, prototype_png, created_at) values (?, ?, ?, ?, ?, ?, ?)",
                tuple(item.values()),
            )
        return item

    def list(self, limit: int = 50) -> list[dict[str, str]]:
        with self._connect() as connection:
            rows = connection.execute(
                "select id, problem, draft, status, template, prototype_png, created_at from run_history order by created_at desc, rowid desc limit ?",
                (limit,),
            ).fetchall()
        fields = ("id", "problem", "draft", "status", "template", "prototype_png", "created_at")
        return [dict(zip(fields, row, strict=True)) for row in rows]

    def update(self, run_id: str, draft: str, png: str) -> bool:
        with self._connect() as connection:
            return connection.execute(
                "update run_history set draft = ?, prototype_png = ? where id = ?", (draft, png, run_id)
            ).rowcount == 1
