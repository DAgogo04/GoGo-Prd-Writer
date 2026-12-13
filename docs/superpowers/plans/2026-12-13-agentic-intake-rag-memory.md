# Agentic Intake, RAG, and Memory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a model-driven PRD intake, streamed historical PRD retrieval, configurable LlamaIndex RAG, and Mem0 memory setup.

**Architecture:** FastAPI owns prompt, provider, RAG, and memory credentials. Next.js proxies all state-changing calls and renders only public connection state. The workbench consumes typed SSE events and has three primary stages.

**Tech Stack:** Next.js, React, FastAPI, SQLite, LlamaIndex OpenAI-compatible adapters, Mem0 SDK, Vitest, pytest.

**Spec:** `docs/superpowers/specs/2026-12-13-agentic-intake-rag-memory-design.md`

## Global Constraints

- No API key is returned, logged, or added to client code.
- The progress line has exactly three primary stages.
- Unrelated user input cannot advance intake.
- RAG uses user-configured OpenAI-compatible embeddings and keeps keyword fallback.
- UI copy is limited to labels, controls, state, and errors.

---

### Task 1: Provider-backed intake and retrieval stream

**Files:**
- Create: `services/agent/app/intake.py`
- Modify: `services/agent/app/api.py`, `services/agent/app/model_client.py`
- Test: `services/agent/tests/test_intake.py`, `services/agent/tests/test_api.py`

**Interfaces:**
- `IntakeDecision(status: Literal["accept", "clarify", "reject"], message: str, brief: dict[str, str])`
- `POST /v1/runs/stream` returns `text/event-stream` events with `stage` and `message`.

- [ ] Write a failing test where `"哈哈"` returns `reject` and does not set a requirement brief.
- [ ] Run `PYTHONPATH=services/agent .venv/bin/pytest services/agent/tests/test_intake.py -q` and observe the missing module failure.
- [ ] Implement JSON-only intake parsing and the three ordered retrieval SSE events.
- [ ] Run the focused tests and commit `Add streamed requirement intake`.

### Task 2: LlamaIndex historical PRD retrieval

**Files:**
- Create: `services/agent/app/llama_rag.py`
- Modify: `services/agent/pyproject.toml`, `services/agent/app/api.py`, `services/agent/app/knowledge.py`
- Test: `services/agent/tests/test_llama_rag.py`

**Interfaces:**
- `LlamaIndexRetriever.search(query, provider, limit=5) -> list[dict[str, str]]`.

- [ ] Write a failing test that injects two documents and asserts the configured embedding path returns the nearest PRD first.
- [ ] Run its focused pytest command and observe the missing retriever failure.
- [ ] Implement the OpenAI-compatible LlamaIndex embedding adapter and fallback to `SQLiteKnowledgeBase.search`.
- [ ] Run focused tests and commit `Add LlamaIndex PRD retrieval`.

### Task 3: Mem0 connection and fallback memory

**Files:**
- Create: `services/agent/app/mem0_store.py`
- Modify: `services/agent/pyproject.toml`, `services/agent/app/api.py`, `apps/web/lib/agent-client.ts`
- Test: `services/agent/tests/test_mem0_store.py`, `services/agent/tests/test_api.py`, `apps/web/lib/agent-client.test.ts`

**Interfaces:**
- `Mem0Store.test_connection() -> bool`
- `POST /v1/memory/test` returns `{ "connected": bool }` without returning a key.

- [ ] Write a failing test for a successful scoped Mem0 search and local-memory fallback.
- [ ] Run focused pytest and observe the missing store failure.
- [ ] Implement encrypted Mem0 key storage, test route, add/search bridge, and API proxy.
- [ ] Run focused tests and commit `Add Mem0 memory connection`.

### Task 4: Three-stage UI, history upload, and settings

**Files:**
- Create: `apps/web/components/history-library-page.tsx`
- Modify: `apps/web/components/workbench.tsx`, `apps/web/components/settings-page.tsx`, `apps/web/components/app-header.tsx`, `apps/web/app/history/page.tsx`, `apps/web/app/styles.css`
- Test: `apps/web/lib/ui-contract.test.ts`, `apps/web/lib/agent-client.test.ts`

**Interfaces:**
- `streamRun(brief, onEvent) -> Promise<void>`.

- [ ] Write failing UI contract tests for `需求上传`, `相似历史需求`, `模板与格式`, `Mem0 API Key`, and `历史 PRD`.
- [ ] Run focused Vitest and observe the contract failure.
- [ ] Implement streamed status rendering, three stages, history PRD upload, prompt input, and Mem0 connection control.
- [ ] Run frontend suite and production build, then commit `Reshape PRD intake flow`.

### Task 5: Review and publish

- [ ] Run `npm run test:web`, `PYTHONPATH=services/agent .venv/bin/pytest -q services/agent/tests`, production build, and Compose validation.
- [ ] Run the review skill against the final commit range and fix critical or important findings.
- [ ] Add the GitHub remote, push the feature branch, and report the branch URL.
