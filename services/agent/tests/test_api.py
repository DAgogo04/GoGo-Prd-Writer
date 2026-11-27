from fastapi.testclient import TestClient

from app.api import create_app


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
