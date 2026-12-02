# AssetLedger

**A local-first, plain-file asset provenance ledger for games — every asset tied to a recorded decision (source, license, fidelity, why it was accepted), with one-click verify.**

![AssetLedger web UI — desktop](docs/screenshots/desktop.png)
![AssetLedger web UI — mobile](docs/screenshots/mobile.png)

No paid services, no network. Plain TOML files next to the asset library, diffable in git.

## Why it's better than the alternatives

| Tool | What it records | What's missing |
|---|---|---|
| AssetCat | Licenses / AI provenance | The *decision* behind an asset — AssetLedger stores the why (accepted/rejected/replaced, by whom, when, and why) alongside source and license |
| Assetgrove | Generation lineage | Only for AI-generated art — AssetLedger covers hand-made, purchased, and AI assets uniformly |
| Luanti Game Architect | License provenance | A side feature — AssetLedger makes provenance the core, with a decision log and SBOM export |
| Klin | Machine-enforced license gate | Coarse — AssetLedger adds fidelity/quality tracking and one-click verification of the whole ledger |

## Features

- Plain-file ledger (TOML) next to the asset library: source, license, fidelity, AI-generated flag, decision (accept/reject/replace), rationale, reviewer, date
- One-click verify: re-hash every asset, check license metadata against the SPDX list, confirm decision-log consistency — pass/fail report
- CLI + local web UI (browse, filter by license/fidelity/decision, search)
- Decision log: every accept/reject/replace is an append-only entry, diffable in git
- SBOM / credit-line export (SPDX-style JSON + text) for shipping with the game
- Import from existing assetcat-style TOML bundles and from a folder of files
- Optional AI tagging pass (local, heuristic, advisory only) for kind/style
- Plugin-ready core: pure TypeScript library with no UI imports, wrapped by CLI and web UI

## Install & run

Requires Node.js 20+.

```bash
npm install
npm run build
```

Quick start (fixture library included):

```bash
# Add an asset to a ledger (creates it if missing)
node packages/cli/dist/cli.js add fixtures/library/ledger.toml --path textures/hero_bg.png --license CC-BY-4.0 --fidelity high --kind texture --source AI --ai

# List assets (filter by license/fidelity/decision, search)
node packages/cli/dist/cli.js list fixtures/library/ledger.toml --license CC0-1.0

# One-click verify
node packages/cli/dist/cli.js verify fixtures/library/ledger.toml

# Record a decision (append-only decision log)
node packages/cli/dist/cli.js decide fixtures/library/ledger.toml ui_button accepted --reviewer alice --rationale "ship it"

# Export SPDX-style SBOM (JSON) or credit lines (text)
node packages/cli/dist/cli.js export fixtures/library/ledger.toml --format json --out sbom.json
node packages/cli/dist/cli.js export fixtures/library/ledger.toml --format text

# Serve the local web UI
node packages/cli/dist/cli.js serve fixtures/library/ledger.toml --port 4173
```

Or install the CLI globally from the workspace (`npm link` in `packages/cli`) and use `assetledger <command>` directly.

## Tests

```bash
npm test
```

Runs vitest across all packages (core, CLI, web).

## Ledger format (TOML)

`ledger.toml` lives next to the asset library:

```toml
version = 1

[[assets]]
id = "hero_bg"
path = "textures/hero_bg.png"
kind = "texture"
source = "AI"
license = "CC-BY-4.0"
fidelity = "high"
ai_generated = true
sha256 = "77ce8f65d6f308689261faa0d17e99141188213ecef1ad4d09254e1f4b7d7fe1"
decision = "accepted"
reviewer = "bob"
date = "2026-12-02"
```

Fields: `id`, `path`, `kind`, `source`, `license` (SPDX id), `fidelity` (low|medium|high), `ai_generated`, `sha256`, `decision` (accepted|rejected|replaced), `rationale`, `reviewer`, `date`. Validation happens on load; invalid ledgers are rejected with a clear error.

Decisions are appended to `decisions.toml` next to the ledger (append-only, git-diffable). The ledger entry is updated to the latest decision.

## CLI commands

- `add <ledger.toml> --path <file> [--id <id>] [--license <spdx>] [--fidelity low|medium|high] [--kind <k>] [--source <s>] [--ai] [--decision accepted|rejected|replaced] [--rationale <r>] [--reviewer <r>]`
- `list <ledger.toml> [--license <id>] [--fidelity <f>] [--decision <d>] [--ai] [--search <q>]`
- `verify <ledger.toml>`
- `decide <ledger.toml> <asset-id> <accepted|rejected|replaced> [--rationale <r>] [--reviewer <r>]`
- `decisions <ledger.toml>` — print the decision log
- `import <ledger.toml> --folder <dir> | --assetcat <bundle.toml>` — import from a folder of files or an assetcat-style TOML bundle
- `export <ledger.toml> [--format json|text] [--out <file>] [--name <n>] [--version <v>]` — SPDX-style JSON SBOM or human-readable credit lines
- `serve <ledger.toml> [--port <n>]` — local web UI (default port 4173)
- `tag <ledger.toml> [--apply]` — advisory AI tagging pass
- `--version`

## Web UI

`assetledger serve <ledger.toml>` serves a zero-build static UI at http://localhost:4173/ with browse/filter (search, license, fidelity, decision, AI-only), per-asset accept/reject/replace buttons, a verify button with pass/warn/fail summary, and a decision-log table. The UI reads/writes the ledger and decisions.toml via local API endpoints (`/api/ledger`, `/api/verify`, `/api/decide`).

## AI tagging (advisory, off by default)

`assetledger tag <ledger.toml>` prints heuristic kind/style suggestions per asset (extension + filename keywords, no network, no paid services). `--apply` fills empty `kind` fields only — it never overwrites an existing kind. Suggestions are advisory and never change the ledger on their own.

## Use as a plugin

The core is a pure TypeScript library with no DOM/Node-specific imports — wrap it as a Claude Code/Codex skill or editor plugin by calling the core API:

```ts
import {
  parseLedger, serializeLedger, validateLedger,
  verifyLedger, appendDecision, parseDecisionLog, serializeDecisionLog,
  buildSpdxJson, serializeSpdxJson, buildCreditLines, serializeCreditLines,
  suggestTags, applySuggestions, importFromFolder, importFromAssetcat,
} from "assetledger-core";

const ledger = parseLedger(tomlText);
const report = await verifyLedger(ledger, {
  readFile: (p) => fs.promises.readFile(p), // paths are relative to the ledger
});
```

Core exports: `parseLedger`/`serializeLedger`/`validateLedger`, `verifyLedger` (hash + SPDX license + decision-log consistency), `appendDecision`/`latestDecisions`/`decisionLogConsistency`, `buildSpdxJson`/`serializeSpdxJson`/`buildCreditLines`/`serializeCreditLines`, `suggestTags`/`applySuggestions`, `importFromFolder`/`importFromAssetcat`, plus `CORE_VERSION`.

## Layout

- `packages/core` — pure TypeScript library (no DOM/Node-specific imports); the plugin-ready API
- `packages/cli` — `assetledger` CLI wrapper
- `packages/web` — zero-build local web UI (static HTML/JS, served by the CLI)
- `fixtures/library` — sample asset library

## Development

```bash
npm run build   # build all packages
npm test        # vitest across packages
```
