# PRD Writer

Open-source, evidence-aware PRD workspace with user-owned model configuration, document retrieval, and inspectable preference memory.

## Current MVP

- Five-node progress flow: requirement → context → template → generation → editor.
- Requirement completeness gate and human-review state powered by LangGraph.
- Upload Markdown/TXT/DOCX (5 MB max), persist extracted text locally, and retrieve relevant evidence.
- Standard, SEO feature, and experiment templates. The SEO template omits selling points unless evidence requires them.
- Use a rules-based draft without any API, or connect DeepSeek, OpenAI, or any HTTPS OpenAI-compatible company endpoint in the UI.
- API keys are encrypted at rest and never returned to browser clients.
- User-confirmed preferences are visible, scoped, persisted, and injected into later generations.
- Editable Markdown output and download.

## Architecture and choices

| Concern | MVP choice | Why |
| --- | --- | --- |
| Web | Next.js + React + TypeScript | Fast full-stack UI and a server-only API proxy |
| Agent | FastAPI + LangGraph | Typed APIs and explicit workflow states |
| RAG | SQLite lexical retrieval | Zero extra service, transparent behavior, enough for a one-day MVP |
| Team-scale RAG | pgvector first; Milvus later | pgvector minimizes operations; Milvus is justified only at much larger scale |
| Memory | Confirmed SQLite preferences | This product needs auditable rules, not automatic opaque memory |
| Optional memory | Mem0 adapter | Useful later for semantic recall; not required for the core experience |
| Model APIs | OpenAI-compatible adapter | DeepSeek, OpenAI, gateways, and company endpoints share one surface |

Memory and RAG are deliberately separate: documents are evidence; memory is a user's evolving preference. Mem0 is open source (Apache-2.0), but it is not the default because adding an extraction model and vector database would increase cost and failure modes before this product needs semantic memory. Supermemory is compelling when connectors, multimodal ingestion, automatic contradiction handling, and a unified context engine become requirements.

## Similar open-source work

- [Requivo](https://github.com/jbkkz/requivo) asks high-value discovery questions and builds versioned requirements. It is the closest PRD/discovery project found, but is CLI/Claude-oriented and does not provide this workspace's upload + BYOK + confirmed-preference UI.
- [Mem0](https://github.com/mem0ai/mem0) is a broad memory infrastructure layer, not a PRD product.
- [Supermemory](https://github.com/supermemoryai/supermemory) combines memory, RAG, profiles, connectors, and file processing, but likewise is infrastructure rather than this product workflow.

The project therefore reuses proven infrastructure patterns without cloning a general memory platform.

## Run locally

1. Start Docker Desktop.
2. Create local configuration:

```bash
cp .env.example .env
openssl rand -hex 32 # use for AGENT_INTERNAL_TOKEN
openssl rand -hex 32 # use a different value for APP_ENCRYPTION_KEY
```

3. Start the app:

```bash
docker compose up --build
```

Open <http://localhost:3000>. Docker data lives in the named `prd-data` volume, so uploads, memories, and encrypted provider settings survive restarts.

The first Docker pull can time out on restricted networks. This is a Docker Hub connectivity issue, not an application error; retry after configuring a working registry mirror or proxy.

## Configure a model

Open **模型设置**, choose DeepSeek/OpenAI/custom, enter the endpoint, exact model name, and key, then save. The UI lists only public metadata after saving. Custom remote endpoints must use HTTPS; localhost HTTP is allowed for local models.

No model key is required to start the app or produce the deterministic rules-based draft. Model and embedding credentials belong in product configuration, not source code. This MVP does not require a separate embedding API because local retrieval is lexical.

## Development

```bash
python3 -m venv .venv
.venv/bin/pip install -e 'services/agent[dev]'
npm install
npm run test:web
.venv/bin/pytest services/agent/tests -q
npm --workspace @prd-writer/web run build
```

## Delivery roadmap

- **MVP (implemented):** local deployment, node progress, uploads, retrieval, BYOK model generation, confirmed preference memory, editor/export.
- **Team beta:** authentication, workspaces, Postgres/pgvector, PDF/DOCX parsing workers, version history, sharing, usage limits.
- **Enterprise:** SSO, audit log, KMS-backed secrets, antivirus/DLP, Jira/Confluence OAuth, queues, evaluation dashboards.

## Security boundaries

- Browser → same-origin Next.js routes → internal-token-protected agent.
- Provider keys are encrypted using `APP_ENCRYPTION_KEY`; never commit `.env`.
- This single-user MVP is for local/private evaluation. Add authentication and per-workspace authorization before exposing it publicly or ingesting company-confidential data.

## License

MIT
