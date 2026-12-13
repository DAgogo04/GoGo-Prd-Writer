# 六节点流程、模板与通义检索实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore the full six-stage PRD workflow, add user-managed templates, and make Tongyi embedding/rerank plus Mem0 operable and diagnosable.

**Architecture:** FastAPI owns persisted templates and provider-specific retrieval. Next.js exposes same-origin proxy routes and reports Agent errors directly. The workbench uses a six-stage state machine; optional prototype and technical-review stages retain their nodes and advance only by explicit user action.

**Tech Stack:** Next.js 16, React, FastAPI, SQLite, LlamaIndex, httpx, Mem0 Platform SDK, Vitest, pytest.

**Spec:** `docs/superpowers/specs/2026-12-13-six-stage-rag-template-design.md`

## Global Constraints

- Six visible stages are `upload`, `history`, `template`, `prototype`, `technical_review`, `prd` in that exact order.
- Nodes 4 and 5 never use the phrase `可跳过`.
- API keys are encrypted server-side and never returned in API responses or error messages.
- RAG must continue with keyword matching when embedding or rerank is absent or fails.
- All user-facing Agent errors surface the backend `detail` string.

---

### Task 1: Persisted templates and API proxy

**Files:**
- Create: `services/agent/app/templates.py`, `services/agent/tests/test_templates.py`
- Modify: `services/agent/app/api.py`, `services/agent/tests/test_api.py`
- Create: `apps/web/app/api/agent/templates/route.ts`, `apps/web/app/api/agent/templates/[id]/route.ts`
- Modify: `apps/web/lib/agent-client.ts`, `apps/web/lib/agent-client.test.ts`

**Interfaces:**
- `TemplateStore.list() -> list[dict[str, object]]`
- `TemplateStore.save(name: str, sections: str, format: str) -> dict[str, object]`
- `TemplateStore.delete(template_id: str) -> bool`
- `GET/POST /v1/templates`, `PUT/DELETE /v1/templates/{id}`

- [ ] **Step 1: Write failing backend template tests**

```python
def test_template_store_creates_lists_and_deletes_user_template(tmp_path):
    store = TemplateStore(tmp_path / "templates.db")
    created = store.save("落地页", "目标\n验收", "不要写卖点")
    assert created["name"] == "落地页"
    assert created in store.list()
    assert store.delete(created["id"]) is True
```

- [ ] **Step 2: Run the focused test and confirm it fails**

Run: `PYTHONPATH=services/agent .venv/bin/python -m pytest services/agent/tests/test_templates.py -q`

- [ ] **Step 3: Implement the SQLite template store and protected API routes**

```python
@app.post("/v1/templates", status_code=201)
def create_template(request: TemplateRequest, _: None = Depends(require_internal_token)) -> dict[str, object]:
    return templates.save(request.name, request.sections, request.format)
```

- [ ] **Step 4: Add same-origin proxy and typed browser client functions**

```ts
export async function saveTemplate(input: TemplateInput): Promise<Template> {
  return requestJson("/api/agent/templates", { method: "POST", body: JSON.stringify(input) });
}
```

- [ ] **Step 5: Run focused backend and browser-client tests**

Run: `npm run test:web -- --run apps/web/lib/agent-client.test.ts && PYTHONPATH=services/agent .venv/bin/python -m pytest services/agent/tests/test_templates.py services/agent/tests/test_api.py -q`

- [ ] **Step 6: Commit**

```bash
git add services/agent/app/templates.py services/agent/app/api.py services/agent/tests/test_templates.py services/agent/tests/test_api.py apps/web/app/api/agent/templates apps/web/lib/agent-client.ts apps/web/lib/agent-client.test.ts
git commit -m "feat: add user-managed PRD templates"
```

### Task 2: Template creation UI and template-stage integration

**Files:**
- Modify: `apps/web/components/templates-page.tsx`, `apps/web/components/workbench.tsx`, `apps/web/lib/ui-contract.test.ts`, `apps/web/app/styles.css`

