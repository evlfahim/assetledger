import { describe, it, expect } from "vitest";
import { buildSpdxJson, serializeSpdxJson, buildCreditLines, serializeCreditLines } from "./export.js";
import type { Ledger } from "./ledger.js";

const ledger: Ledger = {
  version: 1,
  assets: [
    { id: "a", path: "textures/hero.png", license: "CC0-1.0", fidelity: "high", ai_generated: true, sha256: "a".repeat(64), decision: "accepted", reviewer: "alice", date: "2026-01-01", source: "midjourney" },
    { id: "b", path: "audio/theme.wav", license: "CC0-1.0", fidelity: "medium", ai_generated: false, sha256: "b".repeat(64), decision: "rejected", reviewer: "bob", date: "2026-01-02" },
  ],
};

describe("export", () => {
  it("builds SPDX-style JSON", () => {
    const sbom = buildSpdxJson(ledger, { name: "game", version: "1.2.3", created: "2026-01-03T00:00:00.000Z" });
    expect(sbom.spdxVersion).toBe("SPDX-2.3");
    expect(sbom.packages[0].name).toBe("game");
    expect(sbom.packages[0].licenseConcluded).toBe("CC0-1.0");
    expect(sbom.files).toHaveLength(2);
    expect(sbom.files[0].checksums[0].checksumValue).toBe("a".repeat(64));
    expect(sbom.files[0].aiGenerated).toBe(true);
    expect(sbom.files[0].decision).toBe("accepted");
  });
  it("serializes to JSON string", () => {
    const s = serializeSpdxJson(ledger, { created: "2026-01-03T00:00:00.000Z" });
    expect(JSON.parse(s).files).toHaveLength(2);
  });
  it("builds credit lines", () => {
    const lines = buildCreditLines(ledger);
    expect(lines[0]).toContain("textures/hero.png");
    expect(lines[0]).toContain("CC0-1.0");
    expect(lines[0]).toContain("[AI-generated]");
    expect(lines[0]).toContain("decision: accepted");
    expect(lines[1]).not.toContain("[AI-generated]");
  });
  it("serializes credit lines with header", () => {
    const s = serializeCreditLines(ledger);
    expect(s).toContain("Asset Credits");
    expect(s).toContain("audio/theme.wav");
  });
  it("uses NOASSERTION when licenses differ", () => {
    const mixed: Ledger = { version: 1, assets: [{ ...ledger.assets[0], license: "MIT" }, ledger.assets[1]] };
    expect(buildSpdxJson(mixed).packages[0].licenseConcluded).toBe("NOASSERTION");
  });
});
