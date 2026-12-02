#!/usr/bin/env node
import { readFile, writeFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { resolve, dirname, relative } from "node:path";
import {
  CORE_VERSION, parseLedger, serializeLedger, validateLedger, emptyLedger,
  verifyLedger, parseDecisionLog, serializeDecisionLog, appendDecision, emptyDecisionLog,
  applyDecisionToEntry, decisionLogConsistency, importFromFolder, importFromAssetcat,
  buildSpdxJson, serializeSpdxJson, serializeCreditLines, sha256Hex,
  suggestTagsForLedger, applySuggestions,
  FIDELITIES, DECISIONS,
  type Decision, type Fidelity, type Ledger, type AssetEntry,
} from "assetledger-core";

const args = process.argv.slice(2);
const cmd: string | undefined = args[0];

function usage(): never {
  console.error(`usage: assetledger <command>
commands:
  add <ledger.toml> --path <file> [--id <id>] [--license <spdx>] [--fidelity low|medium|high] [--kind <k>] [--source <s>] [--ai] [--decision accepted|rejected|replaced] [--rationale <r>] [--reviewer <r>]
  list <ledger.toml> [--license <id>] [--fidelity <f>] [--decision <d>] [--ai] [--search <q>]
  verify <ledger.toml>
  decide <ledger.toml> <asset-id> <accepted|rejected|replaced> [--rationale <r>] [--reviewer <r>]
  decisions <ledger.toml>
  import <ledger.toml> --folder <dir> | --assetcat <bundle.toml>
  export <ledger.toml> [--format json|text] [--out <file>] [--name <n>] [--version <v>]
  serve <ledger.toml> [--port <n>]
  tag <ledger.toml> [--apply]
  --version`);
  process.exit(2);
}

function parseFlags(rest: string[]): { flags: Record<string, string | boolean>; positional: string[] } {
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = rest[i + 1];
      if (next === undefined || next.startsWith("--")) flags[key] = true;
      else { flags[key] = next; i++; }
    } else positional.push(a);
  }
  return { flags, positional };
}

function logPathFor(ledgerPath: string): string {
  return resolve(dirname(ledgerPath), "decisions.toml");
}

async function readLog(ledgerPath: string) {
  const p = logPathFor(ledgerPath);
  try { return parseDecisionLog(await readFile(p, "utf8")); }
  catch (e: any) {
    if (e?.code === "ENOENT") return emptyDecisionLog();
    if (e?.name === "DecisionLogValidationError") throw e;
    return emptyDecisionLog();
  }
}

async function loadLedger(ledgerPath: string): Promise<Ledger> {
  const text = await readFile(ledgerPath, "utf8");
  return parseLedger(text);
}

function slugify(path: string): string {
  return path.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "asset";
}

