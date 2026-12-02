import { describe, it, expect } from "vitest";
import { CORE_VERSION } from "assetledger-core";

describe("cli", () => {
  it("depends on core", () => {
    expect(CORE_VERSION).toBeDefined();
  });
});
