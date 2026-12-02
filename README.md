# RareHub

A self-updating research engine and hub for rare genetic diseases. **BPAN first**, built to repeat for any disease.

- **What and why:** [docs/PROJECT.md](docs/PROJECT.md) — the living project document
- **Engine:** [docs/ENGINE.md](docs/ENGINE.md)
- **Design rules:** [docs/DESIGN.md](docs/DESIGN.md) · style page: `design/index.html`
- **Latest BPAN digest:** [data/bpan/LATEST.md](data/bpan/LATEST.md) (after the first run)

```
diseases/     one profile per disease (the only thing you add for a new disease)
engine/       collectors, merging, tagging, digest, stores, tests
data/         the collected dataset, committed by every run
supabase/     database schema (research graph, accounts and claims, patient logs)
design/       tokens.json (single style source), kit.css, style page
docs/         project, engine, design
```

Run: `npm ci && npm run engine -- --disease bpan` · Test: `npm test && npm run test:schema`
