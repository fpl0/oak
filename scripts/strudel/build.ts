// Packs Oak's Strudel packages from the pinned commit of Strudel's source (scripts/strudel/pin.json).
//
//   bun run strudel:build
//
// 1. Downloads <repo>/archive/<commit>.tar.gz into vendor/strudel/.src/<commit>/ (ignored by git; kept as a cache).
// 2. Runs `pnpm install --frozen-lockfile`, Strudel's root `prebuild` (`pnpm run jsdoc-json`: doc.json, which
//    @strudel/codemirror bundles) and `pnpm -r --filter <each> build` there. Strudel's package.json names
//    its pnpm (`packageManager`); pnpm switches to that version on its own.
// 3. Rewrites each listed package's version to <itsVersion>-main.<shortsha> and every inter-package `workspace:`
//    range to that exact version (`catalog:` ranges are resolved by `pnpm pack`).
// 4. Packs each into vendor/strudel/<shortsha>/<pkg>.tgz (committed: they are Oak's install inputs).
// 5. Prints each tarball's size.
//
// Fails loudly when a listed package does not exist at the pinned commit.

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

export interface PackageJson {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  [key: string]: unknown;
}

export interface Pin {
  repo: string;
  commit: string;
  date: string;
  packages: string[];
}

export const ROOT = join(import.meta.dirname, "../..");
export const PIN_PATH = join(import.meta.dirname, "pin.json");
export const VENDOR_DIR = join(ROOT, "vendor/strudel");
const SRC_ROOT = join(VENDOR_DIR, ".src");

const DEP_FIELDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"] as const;

export const shortShaOf = (commit: string): string => commit.slice(0, 7);

/** The npm name of a listed package: `superdough` is unscoped, the rest are `@strudel/<pkg>`. */
export const npmNameOf = (pkg: string): string => (pkg === "superdough" ? "superdough" : `@strudel/${pkg}`);

/** Where a listed package lives in Strudel's repo. */
export const packageDirOf = (pkg: string): string => `packages/${pkg}`;

/** The repo-relative path of a listed package's tarball. */
export const tarballPathOf = (shortSha: string, pkg: string): string =>
  `vendor/strudel/${shortSha}/${pkg}.tgz`;

export function readPin(): Pin {
  return JSON.parse(readFileSync(PIN_PATH, "utf8")) as Pin;
}

/**
 * Gives every package the version <itsVersion>-main.<shortSha> and pins every `workspace:` range between them to
 * that exact version. Other ranges are left alone. Throws on a `workspace:` range to a package outside the set
 * (it would not be packed, so the install could never resolve it). Pure: the input is not mutated.
 */
export function rewriteVersions(
  pkgs: Record<string, PackageJson>,
  shortSha: string,
): Record<string, PackageJson> {
  const versions = new Map<string, string>();
  for (const pkg of Object.values(pkgs)) versions.set(pkg.name, `${pkg.version}-main.${shortSha}`);
  const out: Record<string, PackageJson> = {};
  for (const [key, pkg] of Object.entries(pkgs)) {
    const next: PackageJson = { ...pkg, version: versions.get(pkg.name) as string };
    for (const field of DEP_FIELDS) {
      const deps = pkg[field];
      if (!deps) continue;
      const rewritten: Record<string, string> = {};
      for (const [name, range] of Object.entries(deps)) {
        if (!range.startsWith("workspace:")) {
          rewritten[name] = range;
          continue;
        }
        const version = versions.get(name);
        if (version === undefined) {
          // A devDependency is not installed by consumers, so an unpacked one is harmless: drop it.
          if (field === "devDependencies") continue;
          throw new Error(`${pkg.name} needs ${name} (${range}), which is not in the packed set`);
        }
        rewritten[name] = version;
      }
      next[field] = rewritten;
    }
    out[key] = next;
  }
  return out;
}

function run(cmd: string, args: string[], cwd: string): void {
  console.log(`[strudel:build] ${cwd.replace(`${ROOT}/`, "")}$ ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed (exit ${r.status ?? r.signal})`);
}

