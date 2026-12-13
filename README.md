# PRD Writer

PRD Writer turns a product request or uploaded document into an editable PRD.

## Flow

1. Upload a requirement or write it in chat.
2. Retrieve similar historical PRDs.
3. Choose an existing template or create one, then edit its fields and format.
4. Generate a prototype when needed.
5. Run technical review when needed.
6. Generate, edit, and export the PRD.

Prototype generation and technical review remain visible workflow stages. Click `下一步` to continue when either one is not needed.

## Local run

```bash
cp .env.example .env
docker compose up --build
```

Open <http://localhost:3000>. In **设置**, configure a PRD-generation model. Add an embedding model to enable LlamaIndex retrieval, and optionally add a rerank model to reorder retrieved PRDs. The 通义千问 presets use `text-embedding-v4` for embedding and `qwen3-rerank` for rerank. Paste a Mem0 Platform key and use **测试 Mem0** after creating that key.

`AGENT_INTERNAL_TOKEN` and `APP_ENCRYPTION_KEY` need distinct random values:

```bash
openssl rand -hex 32
```

Docker stores the SQLite database in the named `prd-data` volume.

If Docker reports a timeout for `auth.docker.io`, Docker Desktop cannot reach Docker Hub. Configure the active HTTP/HTTPS proxy in Docker Desktop under **Settings → Resources → Proxies**, apply the change, restart Docker Desktop, then rerun `docker compose up --build`.

## Development

```bash
python3 -m venv .venv
.venv/bin/pip install -e 'services/agent[dev,memory,rag]'
npm install
npm run test:web
.venv/bin/pytest services/agent/tests -q
npm --workspace @prd-writer/web run build
```

## Boundaries

- This release is a local, single-user MVP.
- API keys are encrypted with `APP_ENCRYPTION_KEY` and are not sent back to the browser.
- Jira publishing, SSO, multi-user workspaces, Figma API generation, and PDF parsing are not implemented.

## License

MIT
