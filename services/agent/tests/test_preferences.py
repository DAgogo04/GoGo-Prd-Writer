from pathlib import Path

from app.preferences import PreferenceStore


def test_confirmed_preferences_persist_and_can_be_recalled(tmp_path: Path):
    database = tmp_path / "memory.db"
    store = PreferenceStore(database)
    saved = store.save("SEO feature pages do not include selling points", scope="seo", confirmed=True)

    recalled = PreferenceStore(database).confirmed()

    assert recalled == [{"id": saved["id"], "text": "SEO feature pages do not include selling points", "scope": "seo", "confirmed": True}]
