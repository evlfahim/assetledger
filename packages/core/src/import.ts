import { parse } from "smol-toml";
import { emptyLedger, validateLedger, type Ledger, type AssetEntry, type Fidelity } from "./ledger.js";
import { sha256Hex } from "./hash.js";

export interface FolderImportOptions {
  readFile: (path: string) => Promise<Uint8Array>;
  hash?: (data: Uint8Array) => Promise<string>;
}

function slugify(path: string): string {
  return path.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "asset";
}

/** Import a folder of files into a ledger (paths relative to the ledger). */
export async function importFromFolder(files: string[], opts: FolderImportOptions): Promise<Ledger> {
  const hash = opts.hash ?? sha256Hex;
  const seen = new Map<string, number>();
  const assets: AssetEntry[] = [];
  for (const rel of files) {
    const data = await opts.readFile(rel);
    const sha256 = await hash(data);
    let id = slugify(rel);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    if (n > 0) id = `${id}-${n + 1}`;
    assets.push({ id, path: rel, license: "UNLICENSED", fidelity: "medium", ai_generated: false, sha256 });
  }
  const ledger = { version: 1, assets };
  return validateLedger(ledger);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Import an assetcat-style TOML bundle ([[assets]] array of tables). */
export function importFromAssetcat(text: string): Ledger {
  let raw: unknown;
  try { raw = parse(text); } catch (e) { throw new Error(`assetcat TOML parse error: ${(e as Error).message}`); }
  if (!isPlainObject(raw) || !Array.isArray(raw.assets)) throw new Error("assetcat bundle must contain a [[assets]] array");
  const assets: AssetEntry[] = raw.assets.map((a, i) => {
    if (!isPlainObject(a)) throw new Error(`assets[${i}] must be a table`);
    const path = (a.path ?? a.file ?? a.asset) as string | undefined;
    if (typeof path !== "string" || path.trim() === "") throw new Error(`assets[${i}].path is required`);
    const id = typeof a.id === "string" && a.id.trim() ? a.id : slugify(path);
    const fidelity = (a.fidelity ?? "medium") as Fidelity;
    const ai = a.ai_generated ?? a.ai ?? a.ai_generated_flag;
    const entry: AssetEntry = {
      id,
      path,
      license: typeof a.license === "string" && a.license.trim() ? a.license : "UNLICENSED",
      fidelity,
      ai_generated: typeof ai === "boolean" ? ai : false,
    };
    if (typeof a.kind === "string") entry.kind = a.kind;
    if (typeof a.source === "string") entry.source = a.source;
    if (typeof a.sha256 === "string") entry.sha256 = a.sha256;
    if (typeof a.decision === "string") entry.decision = a.decision as AssetEntry["decision"];
    if (typeof a.rationale === "string") entry.rationale = a.rationale;
    if (typeof a.reviewer === "string") entry.reviewer = a.reviewer;
    if (typeof a.date === "string") entry.date = a.date;
    return entry;
  });
  return validateLedger({ version: 1, assets });
}

export { emptyLedger };
