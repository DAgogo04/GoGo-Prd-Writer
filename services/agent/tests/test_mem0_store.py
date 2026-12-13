from app.memory import Mem0PreferenceStore


def test_mem0_store_tests_the_configured_client_connection():
    calls = []

    class FakeClient:
        def search(self, query, **kwargs):
            calls.append((query, kwargs))
            return {"results": []}

    store = Mem0PreferenceStore(FakeClient())

    assert store.test_connection() is True
    assert calls == [("connection check", {"user_id": "prd-writer"})]
