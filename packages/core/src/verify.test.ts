import { describe, it, expect } from "vitest";
import { verifyLedger } from "./verify.js";
import { sha256Hex } from "./hash.js";
import type { Ledger } from "./ledger.js";

const data = new TextEncoder().encode("hello asset");
const goodHash = await sha256Hex(data);

function ledger(over: Partial<Ledger["assets"][number]> = {}): Ledger {
  return { version: 1, assets: [{ id: "a", path: "a.bin", license: "MIT", fidelity: "high", ai_generated: false, sha256: goodHash, decision: "accepted", reviewer: "alice", date: "2026-12-02", ...over }] };
}
const readFile = async () => data;

describe("verifyLedger", () => {
  it("passes a fully consistent asset", async () => {
    const r = await verifyLedger(ledger(), { readFile });
    expect(r.ok).toBe(true);
    expect(r.failed).toBe(0);
    expect(r.checks.every((c) => c.status === "pass")).toBe(true);
  });
  it("fails on hash mismatch", async () => {
    const r = await verifyLedger(ledger({ sha256: "b".repeat(64) }), { readFile });
    expect(r.ok).toBe(false);
    expect(r.checks.find((c) => c.check === "hash")?.status).toBe("fail");
  });
  it("fails on missing sha256", async () => {
    const r = await verifyLedger(ledger({ sha256: undefined }), { readFile });
    expect(r.checks.find((c) => c.check === "hash")?.status).toBe("fail");
  });
  it("warns on unknown SPDX license", async () => {
    const r = await verifyLedger(ledger({ license: "MadeUp-1.0" }), { readFile });
    expect(r.checks.find((c) => c.check === "license")?.status).toBe("warn");
    expect(r.ok).toBe(true);
  });
  it("fails on decision missing reviewer/date", async () => {
    const r = await verifyLedger(ledger({ reviewer: undefined, date: undefined }), { readFile });
    expect(r.checks.find((c) => c.check === "decision")?.status).toBe("fail");
  });
  it("warns when no decision recorded", async () => {
    const r = await verifyLedger(ledger({ decision: undefined, reviewer: undefined, date: undefined }), { readFile });
    expect(r.checks.find((c) => c.check === "decision")?.status).toBe("warn");
  });
  it("fails hash check when file unreadable", async () => {
    const r = await verifyLedger(ledger(), { readFile: async () => { throw new Error("ENOENT"); } });
    expect(r.checks.find((c) => c.check === "hash")?.status).toBe("fail");
  });
});

describe("UNLICENSED placeholder", () => {
  it("passes as recognized placeholder", async () => {
    const r = await verifyLedger(ledger({ license: "UNLICENSED" }), { readFile });
    expect(r.checks.find((c) => c.check === "license")?.status).toBe("pass");
  });
});
