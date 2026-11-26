import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { WalkthroughDef, WalkthroughFile } from "@oak/content-kit";
import { SAMPLE_WALKTHROUGH } from "../../content/walkthroughs/_sample/def.ts";
import { SAMPLE_VIDEO_FIXTURE, writeSampleWalkthrough } from "../../content/walkthroughs/_sample/fixture.ts";
import { planFetch, resolveGithubSamples, runFetch, verifyFetch } from "./fetch-lib.ts";

let dir: string;
let root: string;
let server: ReturnType<typeof Bun.serve>;
let origin: string;
let requests: string[];
let bodies: Map<string, string>;
let ytDlp: string;
const hash = (body: string | Uint8Array) => createHash("sha256").update(body).digest("hex");
const yes = async () => true;
const no = async () => false;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "oak-fetch-"));
  root = join(dir, "walkthrough");
  requests = [];
  bodies = new Map([["/file", "fixture bytes"]]);
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const path = new URL(request.url).pathname;
      requests.push(`${request.method} ${path}`);
      const body = bodies.get(path);
      if (body === undefined) return new Response("missing", { status: 404 });
      return new Response(request.method === "HEAD" ? null : body, {
        headers: { "Content-Length": String(Buffer.byteLength(body)) },
      });
    },
  });
  origin = `http://127.0.0.1:${server.port}`;
  ytDlp = join(dir, "yt-dlp-stub");
  await writeFile(
    ytDlp,
    `#!/usr/bin/env bun
const args = process.argv.slice(2);
await Bun.write(${JSON.stringify(join(dir, "yt-args.json"))}, JSON.stringify(args));
await Bun.write(args[args.indexOf("-o") + 1], Bun.file(${JSON.stringify(SAMPLE_VIDEO_FIXTURE)}));
`,
  );
  await chmod(ytDlp, 0o755);
});

afterEach(async () => {
  server?.stop(true);
  await rm(dir, { recursive: true, force: true });
});

function file(path = "deps/file", overrides: Partial<WalkthroughFile> = {}): WalkthroughFile {
  return {
    path,
    source: `${origin}/file`,
    bytes: 0,
    sha256: hash("fixture bytes"),
    kind: "samples",
    backup: false,
    ...overrides,
  };
}

function definition(files = [file()], helper: WalkthroughDef["helper"] = null): WalkthroughDef {
  return { ...SAMPLE_WALKTHROUGH, files, helper };
}

async function local(path: string, body: string) {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), body);
}

test("planFetch marks absent files missing", async () => {
  const items = await planFetch(definition(), root);
  expect(items[0]).toEqual({
    path: "deps/file",
    source: `${origin}/file`,
    bytes: 13,
    kind: "samples",
    state: "missing",
  });
  expect(requests).toEqual(["HEAD /file"]);
});

test("planFetch marks a tampered file corrupt", async () => {
  await local("deps/file", "tampered");
  expect((await planFetch(definition(), root))[0]?.state).toBe("corrupt");
});

test("planFetch marks a good file ok", async () => {
  await local("deps/file", "fixture bytes");
  expect((await planFetch(definition(), root))[0]?.state).toBe("ok");
});

test("runFetch with confirm false writes nothing", async () => {
  const items = await planFetch(definition(), root);
  expect(await runFetch(items, root, { confirm: no, ytDlp })).toEqual({ written: [] });
  expect(await Bun.file(join(root, "deps/file")).exists()).toBe(false);
  expect(requests).toEqual(["HEAD /file"]);
});

test("runFetch writes only missing or corrupt items and checks their hashes", async () => {
  const def = definition([
    file("good"),
    file("absent"),
    file("tampered"),
    file("bad-hash", { sha256: hash("different bytes") }),
  ]);
  await local("good", "fixture bytes");
  await local("tampered", "broken");
  const items = await planFetch(def, root);
  await expect(runFetch(items, root, { confirm: yes, ytDlp })).rejects.toThrow("bad-hash");
  for (const path of ["good", "absent", "tampered"]) {
    expect(hash(await readFile(join(root, path)))).toBe(hash("fixture bytes"));
  }
  expect(await Bun.file(join(root, "bad-hash")).exists()).toBe(false);
  expect(requests.filter((r) => r.startsWith("GET"))).toHaveLength(3);
});

