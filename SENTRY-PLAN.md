# AssetLedger

> A local-first, plain-file asset provenance ledger for games that ties every asset to a recorded decision (source, license, fidelity, why it was accepted) with one-click verify.

Task: AssetLedger: local-first asset provenance ledger for games that records source, license and fidelity, with one-click verify; better than asset lists by tying each asset to a decision #game #web _(idea from Jarvis)_

## Why it is better than what exists
- AssetCat: records licenses/AI provenance but not the decision behind an asset — AssetLedger stores the why (accepted/rejected/replaced, by whom, when, and why) alongside source and license
- Assetgrove: traces generation but only for AI-generated art — AssetLedger covers hand-made, purchased, and AI assets uniformly
- Luanti Game Architect: license provenance is a side feature — AssetLedger makes provenance the core, with a decision log and SBOM export
- Klin: licence gate is machine-enforced but coarse — AssetLedger adds fidelity/quality tracking and one-click verification of the whole ledger

## Features
- Plain-file ledger (TOML/JSON) next to the asset library: source, license, fidelity, AI-generated flag, decision (accept/reject/replace), rationale, reviewer, date
- One-click verify: re-hash every asset, check license metadata against SPDX list, confirm decision log is consistent, report pass/fail with a report file
- CLI + local web UI (browse, filter by license/fidelity/decision, search)
- Decision log: every accept/reject/replace is an append-only entry, diffable in git
- SBOM/credit-line export (SPDX-style) for shipping with the game
- Import from existing assetcat-style TOML bundles and from a folder of files
- Optional AI tagging/vision pass (local model) for kind/style, advisory only
- Plugin-ready core: pure TypeScript library with no UI imports, wrapped by CLI and web UI

## Stack
TypeScript/Node (core library + CLI) with a zero-build local web UI (static HTML/JS served by the CLI); plain TOML/JSON ledger files; no paid services

## Becoming a plugin
Core logic lives in a separate package (assetledger-core) with no DOM/Node-specific imports; the CLI and web UI are thin wrappers, so it can be wrapped as a Claude Code/Codex skill or editor plugin by calling the core API (add/verify/export)

## Steps
- [x] 1. Set up npm workspace (packages/core, packages/cli, packages/web) with TypeScript, vitest, and a sample fixture library; run tests
- [x] 2. Implement ledger schema (TOML) and load/save in core with validation; add unit tests
- [x] 3. Implement hashing and verify command (hash check, SPDX license check, decision-log consistency); add tests
- [x] 4. Implement decision log (append-only accept/reject/replace entries) with CLI commands; add tests
- [x] 5. Implement import from a folder and from assetcat-style TOML bundles; add tests
- [x] 6. Implement SBOM/credit-line export (SPDX-style JSON + text); add tests
- [x] 7. Build CLI (add, verify, decide, export, list) wrapping core; smoke-test on fixture library
- [x] 8. Build local web UI (browse/filter/search, verify button, decision view) served by CLI; smoke-test in browser
- [x] 9. Add optional local AI tagging pass (advisory, off by default); add tests
- [x] 10. Write README: how to run, how to use as a plugin, sample ledger, verify output
- [x] 11. Wrap CLI command handlers in a top-level error handler and print clean one-line errors (missing ledger, validation failure, EADDRINUSE, ENOENT) instead of stack traces
- [ ] 12. Make import --folder exclude decisions.toml and other ledger-adjacent files, and compute sha256 for imported entries missing it
- [ ] 13. Dedupe add by path (update existing entry or error clearly) and make UNLICENSED a recognized placeholder in verify instead of a WARN
- [ ] 14. Make decide report consistency issues without failing after recording, and surface web UI decide errors/exit codes cleanly
