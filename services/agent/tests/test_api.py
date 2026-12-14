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


def test_retrieval_phase_returns_sources_without_generating_a_draft(tmp_path):
    knowledge = KnowledgeBase()
    knowledge.upsert(KnowledgeDocument(id="checkout", title="Checkout", text="Checkout notes", metadata={}))
    client = TestClient(create_app(agent_token="test-token", knowledge_base=knowledge, preference_store=PreferenceStore(tmp_path / "preferences.db")))

    response = client.post(
        "/v1/runs",
        json={"problem": "checkout", "users": "Buyer", "metric": "Conversion", "phase": "retrieve"},
        headers={"X-Internal-Token": "test-token"},
    )

    assert response.json() == {"status": "retrieved", "evidence_ids": ["checkout:0"]}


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


def test_uploaded_document_reports_its_retrieval_state_and_is_listed(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "secret")
    registry.save_verified("embedding", provider_from_payload({"kind": "custom", "model": "embed", "api_key": "key", "base_url": "https://ai.company.test/v1", "purpose": "embedding"}))

    class FakeEmbeddings:
        def embed(self, provider, text):
            return [0.1, 0.2]

    client = TestClient(create_app(agent_token="test-token", knowledge_base=KnowledgeBase(), provider_registry=registry, embedding_client=FakeEmbeddings()))
    headers = {"X-Internal-Token": "test-token"}

    uploaded = client.post("/v1/documents/upload", files={"file": ("seo.md", b"# SEO page\n\nKeyword guidance", "text/markdown")}, headers=headers)
    documents = client.get("/v1/documents", headers=headers)

    assert uploaded.json()["index_status"] == "vectorized"
    assert documents.json() == [{"id": uploaded.json()["id"], "title": "SEO page", "index_status": "vectorized"}]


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


def test_embedding_provider_verification_uses_embedding_endpoint(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")

    class FakeEmbeddings:
        def embed(self, provider, text):
            assert provider.purpose == "embedding"
            assert text == "ping"
            return [0.1, 0.2]

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, embedding_client=FakeEmbeddings()))
    headers = {"X-Internal-Token": "secret"}
    client.post(
        "/v1/providers",
        headers=headers,
        json={"id": "embedding", "kind": "custom", "model": "embed", "api_key": "key", "base_url": "https://ai.company.test/v1", "purpose": "embedding"},
    )

    verified = client.post("/v1/providers/embedding/verify", headers=headers)

    assert verified.status_code == 200
    assert verified.json()["active"] is True


def test_memory_provider_verification_uses_mem0_scoped_search(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")

    class FakeMem0:
        def test_connection(self):
            return True

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, mem0_factory=lambda _: FakeMem0()))
    headers = {"X-Internal-Token": "secret"}
    client.post(
        "/v1/providers",
        headers=headers,
        json={"id": "mem0", "kind": "mem0", "model": "mem0", "api_key": "key", "base_url": "https://api.mem0.ai", "purpose": "memory"},
    )

    verified = client.post("/v1/providers/mem0/verify", headers=headers)

    assert verified.status_code == 200
    assert verified.json()["active"] is True


def test_intake_prompt_can_be_saved_and_is_used_for_model_assessment(tmp_path):
    from app.intake import IntakeDecision

    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save_verified("chat", provider_from_payload({"kind": "custom", "model": "model", "api_key": "key", "base_url": "https://ai.company.test/v1"}))

    class FakeGenerator:
        def assess_intake(self, provider, conversation, prompt, source_context=""):
            assert prompt == "只接受完整产品需求"
            return IntakeDecision(status="reject", message="不相关", brief={})

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, model_client=FakeGenerator()))
    headers = {"X-Internal-Token": "secret"}
    saved = client.put("/v1/settings/intake-prompt", headers=headers, json={"prompt": "只接受完整产品需求"})
    streamed = client.post("/v1/runs/stream", headers=headers, json={"conversation": [{"role": "user", "content": "你好"}]})

    assert saved.json() == {"prompt": "只接受完整产品需求"}
    assert "不相关" in streamed.text


def test_preference_save_replicates_to_active_mem0_memory(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save_verified("mem0", provider_from_payload({"kind": "mem0", "model": "mem0", "api_key": "key", "base_url": "https://api.mem0.ai", "purpose": "memory"}))
    remembered = []

    class FakeMem0:
        def test_connection(self):
            return True

        def remember(self, workspace_id, user_id, project_id, fact):
            remembered.append((workspace_id, user_id, project_id, fact))

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, mem0_factory=lambda _: FakeMem0()))
    response = client.post("/v1/preferences", headers={"X-Internal-Token": "secret"}, json={"text": "SEO 页面不写卖点", "scope": "seo"})

    assert response.status_code == 201
    assert remembered == [("local", "local-user", "seo", "SEO 页面不写卖点")]


def test_deleted_preference_is_not_reintroduced_from_mem0(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save_verified("mem0", provider_from_payload({"kind": "mem0", "model": "mem0", "api_key": "key", "base_url": "https://api.mem0.ai", "purpose": "memory"}))
    preferences = PreferenceStore(tmp_path / "preferences.db")
    preference = preferences.save("SEO 页面不写卖点", "standard")
    preferences.delete(str(preference["id"]))

    class FakeMem0:
        def search(self, workspace_id, user_id, project_id, query):
            return ["SEO 页面不写卖点"]

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, preference_store=preferences, mem0_factory=lambda _: FakeMem0()))
    response = client.post("/v1/runs", headers={"X-Internal-Token": "secret"}, json={"problem": "SEO 功能页", "users": "访客", "metric": "流量"})

    assert all(item["text"] != "SEO 页面不写卖点" for item in response.json().get("evidence", []))


