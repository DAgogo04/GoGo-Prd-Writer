import os
import secrets
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from app.graph import build_prd_graph


class RunRequest(BaseModel):
    problem: str = ""
    users: str = ""
    metric: str = ""
    evidence: list[dict[str, Any]] = Field(default_factory=list)


def create_app(agent_token: str | None = None) -> FastAPI:
    app = FastAPI(title="PRD Writer Agent", version="0.1.0")
    prd_graph = build_prd_graph()
    configured_token = agent_token or os.getenv("AGENT_INTERNAL_TOKEN")

    def require_internal_token(x_internal_token: str | None = Header(default=None)) -> None:
        if not configured_token:
            raise HTTPException(status_code=503, detail="Agent authentication is not configured")
        if not x_internal_token or not secrets.compare_digest(x_internal_token, configured_token):
            raise HTTPException(status_code=401, detail="Unauthorized")

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/v1/runs")
    def create_run(request: RunRequest, _: None = Depends(require_internal_token)) -> dict[str, Any]:
        return dict(prd_graph.invoke(request.model_dump()))

    return app


app = create_app()
