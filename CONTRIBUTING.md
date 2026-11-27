# Contributing

Issues and pull requests are welcome. Keep changes small, add a failing test before implementation, and run both test suites plus the production web build before opening a pull request.

```bash
npm run test:web
.venv/bin/pytest services/agent/tests -q
npm --workspace @prd-writer/web run build
```

Never commit API keys, uploaded company documents, local databases, or `.env` files.
