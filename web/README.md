# Haat web store

The customer shopping app in a browser. Architecture, theme, tests and the parity table with the
mobile app are in [docs/WEB.md](../docs/WEB.md); the decision record is
[ADR 0008](../docs/adr/0008-customer-web-store.md).

```bash
cp .env.example .env.local   # API_URL=http://localhost:4000/api/v1
pnpm install
pnpm dev                     # http://localhost:3001
pnpm test                    # unit
pnpm test:e2e                # Playwright, needs `docker compose up -d postgres mailpit`
```
