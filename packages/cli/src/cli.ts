#!/usr/bin/env node
import { readFile, writeFile, readdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { CORE_VERSION, parseLedger, serializeLedger, verifyLedger, parseDecisionLog, serializeDecisionLog, appendDecision, emptyDecisionLog, applyDecisionToEntry, decisionLogConsistency, importFromFolder, importFromAssetcat, emptyLedger, buildSpdxJson, serializeSpdxJson, serializeCreditLines, type Decision, type Ledger } from "assetledger-core";

const args = process.argv.slice(2);
const cmd: string | undefined = args[0];

if (cmd === "import") {
  // usage: assetledger import <ledger.toml> --folder <dir> | --assetcat <bundle.toml>
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) { console.error("usage: assetledger import <ledger.toml> --folder <dir> | --assetcat <bundle.toml>"); process.exit(2); }
  let folder: string | undefined; let bundle: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--folder") folder = rest[++i];
    else if (rest[i] === "--assetcat") bundle = rest[++i];
  }
  if (!folder && !bundle) { console.error("usage: assetledger import <ledger.toml> --folder <dir> | --assetcat <bundle.toml>"); process.exit(2); }
  let ledger: Ledger;
  try { ledger = parseLedger(await readFile(ledgerPath, "utf8")); }
  catch (e: any) { if (e?.code === "ENOENT") ledger = emptyLedger(); else throw e; }
  const base = resolve(ledgerPath, "..");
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
    const rel = filtered.map((p) => {
      const r = p.startsWith(ledgerDir) ? p.slice(ledgerDir.length + 1) : p;
      return r;
    });
    const imported = await importFromFolder(rel, { readFile: async (p) => new Uint8Array(await readFile(resolve(ledgerDir, p))) });
    for (const a of imported.assets) {
      if (existing.has(a.path)) continue;
      ledger.assets.push(a); existing.add(a.path); added++;
    }
  }
  if (bundle) {
    const imported = importFromAssetcat(await readFile(bundle, "utf8"));
    for (const a of imported.assets) {
      if (existing.has(a.path)) continue;
      ledger.assets.push(a); existing.add(a.path); added++;
    }
  }
  await writeFile(ledgerPath, serializeLedger(ledger));
  console.log(`imported ${added} asset(s) into ${ledgerPath}`);
  process.exit(0);
}

if (cmd === "export") {
  // usage: assetledger export <ledger.toml> [--format json|text] [--out <file>] [--name <n>] [--version <v>]
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) { console.error("usage: assetledger export <ledger.toml> [--format json|text] [--out <file>] [--name <n>] [--version <v>]"); process.exit(2); }
  let format: "json" | "text" = "json"; let out: string | undefined; let name: string | undefined; let version: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--format") format = rest[++i] as "json" | "text";
    else if (rest[i] === "--out") out = rest[++i];
    else if (rest[i] === "--name") name = rest[++i];
    else if (rest[i] === "--version") version = rest[++i];
  }
  if (format !== "json" && format !== "text") { console.error("--format must be json or text"); process.exit(2); }
  const ledger = parseLedger(await readFile(ledgerPath, "utf8"));
  const content = format === "json" ? serializeSpdxJson(ledger, { name, version }) : serializeCreditLines(ledger);
  if (out) { await writeFile(out, content); console.log(`wrote ${format} export to ${out}`); }
  else console.log(content);
  process.exit(0);
}