test("runFetch continues after a bad first item, HTTP and yt-dlp failures, and reports failures with written paths", async () => {
  await writeFile(ytDlp, "#!/bin/sh\nexit 7\n");
  const def = definition([
    file("bad-first", { sha256: hash("wrong bytes") }),
    file("missing-http", { source: `${origin}/missing` }),
    file("failed-video.mp4", { kind: "video" }),
    file("later-missing"),
    file("later-corrupt"),
    file("bad-last", { sha256: hash("wrong bytes") }),
  ]);
  await local("later-corrupt", "tampered");
  const items = await planFetch(def, root);
  const result: unknown = await runFetch(items, root, { confirm: yes, ytDlp }).catch(
    (error: unknown) => error,
  );
  expect(result).toBeInstanceOf(AggregateError);
  if (!(result instanceof AggregateError)) throw new Error("Expected all download failures to be reported");
  expect(result.errors).toHaveLength(4);
  for (const [path, reason] of [
    ["bad-first", "sha256 mismatch"],
    ["missing-http", "HTTP 404"],
    ["failed-video.mp4", "yt-dlp failed"],
    ["bad-last", "sha256 mismatch"],
  ] as const) {
    expect(result.message).toContain(path);
    expect(result.message).toContain(reason);
  }
  expect(result.message).toContain("Written: 2 files\nlater-missing\nlater-corrupt");
  for (const path of ["later-missing", "later-corrupt"])
    expect(hash(await readFile(join(root, path)))).toBe(hash("fixture bytes"));
  // Bad downloads and their staging directories are removed, including the first and last items.
  expect((await readdir(root)).sort()).toEqual(["later-corrupt", "later-missing"]);
  expect(requests.filter((request) => request === "GET /file")).toHaveLength(4);
  expect(requests).toContain("GET /missing");
});

test("resolveGithubSamples maps _base and relative string, list and object entries to concrete URLs", async () => {
  bodies.set(
    "/raw/x/y/main/strudel.json",
    JSON.stringify({
      _base: `${origin}/audio/`,
      kick: "kick.wav",
      hats: ["hat.wav"],
      bank: { soft: ["soft.wav"] },
    }),
  );
  for (const name of ["kick", "hat", "soft"]) bodies.set(`/audio/${name}.wav`, name);
  const result = await resolveGithubSamples("github:x/y", fetch, `${origin}/raw/`);
  expect(result.files).toEqual(
    ["kick", "hat", "soft"].map((name) => ({ path: `${name}.wav`, url: `${origin}/audio/${name}.wav` })),
  );
  for (const entry of result.files)
    expect(await (await fetch(entry.url)).text()).toBe(entry.path.replace(".wav", ""));
  expect(requests[0]).toBe("GET /raw/x/y/main/strudel.json");
});

test("paths with .. are refused before requests or writes", async () => {
  for (const path of ["../escape", "deps/../escape", "deps\\..\\escape", "/absolute"]) {
    await expect(planFetch(definition([file(path)]), root)).rejects.toThrow("path");
  }
  const items = await planFetch(definition(), root);
  if (items[0]) items[0].path = "../escape";
  await expect(runFetch(items, root, { confirm: yes, ytDlp })).rejects.toThrow("path");
  bodies.set("/raw/x/y/main/strudel.json", JSON.stringify({ bad: "../escape.wav" }));
  await expect(resolveGithubSamples("github:x/y", fetch, `${origin}/raw/`)).rejects.toThrow("path");
  expect(await Bun.file(join(dir, "escape")).exists()).toBe(false);
});

test("oak sources have unknown sizes and are reported as not downloadable without fetching", async () => {
  const items = await planFetch(SAMPLE_WALKTHROUGH, root);
  expect(items.every((item) => item.bytes === null && item.state === "missing")).toBe(true);
  await expect(runFetch(items, root, { confirm: yes, ytDlp })).rejects.toThrow(
    "made by Oak's test fixture, not downloadable",
  );
  expect(requests).toEqual([]);
  await writeSampleWalkthrough(root);
  expect((await planFetch(SAMPLE_WALKTHROUGH, root)).every((item) => item.state === "ok")).toBe(true);
  expect(await runFetch(await planFetch(SAMPLE_WALKTHROUGH, root), root, { confirm: no, ytDlp })).toEqual({
    written: [],
  });
});