def test_mem0_recalls_global_and_template_preferences_for_a_run(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save_verified("mem0", provider_from_payload({"kind": "mem0", "model": "mem0", "api_key": "key", "base_url": "https://api.mem0.ai", "purpose": "memory"}))
    scopes = []

    class FakeMem0:
        def search(self, workspace_id, user_id, project_id, query):
            scopes.append(project_id)
            return ["SEO 页面不写卖点"] if project_id == "seo" else ["文档保持简洁"]

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, mem0_factory=lambda _: FakeMem0()))
    response = client.post("/v1/runs", headers={"X-Internal-Token": "secret"}, json={"problem": "SEO 功能页", "users": "访客", "metric": "流量", "template": "seo-feature"})

    assert scopes == ["global", "seo"]
    evidence = response.json()["evidence_ids"]
    assert "mem0:0" in evidence
    assert "mem0:1" in evidence


def test_intake_stream_rejects_unrelated_reply_without_retrieval(tmp_path):
    from app.intake import IntakeDecision

    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save_verified("chat", provider_from_payload({"kind": "custom", "model": "model", "api_key": "key", "base_url": "https://ai.company.test/v1"}))

    class FakeGenerator:
        def assess_intake(self, provider, conversation, prompt, source_context=""):
            assert conversation[-1]["content"] == "哈哈"
            return IntakeDecision(status="reject", message="这与当前需求无关", brief={})

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, model_client=FakeGenerator()))
    response = client.post("/v1/runs/stream", headers={"X-Internal-Token": "secret"}, json={"conversation": [{"role": "user", "content": "哈哈"}]})

    assert response.status_code == 200
    assert "这与当前需求无关" in response.text
    assert "正在检索历史 PRD" not in response.text


def test_intake_stream_uses_llama_index_for_active_embedding_model(tmp_path):
    from app.intake import IntakeDecision

    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save_verified("chat", provider_from_payload({"kind": "custom", "model": "model", "api_key": "key", "base_url": "https://ai.company.test/v1"}))
    registry.save_verified("embedding", provider_from_payload({"kind": "custom", "model": "embed", "api_key": "key", "base_url": "https://ai.company.test/v1", "purpose": "embedding"}))

    class FakeGenerator:
        def assess_intake(self, provider, conversation, prompt, source_context=""):
            return IntakeDecision(status="accept", message="需求已梳理", brief={"problem": "checkout", "users": "buyer", "metric": "conversion"})

    class FakeRag:
        def search(self, documents, query, provider):
            assert query == "checkout"
            assert provider.model == "embed"
            return [{"id": "history:0", "document_id": "history", "title": "History", "text": "Checkout PRD"}]

    knowledge = KnowledgeBase()
    knowledge.upsert(KnowledgeDocument(id="history", title="History", text="Checkout PRD", metadata={}))
    client = TestClient(create_app(agent_token="secret", provider_registry=registry, model_client=FakeGenerator(), knowledge_base=knowledge, rag_retriever=FakeRag()))
    response = client.post("/v1/runs/stream", headers={"X-Internal-Token": "secret"}, json={"conversation": [{"role": "user", "content": "新增结账"}]})

    assert "正在检索历史 PRD" in response.text
    assert "已找到 1 条相似需求" in response.text


def test_intake_stream_passes_uploaded_document_text_to_the_model(tmp_path):
    from app.intake import IntakeDecision

    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save_verified("chat", provider_from_payload({"kind": "custom", "model": "model", "api_key": "key", "base_url": "https://ai.company.test/v1"}))
    knowledge = KnowledgeBase()
    knowledge.upsert(KnowledgeDocument(id="source", title="运营需求", text="为回访用户增加结账功能", metadata={}))

    class FakeGenerator:
        def assess_intake(self, provider, conversation, prompt, source_context=""):
            assert "运营需求" in source_context
            assert "为回访用户增加结账功能" in source_context
            return IntakeDecision(status="accept", message="需求已梳理", brief={"problem": "结账", "users": "回访用户", "metric": "转化率"})

    client = TestClient(create_app(agent_token="secret", provider_registry=registry, knowledge_base=knowledge, model_client=FakeGenerator()))
    response = client.post("/v1/runs/stream", headers={"X-Internal-Token": "secret"}, json={"conversation": [{"role": "user", "content": "请按附件处理"}], "document_ids": ["source"]})

    assert "需求已梳理" in response.text


def test_run_rejects_unverified_generation_provider(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save("unverified", provider_from_payload({"kind": "custom", "model": "model", "api_key": "key", "base_url": "https://ai.company.test/v1"}))
    client = TestClient(create_app(agent_token="secret", provider_registry=registry))

    response = client.post(
        "/v1/runs", headers={"X-Internal-Token": "secret"},
        json={"problem": "功能", "evidence": [{"id": "source", "text": "规则"}], "provider_id": "unverified"},
    )

    assert response.status_code == 422
    assert response.json()["detail"] == "Provider must be the active verified PRD-generation model"


def test_run_uses_selected_saved_provider(tmp_path):
    registry = ProviderRegistry(tmp_path / "settings.db", "encryption-secret")
    registry.save_verified("company", provider_from_payload({"kind": "custom", "model": "model", "api_key": "key", "base_url": "https://ai.company.test/v1"}))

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
