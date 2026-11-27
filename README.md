# PRD Writer

An open-source, evidence-aware PRD workspace for product teams. It combines a LangGraph workflow, user-selected document parsing, private RAG, and inspectable preference memory.

## What is implemented

- FastAPI service with a LangGraph requirement gate: incomplete briefs stop for clarification; briefs with evidence produce a draft for human review.
- Parser boundary for local text, an OpenAI-compatible selected model, or a company parsing API.
- Preference-memory boundary with strict workspace/user/project scoping. The Mem0 adapter is ready for self-hosted use; only confirmed preferences should enter production prompts.
- Next.js workbench that shows the brief, memory rules, Agent state, questions, evidence and draft output.
- Same-origin server-side proxy for the agent token. Browser code never receives it.

## Memory policy

This project intentionally separates three kinds of state:

1. **LangGraph state** — one run's progress and human-interrupt/recovery state.
2. **Explicit preferences in Postgres** — user-confirmed rules such as `SEO feature pages do not contain value propositions`; these are versioned, visible and deletable.
3. **Mem0 candidates** — semantic recall of likely preferences from conversation. They are suggestions until the user confirms them. Mem0 can be installed in-process or self-hosted with `pip install '.[memory]'`.

Project rules override a user's general rules. Candidate memories never override confirmed rules.

## Local run

```bash
cp .env.example .env
# Replace AGENT_INTERNAL_TOKEN with a long random value.
docker compose up --build
```

Open `http://localhost:3000`. For local development run the agent with `AGENT_INTERNAL_TOKEN=... .venv/bin/uvicorn app.api:app --app-dir services/agent --reload` and the web app with `npm --workspace @prd-writer/web run dev`.

## Model and document ingestion modes

The frontend will offer three user-visible choices at upload time:

- **Local parser:** deterministic Markdown/TXT parsing; use for trusted text and auditable headings.
- **Selected model:** send content to the workspace's configured OpenAI-compatible model endpoint with the selected `model` name.
- **Company API:** send the content to a company-provided parser endpoint; credentials remain server-side and are encrypted at rest in the production persistence layer.

The embedding model is independent of the parsing model. Store its name and vector dimension with the knowledge-base version; changing it requires re-indexing.

## Production requirements before real data

- Configure Supabase Auth/JWT validation and Postgres Row Level Security for every workspace resource.
- Add encrypted secrets storage, upload size/type limits, antivirus scanning, and DOCX/PDF extraction workers.
- Use pgvector as the default team-scale RAG store; retain a `VectorStore` adapter for Milvus when scale or cross-department tenancy requires it.
- Add Jira/Confluence OAuth 2.0 3LO only after an administrator registers the application and grants scopes.

## Verification

```bash
npm run test:web
.venv/bin/pytest services/agent/tests -q
npm --workspace @prd-writer/web run build
```

## License

MIT
