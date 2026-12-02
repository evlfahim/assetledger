import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("web shell exists", () => {
  const html = readFileSync(join(root, "public", "index.html"), "utf8");
  assert.match(html, /<html/);
});

test("web shell references app.js", () => {
  assert.ok(existsSync(join(root, "public", "app.js")));
});
