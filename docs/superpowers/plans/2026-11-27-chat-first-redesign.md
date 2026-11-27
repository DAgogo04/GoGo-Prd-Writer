# Chat First Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the form dashboard with a chat-first PRD workflow that includes retrieval, optional technical review, optional prototype generation, editable PRD output, working history, templates, and settings routes.

**Architecture:** Keep FastAPI and the existing same-origin Next.js proxy. Add SQLite run history to the agent service. Keep conversation orchestration in a focused React component and use pure tested utilities for stage progress, technical review, and prototype markup. Move provider and memory management to `/settings`; add `/history` and `/templates` routes.

**Tech Stack:** Next.js 16, React 19, TypeScript, FastAPI, LangGraph, SQLite, Vitest, pytest

**Spec:** `design-plans/chat-first-product-flow.md`

## Global Constraints

- Home UI contains no eyebrow text, implementation explanations, capability marketing, workspace sidebar, or evidence panel.
- Header contains `PRD Writer`, `历史需求`, `模板`, and `设置`.
- Visible stages are `需求梳理`, `知识检索`, `技术拷问`, `原型生成`, and `PRD`.
- Technical review and prototype stages are skippable.
- Settings use a dedicated route, not inline expansion or a drawer.
- Reuse the existing upload, provider, preference, retrieval, and generation APIs.
- Preserve keyboard focus, 375px layout, reduced-motion behavior, and 44px action targets.

---

### Task 1: Workflow state utilities

**Files:**
- Modify: `apps/web/lib/workflow-progress.ts`
- Modify: `apps/web/lib/workflow-progress.test.ts`
- Create: `apps/web/lib/product-flow.ts`
- Create: `apps/web/lib/product-flow.test.ts`

**Interfaces:**
- Produces: `ProductStage`, `progressForStage(stage, skipped)`, `reviewDraft(draft)`, and `buildPrototype(title)`.

- [ ] **Step 1: Write failing tests**

```ts
expect(progressForStage("technical_review", new Set())).toEqual(["complete", "complete", "current", "upcoming", "upcoming"]);
expect(progressForStage("prd", new Set(["technical_review", "prototype"]))).toEqual(["complete", "complete", "skipped", "skipped", "current"]);
expect(reviewDraft("# PRD\n## Background")).toContain("缺少验收标准");
expect(buildPrototype("结账流程")).toContain("结账流程");
```

- [ ] **Step 2: Run the focused tests and confirm missing exports fail**

Run: `npm run test:web -- --run apps/web/lib/product-flow.test.ts apps/web/lib/workflow-progress.test.ts`

- [ ] **Step 3: Implement the stage mapper, deterministic technical checks, and escaped prototype HTML**

- [ ] **Step 4: Run the focused tests and confirm they pass**

### Task 2: Persistent history API

**Files:**
- Create: `services/agent/app/run_history.py`
- Create: `services/agent/tests/test_run_history.py`
- Modify: `services/agent/app/api.py`
- Modify: `services/agent/tests/test_api.py`
- Create: `apps/web/app/api/agent/history/route.ts`
- Modify: `apps/web/lib/agent-client.ts`
- Modify: `apps/web/lib/agent-client.test.ts`

**Interfaces:**
- Produces: `RunHistoryStore.save(problem, draft, status, template)`, `RunHistoryStore.list()`, `GET /v1/history`, and `listHistory()`.

- [ ] **Step 1: Write failing backend and frontend tests**

```python
store.save("Checkout", "# PRD", "review_required", "standard")
assert RunHistoryStore(database).list()[0]["problem"] == "Checkout"
```

```ts
expect((await listHistory(fetcher))[0].problem).toBe("Checkout");
```

- [ ] **Step 2: Run tests and confirm the missing store/client failures**

- [ ] **Step 3: Implement SQLite history persistence, authenticated API, Next proxy, and client**

- [ ] **Step 4: Run backend and frontend focused tests**

### Task 3: Dedicated product routes

**Files:**
- Create: `apps/web/components/app-header.tsx`
- Create: `apps/web/components/settings-page.tsx`
- Create: `apps/web/app/settings/page.tsx`
- Create: `apps/web/app/history/page.tsx`
- Create: `apps/web/app/templates/page.tsx`
- Modify: `apps/web/app/styles.css`

**Interfaces:**
- Consumes: `listProviders`, `saveProvider`, `listPreferences`, `listHistory`.
- Produces: Header navigation and working settings, history, and template pages.

- [ ] **Step 1: Add component tests for exact header labels and absence of banned copy**

```ts
expect(source).not.toContain("TEAM KNOWLEDGE TO PRD");
expect(source).not.toContain("BYOK");
expect(source).not.toContain("支持 DeepSeek");
```

- [ ] **Step 2: Run tests and confirm the current workbench fails the copy contract**

- [ ] **Step 3: Build the shared header and routes; keep labels short and controls aligned**

- [ ] **Step 4: Run web tests and production TypeScript build**

### Task 4: Chat-first home workflow

**Files:**
- Replace: `apps/web/components/workbench.tsx`
- Modify: `apps/web/app/page.tsx`
- Modify: `apps/web/app/styles.css`
- Modify: `apps/web/lib/agent-client.ts`

**Interfaces:**
- Consumes: `runAgent`, `uploadDocument`, `progressForStage`, `reviewDraft`, and `buildPrototype`.
- Produces: One conversation stream, one composer, attachment upload, optional stage actions, prototype preview, and editable PRD.

- [ ] **Step 1: Add a source-contract test for the chat composer, upload input, skip actions, and removed legacy panels**

```ts
expect(source).toContain("描述需求或上传文档");
expect(source).toContain("跳过技术拷问");
expect(source).toContain("跳过原型");
expect(source).not.toContain("证据与草稿");
expect(source).not.toContain("工作区");
```

- [ ] **Step 2: Run the test and confirm it fails against the current home**

- [ ] **Step 3: Implement the conversation state transitions and quiet five-node progress line**

- [ ] **Step 4: Run all web tests and fix only verified failures**

### Task 5: Browser validation and documentation

**Files:**
- Modify: `README.md`

**Interfaces:**
- Validates all produced routes and stages.

- [ ] **Step 1: Run `npm run test:web` and `.venv/bin/pytest -q services/agent/tests`**

- [ ] **Step 2: Run `npm --workspace @prd-writer/web run build` and `docker compose config --quiet`**

- [ ] **Step 3: Open `/`, `/settings`, `/history`, and `/templates` at desktop and 375px in a real browser**

- [ ] **Step 4: Exercise input, upload, technical-review skip, prototype skip/generation, PRD editing, provider save, and history display**

- [ ] **Step 5: Update README to describe only behavior present in the code, then commit**
