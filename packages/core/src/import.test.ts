import { describe, it, expect } from "vitest";
import { importFromFolder, importFromAssetcat } from "./import.js";

describe("importFromFolder", () => {
  it("hashes files and builds a ledger", async () => {
    const files = ["textures/a.png", "models/b.glb"];
    const ledger = await importFromFolder(files, {
      readFile: async (p) => new TextEncoder().encode("data:" + p),
      hash: async (d) => Buffer.from(d).toString("hex").padEnd(64,"0").slice(0,64),
    });
    expect(ledger.assets).toHaveLength(2);
    expect(ledger.assets[0].id).toBe("textures-a-png");
    expect(ledger.assets[0].sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(ledger.assets[1].path).toBe("models/b.glb");
  });

  it("deduplicates ids", async () => {
    const ledger = await importFromFolder(["a/x.png", "b/x.png"], {
      readFile: async () => new Uint8Array([1]),
      hash: async () => "0".repeat(64),
    });
    expect(ledger.assets.map((a) => a.id)).toEqual(["a-x-png", "b-x-png"]);
  });
});

describe("importFromAssetcat", () => {
  it("parses an assetcat-style bundle", async () => {
    const text = `
[[assets]]
path = "textures/hero.png"
license = "CC0-1.0"
fidelity = "high"
ai_generated = true
source = "itch.io"
`;
    const ledger = await importFromAssetcat(text);
    expect(ledger.assets).toHaveLength(1);
    expect(ledger.assets[0].license).toBe("CC0-1.0");
    expect(ledger.assets[0].ai_generated).toBe(true);
    expect(ledger.assets[0].fidelity).toBe("high");
  });

  it("rejects invalid bundles", async () => {
    await expect(importFromAssetcat("nope = 1")).rejects.toThrow();
    await expect(importFromAssetcat('[[assets]]\nlicense = "MIT"')).rejects.toThrow();
  });
});

describe("importFromFolder exclusions", () => {
  it("excludes ledger-adjacent files", async () => {
    const ledger = await importFromFolder(["ledger.toml", "decisions.toml", ".gitignore", "textures/a.png"], {
      readFile: async () => new Uint8Array([1]),
      hash: async () => "0".repeat(64),
    });
    expect(ledger.assets.map((a) => a.path)).toEqual(["textures/a.png"]);
  });
});

describe("importFromAssetcat sha256", () => {
  it("computes sha256 for entries missing it", async () => {
    const text = `[[assets]]\npath = "textures/a.png"\nlicense = "MIT"\n`;
    const ledger = await importFromAssetcat(text, {
      readFile: async () => new TextEncoder().encode("data"),
      hash: async () => "a".repeat(64),
    });
    expect(ledger.assets[0].sha256).toBe("a".repeat(64));
  });

  it("leaves sha256 unset when readFile fails", async () => {
    const text = `[[assets]]\npath = "missing.png"\n`;
    const ledger = await importFromAssetcat(text, {
      readFile: async () => { throw new Error("ENOENT"); },
    });
    expect(ledger.assets[0].sha256).toBeUndefined();
  });
});
