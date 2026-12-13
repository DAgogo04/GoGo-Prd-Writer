# Agentic Intake, RAG, and Memory Design

## Goal

Replace the fixed requirement form with a model-driven intake agent, show retrieval progress as a stream, and allow users to configure their own generation, embedding, and Mem0 credentials.

## Core flow

The primary progress line has three user-facing stages:

1. 需求上传
2. 相似历史需求
3. 模板与格式

PRD generation follows the third stage. Prototype generation and technical review are optional actions inside the generated PRD, in that order. They are not primary navigation stages.

## Requirement intake

The agent receives the full conversation and uploaded source text. It returns a structured assessment with `accept`, `clarify`, or `reject`:

- `accept` includes a concise requirement brief and moves to historical retrieval.
- `clarify` asks one focused question without claiming the input filled a requirement field.
- `reject` explains that the response is unrelated to the active requirement and does not advance.

The system prompt is user-editable from Settings. A default prompt requires the model to reject unrelated responses, preserve source facts, and ask only for information needed to prepare the brief. The browser never sees model keys.

## Streaming progress

`POST /v1/runs/stream` emits server-sent events. Events have a `stage` and `message`. Retrieval emits `正在解析需求`, `正在检索历史 PRD`, and `已找到 N 条相似需求` before returning the source list. The browser renders each event in the conversation while preserving completed events.

## Historical PRD library and RAG

The upper-right `历史 PRD` page accepts Markdown, text, and DOCX PRDs. Indexed documents are stored locally and retrieved through LlamaIndex using a configured OpenAI-compatible embedding endpoint. The configured embedding model controls LlamaIndex's embedding adapter. If LlamaIndex is unavailable or no embedding provider is connected, keyword retrieval remains available and the stream reports that source matching used keywords.

The settings page contains separate cards for PRD generation, RAG embedding, and the intake prompt. It does not connect to Jira, Confluence, or other company systems.

## Memory

Mem0 Platform is optional and configured by a write-only API key in Settings. `POST /v1/memory/test` performs a harmless scoped search to verify the key. On successful user confirmation, the application stores a preference in the existing local preference store and attempts to add it to Mem0. A later run retrieves matching Mem0 memories and combines them with local confirmed preferences. Local memory remains the fallback when Mem0 is not configured or is unavailable.

## Safety

- API keys are encrypted at rest and are never returned by any API response.
- The intake prompt is text only and is sent only to the selected server-side model.
- SSE uses the same internal-token boundary as existing agent routes.
- Uploaded files retain existing extension and five-megabyte limits; document text is rendered as text, never HTML.
- Remote model endpoints must remain HTTPS unless they are localhost.

## Testing

- Intake tests cover unrelated input rejection and focused clarification.
- Streaming tests assert ordered retrieval events.
- Memory tests cover Mem0 test success, local fallback, and key non-disclosure.
- UI contract tests cover the three-stage line, history upload route, prompt input, and Mem0 test control.
