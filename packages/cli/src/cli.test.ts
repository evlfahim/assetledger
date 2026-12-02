import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, writeFile, readFile, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = promisify(execFile);
const CLI = new URL("../dist/cli.js", import.meta.url).pathname;

async function cli(...args: string[]) {
  try {
    const { stdout, stderr } = await run("node", [CLI, ...args]);
    return { code: 0, stdout, stderr };
  } catch (e: any) {
    return { code: e.code ?? 1, stdout: e.stdout ?? "", stderr: e.stderr ?? "" };
  }
}

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "assetledger-cli-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

async function makeAsset(name = "a.png", content = "fake-png") {
  await writeFile(join(dir, name), content);
}

describe("cli", () => {
  it("prints version", async () => {
    const r = await cli("--version");
    expect(r.code).toBe(0);
    expect(r.stdout).toMatch(/assetledger \d+\.\d+\.\d+/);
  });

  it("add + list + verify + decide + export", async () => {
    await makeAsset("a.png");
    const ledger = join(dir, "ledger.toml");
    const add = await cli("add", ledger, "--path", "a.png", "--license", "MIT", "--fidelity", "high", "--decision", "accepted", "--reviewer", "alice");
    expect(add.code).toBe(0);
    expect(add.stdout).toMatch(/added a-png/);

    const list = await cli("list", ledger);
    expect(list.code).toBe(0);
    expect(list.stdout).toMatch(/a-png/);

    const verify = await cli("verify", ledger);
    expect(verify.code).toBe(0);
    expect(verify.stdout).toMatch(/passed/);

    const decide = await cli("decide", ledger, "a-png", "replaced", "--rationale", "better version", "--reviewer", "bob");
    expect(decide.code).toBe(0);
    expect(decide.stdout).toMatch(/recorded replaced/);

    const exp = await cli("export", ledger, "--format", "text");
    expect(exp.code).toBe(0);
    expect(exp.stdout).toMatch(/a\.png/);

    const text = await readFile(ledger, "utf8");
    expect(text).toMatch(/decision = "replaced"/);
  });

  it("list filters by license", async () => {
    await makeAsset("a.png");
    const ledger = join(dir, "ledger.toml");
    await cli("add", ledger, "--path", "a.png", "--license", "MIT");
    const r = await cli("list", ledger, "--license", "MIT");
    expect(r.stdout).toMatch(/a-png/);
    const r2 = await cli("list", ledger, "--license", "Apache-2.0");
    expect(r2.stdout).toMatch(/0 of 1/);
  });
});

describe("add dedupe", () => {
  it("updates existing entry by path instead of duplicating", async () => {
    await makeAsset("a.png");
    const ledger = join(dir, "ledger.toml");
    const first = await cli("add", ledger, "--path", "a.png", "--license", "MIT");
    expect(first.code).toBe(0);
    const second = await cli("add", ledger, "--path", "a.png", "--license", "Apache-2.0");
    expect(second.code).toBe(0);
    expect(second.stdout).toMatch(/updated a-png/);
    const list = await cli("list", ledger);
    expect(list.stdout.match(/a-png/g)?.length).toBe(1);
    const text = await readFile(ledger, "utf8");
    expect(text).toMatch(/license = "Apache-2.0"/);
  });
});
