from pathlib import Path

from app.run_history import RunHistoryStore


def test_run_history_persists_newest_first(tmp_path: Path):
    database = tmp_path / "history.db"
    store = RunHistoryStore(database)
    first = store.save("Checkout", "# Checkout PRD", "review_required", "standard")
    second = store.save("SEO page", "# SEO PRD", "review_required", "seo-feature")

    items = RunHistoryStore(database).list()

    assert [item["id"] for item in items] == [second["id"], first["id"]]
    assert items[0]["problem"] == "SEO page"
    assert items[0]["template"] == "seo-feature"
