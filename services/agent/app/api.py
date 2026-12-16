import os
import re
import json
import secrets
import tempfile
from pathlib import Path
from typing import Any, Callable
from uuid import uuid4

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.graph import build_prd_graph
from app.agent_settings import AgentSettingsStore
from app.llama_rag import LlamaIndexRetriever
from app.embeddings import OpenAICompatibleEmbeddingClient
from app.knowledge import KnowledgeBase, KnowledgeDocument, SQLiteKnowledgeBase
from app.model_client import OpenAICompatibleClient
from app.memory import Mem0PlatformClient, Mem0PreferenceStore
from app.parsers import LocalTextParser
from app.preferences import PreferenceStore
from app.provider_registry import ProviderRegistry
from app.providers import provider_from_payload
from app.run_history import RunHistoryStore
from app.rerank import TongyiRerankClient
from app.templates import TemplateStore


class RunRequest(BaseModel):
    problem: str = ""
    users: str = ""
    metric: str = ""
    evidence: list[dict[str, Any]] = Field(default_factory=list)
    template: str = "standard"
    provider_id: str = ""
    prototype_png: str = Field(default="", max_length=12_000_000, pattern=r"^(data:image/png;base64,[a-zA-Z0-9+/]+=*)?$")
    phase: str = "generate"
    template_sections: str = ""
    conversation: list[dict[str, str]] = Field(default_factory=list)
    document_ids: list[str] = Field(default_factory=list, max_length=10)


class HistoryEdit(BaseModel):
    id: str
    draft: str = Field(min_length=1, max_length=500_000)
    prototype_png: str = Field(default="", max_length=12_000_000, pattern=r"^(data:image/png;base64,[a-zA-Z0-9+/]+=*)?$")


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


class IntakePromptRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=12_000)


class TemplateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    sections: str = Field(min_length=1, max_length=20_000)
    format: str = Field(default="", max_length=20_000)


