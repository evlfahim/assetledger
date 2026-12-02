import { isSpdxLicense } from "./spdx.js";
import { sha256Hex } from "./hash.js";
import type { Ledger, AssetEntry } from "./ledger.js";

export type CheckStatus = "pass" | "fail" | "warn";
export interface CheckResult {
  assetId: string;
  check: "hash" | "license" | "decision";
  status: CheckStatus;
  message: string;
}
export interface VerifyReport {
  ok: boolean;
  total: number;
  passed: number;
  failed: number;
  warned: number;
  checks: CheckResult[];
}
export interface VerifyOptions {
  readFile: (path: string) => Promise<Uint8Array>;
  hash?: (data: Uint8Array) => Promise<string>;
}

async function checkAsset(entry: AssetEntry, opts: VerifyOptions): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  // hash
  if (!entry.sha256) {
    results.push({ assetId: entry.id, check: "hash", status: "fail", message: "missing sha256 in ledger" });
  } else {
    try {
      const data = await opts.readFile(entry.path);
      const hash = opts.hash ?? sha256Hex;
      const actual = await hash(data);
      results.push(actual === entry.sha256
        ? { assetId: entry.id, check: "hash", status: "pass", message: "hash matches" }
        : { assetId: entry.id, check: "hash", status: "fail", message: `hash mismatch: expected ${entry.sha256.slice(0, 12)}… got ${actual.slice(0, 12)}…` });
    } catch (e) {
      results.push({ assetId: entry.id, check: "hash", status: "fail", message: `cannot read file: ${(e as Error).message}` });
    }
  }
  // license
  if (entry.license === "UNLICENSED") {
    results.push({ assetId: entry.id, check: "license", status: "pass", message: "UNLICENSED placeholder (not yet licensed)" });
  } else {
    results.push(isSpdxLicense(entry.license)
      ? { assetId: entry.id, check: "license", status: "pass", message: `${entry.license} is a known SPDX id` }
      : { assetId: entry.id, check: "license", status: "warn", message: `license "${entry.license}" not in SPDX list` });
  }
  // decision consistency
  if (entry.decision) {
    const missing: string[] = [];
    if (!entry.reviewer) missing.push("reviewer");
    if (!entry.date) missing.push("date");
    if (missing.length) results.push({ assetId: entry.id, check: "decision", status: "fail", message: `decision "${entry.decision}" missing ${missing.join(" and ")}` });
    else results.push({ assetId: entry.id, check: "decision", status: "pass", message: `decision "${entry.decision}" recorded by ${entry.reviewer} on ${entry.date}` });
  } else if (entry.date || entry.reviewer) {
    results.push({ assetId: entry.id, check: "decision", status: "warn", message: "reviewer/date present but no decision recorded" });
  } else {
    results.push({ assetId: entry.id, check: "decision", status: "warn", message: "no decision recorded" });
  }
  return results;
}

export async function verifyLedger(ledger: Ledger, opts: VerifyOptions): Promise<VerifyReport> {
  const checks: CheckResult[] = [];
  for (const entry of ledger.assets) {
    checks.push(...await checkAsset(entry, opts));
  }
  const failed = checks.filter((c) => c.status === "fail").length;
  const warned = checks.filter((c) => c.status === "warn").length;
  const passed = checks.filter((c) => c.status === "pass").length;
  return { ok: failed === 0, total: checks.length, passed, failed, warned, checks };
}