test("video downloads use the injected yt-dlp with the exact format and verify the mp4", async () => {
  const bytes = await readFile(SAMPLE_VIDEO_FIXTURE);
  const items = await planFetch(
    definition([file("video.mp4", { kind: "video", sha256: hash(bytes) })]),
    root,
  );
  expect(await runFetch(items, root, { confirm: yes, ytDlp })).toEqual({ written: ["video.mp4"] });
  expect(hash(await readFile(join(root, "video.mp4")))).toBe(hash(bytes));
  const args = JSON.parse(await readFile(join(dir, "yt-args.json"), "utf8")) as string[];
  expect(args.slice(0, 5)).toEqual([
    "-f",
    "bv*[vcodec^=avc1][height<=1080]+ba[acodec^=mp4a]/b[ext=mp4]",
    "--merge-output-format",
    "mp4",
    "-o",
  ]);
  expect(args[6]).toBe(`${origin}/file`);
  expect(requests).toEqual(["HEAD /file"]);
});

test("empty hashes are printed for authors and are never trusted as ok", async () => {
  const def = definition([file("authoring", { sha256: "" })]);
  const log = spyOn(console, "log");
  try {
    expect(await runFetch(await planFetch(def, root), root, { confirm: yes, ytDlp })).toEqual({
      written: ["authoring"],
    });
    expect(log.mock.calls.flat().join("\n")).toContain(`authoring: sha256 ${hash("fixture bytes")}`);
    expect((await planFetch(def, root))[0]?.state).toBe("corrupt");
  } finally {
    log.mockRestore();
  }
});

test("verifyFetch only hashes local files and makes no HTTP requests", async () => {
  await local("good", "fixture bytes");
  await local("bad", "broken");
  const items = await verifyFetch(definition([file("good"), file("bad"), file("missing")]), root);
  expect(items.map((item) => item.state)).toEqual(["ok", "corrupt", "missing"]);
  expect(requests).toEqual([]);
});

function helperDefinition(commit = "new-pin") {
  return definition([file("deps/helper.strudel", { kind: "helper" })], {
    file: "deps/helper.strudel",
    repo: "x/y",
    commit,
    names: [],
    stubs: [],
  });
}

test("helper pin changes show a unified diff and preserve the old version when declined", async () => {
  await local("deps/helper.strudel", "old helper\n");
  await local("deps/.helper-commit", "old-pin\n");
  let shown = "";
  const result = await runFetch(await planFetch(helperDefinition(), root), root, {
    confirm: yes,
    ytDlp,
    confirmHelper: async (diff) => {
      shown = diff;
      return false;
    },
  });
  expect(result.written).toEqual([]);
  expect(shown).toContain("---");
  expect(shown).toContain("+++");
  expect(shown).toContain("@@");
  expect(shown).toContain("-old helper");
  expect(shown).toContain("+fixture bytes");
  expect(await readFile(join(root, "deps/helper.strudel"), "utf8")).toBe("old helper\n");
  expect(await readFile(join(root, "deps/.helper-commit"), "utf8")).toBe("old-pin\n");
});

test("approved helper pin changes replace the script and record the new commit", async () => {
  await local("deps/helper.strudel", "old helper\n");
  await local("deps/.helper-commit", "old-pin\n");
  expect(
    await runFetch(await planFetch(helperDefinition(), root), root, {
      confirm: yes,
      ytDlp,
      confirmHelper: yes,
    }),
  ).toEqual({ written: ["deps/helper.strudel"] });
  expect(await readFile(join(root, "deps/helper.strudel"), "utf8")).toBe("fixture bytes");
  expect(await readFile(join(root, "deps/.helper-commit"), "utf8")).toBe("new-pin\n");
});

test("first helper fetch requires review and a bad hash never advances its pin", async () => {
  const def = helperDefinition();
  await runFetch(await planFetch(def, root), root, { confirm: yes, ytDlp, confirmHelper: no });
  expect(await Bun.file(join(root, "deps/helper.strudel")).exists()).toBe(false);
  expect(await Bun.file(join(root, "deps/.helper-commit")).exists()).toBe(false);
  bodies.set("/file", "bad download");
  await expect(
    runFetch(await planFetch(def, root), root, { confirm: yes, ytDlp, confirmHelper: yes }),
  ).rejects.toThrow("sha256");
  expect(await Bun.file(join(root, "deps/.helper-commit")).exists()).toBe(false);
});

test("symbolic links cannot redirect downloads outside the walkthrough", async () => {
  await mkdir(root);
  await symlink(dir, join(root, "deps"));
  await expect(planFetch(definition(), root)).rejects.toThrow("symbolic link");
});

test("HTTP failures are reported without leaving a downloaded file", async () => {
  const items = await planFetch(definition(), root);
  bodies.delete("/file");
  await expect(runFetch(items, root, { confirm: yes, ytDlp })).rejects.toThrow("404");
  expect(await Bun.file(join(root, "deps/file")).exists()).toBe(false);
});