async function fetchSource(pin: Pin, srcDir: string): Promise<void> {
  if (existsSync(join(srcDir, "package.json"))) {
    console.log(`[strudel:build] source cached at ${srcDir.replace(`${ROOT}/`, "")}`);
    return;
  }
  const url = `${pin.repo}/archive/${pin.commit}.tar.gz`;
  console.log(`[strudel:build] downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url}: ${res.status} ${res.statusText}`);
  const tmp = `${srcDir}.partial`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const archive = `${tmp}.tar.gz`;
  writeFileSync(archive, new Uint8Array(await res.arrayBuffer()));
  run("tar", ["xzf", archive, "--strip-components=1", "-C", tmp], ROOT);
  rmSync(archive);
  renameSync(tmp, srcDir);
}

export async function build(pin: Pin = readPin()): Promise<{ pkg: string; path: string; bytes: number }[]> {
  if (!/^[0-9a-f]{40}$/.test(pin.commit)) throw new Error(`pin.json: commit must be 40 hex characters`);
  const shortSha = shortShaOf(pin.commit);
  const srcDir = join(SRC_ROOT, pin.commit);
  mkdirSync(SRC_ROOT, { recursive: true });
  await fetchSource(pin, srcDir);

  const missing = pin.packages.filter((p) => !existsSync(join(srcDir, packageDirOf(p), "package.json")));
  if (missing.length > 0) {
    throw new Error(`not in ${pin.repo} at ${pin.commit}: ${missing.map(packageDirOf).join(", ")}`);
  }

  // Each package.json as the commit has it. A rerun over a cached source restores these first, so the frozen
  // install matches the lockfile and the versions are not suffixed twice.
  const manifests: Record<string, PackageJson> = {};
  for (const p of pin.packages) {
    const file = join(srcDir, packageDirOf(p), "package.json");
    const orig = `${file}.orig`;
    if (existsSync(orig)) writeFileSync(file, readFileSync(orig));
    else writeFileSync(orig, readFileSync(file));
    manifests[p] = JSON.parse(readFileSync(file, "utf8")) as PackageJson;
    if (manifests[p].name !== npmNameOf(p)) {
      throw new Error(`${packageDirOf(p)} is ${manifests[p].name}, expected ${npmNameOf(p)}`);
    }
  }

  run("pnpm", ["install", "--frozen-lockfile"], srcDir);
  // Strudel's own root `prebuild`: doc.json, which @strudel/codemirror's tooltips import.
  run("pnpm", ["run", "jsdoc-json"], srcDir);
  run("pnpm", ["-r", ...pin.packages.flatMap((p) => ["--filter", npmNameOf(p)]), "build"], srcDir);

  const rewritten = rewriteVersions(manifests, shortSha);
  for (const p of pin.packages) {
    writeFileSync(
      join(srcDir, packageDirOf(p), "package.json"),
      `${JSON.stringify(rewritten[p], null, 2)}\n`,
    );
  }

  const outDir = join(VENDOR_DIR, shortSha);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const results: { pkg: string; path: string; bytes: number }[] = [];
  for (const p of pin.packages) {
    const pkgDir = join(srcDir, packageDirOf(p));
    const tmpDir = join(outDir, `.${p}`);
    mkdirSync(tmpDir);
    run("pnpm", ["pack", "--pack-destination", tmpDir], pkgDir);
    const packed = readdirSync(tmpDir).filter((f) => f.endsWith(".tgz"));
    if (packed.length !== 1) throw new Error(`pnpm pack of ${p} left ${packed.length} tarballs`);
    const path = join(ROOT, tarballPathOf(shortSha, p));
    renameSync(join(tmpDir, packed[0] as string), path);
    rmSync(tmpDir, { recursive: true });
    results.push({ pkg: p, path, bytes: statSync(path).size });
  }

  let total = 0;
  for (const r of results) {
    total += r.bytes;
    console.log(`[strudel:build] ${r.path.replace(`${ROOT}/`, "")}  ${(r.bytes / 1024).toFixed(1)} KB`);
  }
  console.log(`[strudel:build] ${results.length} tarballs, ${(total / 1024 / 1024).toFixed(2)} MB in all`);
  return results;
}

if (import.meta.main) {
  try {
    await build();
  } catch (e) {
    console.error(`[strudel:build] ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
