import { test } from "node:test";
import assert from "node:assert";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");

test("web shell exists and references app.js", () => {
  const html = readFileSync(join(pub, "index.html"), "utf8");
  assert.match(html, /<html/);
  assert.match(html, /app\.js/);
  assert.ok(existsSync(join(pub, "app.js")));
  assert.ok(existsSync(join(pub, "style.css")));
});

test("app.js references API endpoints", () => {
  const js = readFileSync(join(pub, "app.js"), "utf8");
  assert.match(js, /\/api\/ledger/);
  assert.match(js, /\/api\/verify/);
  assert.match(js, /\/api\/decide/);
});

test("index.html has filter controls and verify button", () => {
  const html = readFileSync(join(pub, "index.html"), "utf8");
  for (const id of ["search", "f-license", "f-fidelity", "f-decision", "f-ai", "verify-btn", "assets", "log"]) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }
});
