import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { linkedVersions } from "./check-deps.ts";

let root = "";
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** A fixture install: a root package.json with one workspace and Bun's isolated store layout. */
function fixture(): string {
  root = mkdtempSync(join(tmpdir(), "check-deps-"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ workspaces: ["packages/*"] }));
  mkdirSync(join(root, "packages/app"), { recursive: true });
  mkdirSync(join(root, "node_modules/.bun/node_modules"), { recursive: true });
  return root;
}

/** Puts <name>@<version> in the store under <entry>; returns the package's folder. */
function store(entry: string, name: string, version: string): string {
  const dir = join(root, "node_modules/.bun", entry, "node_modules", name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name, version }));
  return dir;
}

/** Links node_modules folder <from> (repo-relative) to a stored package folder, as Bun does (relative links). */
function link(from: string, name: string, target: string): void {
  const path = join(root, from, name);
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(relative(dirname(path), target), path);
}

test("a stale store entry nothing links to is not counted", () => {
  fixture();
  const core = store(
    "@strudel+core@vendor+strudel+b8b59d9+core.tgz+abc",
    "@strudel/core",
    "1.2.6-main.b8b59d9",
  );
  const stale = store("@strudel+core@1.2.6", "@strudel/core", "1.2.6");
  // A stale dependant still links the stale core, but nothing links the stale dependant.
  store("@strudel+mini@1.2.6", "@strudel/mini", "1.2.6");
  link("node_modules/.bun/@strudel+mini@1.2.6/node_modules", "@strudel/core", stale);
  link("node_modules", "@strudel/core", core);
  link("node_modules/.bun/node_modules", "@strudel/core", core);
  expect([...(linkedVersions(root).get("@strudel/core") ?? [])]).toEqual(["1.2.6-main.b8b59d9"]);
});

test("two versions linked, one through another package's dependencies, are both counted", () => {
  fixture();
  const core = store(
    "@strudel+core@vendor+strudel+b8b59d9+core.tgz+abc",
    "@strudel/core",
    "1.2.6-main.b8b59d9",
  );
  const old = store("@strudel+core@1.2.6", "@strudel/core", "1.2.6");
  const mini = store("@strudel+mini@1.2.6", "@strudel/mini", "1.2.6");
  link("node_modules/.bun/@strudel+mini@1.2.6/node_modules", "@strudel/core", old);
  link("node_modules", "@strudel/core", core);
  link("node_modules", "@strudel/mini", mini);
  expect(new Set(linkedVersions(root).get("@strudel/core"))).toEqual(
    new Set(["1.2.6-main.b8b59d9", "1.2.6"]),
  );
});

test("a version linked only from a workspace's node_modules is counted", () => {
  fixture();
  const dough = store(
    "superdough@vendor+strudel+b8b59d9+superdough.tgz+def",
    "superdough",
    "1.3.0-main.b8b59d9",
  );
  const old = store("superdough@1.3.0", "superdough", "1.3.0");
  link("node_modules", "superdough", dough);
  link("packages/app/node_modules", "superdough", old);
  expect(new Set(linkedVersions(root).get("superdough"))).toEqual(new Set(["1.3.0-main.b8b59d9", "1.3.0"]));
});

test("a package nothing links is reported as no versions", () => {
  fixture();
  store("acorn@8.19.0", "acorn", "8.19.0");
  expect(linkedVersions(root, ["acorn"]).get("acorn")?.size).toBe(0);
});
