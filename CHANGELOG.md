# Changelog

## 0.1.0

Initial release.

- Plain-file TOML ledger next to the asset library: source, license, fidelity, AI-generated flag, decision (accept/reject/replace), rationale, reviewer, date
- One-click verify: re-hash every asset, check license metadata against the SPDX id list, confirm decision-log consistency, with a pass/fail report
- Append-only decision log (`decisions.toml`), git-diffable
- CLI: `add`, `list`, `verify`, `decide`, `decisions`, `import` (folder + assetcat-style TOML bundles), `export` (SPDX-style JSON SBOM + credit-line text), `serve`, `tag`
- Local zero-build web UI: browse/filter/search, per-asset decision buttons, verify button, decision-log table
- Optional advisory AI tagging pass (heuristic, local, off by default)
- Plugin-ready core library (`assetledger-core`) with no DOM/Node-specific imports