**Interfaces:**
- `TemplatesPage` calls `listTemplates`, `saveTemplate`, `deleteTemplate`.
- Workbench loads `Template[]` and sends `template_id`, `template_sections`, and `format` when generating.

- [ ] **Step 1: Write a failing UI contract test**

```ts
expect(templatesPage).toContain("新建模板");
expect(workbench).toContain("listTemplates");
expect(workbench).toContain("模板与格式");
```

- [ ] **Step 2: Run the UI-contract test and confirm it fails**

Run: `npm run test:web -- --run apps/web/lib/ui-contract.test.ts`

- [ ] **Step 3: Implement template create/edit/delete controls and selector**

```tsx
<button className="primary-button" type="button" onClick={() => setEditing(emptyTemplate)}>新建模板</button>
<select aria-label="模板选择" value={templateId} onChange={selectTemplate}>
  {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
</select>
```

- [ ] **Step 4: Run focused UI tests and production build**

Run: `npm run test:web && npm run build --workspace=@prd-writer/web`

- [ ] **Step 5: Commit**

```bash
git add apps/web/components/templates-page.tsx apps/web/components/workbench.tsx apps/web/lib/ui-contract.test.ts apps/web/app/styles.css
git commit -m "feat: add template management UI"
```

### Task 3: Restore the six-stage workbench state machine

**Files:**
- Modify: `apps/web/lib/workflow-progress.ts`, `apps/web/lib/workflow-progress.test.ts`, `apps/web/components/workbench.tsx`, `apps/web/lib/ui-contract.test.ts`

**Interfaces:**
- `ProductStage = "upload" | "history" | "template" | "prototype" | "technical_review" | "prd"`
- `progressForStage(stage: ProductStage) -> StepStatus[]` returns exactly six statuses.

- [ ] **Step 1: Write failing state-machine tests**

```ts
expect(progressForStage("prototype")).toEqual(["complete", "complete", "complete", "current", "upcoming", "upcoming"]);
expect(progressForStage("prd")).toEqual(["complete", "complete", "complete", "complete", "complete", "current"]);
```

- [ ] **Step 2: Run the focused test and confirm it fails**

Run: `npm run test:web -- --run apps/web/lib/workflow-progress.test.ts`

- [ ] **Step 3: Implement six permanent nodes and explicit next actions**

```tsx
{stage === "prototype" && <div className="stage-actions">
  <button className="primary-button" onClick={generatePrototype}>生成原型</button>
  <button className="quiet-button" onClick={() => setStage("technical_review")}>下一步</button>
</div>}
```

- [ ] **Step 4: Verify node labels and optional behavior**

Run: `npm run test:web -- --run apps/web/lib/workflow-progress.test.ts apps/web/lib/ui-contract.test.ts`

- [ ] **Step 5: Commit**

```bash
git add apps/web/lib/workflow-progress.ts apps/web/lib/workflow-progress.test.ts apps/web/components/workbench.tsx apps/web/lib/ui-contract.test.ts
git commit -m "feat: restore six-stage PRD workflow"
```

### Task 4: Tongyi embedding and rerank provider support

**Files:**
- Create: `services/agent/app/rerank.py`, `services/agent/tests/test_rerank.py`
- Modify: `services/agent/app/providers.py`, `services/agent/app/api.py`, `services/agent/tests/test_api.py`, `apps/web/components/settings-page.tsx`, `apps/web/lib/agent-client.ts`

**Interfaces:**
- Provider purpose set includes `chat`, `embedding`, `rerank`, `memory`.
- `TongyiRerankClient.rerank(provider, query, documents, limit) -> list[dict[str, str]]`.
- Active rerank is optional and receives top keyword/vector candidates.

- [ ] **Step 1: Write a failing rerank-client test**

```python
def test_rerank_posts_query_and_candidate_documents_to_provider():
    ranked = client.rerank(provider, "结账", [{"id": "a", "text": "结账 PRD"}], 5)
    assert captured["json"]["model"] == "qwen3-rerank"
    assert ranked[0]["id"] == "a"
```

