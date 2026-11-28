# Retrieval, Model, and PRD Flow Design

## Goal

Make the PRD flow use a verified user-selected model, retrieve uploaded knowledge semantically when configured, and follow the product sequence requested by the user.

## Product flow

The progress nodes are:

1. 需求梳理
2. 知识检索
3. 模板选择
4. 原型生成
5. 技术质疑
6. PRD

The interface does not show "可跳过" under any node. At the prototype and technical-review screens, the user chooses a primary action or a quiet "跳过" action. Prototype generation is never automatic. Template selection happens after retrieval and before draft generation. The template screen lets a user choose a template and edit its sections before continuing.

## Model configuration

Providers remain compatible with DeepSeek, OpenAI, and OpenAI-compatible endpoints. A saved API key remains write-only: the UI clears the field after saving and never reads the secret back. Settings adds a connection test endpoint. It sends one minimal chat-completions request using the provider being saved and returns a compact success or failure result. A provider must pass this test before it can be marked active.

The active provider id is persisted locally by the browser. The chat flow reads that id before every generation. If there is no verified active provider, generation stops with a direct configuration error rather than silently producing a local draft. Provider request errors are returned as concise usable messages.

## Memory

Confirmed preferences remain in the existing SQLite store. This is the authoritative, inspectable, deletable memory store for the first release. The service applies only confirmed preferences to a run. Mem0 is not made a required dependency. An optional future adapter can map Mem0 entries into the same preference interface without changing the product behavior.

## Retrieval

The current keyword-only SQLite search is retained as a fallback. A configured embedding provider enables semantic similarity search for uploaded documents:

- Settings accepts an embedding endpoint, model, and key through the same provider mechanism.
- Documents are chunked at ingestion, embedded, and stored in SQLite alongside the original document metadata.
- A query is embedded at run time and cosine similarity returns the most relevant chunks.
- If no embedding provider is configured or an embedding request fails, the service falls back to keyword retrieval and reports that retrieval could not use semantic search.

This avoids a mandatory Chroma, Milvus, or external Mem0 deployment while preserving an upgrade path to pgvector for a multi-user deployment. The immediate local product uses SQLite because it matches the existing one-command Docker architecture.

## Generated artifacts

After template selection, model generation produces an editable draft. The prototype stage can produce a lightweight HTML preview from the selected template and brief. Technical review runs after the optional prototype stage. The final PRD editor remains editable and exportable as Markdown.

## Error handling

- Model test failures show the provider response without exposing the API key.
- An unverified provider cannot be selected for generation.
- Invalid embedding responses fall back to keyword search rather than discarding uploaded documents.
- Prototype and technical stages can be skipped by explicit user action only.

## Testing

- Provider verification tests cover success, rejected credentials, and no secret leakage.
- Retrieval tests cover semantic ranking and keyword fallback.
- Workflow tests cover the exact node order and both explicit skip paths.
- UI contract tests enforce the lack of "可跳过" labels, template-before-prototype ordering, and editable template fields.
