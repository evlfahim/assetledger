import { parse, stringify } from "smol-toml";

export const LEDGER_VERSION = 1;

export const FIDELITIES = ["low", "medium", "high"] as const;
export type Fidelity = (typeof FIDELITIES)[number];

export const DECISIONS = ["accepted", "rejected", "replaced"] as const;
export type Decision = (typeof DECISIONS)[number];

export interface AssetEntry {
  id: string;
  path: string;
  kind?: string;
  source?: string;
  license: string;
  fidelity: Fidelity;
  ai_generated: boolean;
  sha256?: string;
  decision?: Decision;
  rationale?: string;
  reviewer?: string;
  date?: string;
}

export interface Ledger {
  version: number;
  assets: AssetEntry[];
}

export class LedgerValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid ledger: ${issues.join("; ")}`);
    this.name = "LedgerValidationError";
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHA256 = /^[0-9a-f]{64}$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function validateLedger(raw: unknown): Ledger {
  const issues: string[] = [];
  if (!isPlainObject(raw)) throw new LedgerValidationError(["ledger must be a table"]);
  if (raw.version !== LEDGER_VERSION) issues.push(`version must be ${LEDGER_VERSION}`);
  if (!Array.isArray(raw.assets)) {
    issues.push("assets must be an array");
    throw new LedgerValidationError(issues);
  }
  const seen = new Set<string>();
  const assets: AssetEntry[] = [];
  raw.assets.forEach((a, i) => {
    const where = `assets[${i}]`;
    if (!isPlainObject(a)) { issues.push(`${where} must be a table`); return; }
    if (typeof a.id !== "string" || a.id.trim() === "") issues.push(`${where}.id is required`);
    else if (seen.has(a.id)) issues.push(`${where}.id "${a.id}" is duplicated`);
    else seen.add(a.id);
    if (typeof a.path !== "string" || a.path.trim() === "") issues.push(`${where}.path is required`);
    if (typeof a.license !== "string" || a.license.trim() === "") issues.push(`${where}.license is required`);
    if (!FIDELITIES.includes(a.fidelity as Fidelity)) issues.push(`${where}.fidelity must be one of ${FIDELITIES.join("/")}`);
    if (typeof a.ai_generated !== "boolean") issues.push(`${where}.ai_generated must be a boolean`);
    if (a.sha256 !== undefined && (typeof a.sha256 !== "string" || !SHA256.test(a.sha256))) issues.push(`${where}.sha256 must be 64 lowercase hex chars`);
    if (a.decision !== undefined && !DECISIONS.includes(a.decision as Decision)) issues.push(`${where}.decision must be one of ${DECISIONS.join("/")}`);
    if (a.date !== undefined && (typeof a.date !== "string" || !ISO_DATE.test(a.date))) issues.push(`${where}.date must be YYYY-MM-DD`);
    for (const k of ["kind", "source", "rationale", "reviewer"] as const) {
      if (a[k] !== undefined && typeof a[k] !== "string") issues.push(`${where}.${k} must be a string`);
    }
    assets.push(a as unknown as AssetEntry);
  });
  if (issues.length) throw new LedgerValidationError(issues);
  return { version: LEDGER_VERSION, assets };
}

export function parseLedger(text: string): Ledger {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (e) {
    throw new LedgerValidationError([`TOML parse error: ${(e as Error).message}`]);
  }
  return validateLedger(raw);
}

export function serializeLedger(ledger: Ledger): string {
  const validated = validateLedger(ledger);
  return stringify(validated as unknown as Record<string, unknown>);
}

export function emptyLedger(): Ledger {
  return { version: LEDGER_VERSION, assets: [] };
}