- [ ] **Step 2: Run the rerank test and confirm it fails**

Run: `PYTHONPATH=services/agent .venv/bin/python -m pytest services/agent/tests/test_rerank.py -q`

- [ ] **Step 3: Implement rerank client, purpose verification, and retrieval chain**

```python
if rerank_provider and sources:
    yield event("retrieval", "正在重排序相似需求")
    sources = reranker.rerank(rerank_provider, query, sources, 5)
```

- [ ] **Step 4: Add Tongyi provider presets**

```ts
const tongyiEmbedding = { kind: "tongyi", model: "text-embedding-v4", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1" };
const tongyiRerank = { kind: "tongyi", model: "qwen3-rerank", baseUrl: "" };
```

- [ ] **Step 5: Run backend and web tests**

Run: `npm run test:web && PYTHONPATH=services/agent .venv/bin/python -m pytest services/agent/tests -q`

- [ ] **Step 6: Commit**

```bash
git add services/agent/app/rerank.py services/agent/app/providers.py services/agent/app/api.py services/agent/tests/test_rerank.py services/agent/tests/test_api.py apps/web/components/settings-page.tsx apps/web/lib/agent-client.ts
git commit -m "feat: add Tongyi embedding and rerank providers"
```

### Task 5: Actionable Agent and upload errors

**Files:**
- Modify: `apps/web/lib/agent-client.ts`, `apps/web/components/settings-page.tsx`, `apps/web/components/workbench.tsx`, `apps/web/components/history-page.tsx`, `apps/web/lib/agent-client.test.ts`

**Interfaces:**
- `agentError(response, action) -> Error` reads JSON `{ detail }` before fallback text.
- Settings, upload, and Mem0 forms render `error.message` exactly.

- [ ] **Step 1: Write a failing browser-client test**

```ts
const fetcher: typeof fetch = async () => new Response(JSON.stringify({ detail: "Agent 服务未启动" }), { status: 503 });
await expect(uploadDocument(file, fetcher)).rejects.toThrow("Agent 服务未启动");
```

- [ ] **Step 2: Run it to confirm failure**

Run: `npm run test:web -- --run apps/web/lib/agent-client.test.ts`

- [ ] **Step 3: Implement one shared JSON-error parser and use it for all Agent calls**

```ts
async function agentError(response: Response, fallback: string): Promise<Error> {
  const body = await response.json().catch(() => ({}));
  return new Error(typeof body.detail === "string" ? body.detail : `${fallback} (${response.status})`);
}
```

- [ ] **Step 4: Run all web tests and build**

Run: `npm run test:web && npm run build --workspace=@prd-writer/web`

- [ ] **Step 5: Commit**

```bash
git add apps/web/lib/agent-client.ts apps/web/lib/agent-client.test.ts apps/web/components/settings-page.tsx apps/web/components/workbench.tsx apps/web/components/history-page.tsx
git commit -m "fix: show actionable agent errors"
```

### Task 6: Container verification and handoff

**Files:**
- Modify: `README.md`, `services/agent/Dockerfile`, `services/agent/pyproject.toml`

- [ ] **Step 1: Document the required local service startup sequence**

```markdown
1. Start Docker Desktop.
2. Run `docker compose up --build` from the repository root.
3. Open `http://localhost:3000`.
```

- [ ] **Step 2: Verify all tests and production build**

Run: `npm run test:web && PYTHONPATH=services/agent .venv/bin/python -m pytest services/agent/tests && npm run build --workspace=@prd-writer/web`

- [ ] **Step 3: Build and start the compose stack after Docker daemon is available**

Run: `docker compose up --build`
Expected: `web` listens on 3000 and `agent` responds on 8000 inside the compose network.

- [ ] **Step 4: Commit**

```bash
git add README.md services/agent/Dockerfile services/agent/pyproject.toml
git commit -m "docs: document full local PRD Writer startup"
```
