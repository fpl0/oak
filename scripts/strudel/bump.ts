// Moves Oak's Strudel pin and rebuilds against it.
//
//   bun run strudel:bump [sha]
//
// Sets scripts/strudel/pin.json to <sha> (default: the newest `main`, from Codeberg's API), runs strudel:build,
// points package.json's `dependencies` and `overrides` for the packed packages at the new tarballs (removing the
// previous pin's tarballs), runs `bun install`, then `bun run check:changed`. It never commits: moving the pin is
// an explicit, reviewed act. A failing check:changed is reported and exits non-zero, with the new pin left in place
// for the fixes.

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  build,
  npmNameOf,
  PIN_PATH,
  type Pin,
  ROOT,
  readPin,
  shortShaOf,
  tarballPathOf,
  VENDOR_DIR,
} from "./build.ts";

const API = "https://codeberg.org/api/v1/repos/uzu/strudel";

interface ApiCommit {
  sha: string;
  commit: { committer: { date: string } };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`GET ${url}: ${res.status} ${res.statusText}`);
  return (await res.json()) as T;
}

/** The full sha and commit date of <ref> (a sha or short sha), or of the newest `main` when none is given. */
export async function resolveCommit(ref: string | undefined): Promise<{ commit: string; date: string }> {
  const c = ref
    ? await getJson<ApiCommit>(`${API}/git/commits/${encodeURIComponent(ref)}`)
    : (
        await getJson<ApiCommit[]>(
          `${API}/commits?sha=main&limit=1&stat=false&files=false&verification=false`,
        )
      )[0];
  if (!c) throw new Error("Codeberg returned no commit");
  return { commit: c.sha, date: c.commit.committer.date };
}

/** package.json with every packed package's dependency and override pointed at its tarball. */
export function pointAtTarballs(pkgJson: Record<string, unknown>, pin: Pin): Record<string, unknown> {
  const shortSha = shortShaOf(pin.commit);
  const deps = { ...(pkgJson.dependencies as Record<string, string>) };
  const overrides = { ...((pkgJson.overrides as Record<string, string> | undefined) ?? {}) };
  for (const p of pin.packages) {
    const spec = `file:${tarballPathOf(shortSha, p)}`;
    deps[npmNameOf(p)] = spec;
    overrides[npmNameOf(p)] = spec;
  }
  const sorted = (o: Record<string, string>) =>
    Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
  return { ...pkgJson, dependencies: sorted(deps), overrides: sorted(overrides) };
}

function run(cmd: string, args: string[]): number {
  console.log(`[strudel:bump] $ ${cmd} ${args.join(" ")}`);
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit" });
  return r.status ?? 1;
}

async function main(): Promise<void> {
  const previous = readPin();
  const { commit, date } = await resolveCommit(process.argv[2]);
  const pin: Pin = { ...previous, commit, date };
  console.log(`[strudel:bump] pin ${previous.commit.slice(0, 10)} -> ${commit.slice(0, 10)} (${date})`);
  writeFileSync(PIN_PATH, `${JSON.stringify(pin, null, 2)}\n`);

  await build(pin);

  const pkgPath = join(ROOT, "package.json");
  const pkgJson = JSON.parse(readFileSync(pkgPath, "utf8")) as Record<string, unknown>;
  writeFileSync(pkgPath, `${JSON.stringify(pointAtTarballs(pkgJson, pin), null, 2)}\n`);
  const oldShort = shortShaOf(previous.commit);
  if (oldShort !== shortShaOf(commit) && /^[0-9a-f]{7}$/.test(oldShort)) {
    rmSync(join(VENDOR_DIR, oldShort), { recursive: true, force: true });
  }

  // Bun's isolated store keeps the previous pin's entries, which the singleton check (postinstall) would count:
  // drop the packed packages' entries so the install lays down only the new ones.
  const store = join(ROOT, "node_modules/.bun");
  if (existsSync(store)) {
    const prefixes = pin.packages.map((p) => `${npmNameOf(p).replace("/", "+")}@`);
    for (const entry of readdirSync(store)) {
      if (prefixes.some((pre) => entry.startsWith(pre)))
        rmSync(join(store, entry), { recursive: true, force: true });
    }
  }
  if (run("bun", ["install"]) !== 0) throw new Error("bun install failed");
  const check = run("bun", ["run", "check:changed"]);
  if (check !== 0) {
    console.error(
      `[strudel:bump] check:changed FAILED (exit ${check}). The pin stays at ${shortShaOf(commit)}; fix Oak against it.`,
    );
    process.exit(check);
  }
  console.log(`[strudel:bump] check:changed passed. Pinned ${shortShaOf(commit)}; review and commit.`);
}

if (import.meta.main) {
  try {
    await main();
  } catch (e) {
    console.error(`[strudel:bump] ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
