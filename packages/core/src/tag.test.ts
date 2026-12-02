import { describe, it, expect } from "vitest";
import { suggestTags, suggestTagsForLedger, applySuggestions } from "./tag.js";
import type { AssetEntry, Ledger } from "./ledger.js";

const base: AssetEntry = { id: "a", path: "textures/hero_bg.png", license: "CC0-1.0", fidelity: "high", ai_generated: false };

describe("suggestTags", () => {
  it("infers kind from extension and style from filename", () => {
    const s = suggestTags(base);
    expect(s.kind).toBe("texture");
    expect(s.style).toBe("hero");
    expect(s.advisory).toBe(true);
    expect(s.confidence).toBeGreaterThan(0);
  });
  it("returns zero confidence with no signal", () => {
    const s = suggestTags({ ...base, path: "data/blob.xyz" });
    expect(s.kind).toBeUndefined();
    expect(s.confidence).toBe(0);
  });
  it("maps audio and model extensions", () => {
    expect(suggestTags({ ...base, path: "audio/theme.wav" }).kind).toBe("audio");
    expect(suggestTags({ ...base, path: "models/player.glb" }).kind).toBe("model");
  });
});

describe("applySuggestions", () => {
  it("fills empty kind without overwriting existing", () => {
    const ledger: Ledger = { version: 1, assets: [base, { ...base, id: "b", path: "models/x.glb", kind: "custom" }] };
    const { ledger: out, applied } = applySuggestions(ledger, suggestTagsForLedger(ledger));
    expect(out.assets[0].kind).toBe("texture");
    expect(out.assets[1].kind).toBe("custom");
    expect(applied).toEqual(["a"]);
  });
});
