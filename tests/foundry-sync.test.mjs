import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, copyFile, readFile, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const directories = ["assets", "css", "fonts", "icons", "lang", "lib", "templates", "ui", "docs"];
const files = ["marvel-multiverse-compiled.mjs.map", "CHANGELOG.md", "LICENSE.txt", "README.md", "system.json"];

async function createFixture() {
  const root = await mkdtemp(path.join(tmpdir(), "marvel-sync-test-"));
  const repo = path.join(root, "repo");
  const local = path.join(root, "local");
  const script = path.join(repo, "scripts", "sync-foundry-packs.ps1");
  await mkdir(path.dirname(script), { recursive: true });
  await copyFile(new URL("../scripts/sync-foundry-packs.ps1", import.meta.url), script);
  for (const directory of [...directories, "packs", ".private-content", "tests", "src"]) {
    await mkdir(path.join(repo, directory), { recursive: true });
    await writeFile(path.join(repo, directory, "sentinel.txt"), directory);
  }
  for (const file of [...files, "marvel-multiverse-compiled.mjs"]) {
    await writeFile(path.join(repo, file), file);
  }
  for (const directory of ["powers", "_source"]) {
    await mkdir(path.join(repo, "packs", directory));
    await writeFile(path.join(repo, "packs", directory, "sentinel.txt"), directory);
  }
  const target = path.join(local, "FoundryVTT", "Data", "systems", "marvel-multiverse");
  await mkdir(target, { recursive: true });
  await writeFile(path.join(target, "old-install.txt"), "original");
  return { root, repo, local, script, target };
}

function runSync(fixture) {
  // Only the isolated fixture bypasses the real-app process guard.
  const command = `function Get-Process { param($Name, $ErrorAction) }; & '${fixture.script.replaceAll("'", "''")}'`;
  return spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], {
    env: { ...process.env, LOCALAPPDATA: fixture.local },
    encoding: "utf8",
  });
}

test("Foundry sync installs only runtime content and built packs", { skip: process.platform !== "win32" }, async () => {
  const fixture = await createFixture();
  try {
    const result = runSync(fixture);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(path.join(fixture.target, "marvel-multiverse.mjs"), "utf8"), "marvel-multiverse-compiled.mjs");
    assert.equal(await readFile(path.join(fixture.target, "packs", "powers", "sentinel.txt"), "utf8"), "powers");
    for (const directory of directories) await access(path.join(fixture.target, directory));
    for (const excluded of [".private-content", "tests", "src", "scripts", "old-install.txt", path.join("packs", "_source")]) {
      await assert.rejects(access(path.join(fixture.target, excluded)), { code: "ENOENT" });
    }
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});

test("missing build output stops sync before replacing the installed system", { skip: process.platform !== "win32" }, async () => {
  const fixture = await createFixture();
  try {
    await rm(path.join(fixture.repo, "marvel-multiverse-compiled.mjs"));
    const result = runSync(fixture);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Required runtime build entry not found/u);
    assert.equal(await readFile(path.join(fixture.target, "old-install.txt"), "utf8"), "original");
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
});
