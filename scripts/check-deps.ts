// Fails if more than one version is linked of packages that must be singletons.
// Bun's isolated linker stores every resolved package at node_modules/.bun/<name>@<version>[+peers]/ and links it
// from the top-level node_modules, a workspace's node_modules, the store's fallback node_modules/.bun/node_modules,
// or another store entry's node_modules. Bun does not prune the store, so an entry the lockfile dropped (the
// previous Strudel after a pin moves) stays on disk unlinked. Only entries reachable through those links count.
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const SINGLETONS = [
  "@strudel/core",
  "superdough",
  "@codemirror/state",
  "@codemirror/view",
  "@codemirror/language",
  "acorn",
];

/** The root package.json's workspace folders that exist (`packages/*` expanded one level). */
function workspaceDirs(root: string): string[] {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { workspaces?: string[] };
  const dirs: string[] = [];
  for (const ws of pkg.workspaces ?? []) {
    if (ws.endsWith("/*")) {
      const parent = join(root, ws.slice(0, -2));
      if (!existsSync(parent)) continue;
      for (const d of readdirSync(parent)) dirs.push(join(parent, d));
    } else dirs.push(join(root, ws));
  }
  return dirs;
}

/** The store entries the symlinked packages in one node_modules folder point at. */
function linkedEntries(nodeModules: string, store: string): string[] {
  if (!existsSync(nodeModules)) return [];
  const out: string[] = [];
  const visit = (path: string) => {
    if (!lstatSync(path).isSymbolicLink()) return;
    let target: string;
    try {
      target = realpathSync(path);
    } catch {
      return; // a dangling link resolves to nothing
    }
    const rel = relative(store, target);
    if (rel.startsWith("..") || rel === "") return; // a workspace package, not a store entry
    out.push(rel.split(sep)[0] as string);
  };
  for (const name of readdirSync(nodeModules)) {
    if (name.startsWith(".")) continue;
    const path = join(nodeModules, name);
    if (name.startsWith("@") && !lstatSync(path).isSymbolicLink()) {
      for (const scoped of readdirSync(path)) visit(join(path, scoped));
    } else visit(path);
  }
  return out;
}

/** For each name, the versions of it that are reachable through links from the install's roots. */
export function linkedVersions(root: string, names: string[] = SINGLETONS): Map<string, Set<string>> {
  const store = realpathSync(join(root, "node_modules/.bun"));
  const roots = [
    join(root, "node_modules"),
    join(store, "node_modules"),
    ...workspaceDirs(root).map((d) => join(d, "node_modules")),
  ];
  const reached = new Set<string>();
  const queue = roots.flatMap((r) => linkedEntries(r, store));
  while (queue.length > 0) {
    const entry = queue.pop() as string;
    if (reached.has(entry)) continue;
    reached.add(entry);
    queue.push(...linkedEntries(join(store, entry, "node_modules"), store));
  }
  const result = new Map<string, Set<string>>();
  for (const name of names) {
    const prefix = `${name.replace("/", "+")}@`;
    const versions = new Set<string>();
    for (const entry of reached) {
      if (!entry.startsWith(prefix)) continue;
      // The version is the stored package.json's: a `file:` tarball's entry is named by its path, not its version.
      try {
        const pkg = join(store, entry, "node_modules", name, "package.json");
        versions.add((JSON.parse(readFileSync(pkg, "utf8")) as { version: string }).version);
      } catch {
        versions.add(entry.slice(prefix.length).split(/[+_]/)[0] as string);
      }
    }
    result.set(name, versions);
  }
  return result;
}

if (import.meta.main) {
  let bad = false;
  for (const [name, versions] of linkedVersions(join(import.meta.dirname, ".."))) {
    if (versions.size === 0) console.warn(`[check-deps] ${name}: not installed`);
    if (versions.size > 1) {
      bad = true;
      console.error(`[check-deps] ${name}: ${versions.size} versions linked: ${[...versions].join(", ")}`);
    }
  }
  if (bad) process.exit(1);
  console.log("[check-deps] singletons ok");
}
