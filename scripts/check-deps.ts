// Fails if more than one resolved version exists of packages that must be singletons.
// Bun's isolated linker stores every resolved package at node_modules/.bun/<name>@<version>[+peers]/.
import { readdirSync, readFileSync } from "node:fs";

const singletons = [
  "@strudel/core",
  "superdough",
  "@codemirror/state",
  "@codemirror/view",
  "@codemirror/language",
  "acorn",
];
const store = new URL("../node_modules/.bun/", import.meta.url).pathname;
const entries = readdirSync(store);
let bad = false;
for (const name of singletons) {
  const prefix = `${name.replace("/", "+")}@`;
  // The version is the stored package.json's: a `file:` tarball's entry is named by its path, not its version.
  const versionOf = (entry: string): string => {
    try {
      const pkg = `${store}${entry}/node_modules/${name}/package.json`;
      return (JSON.parse(readFileSync(pkg, "utf8")) as { version: string }).version;
    } catch {
      return entry.slice(prefix.length).split(/[+_]/)[0] as string;
    }
  };
  const versions = new Set(entries.filter((e) => e.startsWith(prefix)).map(versionOf));
  if (versions.size === 0) console.warn(`[check-deps] ${name}: not installed`);
  if (versions.size > 1) {
    bad = true;
    console.error(`[check-deps] ${name}: ${versions.size} versions resolved: ${[...versions].join(", ")}`);
  }
}
if (bad) process.exit(1);
console.log("[check-deps] singletons ok");