async function main() {
// ---- add ----
if (cmd === "add") {
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) usage();
  const { flags } = parseFlags(rest);
  const relPath = flags.path as string | undefined;
  if (!relPath) { console.error("add requires --path <file>"); process.exit(2); }
  const ledgerDir = resolve(dirname(ledgerPath));
  const abs = resolve(ledgerDir, relPath);
  let ledger: Ledger;
  try { ledger = await loadLedger(ledgerPath); }
  catch (e: any) { if (e?.code === "ENOENT") ledger = emptyLedger(); else throw e; }
  const data = await readFile(abs);
  const sha256 = await sha256Hex(new Uint8Array(data));
  const fidelity = (flags.fidelity as string | undefined);
  if (fidelity && !FIDELITIES.includes(fidelity as Fidelity)) { console.error(`--fidelity must be one of ${FIDELITIES.join("/")}`); process.exit(2); }
  const decision = flags.decision as string | undefined;
  if (decision && !DECISIONS.includes(decision as Decision)) { console.error(`--decision must be one of ${DECISIONS.join("/")}`); process.exit(2); }
  const existingByPath = ledger.assets.find((a) => a.path === relPath);
  let entry: AssetEntry;
  if (existingByPath) {
    entry = { ...existingByPath, sha256 };
    if (flags.license) entry.license = flags.license as string;
    if (fidelity) entry.fidelity = fidelity as Fidelity;
    if (flags.ai === true) entry.ai_generated = true;
    if (flags.kind) entry.kind = flags.kind as string;
    if (flags.source) entry.source = flags.source as string;
    if (decision) {
      entry.decision = decision as Decision;
      entry.reviewer = (flags.reviewer as string | undefined) ?? entry.reviewer;
      entry.rationale = (flags.rationale as string | undefined) ?? entry.rationale;
      entry.date = new Date().toISOString().slice(0, 10);
    }
    const next = { version: 1, assets: ledger.assets.map((a) => (a.path === relPath ? entry : a)) };
    validateLedger(next);
    await writeFile(ledgerPath, serializeLedger(next));
    if (decision) {
      const log = await readLog(ledgerPath);
      const nextLog = appendDecision(log, { asset_id: entry.id, decision: decision as Decision, rationale: entry.rationale, reviewer: entry.reviewer, date: entry.date!, ts: new Date().toISOString() });
      await writeFile(logPathFor(ledgerPath), serializeDecisionLog(nextLog));
    }
    console.log(`updated ${entry.id} (${relPath})`);
    process.exit(0);
  }
  let id = (flags.id as string | undefined) ?? slugify(relPath);
  const existing = new Set(ledger.assets.map((a) => a.id));
  let n = 2;
  while (existing.has(id)) id = `${slugify(relPath)}-${n++}`;
  entry = {
    id,
    path: relPath,
    license: (flags.license as string | undefined) ?? "UNLICENSED",
    fidelity: (fidelity as Fidelity | undefined) ?? "medium",
    ai_generated: flags.ai === true,
    sha256,
  };
  if (flags.kind) entry.kind = flags.kind as string;
  if (flags.source) entry.source = flags.source as string;
  if (decision) {
    entry.decision = decision as Decision;
    entry.reviewer = flags.reviewer as string | undefined;
    entry.rationale = flags.rationale as string | undefined;
    entry.date = new Date().toISOString().slice(0, 10);
  }
  const next = { version: 1, assets: [...ledger.assets, entry] };
  validateLedger(next);
  await writeFile(ledgerPath, serializeLedger(next));
  if (decision) {
    const log = await readLog(ledgerPath);
    const nextLog = appendDecision(log, { asset_id: id, decision: decision as Decision, rationale: entry.rationale, reviewer: entry.reviewer, date: entry.date!, ts: new Date().toISOString() });
    await writeFile(logPathFor(ledgerPath), serializeDecisionLog(nextLog));
  }
  console.log(`added ${id} (${relPath})`);
  process.exit(0);
}

