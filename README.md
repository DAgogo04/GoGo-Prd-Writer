# PRD Writer

PRD Writer turns a product request or uploaded document into a reviewable PRD.

## Flow

1. Describe a requirement or upload a Markdown, TXT, or DOCX file.
2. Answer missing questions in chat.
3. Review technical gaps or skip the check.
4. Generate a prototype or skip it.
5. Edit and export the PRD.

The app stores generated PRDs in history. Templates and settings are separate routes. The Agent proposes a memory from preference-like messages and asks before saving it.

## Local run

```bash
cp .env.example .env
docker compose up --build
```

Open <http://localhost:3000>. In **设置**, add a DeepSeek, OpenAI, or compatible company endpoint.

`AGENT_INTERNAL_TOKEN` and `APP_ENCRYPTION_KEY` need distinct random values:

```bash
openssl rand -hex 32
```

Docker stores the SQLite database in the named `prd-data` volume.

## Development

```bash
python3 -m venv .venv
.venv/bin/pip install -e 'services/agent[dev]'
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
