import { describe, it, expect } from "vitest";
import { CORE_VERSION, summarize } from "./index.js";

describe("core", () => {
  it("exposes a version", () => {
    expect(CORE_VERSION).toBe("0.1.0");
  });
  it("summarizes an asset list", () => {
    expect(summarize([1, 2, 3]).assets).toBe(3);
  });
});
