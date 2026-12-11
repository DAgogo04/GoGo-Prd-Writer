from fastapi.testclient import TestClient

from app.api import create_app
from app.knowledge import KnowledgeBase, KnowledgeDocument
from app.provider_registry import ProviderRegistry
from app.providers import provider_from_payload
from app.preferences import PreferenceStore
from app.run_history import RunHistoryStore


def test_health_reports_service_ready():
    client = TestClient(create_app())

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_run_api_returns_questions_before_generating_a_prd():
    client = TestClient(create_app(agent_token="test-token"))

    unauthenticated = client.post("/v1/runs", json={"problem": "Improve checkout conversion"})
    response = client.post(
        "/v1/runs",
        json={"problem": "Improve checkout conversion"},
        headers={"X-Internal-Token": "test-token"},
    )

    assert unauthenticated.status_code == 401
    assert response.status_code == 200
    assert response.json()["status"] == "awaiting_input"
    assert response.json()["questions"] == [
        "Who is the primary user for this requirement?",
        "Which measurable success metric should this requirement improve?",
    ]
    assert response.json()["next_step"] == "collect_requirements"


def test_complete_chat_brief_generates_a_draft_when_no_document_matches(tmp_path):
    client = TestClient(
        create_app(
            agent_token="test-token",
            knowledge_base=KnowledgeBase(),
            preference_store=PreferenceStore(tmp_path / "preferences.db"),
        )
    )

    response = client.post(
        "/v1/runs",
        json={"problem": "Improve checkout", "users": "Returning customers", "metric": "Conversion"},
        headers={"X-Internal-Token": "test-token"},
    )

    assert response.status_code == 200
    assert response.json()["status"] == "review_required"
    assert response.json()["evidence_ids"] == ["brief:0"]


def test_document_api_indexes_source_and_uses_it_for_a_grounded_run(tmp_path):
    client = TestClient(create_app(agent_token="test-token", knowledge_base=KnowledgeBase(), preference_store=PreferenceStore(tmp_path / "preferences.db")))
    headers = {"X-Internal-Token": "test-token"}

    indexed = client.post(
        "/v1/documents",
        json={
            "id": "checkout-prd",
            "title": "Checkout",
            "text": "One-click checkout reduced abandonment for returning customers.",
            "metadata": {"source_format": "md"},
        },
        headers=headers,
    )
    result = client.post(
        "/v1/runs",
        json={
            "problem": "Reduce checkout abandonment",
            "users": "Returning customers",
            "metric": "Checkout conversion",
        },
        headers=headers,
    )

    assert indexed.status_code == 201
    assert result.json()["status"] == "review_required"
    assert result.json()["evidence_ids"] == ["checkout-prd:0"]


def test_run_uses_active_embedding_provider_for_semantic_retrieval(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "secret")
    registry.save_verified("embedding", provider_from_payload({"kind": "custom", "model": "embedding-model", "api_key": "key", "base_url": "https://ai.company.test/v1", "purpose": "embedding"}))

    class FakeEmbeddings:
        def embed(self, provider, text):
            return [1.0, 0.0] if "checkout" in text.lower() else [0.0, 1.0]

    knowledge = KnowledgeBase()
    knowledge.upsert(KnowledgeDocument(id="checkout", title="Payments", text="Company payment flow", metadata={}), embedding=[1.0, 0.0])
    knowledge.upsert(KnowledgeDocument(id="other", title="Other", text="Unrelated flow", metadata={}), embedding=[0.0, 1.0])
    client = TestClient(create_app(agent_token="secret", knowledge_base=knowledge, provider_registry=registry, embedding_client=FakeEmbeddings()))

    result = client.post("/v1/runs", headers={"X-Internal-Token": "secret"}, json={"problem": "checkout experience", "users": "Buyer", "metric": "conversion"})

    assert result.json()["evidence_ids"][0] == "checkout:0"