if (cmd === "--version" || cmd === "-v") {
  console.log(`assetledger ${CORE_VERSION}`);
  process.exit(0);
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

if (cmd === "verify") {
  const ledgerPath = args[1];
  if (!ledgerPath) { console.error("usage: assetledger verify <ledger.toml>"); process.exit(2); }
  const text = await readFile(ledgerPath, "utf8");
  const ledger = parseLedger(text);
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

if (cmd === "decide") {
  // usage: assetledger decide <ledger.toml> <asset-id> <decision> [--rationale "..."] [--reviewer "..."]
  const [ledgerPath, assetId, decision, ...rest] = args.slice(1);
  if (!ledgerPath || !assetId || !decision) { console.error("usage: assetledger decide <ledger.toml> <asset-id> <accepted|rejected|replaced> [--rationale ...] [--reviewer ...]"); process.exit(2); }
  if (!["accepted", "rejected", "replaced"].includes(decision)) { console.error("decision must be accepted|rejected|replaced"); process.exit(2); }
  let rationale: string | undefined; let reviewer: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--rationale") rationale = rest[++i];
    else if (rest[i] === "--reviewer") reviewer = rest[++i];
  }
  const text = await readFile(ledgerPath, "utf8");
  const ledger = parseLedger(text);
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
  if (issues.length) { console.error("consistency issues:\n" + issues.join("\n")); process.exit(1); }
  process.exit(0);
}

if (cmd === "decisions") {
  const ledgerPath = args[1];
  if (!ledgerPath) { console.error("usage: assetledger decisions <ledger.toml>"); process.exit(2); }
  const log = await readLog(ledgerPath);
  for (const e of log.entries) console.log(`${e.date}  ${e.decision.padEnd(9)} ${e.asset_id}${e.reviewer ? `  by ${e.reviewer}` : ""}${e.rationale ? `  — ${e.rationale}` : ""}`);
  console.log(`\n${log.entries.length} entries`);
  process.exit(0);
}

if (cmd === "import") {
  // usage: assetledger import <ledger.toml> --folder <dir> | --assetcat <bundle.toml>
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) { console.error("usage: assetledger import <ledger.toml> --folder <dir> | --assetcat <bundle.toml>"); process.exit(2); }
  let folder: string | undefined; let bundle: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--folder") folder = rest[++i];
    else if (rest[i] === "--assetcat") bundle = rest[++i];
  }
  if (!folder && !bundle) { console.error("usage: assetledger import <ledger.toml> --folder <dir> | --assetcat <bundle.toml>"); process.exit(2); }
  let ledger: Ledger;
  try { ledger = parseLedger(await readFile(ledgerPath, "utf8")); }
  catch (e: any) { if (e?.code === "ENOENT") ledger = emptyLedger(); else throw e; }
  const base = resolve(ledgerPath, "..");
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
    const rel = filtered.map((p) => {
      const r = p.startsWith(ledgerDir) ? p.slice(ledgerDir.length + 1) : p;
      return r;
    });
    const imported = await importFromFolder(rel, { readFile: async (p) => new Uint8Array(await readFile(resolve(ledgerDir, p))) });
    for (const a of imported.assets) {
      if (existing.has(a.path)) continue;
      ledger.assets.push(a); existing.add(a.path); added++;
    }
  }
  if (bundle) {
    const imported = importFromAssetcat(await readFile(bundle, "utf8"));
    for (const a of imported.assets) {
      if (existing.has(a.path)) continue;
      ledger.assets.push(a); existing.add(a.path); added++;
    }
  }
  await writeFile(ledgerPath, serializeLedger(ledger));
  console.log(`imported ${added} asset(s) into ${ledgerPath}`);
  process.exit(0);
}

if (cmd === "export") {
  // usage: assetledger export <ledger.toml> [--format json|text] [--out <file>] [--name <n>] [--version <v>]
  const [ledgerPath, ...rest] = args.slice(1);
  if (!ledgerPath) { console.error("usage: assetledger export <ledger.toml> [--format json|text] [--out <file>] [--name <n>] [--version <v>]"); process.exit(2); }
  let format: "json" | "text" = "json"; let out: string | undefined; let name: string | undefined; let version: string | undefined;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--format") format = rest[++i] as "json" | "text";
    else if (rest[i] === "--out") out = rest[++i];
    else if (rest[i] === "--name") name = rest[++i];
    else if (rest[i] === "--version") version = rest[++i];
  }
  if (format !== "json" && format !== "text") { console.error("--format must be json or text"); process.exit(2); }
  const ledger = parseLedger(await readFile(ledgerPath, "utf8"));
  const content = format === "json" ? serializeSpdxJson(ledger, { name, version }) : serializeCreditLines(ledger);
  if (out) { await writeFile(out, content); console.log(`wrote ${format} export to ${out}`); }
  else console.log(content);
  process.exit(0);
}

console.log(`assetledger ${CORE_VERSION}`);
console.log("commands: verify <ledger.toml> | decide <ledger.toml> <asset-id> <decision> | decisions <ledger.toml> | import <ledger.toml> --folder <dir> | --assetcat <bundle.toml> | export <ledger.toml> [--format json|text] [--out <file>]");