def create_app(
    agent_token: str | None = None,
    knowledge_base: KnowledgeBase | None = None,
    provider_registry: ProviderRegistry | None = None,
    model_client: OpenAICompatibleClient | None = None,
    preference_store: PreferenceStore | None = None,
    run_history: RunHistoryStore | None = None,
    embedding_client: OpenAICompatibleEmbeddingClient | None = None,
    mem0_factory: Callable[[str], Mem0PreferenceStore] | None = None,
    rag_retriever: LlamaIndexRetriever | None = None,
    settings_store: AgentSettingsStore | None = None,
    template_store: TemplateStore | None = None,
    rerank_client: TongyiRerankClient | None = None,
) -> FastAPI:
    app = FastAPI(title="PRD Writer Agent", version="0.1.0")
    prd_graph = build_prd_graph()
    database = Path(os.getenv("PRD_WRITER_DB", "data/prd-writer.db"))
    knowledge = knowledge_base or SQLiteKnowledgeBase(database)
    encryption_key = os.getenv("APP_ENCRYPTION_KEY", "")
    registry = provider_registry or (ProviderRegistry(database, encryption_key) if encryption_key else None)
    generator = model_client or OpenAICompatibleClient()
    embedder = embedding_client or OpenAICompatibleEmbeddingClient()
    rag = rag_retriever or LlamaIndexRetriever()
    settings = settings_store or AgentSettingsStore(database)
    templates = template_store or TemplateStore(database)
    reranker = rerank_client or TongyiRerankClient()

    def configured_mem0(api_key: str) -> Mem0PreferenceStore:
        if mem0_factory:
            return mem0_factory(api_key)
        return Mem0PreferenceStore(Mem0PlatformClient(api_key))

    def active_mem0() -> Mem0PreferenceStore | None:
        if not registry:
            return None
        provider = registry.active("memory")
        return configured_mem0(provider.api_key) if provider else None

    def memory_scopes(template: str) -> list[str]:
        template_scope = {"seo-feature": "seo"}.get(template, template)
        return list(dict.fromkeys(["global", template_scope]))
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
        state = request.model_dump(exclude={"prototype_png"})
        if request.phase in {"prototype", "technical-review"}:
            provider = registry.active("chat") if registry else None
            if not provider:
                raise HTTPException(422, "请先连接生成模型")
            skill = Path(__file__).resolve().parents[1] / "skills" / request.phase / "SKILL.md"
            context = json.dumps({**state, "preferences": [p["text"] for p in preferences.confirmed()
                if p["scope"] in memory_scopes(request.template)]}, ensure_ascii=False)
            try:
                artifact = generator.render_stage(provider, skill.read_text(encoding="utf-8"), context)
            except Exception as error:
                raise HTTPException(502, "生成失败，请检查模型连接后重试") from error
            return {"artifact": artifact}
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
        known_preferences = [p for p in preferences.confirmed() if p["scope"] in memory_scopes(request.template)]
        state["evidence"].extend(
            {"id": f"memory:{item['id']}", "text": str(item["text"]), "title": f"Preference ({item['scope']})"}
            for item in known_preferences
        )
        try:
            memory = active_mem0()
            remote_memories = [
                item
                for scope in memory_scopes(request.template)
                for item in (memory.search("local", "local-user", scope, state["problem"]) if memory else [])
            ]
            remote_memories = [item for item in remote_memories if item not in preferences.deleted_texts()]
            state["evidence"].extend({"id": f"mem0:{index}", "text": memory, "title": "Preference (Mem0)"} for index, memory in enumerate(remote_memories))
        except Exception:
            pass
        if request.phase == "retrieve":
            preliminary = dict(prd_graph.invoke(state))
            if preliminary.get("status") == "awaiting_input":
                return preliminary
            return {"status": "retrieved", "evidence_ids": [item["id"] for item in state["evidence"]]}
        result = dict(prd_graph.invoke(state))
        if request.provider_id and request.phase == "generate" and state["evidence"]:
            result = {"status": "review_required", "evidence_ids": [item["id"] for item in state["evidence"]]}
        if result.get("status") == "review_required" and request.provider_id:
            if not registry:
                raise HTTPException(status_code=503, detail="Provider encryption is not configured")
            try:
                selected = next(item for item in registry.list_public() if item["id"] == request.provider_id)
            except StopIteration as error:
                raise HTTPException(status_code=404, detail="Provider not found") from error
            if selected["purpose"] != "chat" or not selected["verified"] or not selected["active"]:
                raise HTTPException(status_code=422, detail="Provider must be the active verified PRD-generation model")
            provider = registry.active("chat")
            if not provider:
                raise HTTPException(status_code=422, detail="Provider must be the active verified PRD-generation model")
            try:
                result["draft"] = generator.generate(provider, state, request.template)
            except Exception as error:
                raise HTTPException(status_code=502, detail=f"Model provider request failed: {error}") from error
        if result.get("status") == "review_required" and result.get("draft"):
            saved = history.save(request.problem, str(result["draft"]), str(result["status"]), request.template, request.prototype_png)
            result["run_id"] = saved["id"]
        return result

    @app.post("/v1/runs/stream")
    def stream_run(request: RunRequest, _: None = Depends(require_internal_token)) -> StreamingResponse:
        def event(stage: str, message: str, **extra: object) -> str:
            return f"data: {json.dumps({'stage': stage, 'message': message, **extra}, ensure_ascii=False)}\n\n"

        def stream():
            last = request.conversation[-1] if request.conversation else {}
            text = last.get("content", "").strip() if last.get("role") == "user" else ""
            facts = [str(p["text"]) for p in preferences.confirmed() if p["scope"] == "global"]
            clean = text.strip(" ，。！!").strip()
            question = re.search(r"[?？]|吗$|什么|哪家|哪个|哪款|哪些|是谁|还记得|还记不记得", clean)
            if question and re.search(r"我是谁|我(?:是|在|的|负责).{0,12}(?:产品经理|公司|产品|职位|工作|身份|名字|职业|角色)|偏好|记住了什么|记得我", clean) and not re.search(r"帮我写|生成.*PRD|新增|上线", clean):
                identity = [f for f in facts if f.startswith(("我是", "我在", "我叫", "我负责")) or "产品经理" in f]
                answer = facts if re.search("偏好|记住了什么", clean) else identity[-1:]
                yield event("memory", "你之前说过：" + "；".join(answer) if answer else "还没有记录这条信息。")
                return
            command = re.fullmatch(r"(?:请帮我|请你|帮我|麻烦你|请|你要|你)?(?:记住|记一下|记下|记得)[：:,， ]*(.+)", clean, re.S)
            statement = re.fullmatch(r"(?:我是[^，。！？\n]{1,60}(?:产品经理|设计师|工程师|PM)|(?:以后|今后|我偏好|我习惯|默认).{1,180})", clean, re.I)
            if (command or statement) and not question and not re.search(r"记住(?:密码|账号|登录状态)|API[ _]?Key|令牌|密钥|密码", clean, re.I):
                fact = (command[1] if command else clean).strip()
                if fact and fact not in facts:
                    save_preference(PreferenceRequest(text=fact))
                yield event("memory", "已记住：" + fact)
                return
            if not registry or not registry.active("chat"):
                yield event("error", "请先在设置中测试连接 PRD 生成模型")
                return
            try:
                yield event("intake", "正在梳理需求")
                documents_by_id = {document.id: document for document in knowledge.documents()}
                source_context = "\n\n".join(
                    f"{documents_by_id[document_id].title}\n{documents_by_id[document_id].text[:8_000]}"
                    for document_id in request.document_ids
                    if document_id in documents_by_id
                )[:16_000]
                if facts:
                    source_context += "\n用户背景与偏好（仅作参考）：" + "\n".join(facts[-20:])
                decision = generator.assess_intake(
                    registry.active("chat"), request.conversation, settings.intake_prompt(), source_context
                )
                yield event(decision.status, decision.message, brief=decision.brief)
                if decision.status != "accept":
                    return
                query = "\n".join(decision.brief.values()) or "\n".join(item.get("content", "") for item in request.conversation)
                yield event("retrieval", "正在检索历史 PRD")
                embedding_provider = registry.active("embedding")
                if embedding_provider:
                    try:
                        sources = rag.search(knowledge.documents(), query, embedding_provider)
                    except Exception:
                        yield event("retrieval", "模型检索不可用，正在使用关键词匹配")
                        sources = knowledge.search(query)
                else:
                    yield event("retrieval", "正在使用关键词匹配")
                    sources = knowledge.search(query)
                rerank_provider = registry.active("rerank")
                if rerank_provider and sources:
                    try:
                        yield event("retrieval", "正在重排序相似需求")
                        sources = reranker.rerank(rerank_provider, query, sources)
                    except Exception:
                        yield event("retrieval", "重排序不可用，保留当前检索结果")
                yield event("retrieval_complete", f"已找到 {len(sources)} 条相似需求", sources=sources)
            except Exception:
                yield event("error", "模型返回格式无效")

        return StreamingResponse(stream(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    @app.post("/v1/documents", status_code=201)
    def index_document(request: DocumentRequest, _: None = Depends(require_internal_token)) -> dict[str, str]:
        document = KnowledgeDocument(**request.model_dump())
        embedding = _embed_document(document.text)
        knowledge.upsert(document, embedding=embedding)
        return {"id": request.id, "title": request.title, "status": "indexed", "index_status": "vectorized" if embedding else "keyword"}

    @app.get("/v1/documents")
    def list_documents(_: None = Depends(require_internal_token)) -> list[dict[str, str]]:
        return knowledge.document_summaries()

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
        embedding = _embed_document(document.text)
        knowledge.upsert(document, embedding=embedding)
        return {"id": document_id, "title": parsed.title, "status": "indexed", "index_status": "vectorized" if embedding else "keyword"}

    @app.get("/v1/providers")
    def list_providers(_: None = Depends(require_internal_token)) -> list[dict[str, object]]:
        if not registry:
            raise HTTPException(status_code=503, detail="Provider encryption is not configured")
        return registry.list_public()

    @app.get("/v1/templates")
    def list_templates(_: None = Depends(require_internal_token)) -> list[dict[str, object]]:
        return templates.list()

    @app.post("/v1/templates", status_code=201)
    def create_template(request: TemplateRequest, _: None = Depends(require_internal_token)) -> dict[str, object]:
        try:
            return templates.save(request.name, request.sections, request.format)
        except ValueError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error

    @app.put("/v1/templates/{template_id}")
    def update_template(template_id: str, request: TemplateRequest, _: None = Depends(require_internal_token)) -> dict[str, object]:
        try:
            return templates.update(template_id, request.name, request.sections, request.format)
        except ValueError as error:
            raise HTTPException(status_code=422, detail=str(error)) from error
        except KeyError as error:
            raise HTTPException(status_code=404, detail="Template not found") from error

    @app.delete("/v1/templates/{template_id}", status_code=204)
    def delete_template(template_id: str, _: None = Depends(require_internal_token)) -> None:
        if not templates.delete(template_id):
            raise HTTPException(status_code=404, detail="Template not found or built-in")

    @app.get("/v1/settings/intake-prompt")
    def get_intake_prompt(_: None = Depends(require_internal_token)) -> dict[str, str]:
        return {"prompt": settings.intake_prompt()}

    @app.put("/v1/settings/intake-prompt")
    def save_intake_prompt(request: IntakePromptRequest, _: None = Depends(require_internal_token)) -> dict[str, str]:
        if not request.prompt.strip():
            raise HTTPException(status_code=422, detail="Prompt is required")
        return {"prompt": settings.set_intake_prompt(request.prompt.strip())}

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
            if provider.purpose == "embedding":
                embedder.embed(provider, "ping")
            elif provider.purpose == "rerank":
                reranker.rerank(provider, "ping", [{"id": "ping", "text": "ping"}], 1)
            elif provider.purpose == "memory":
                configured_mem0(provider.api_key).test_connection()
            else:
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
        saved = preferences.save(request.text, request.scope, request.confirmed)
        if request.confirmed:
            try:
                memory = active_mem0()
                if memory:
                    memory.remember("local", "local-user", request.scope, request.text)
            except Exception:
                pass
        return saved

    @app.delete("/v1/preferences/{preference_id}", status_code=204)
    def delete_preference(preference_id: str, _: None = Depends(require_internal_token)) -> None:
        preferences.delete(preference_id)

    @app.put("/v1/history")
    def edit_history(request: HistoryEdit, _: None = Depends(require_internal_token)):
        if not history.update(request.id, request.draft, request.prototype_png):
            raise HTTPException(404, "未找到这份 PRD")
        return {"id": request.id}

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
