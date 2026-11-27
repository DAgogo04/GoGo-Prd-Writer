import os
import secrets
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from app.graph import build_prd_graph
from app.knowledge import KnowledgeBase, KnowledgeDocument


class RunRequest(BaseModel):
    problem: str = ""
    users: str = ""
    metric: str = ""
    evidence: list[dict[str, Any]] = Field(default_factory=list)


class DocumentRequest(BaseModel):
    id: str
    title: str
    text: str
    metadata: dict[str, str] = Field(default_factory=dict)


def create_app(agent_token: str | None = None, knowledge_base: KnowledgeBase | None = None) -> FastAPI:
    app = FastAPI(title="PRD Writer Agent", version="0.1.0")
    prd_graph = build_prd_graph()
    knowledge = knowledge_base or KnowledgeBase()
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
        state = request.model_dump()
        if not state["evidence"]:
            state["evidence"] = knowledge.search(state["problem"])
        return dict(prd_graph.invoke(state))

    @app.post("/v1/documents", status_code=201)
    def index_document(request: DocumentRequest, _: None = Depends(require_internal_token)) -> dict[str, str]:
        knowledge.upsert(KnowledgeDocument(**request.model_dump()))
        return {"id": request.id, "status": "indexed"}

    return app


app = create_app()