// ---- list ----
if (cmd === "list") {
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) usage();
  const { flags } = parseFlags(rest);
  const ledger = await loadLedger(ledgerPath);
  const license = flags.license as string | undefined;
  const fidelity = flags.fidelity as string | undefined;
  const decision = flags.decision as string | undefined;
  const search = flags.search as string | undefined;
  const aiOnly = flags.ai === true;
  const rows = ledger.assets.filter((a) => {
    if (license && a.license !== license) return false;
    if (fidelity && a.fidelity !== fidelity) return false;
    if (decision && a.decision !== decision) return false;
    if (aiOnly && !a.ai_generated) return false;
    if (search) {
      const q = search.toLowerCase();
      const hay = `${a.id} ${a.path} ${a.kind ?? ""} ${a.source ?? ""} ${a.license}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  for (const a of rows) {
    console.log(`${a.id.padEnd(24)} ${a.fidelity.padEnd(6)} ${a.license.padEnd(16)} ${a.ai_generated ? "AI " : "    "} ${a.decision ?? "-"}  ${a.path}`);
  }
  console.log(`\n${rows.length} of ${ledger.assets.length} assets`);
  process.exit(0);
}

// ---- verify ----
if (cmd === "verify") {
  const ledgerPath = args[1];
  if (!ledgerPath) usage();
  const ledger = await loadLedger(ledgerPath);
  const base = resolve(ledgerPath, "..");
  const report = await verifyLedger(ledger, {
    readFile: async (p) => new Uint8Array(await readFile(resolve(base, p))),
  });
  for (const c of report.checks) {
    const icon = c.status === "pass" ? "PASS" : c.status === "warn" ? "WARN" : "FAIL";
    console.log(`${icon} [${c.check}] ${c.assetId}: ${c.message}`);
  }
  console.log(`\n${report.passed} passed, ${report.failed} failed, ${report.warned} warned (${report.total} checks)`);
  process.exit(report.ok ? 0 : 1);
}

// ---- decide ----
if (cmd === "decide") {
  const [ledgerPath, assetId, decision, ...rest] = args.slice(1);
  if (!ledgerPath || !assetId || !decision) usage();
  if (!DECISIONS.includes(decision as Decision)) { console.error(`decision must be one of ${DECISIONS.join("/")}`); process.exit(2); }
  const { flags } = parseFlags(rest);
  const rationale = flags.rationale as string | undefined;
  const reviewer = flags.reviewer as string | undefined;
  const ledger = await loadLedger(ledgerPath);
  const idx = ledger.assets.findIndex((a) => a.id === assetId);
  if (idx === -1) { console.error(`asset "${assetId}" not found in ledger`); process.exit(1); }
  const today = new Date().toISOString().slice(0, 10);
  const entry = { asset_id: assetId, decision: decision as Decision, rationale, reviewer, date: today, ts: new Date().toISOString() };
  const log = await readLog(ledgerPath);
  const nextLog = appendDecision(log, entry);
  const assets = [...ledger.assets];
  assets[idx] = applyDecisionToEntry(assets[idx], entry);
  const nextLedger = { version: 1, assets };
  await writeFile(ledgerPath, serializeLedger(nextLedger));
  await writeFile(logPathFor(ledgerPath), serializeDecisionLog(nextLog));
  const issues = decisionLogConsistency(nextLedger, nextLog).filter((i) => i.startsWith(assetId + ":"));
  console.log(`recorded ${decision} for ${assetId}`);
  if (issues.length) console.error("consistency issues (recorded anyway):\n" + issues.join("\n"));
  process.exit(0);
}

// ---- decisions ----
if (cmd === "decisions") {
  const ledgerPath = args[1];
  if (!ledgerPath) usage();
  const log = await readLog(ledgerPath);
  for (const e of log.entries) console.log(`${e.date}  ${e.decision.padEnd(9)} ${e.asset_id}${e.reviewer ? `  by ${e.reviewer}` : ""}${e.rationale ? `  — ${e.rationale}` : ""}`);
  console.log(`\n${log.entries.length} entries`);
  process.exit(0);
}

// ---- import ----
if (cmd === "import") {
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) usage();
  const { flags } = parseFlags(rest);
  const folder = flags.folder as string | undefined;
  const bundle = flags.assetcat as string | undefined;
  if (!folder && !bundle) { console.error("import requires --folder <dir> or --assetcat <bundle.toml>"); process.exit(2); }
  let ledger: Ledger;
  try { ledger = await loadLedger(ledgerPath); }
  catch (e: any) { if (e?.code === "ENOENT") ledger = emptyLedger(); else throw e; }
  const existing = new Set(ledger.assets.map((a) => a.path));
  let added = 0;
  if (folder) {
    const abs = resolve(folder);
    const files: string[] = [];
    async function walk(dir: string) {
      for (const ent of await readdir(dir, { withFileTypes: true })) {
        const p = resolve(dir, ent.name);
        if (ent.isDirectory()) await walk(p);
        else if (ent.isFile()) files.push(p);
      }
    }
    await walk(abs);
    const ledgerDir = resolve(dirname(ledgerPath));
    const ledgerAbs = resolve(ledgerPath);
    const filtered = files.filter((p) => p !== ledgerAbs);
    const rel = filtered.map((p) => p.startsWith(ledgerDir) ? relative(ledgerDir, p) : p);
    const imported = await importFromFolder(rel, { readFile: async (p) => new Uint8Array(await readFile(resolve(ledgerDir, p))) });
    for (const a of imported.assets) {
      if (existing.has(a.path)) continue;
      ledger.assets.push(a); existing.add(a.path); added++;
    }
  }
  if (bundle) {
    const ledgerDir = resolve(dirname(ledgerPath));
    const imported = await importFromAssetcat(await readFile(bundle, "utf8"), { readFile: async (p) => new Uint8Array(await readFile(resolve(ledgerDir, p))) });
    for (const a of imported.assets) {
      if (existing.has(a.path)) continue;
      ledger.assets.push(a); existing.add(a.path); added++;
    }
  }
  await writeFile(ledgerPath, serializeLedger(ledger));
  console.log(`imported ${added} asset(s) into ${ledgerPath}`);
  process.exit(0);
}

// ---- export ----
if (cmd === "export") {
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) usage();
  const { flags } = parseFlags(rest);
  const format = (flags.format as string | undefined) ?? "json";
  const out = flags.out as string | undefined;
  const name = flags.name as string | undefined;
  const version = flags.version as string | undefined;
  if (format !== "json" && format !== "text") { console.error("--format must be json or text"); process.exit(2); }
  const ledger = await loadLedger(ledgerPath);
  const content = format === "json" ? serializeSpdxJson(ledger, { name, version }) : serializeCreditLines(ledger);
  if (out) { await writeFile(out, content); console.log(`wrote ${format} export to ${out}`); }
  else console.log(content);
  process.exit(0);
}



// ---- tag ----
if (cmd === "tag") {
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) usage();
  const { flags } = parseFlags(rest);
  const ledger = await loadLedger(ledgerPath);
  const suggestions = suggestTagsForLedger(ledger);
  if (flags.apply) {
    const { ledger: out, applied } = applySuggestions(ledger, suggestions);
    await writeFile(ledgerPath, serializeLedger(out));
    console.log(`applied ${applied.length} kind suggestion(s): ${applied.join(", ") || "(none)"}`);
  } else {
    for (const s of suggestions) {
      const bits = [s.kind, s.style].filter(Boolean).join("/") || "(no signal)";
      console.log(`${s.assetId}: ${bits} (confidence ${s.confidence.toFixed(2)}, advisory) — ${s.reason}`);
    }
    console.log("(advisory only; use --apply to fill empty kind fields)");
  }
  process.exit(0);
}

// ---- serve ----
if (cmd === "serve") {
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) usage();
  const { flags } = parseFlags(rest);
  const port = Number(flags.port as string | undefined ?? 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) { console.error("--port must be 1-65535"); process.exit(2); }
  const absLedger = resolve(ledgerPath);
  const ledgerDir = dirname(absLedger);
  const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "web", "public");
  const mime: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml" };
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const path = url.pathname;
      if (path === "/api/ledger") {
        const ledger = await loadLedger(absLedger);
        const log = await readLog(absLedger);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ledger, log }));
        return;
      }
      if (path === "/api/verify" && req.method === "POST") {
        const ledger = await loadLedger(absLedger);
        const report = await verifyLedger(ledger, { readFile: async (p) => new Uint8Array(await readFile(resolve(ledgerDir, p))) });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(report));
        return;
      }
      if (path === "/api/decide" && req.method === "POST") {
        let body = "";
        for await (const chunk of req) body += chunk;
        const { assetId, decision, rationale, reviewer } = JSON.parse(body || "{}");
        if (!assetId || !decision || !DECISIONS.includes(decision)) { res.writeHead(400, { "content-type": "application/json" }); res.end(JSON.stringify({ error: "assetId and valid decision required" })); return; }
        const ledger = await loadLedger(absLedger);
        const idx = ledger.assets.findIndex((a) => a.id === assetId);
        if (idx === -1) { res.writeHead(404, { "content-type": "application/json" }); res.end(JSON.stringify({ error: "asset not found" })); return; }
        const today = new Date().toISOString().slice(0, 10);
        const entry = { asset_id: assetId, decision, rationale: rationale || undefined, reviewer: reviewer || undefined, date: today, ts: new Date().toISOString() };
        const log = await readLog(absLedger);
        const nextLog = appendDecision(log, entry);
        const assets = [...ledger.assets];
        assets[idx] = applyDecisionToEntry(assets[idx], entry);
        await writeFile(absLedger, serializeLedger({ version: 1, assets }));
        await writeFile(logPathFor(absLedger), serializeDecisionLog(nextLog));
        const issues = decisionLogConsistency({ version: 1, assets }, nextLog).filter((i) => i.startsWith(assetId + ":"));
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, entry, issues }));
        return;
      }
      // static
      let rel = path === "/" ? "/index.html" : path;
      const filePath = resolve(webRoot, "." + rel);
      if (!filePath.startsWith(webRoot)) { res.writeHead(403); res.end("forbidden"); return; }
      let data: Buffer;
      try { data = await readFile(filePath); }
      catch { res.writeHead(404); res.end("not found"); return; }
      res.writeHead(200, { "content-type": mime[filePath.slice(filePath.lastIndexOf("."))] ?? "application/octet-stream" });
      res.end(data);
    } catch (e: any) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: e?.message ?? String(e) }));
    }
  });
  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, () => {
      console.log(`AssetLedger UI: http://localhost:${port}/  (ledger: ${absLedger})`);
      resolveListen();
    });
  });
  process.on("SIGINT", () => process.exit(0));
}

if (cmd === "--version" || cmd === "-v" || cmd === "version") {
  console.log(`assetledger ${CORE_VERSION}`);
  process.exit(0);
}

if (cmd === "help" || cmd === "--help" || cmd === "-h" || !cmd) usage();

if (cmd !== "serve") { console.error(`unknown command: ${cmd}`); usage(); }
}

function errorMessage(e: any): string {
  if (e?.code === "ENOENT") return `error: file not found: ${e.path ?? "(unknown path)"}`;
  if (e?.code === "EADDRINUSE") return `error: port ${e.port ?? ""} already in use`.replace("  "," ");
  if (e?.name === "LedgerValidationError" || e?.name === "DecisionLogValidationError") return `error: ${e.message}`;
  if (e?.message) return `error: ${e.message}`;
  return `error: ${String(e)}`;
}

main().catch((e) => {
  console.error(errorMessage(e));
  process.exit(1);
});
