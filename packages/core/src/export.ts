import type { Ledger, AssetEntry } from "./ledger.js";

export interface SpdxFile {
  fileName: string;
  licenseConcluded: string;
  licenseDeclared: string;
  copyrightText: string;
  checksums: { algorithm: string; checksumValue: string }[];
  aiGenerated: boolean;
  decision?: string;
  reviewer?: string;
  date?: string;
}

export interface SpdxSbom {
  spdxVersion: string;
  dataLicense: string;
  name: string;
  documentNamespace: string;
  creationInfo: { created: string; creators: string[] };
  packages: { name: string; version: string; licenseConcluded: string; licenseDeclared: string; filesAnalyzed: number }[];
  files: SpdxFile[];
}

export interface ExportOptions {
  name?: string;
  version?: string;
  created?: string;
}

function licenseConcluded(entry: AssetEntry): string {
  return entry.license || "NOASSERTION";
}

export function buildSpdxJson(ledger: Ledger, opts: ExportOptions = {}): SpdxSbom {
  const created = opts.created ?? new Date().toISOString();
  const files: SpdxFile[] = ledger.assets.map((a) => ({
    fileName: a.path,
    licenseConcluded: licenseConcluded(a),
    licenseDeclared: licenseConcluded(a),
    copyrightText: a.source ?? "",
    checksums: a.sha256 ? [{ algorithm: "SHA256", checksumValue: a.sha256 }] : [],
    aiGenerated: a.ai_generated,
    ...(a.decision ? { decision: a.decision } : {}),
    ...(a.reviewer ? { reviewer: a.reviewer } : {}),
    ...(a.date ? { date: a.date } : {}),
  }));
  const licenses = new Set(ledger.assets.map((a) => a.license));
  const concluded = licenses.size === 1 ? [...licenses][0] : "NOASSERTION";
  return {
    spdxVersion: "SPDX-2.3",
    dataLicense: "CC0-1.0",
    name: opts.name ?? "assetledger",
    documentNamespace: `https://assetledger.local/${encodeURIComponent(opts.name ?? "assetledger")}/${created}`,
    creationInfo: { created, creators: ["Tool: assetledger-core"] },
    packages: [{
      name: opts.name ?? "assetledger",
      version: opts.version ?? "1.0.0",
      licenseConcluded: concluded,
      licenseDeclared: concluded,
      filesAnalyzed: ledger.assets.length,
    }],
    files,
  };
}

export function serializeSpdxJson(ledger: Ledger, opts: ExportOptions = {}): string {
  return JSON.stringify(buildSpdxJson(ledger, opts), null, 2);
}

/** Human-readable credit lines, one per asset. */
export function buildCreditLines(ledger: Ledger): string[] {
  return ledger.assets.map((a) => {
    const parts = [`${a.path}`, `(${a.license})`];
    if (a.ai_generated) parts.push("[AI-generated]");
    if (a.source) parts.push(`source: ${a.source}`);
    if (a.decision) parts.push(`decision: ${a.decision}`);
    if (a.reviewer) parts.push(`reviewer: ${a.reviewer}`);
    if (a.date) parts.push(`date: ${a.date}`);
    return parts.join("  ");
  });
}

export function serializeCreditLines(ledger: Ledger): string {
  const lines = buildCreditLines(ledger);
  return ["Asset Credits", "============", "", ...lines, ""].join("\n");
}
