import { parse, stringify } from "smol-toml";
import { DECISIONS, type Decision, type Ledger, type AssetEntry } from "./ledger.js";

export interface DecisionEntry {
  asset_id: string;
  decision: Decision;
  rationale?: string;
  reviewer?: string;
  date: string;
  ts: string;
}

export interface DecisionLog {
  version: number;
  entries: DecisionEntry[];
}

export class DecisionLogValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid decision log: ${issues.join("; ")}`);
    this.name = "DecisionLogValidationError";
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function validateDecisionLog(raw: unknown): DecisionLog {
  const issues: string[] = [];
  if (!isPlainObject(raw)) throw new DecisionLogValidationError(["log must be a table"]);
  if (raw.version !== 1) issues.push("version must be 1");
  if (!Array.isArray(raw.entries)) { issues.push("entries must be an array"); throw new DecisionLogValidationError(issues); }
  const entries: DecisionEntry[] = [];
  raw.entries.forEach((e, i) => {
    const where = `entries[${i}]`;
    if (!isPlainObject(e)) { issues.push(`${where} must be a table`); return; }
    if (typeof e.asset_id !== "string" || e.asset_id.trim() === "") issues.push(`${where}.asset_id is required`);
    if (!DECISIONS.includes(e.decision as Decision)) issues.push(`${where}.decision must be one of ${DECISIONS.join("/")}`);
    if (typeof e.date !== "string" || !ISO_DATE.test(e.date)) issues.push(`${where}.date must be YYYY-MM-DD`);
    if (typeof e.ts !== "string" || Number.isNaN(Date.parse(e.ts))) issues.push(`${where}.ts must be an ISO timestamp`);
    for (const k of ["rationale", "reviewer"] as const) {
      if (e[k] !== undefined && typeof e[k] !== "string") issues.push(`${where}.${k} must be a string`);
    }
    entries.push(e as unknown as DecisionEntry);
  });
  if (issues.length) throw new DecisionLogValidationError(issues);
  return { version: 1, entries };
}

export function parseDecisionLog(text: string): DecisionLog {
  let raw: unknown;
  try { raw = parse(text); } catch (e) { throw new DecisionLogValidationError([`TOML parse error: ${(e as Error).message}`]); }
  return validateDecisionLog(raw);
}

export function serializeDecisionLog(log: DecisionLog): string {
  return stringify(validateDecisionLog(log) as unknown as Record<string, unknown>);
}

export function emptyDecisionLog(): DecisionLog {
  return { version: 1, entries: [] };
}

export function appendDecision(log: DecisionLog, entry: DecisionEntry): DecisionLog {
  const next = { version: 1 as const, entries: [...log.entries, entry] };
  validateDecisionLog(next);
  return next;
}

/** Apply a decision to an asset entry (updates the entry's decision fields). */
export function applyDecisionToEntry(entry: AssetEntry, entry2: DecisionEntry): AssetEntry {
  return { ...entry, decision: entry2.decision, rationale: entry2.rationale ?? entry.rationale, reviewer: entry2.reviewer ?? entry.reviewer, date: entry2.date };
}

/** Latest decision per asset id. */
export function latestDecisions(log: DecisionLog): Map<string, DecisionEntry> {
  const map = new Map<string, DecisionEntry>();
  for (const e of log.entries) map.set(e.asset_id, e);
  return map;
}

/** Check that the ledger's decision fields agree with the latest log entry. */
export function decisionLogConsistency(ledger: Ledger, log: DecisionLog): string[] {
  const issues: string[] = [];
  const latest = latestDecisions(log);
  for (const asset of ledger.assets) {
    const e = latest.get(asset.id);
    if (!e) {
      if (asset.decision) issues.push(`${asset.id}: ledger has decision "${asset.decision}" but no log entry`);
      continue;
    }
    if (asset.decision !== e.decision) issues.push(`${asset.id}: ledger decision "${asset.decision ?? "none"}" != latest log "${e.decision}"`);
    if (asset.date !== e.date) issues.push(`${asset.id}: ledger date "${asset.date ?? "none"}" != latest log "${e.date}"`);
    if (asset.reviewer !== (e.reviewer ?? asset.reviewer)) issues.push(`${asset.id}: ledger reviewer "${asset.reviewer ?? "none"}" != latest log "${e.reviewer ?? "none"}"`);
  }
  return issues;
}
