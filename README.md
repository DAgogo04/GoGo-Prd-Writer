# PRD Writer

PRD Writer turns a product request or uploaded document into an editable PRD.

## Flow

1. Upload a requirement or write it in chat.
2. Retrieve similar historical PRDs.
3. Choose a template and edit its format.
4. Generate, edit, and export the PRD.

Prototype generation and technical review are optional actions after the PRD is generated.

## Local run

```bash
cp .env.example .env
docker compose up --build
```

Open <http://localhost:3000>. In **设置**, configure a PRD-generation model. Add an embedding model to enable LlamaIndex retrieval. Paste a Mem0 Platform key and use **测试 Mem0** after creating that key; the button saves the key and performs a scoped Mem0 search.

`AGENT_INTERNAL_TOKEN` and `APP_ENCRYPTION_KEY` need distinct random values:

```bash
openssl rand -hex 32
```

Docker stores the SQLite database in the named `prd-data` volume.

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
