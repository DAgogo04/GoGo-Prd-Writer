import os
import secrets
import tempfile
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.graph import build_prd_graph
from app.embeddings import OpenAICompatibleEmbeddingClient
from app.knowledge import KnowledgeBase, KnowledgeDocument, SQLiteKnowledgeBase
from app.model_client import OpenAICompatibleClient
from app.parsers import LocalTextParser
from app.preferences import PreferenceStore
from app.provider_registry import ProviderRegistry
from app.providers import provider_from_payload
from app.run_history import RunHistoryStore


class RunRequest(BaseModel):
    problem: str = ""
    users: str = ""
    metric: str = ""
    evidence: list[dict[str, Any]] = Field(default_factory=list)
    template: str = "standard"
    provider_id: str = ""


class DocumentRequest(BaseModel):
    id: str
    title: str
    text: str
    metadata: dict[str, str] = Field(default_factory=dict)


class ProviderRequest(BaseModel):
    id: str
    kind: str = "custom"
    model: str
    api_key: str
    base_url: str = ""
    purpose: str = "chat"


class PreferenceRequest(BaseModel):
    text: str
    scope: str = "global"
    confirmed: bool = True


def create_app(
    agent_token: str | None = None,
    knowledge_base: KnowledgeBase | None = None,
    provider_registry: ProviderRegistry | None = None,
    model_client: OpenAICompatibleClient | None = None,
    preference_store: PreferenceStore | None = None,
    run_history: RunHistoryStore | None = None,
    embedding_client: OpenAICompatibleEmbeddingClient | None = None,
) -> FastAPI:
    app = FastAPI(title="PRD Writer Agent", version="0.1.0")
    prd_graph = build_prd_graph()
    database = Path(os.getenv("PRD_WRITER_DB", "data/prd-writer.db"))
    knowledge = knowledge_base or SQLiteKnowledgeBase(database)
    encryption_key = os.getenv("APP_ENCRYPTION_KEY", "")
    registry = provider_registry or (ProviderRegistry(database, encryption_key) if encryption_key else None)
    generator = model_client or OpenAICompatibleClient()
    embedder = embedding_client or OpenAICompatibleEmbeddingClient()
    preferences = preference_store or PreferenceStore(database)
    history = run_history or RunHistoryStore(database)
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
            query_embedding = None
            if registry:
                embedding_provider = registry.active("embedding")
                if embedding_provider:
                    try:
                        query_embedding = embedder.embed(embedding_provider, state["problem"])
                    except Exception:
                        query_embedding = None
            state["evidence"] = knowledge.search(state["problem"], query_embedding=query_embedding)
        if not state["evidence"] and state["problem"].strip():
            state["evidence"] = [
                {
                    "id": "brief:0",
                    "document_id": "brief",
                    "title": "需求描述",
                    "text": state["problem"],
                }
            ]
        known_preferences = preferences.confirmed()
        state["evidence"].extend(
            {"id": f"memory:{item['id']}", "text": str(item["text"]), "title": f"Preference ({item['scope']})"}
            for item in known_preferences
        )
        result = dict(prd_graph.invoke(state))
        if result.get("status") == "review_required" and request.provider_id:
            if not registry:
                raise HTTPException(status_code=503, detail="Provider encryption is not configured")
            try:
                provider = registry.get(request.provider_id)
            except KeyError as error:
                raise HTTPException(status_code=404, detail="Provider not found") from error
            try:
                result["draft"] = generator.generate(provider, state, request.template)
            except Exception as error:
                raise HTTPException(status_code=502, detail=f"Model provider request failed: {error}") from error
        if result.get("status") == "review_required" and result.get("draft"):
            saved = history.save(request.problem, str(result["draft"]), str(result["status"]), request.template)
            result["run_id"] = saved["id"]
        return result

    @app.post("/v1/documents", status_code=201)
    def index_document(request: DocumentRequest, _: None = Depends(require_internal_token)) -> dict[str, str]:
        document = KnowledgeDocument(**request.model_dump())
        knowledge.upsert(document, embedding=_embed_document(document.text))
        return {"id": request.id, "status": "indexed"}

    @app.post("/v1/documents/upload", status_code=201)
    async def upload_document(
        file: UploadFile = File(...),
        _: None = Depends(require_internal_token),
    ) -> dict[str, str]:
        suffix = Path(file.filename or "").suffix.lower()
        if suffix not in {".md", ".txt", ".docx"}:
            raise HTTPException(status_code=415, detail="Only Markdown, text, and DOCX files are supported")
        content = await file.read(5 * 1024 * 1024 + 1)
        if len(content) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="File exceeds the 5 MB limit")
        temp_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as temporary:
                temporary.write(content)
                temp_path = Path(temporary.name)
            parsed = LocalTextParser().parse(temp_path)
        finally:
            if temp_path:
                temp_path.unlink(missing_ok=True)
        document_id = str(uuid4())
        document = KnowledgeDocument(
                id=document_id,
                title=parsed.title,
                text=parsed.text,
                metadata=parsed.metadata,
            )
        knowledge.upsert(document, embedding=_embed_document(document.text))
        return {"id": document_id, "title": parsed.title, "status": "indexed"}

    @app.get("/v1/providers")
    def list_providers(_: None = Depends(require_internal_token)) -> list[dict[str, object]]:
        if not registry:
            raise HTTPException(status_code=503, detail="Provider encryption is not configured")
        return registry.list_public()

    @app.post("/v1/providers", status_code=201)
    def save_provider(request: ProviderRequest, _: None = Depends(require_internal_token)) -> dict[str, object]:
        if not registry:
            raise HTTPException(status_code=503, detail="Provider encryption is not configured")
        try:
            config = provider_from_payload(request.model_dump())
        except ValueError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        registry.save(request.id, config)
        return next(item for item in registry.list_public() if item["id"] == request.id)

    @app.post("/v1/providers/{provider_id}/verify")
    def verify_provider(provider_id: str, _: None = Depends(require_internal_token)) -> dict[str, object]:
        if not registry:
            raise HTTPException(status_code=503, detail="Provider encryption is not configured")
        try:
            provider = registry.get(provider_id)
            generator.verify(provider)
            return registry.mark_verified(provider_id)
        except KeyError as error:
            raise HTTPException(status_code=404, detail="Provider not found") from error
        except Exception as error:
            raise HTTPException(status_code=502, detail=f"Model provider request failed: {error}") from error

    @app.get("/v1/preferences")
    def list_preferences(_: None = Depends(require_internal_token)) -> list[dict[str, object]]:
        return preferences.confirmed()

    @app.post("/v1/preferences", status_code=201)
    def save_preference(request: PreferenceRequest, _: None = Depends(require_internal_token)) -> dict[str, object]:
        if not request.text.strip():
            raise HTTPException(status_code=422, detail="Preference text is required")
        return preferences.save(request.text, request.scope, request.confirmed)

    @app.delete("/v1/preferences/{preference_id}", status_code=204)
    def delete_preference(preference_id: str, _: None = Depends(require_internal_token)) -> None:
        preferences.delete(preference_id)

    @app.get("/v1/history")
    def list_history(_: None = Depends(require_internal_token)) -> list[dict[str, str]]:
        return history.list()

    def _embed_document(text: str) -> list[float] | None:
        if not registry:
            return None
        provider = registry.active("embedding")
        if not provider:
            return None
        try:
            return embedder.embed(provider, text)
        except Exception:
            return None

    return app


app = create_app()
