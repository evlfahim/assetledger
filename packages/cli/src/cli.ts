#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { CORE_VERSION, parseLedger, verifyLedger } from "assetledger-core";

const args = process.argv.slice(2);
const cmd = args[0];

if (cmd === "--version" || cmd === "-v") {
  console.log(`assetledger ${CORE_VERSION}`);
  process.exit(0);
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

console.log(`assetledger ${CORE_VERSION}`);
console.log("commands: verify <ledger.toml>");