test("planFetch rejects GitHub manifests with undeclared samples and names every missing declaration", async () => {
  const manifest = JSON.stringify({ kick: "kick.wav", hats: ["hats/closed.wav", "hats/open.wav"] });
  bodies.set("/x/y/main/strudel.json", manifest);
  const localFetch = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = new URL(String(input));
    if (url.hostname !== "raw.githubusercontent.com") throw new Error("Unexpected remote URL");
    return fetch(`${origin}${url.pathname}`, init);
  }) as typeof fetch;
  const def = definition([
    file("deps/pack/strudel.json", { source: "github:x/y", sha256: hash(manifest) }),
    file("deps/pack/kick.wav", { source: "https://raw.githubusercontent.com/x/y/main/kick.wav" }),
  ]);
  await expect(planFetch(def, root, localFetch)).rejects.toThrow(
    "GitHub sample paths must be declared in def.files:\ndeps/pack/hats/closed.wav\ndeps/pack/hats/open.wav",
  );
  // Reject the definition before requesting sample sizes or downloading any pack contents.
  expect(requests).toEqual(["GET /x/y/main/strudel.json"]);
  expect(await Bun.file(join(root, "deps/pack/strudel.json")).exists()).toBe(false);
});

test("GitHub manifests and their samples are planned, downloaded and verified locally", async () => {
  const manifest = JSON.stringify({ kick: ["audio/kick.wav"] });
  bodies.set("/x/y/release/strudel.json", manifest);
  bodies.set("/x/y/release/audio/kick.wav", "kick bytes");
  const localFetch = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = new URL(String(input));
    if (url.hostname !== "raw.githubusercontent.com") throw new Error("Unexpected remote URL");
    return fetch(`${origin}${url.pathname}`, init);
  }) as typeof fetch;
  const def = definition([
    file("deps/pack/strudel.json", { source: "github:x/y/release", sha256: hash(manifest) }),
    file("deps/pack/audio/kick.wav", {
      source: "https://raw.githubusercontent.com/x/y/release/audio/kick.wav",
      sha256: hash("kick bytes"),
    }),
  ]);
  const items = await planFetch(def, root, localFetch);
  expect(items).toHaveLength(2);
  expect(await runFetch(items, root, { confirm: yes, ytDlp, fetchImpl: localFetch })).toEqual({
    written: ["deps/pack/strudel.json", "deps/pack/audio/kick.wav"],
  });
  expect((await verifyFetch(def, root)).every((item) => item.state === "ok")).toBe(true);
  requests.length = 0;
  await rm(join(root, "deps/pack/audio/kick.wav"));
  expect((await verifyFetch(def, root)).map((item) => item.state)).toEqual(["ok", "missing"]);
  await local("deps/pack/audio/kick.wav", "tampered sample");
  expect((await verifyFetch(def, root)).map((item) => item.state)).toEqual(["ok", "corrupt"]);
  expect(requests).toEqual([]);
});

async function cli(args: string[], input = "") {
  const process = Bun.spawn(
    [
      Bun.main === import.meta.path ? "bun" : (Bun.which("bun") ?? "bun"),
      "scripts/walkthroughs/fetch.ts",
      ...args,
    ],
    {
      env: { ...Bun.env, OAK_DATA_DIR: dir },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  process.stdin.write(input);
  process.stdin.end();
  const [stdout, stderr, exit] = await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
    process.exited,
  ]);
  return { stdout, stderr, exit };
}

test("CLI --verify uses OAK_DATA_DIR, prints the table and total, and reports missing files", async () => {
  const missing = await cli(["wt.sample", "--verify"]);
  expect(missing.exit).toBe(1);
  for (const label of ["Path", "Source", "Size", "State", "Total", "missing"])
    expect(missing.stdout).toContain(label);
  expect(missing.stdout).not.toContain("Download");
  await writeSampleWalkthrough(join(dir, "walkthroughs/wt.sample"));
  const good = await cli(["wt.sample", "--verify"]);
  expect(good.exit).toBe(0);
  expect(good.stdout).toContain("ok");
  expect(requests).toEqual([]);
});

test("CLI rejects unknown IDs and invalid arguments without downloading", async () => {
  for (const args of [[], ["wt.unknown"], ["wt.sample", "--bad"], ["wt.sample", "extra"]]) {
    const result = await cli(args);
    expect(result.exit).toBe(1);
    expect(result.stderr.length).toBeGreaterThan(0);
  }
  expect(requests).toEqual([]);
});
