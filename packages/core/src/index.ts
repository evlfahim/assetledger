export const CORE_VERSION = "0.1.0";

export interface LedgerSummary {
  assets: number;
  verified: number;
}

export function summarize(assets: unknown[]): LedgerSummary {
  return { assets: assets.length, verified: 0 };
}

export * from "./ledger.js";
export * from "./spdx.js";
export * from "./hash.js";
export * from "./verify.js";
export * from "./decision.js";
export * from "./import.js";
export * from "./export.js";
export * from "./tag.js";
