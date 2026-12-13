import sqlite3
from pathlib import Path
from uuid import uuid4


class PreferenceStore:
    """Auditable local memory: only confirmed preferences are recalled."""

    def __init__(self, database: str | Path) -> None:
        self.database = Path(database)
        self.database.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as connection:
            connection.execute(
                """
                create table if not exists preferences (
                    id text primary key,
                    text text not null,
                    scope text not null,
                    confirmed integer not null
                )
                """
            )
            connection.execute(
                "CREATE TABLE IF NOT EXISTS deleted_preferences (text TEXT NOT NULL, scope TEXT NOT NULL, PRIMARY KEY(text, scope))"
            )

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.database)

    def save(self, text: str, scope: str = "global", confirmed: bool = True) -> dict[str, object]:
        preference_id = str(uuid4())
        with self._connect() as connection:
            connection.execute("delete from deleted_preferences where text = ? and scope = ?", (text.strip(), scope.strip() or "global"))
            connection.execute(
                "insert into preferences (id, text, scope, confirmed) values (?, ?, ?, ?)",
                (preference_id, text.strip(), scope.strip() or "global", int(confirmed)),
            )
        return {"id": preference_id, "text": text.strip(), "scope": scope.strip() or "global", "confirmed": confirmed}

    def confirmed(self) -> list[dict[str, object]]:
        with self._connect() as connection:
            rows = connection.execute(
                "select id, text, scope, confirmed from preferences where confirmed = 1 order by rowid"
            ).fetchall()
        return [{"id": item[0], "text": item[1], "scope": item[2], "confirmed": bool(item[3])} for item in rows]

    def deleted_texts(self) -> set[str]:
        with self._connect() as connection:
            rows = connection.execute("select text from deleted_preferences").fetchall()
        return {str(row[0]) for row in rows}

    def delete(self, preference_id: str) -> None:
        with self._connect() as connection:
            row = connection.execute("select text, scope from preferences where id = ?", (preference_id,)).fetchone()
            if row:
                connection.execute(
                    "insert or ignore into deleted_preferences(text, scope) values (?, ?)", (row[0], row[1])
                )
            connection.execute("delete from preferences where id = ?", (preference_id,))