def test_markdown_upload_is_parsed_and_immediately_searchable(tmp_path):
    client = TestClient(create_app(agent_token="test-token", knowledge_base=KnowledgeBase(), preference_store=PreferenceStore(tmp_path / "preferences.db")))
    headers = {"X-Internal-Token": "test-token"}

    uploaded = client.post(
        "/v1/documents/upload",
        files={"file": ("checkout.md", b"# Checkout rules\n\nReturning customers use one-click checkout.", "text/markdown")},
        headers=headers,
    )
    result = client.post(
        "/v1/runs",
        json={"problem": "One-click checkout for returning customers", "users": "Returning customers", "metric": "Conversion"},
        headers=headers,
    )

    assert uploaded.status_code == 201
    assert uploaded.json()["title"] == "Checkout rules"
    assert result.json()["status"] == "review_required"
    assert result.json()["evidence_ids"] == [f"{uploaded.json()['id']}:0"]


def test_provider_configuration_is_encrypted_and_never_returns_key(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    client = TestClient(create_app(agent_token="secret", provider_registry=registry))

    saved = client.post(
        "/v1/providers",
        headers={"X-Internal-Token": "secret"},
        json={
            "id": "deepseek-main",
            "kind": "deepseek",
            "model": "deepseek-chat",
            "api_key": "sk-private",
            "base_url": "https://api.deepseek.com/v1",
        },
    )
    listed = client.get("/v1/providers", headers={"X-Internal-Token": "secret"})

    assert saved.status_code == 201
    assert listed.status_code == 200
    assert listed.json() == [
        {
            "id": "deepseek-main",
            "kind": "deepseek",
            "model": "deepseek-chat",
            "base_url": "https://api.deepseek.com/v1",
            "purpose": "chat",
            "verified": False,
            "active": False,
        }
    ]


def test_provider_configuration_rejects_insecure_remote_urls(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    client = TestClient(create_app(agent_token="secret", provider_registry=registry))

    response = client.post(
        "/v1/providers",
        headers={"X-Internal-Token": "secret"},
        json={
            "id": "unsafe",
            "kind": "custom",
            "model": "model",
            "api_key": "key",
            "base_url": "http://example.com/v1",
        },
    )

    assert response.status_code == 422


def test_provider_verification_activates_a_saved_provider(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")

    class FakeGenerator:
        def verify(self, provider):
            assert provider.api_key == "key"

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, model_client=FakeGenerator()))
    headers = {"X-Internal-Token": "secret"}
    saved = client.post(
        "/v1/providers",
        headers=headers,
        json={"id": "company", "kind": "custom", "model": "model", "api_key": "key", "base_url": "https://ai.company.test/v1"},
    )
    verified = client.post("/v1/providers/company/verify", headers=headers)

    assert saved.status_code == 201
    assert verified.status_code == 200
    assert verified.json()["active"] is True


def test_run_uses_selected_saved_provider(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save("company", provider_from_payload({"kind": "custom", "model": "model", "api_key": "key", "base_url": "https://ai.company.test/v1"}))

    class FakeGenerator:
        def generate(self, provider, state, template):
            assert provider.api_key == "key"
            assert template == "seo-feature"
            return "# Company generated PRD"

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, model_client=FakeGenerator()))
    response = client.post(
        "/v1/runs",
        headers={"X-Internal-Token": "secret"},
        json={"problem": "Feature", "users": "SEO PM", "metric": "Traffic", "evidence": [{"id": "source", "text": "rules"}], "provider_id": "company", "template": "seo-feature"},
    )

    assert response.status_code == 200
    assert response.json()["draft"] == "# Company generated PRD"


def test_history_api_lists_completed_runs(tmp_path):
    history = RunHistoryStore(tmp_path / "history.db")
    history.save("Checkout", "# PRD", "review_required", "standard")
    client = TestClient(create_app(agent_token="secret", run_history=history))

    response = client.get("/v1/history", headers={"X-Internal-Token": "secret"})

    assert response.status_code == 200
    assert response.json()[0]["problem"] == "Checkout"


def test_preference_api_deletes_confirmed_memory(tmp_path):
    preferences = PreferenceStore(tmp_path / "preferences.db")
    saved = preferences.save("No selling points")
    client = TestClient(create_app(agent_token="secret", preference_store=preferences))

    deleted = client.delete(f"/v1/preferences/{saved['id']}", headers={"X-Internal-Token": "secret"})
    listed = client.get("/v1/preferences", headers={"X-Internal-Token": "secret"})

    assert deleted.status_code == 204
    assert listed.json() == []
