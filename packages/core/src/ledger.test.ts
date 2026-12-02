import { describe, it, expect } from "vitest";
import { parseLedger, serializeLedger, validateLedger, emptyLedger, LedgerValidationError } from "./ledger.js";

const valid = {
  version: 1,
  assets: [
    { id: "hero_bg", path: "textures/hero_bg.png", license: "CC0-1.0", fidelity: "high", ai_generated: false, sha256: "a".repeat(64), decision: "accepted", reviewer: "alice", date: "2026-12-02" },
  ],
};

describe("ledger schema", () => {
  it("validates a good ledger", () => {
    const l = validateLedger(valid);
    expect(l.assets).toHaveLength(1);
  });
  it("rejects bad version", () => {
    expect(() => validateLedger({ ...valid, version: 2 })).toThrow(LedgerValidationError);
  });
  it("rejects duplicate ids", () => {
    const dup = { version: 1, assets: [valid.assets[0], { ...valid.assets[0] }] };
    expect(() => validateLedger(dup)).toThrow(/duplicated/);
  });
  it("rejects bad fidelity/decision/date/sha256", () => {
    const bad = { version: 1, assets: [{ ...valid.assets[0], fidelity: "ultra", decision: "maybe", date: "12/02/2026", sha256: "xyz" }] };
    expect(() => validateLedger(bad)).toThrow(LedgerValidationError);
  });
  it("round-trips through TOML", () => {
    const text = serializeLedger(valid as never);
    const parsed = parseLedger(text);
    expect(parsed.assets[0].id).toBe("hero_bg");
    expect(parsed.assets[0].sha256).toBe("a".repeat(64));
  });
  it("parses TOML text", () => {
    const text = `version = 1\n\n[[assets]]\nid = "a"\npath = "p"\nlicense = "MIT"\nfidelity = "low"\nai_generated = false\n`;
    const l = parseLedger(text);
    expect(l.assets[0].id).toBe("a");
  });
  it("empty ledger validates", () => {
    expect(validateLedger(emptyLedger()).assets).toHaveLength(0);
  });
});
