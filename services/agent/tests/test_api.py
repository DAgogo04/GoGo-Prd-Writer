from fastapi.testclient import TestClient

from app.api import create_app
from app.knowledge import KnowledgeBase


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


def test_document_api_indexes_source_and_uses_it_for_a_grounded_run():
    client = TestClient(create_app(agent_token="test-token", knowledge_base=KnowledgeBase()))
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
