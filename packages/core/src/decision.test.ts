import { describe, it, expect } from "vitest";
import { parseDecisionLog, serializeDecisionLog, appendDecision, latestDecisions, decisionLogConsistency, emptyDecisionLog, validateDecisionLog, DecisionLogValidationError } from "./decision.js";
import type { Ledger } from "./ledger.js";

const entry = { asset_id: "hero_bg", decision: "accepted" as const, rationale: "looks good", reviewer: "alice", date: "2026-12-02", ts: "2026-12-02T10:00:00Z" };

describe("decision log", () => {
  it("validates and round-trips", () => {
    const log = { version: 1, entries: [entry] };
    const text = serializeDecisionLog(log);
    expect(parseDecisionLog(text).entries[0].asset_id).toBe("hero_bg");
  });
  it("rejects bad entries", () => {
    expect(() => validateDecisionLog({ version: 1, entries: [{ asset_id: "", decision: "maybe", date: "x", ts: "y" }] })).toThrow(DecisionLogValidationError);
  });
  it("appends immutably", () => {
    const log = emptyDecisionLog();
    const next = appendDecision(log, entry);
    expect(log.entries).toHaveLength(0);
    expect(next.entries).toHaveLength(1);
  });
  it("latest decisions map", () => {
    const log = appendDecision(appendDecision(emptyDecisionLog(), entry), { ...entry, decision: "rejected" as const, date: "2026-12-03", ts: "2026-12-03T10:00:00Z" });
    expect(latestDecisions(log).get("hero_bg")?.decision).toBe("rejected");
  });
  it("consistency check flags mismatch", () => {
    const ledger: Ledger = { version: 1, assets: [{ id: "hero_bg", path: "p", license: "MIT", fidelity: "high", ai_generated: false, decision: "accepted", reviewer: "alice", date: "2026-12-02" }] };
    const log = appendDecision(emptyDecisionLog(), entry);
    expect(decisionLogConsistency(ledger, log)).toHaveLength(0);
    const bad = { ...ledger, assets: [{ ...ledger.assets[0], decision: "rejected" as const }] };
    expect(decisionLogConsistency(bad, log).length).toBeGreaterThan(0);
  });
});
