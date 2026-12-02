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
