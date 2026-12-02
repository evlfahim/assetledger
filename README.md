# AssetLedger

Local-first asset provenance ledger for games. See SENTRY-PLAN.md.

## Layout
- packages/core — pure TypeScript library (no DOM/Node-specific imports)
- packages/cli — CLI wrapper (`assetledger`)
- packages/web — zero-build local web UI (static HTML/JS)
- fixtures/library — sample asset library

## Develop
```
npm install
npm run build
npm test
```

## Web UI
Serve the local web UI (browse/filter/search, verify button, decision log):
```
assetledger serve fixtures/library/ledger.toml --port 4173
```
Then open http://localhost:4173/. The UI reads/writes the ledger and decisions.toml next to it via local API endpoints (`/api/ledger`, `/api/verify`, `/api/decide`).

## AI tagging (advisory, off by default)
`assetledger tag <ledger.toml>` prints heuristic kind/style suggestions per asset (extension + filename keywords, no network, no paid services). `--apply` fills empty `kind` fields only — it never overwrites an existing kind. Suggestions are advisory and never change the ledger on their own.
