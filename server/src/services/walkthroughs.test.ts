import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildPath, contract, type WalkthroughStatus } from "@oak/api";
import type { WalkthroughFileKind } from "@oak/content-kit";
import { Hono } from "hono";
import { SAMPLE_WALKTHROUGH } from "../../../content/walkthroughs/_sample/def.ts";
import { SAMPLE_STEP_FILES, writeSampleWalkthrough } from "../../../content/walkthroughs/_sample/fixture.ts";
import { fixtureContent } from "../content/fixture.ts";
import { readZip } from "../lib/zip.ts";
import { type Harness, harness } from "../testing/harness.ts";
import { mediaType, sha256 } from "./audio-store.ts";
import { WalkthroughsService } from "./walkthroughs.ts";

let h: Harness;
let dir: string;
const base = "/api/walkthroughs/wt.sample";
const fileUrl = (path: string) => `${base}/files/${encodeURIComponent(path)}`;
beforeEach(async () => {
  h = await harness({ content: { ...fixtureContent(), walkthroughs: [SAMPLE_WALKTHROUGH] } });
  dir = join(h.dir, "walkthroughs", "wt.sample");
  await writeSampleWalkthrough(dir);
});
afterEach(async () => {
  await h.close();
});
const status = async (recheck = false) => {
  const res = await h.json<WalkthroughStatus[]>("GET", `/api/walkthroughs${recheck ? "?recheck=1" : ""}`);
  expect(res.status).toBe(200);
  expect(res.body).toHaveLength(1);
  return res.body[0] as WalkthroughStatus;
};
const start = () => h.json<{ sketchId: string }>("POST", `${base}/start`);

describe("walkthrough files", () => {
  test("a service start hashes local files and a new server cache checks them again", async () => {
    const path = join(dir, "steps/01.strudel");
    const fixed = new Date("2026-01-01T00:00:00Z");
    utimesSync(path, fixed, fixed);
    const { ctx, library } = h.server.deps.services;
    const first = new WalkthroughsService(ctx, library, join(h.dir, "walkthroughs"));
    writeFileSync(path, "x".repeat(statSync(path).size));
    utimesSync(path, fixed, fixed);
    expect(first.list()[0]?.fetched).toBe(true);
    const restarted = new WalkthroughsService(ctx, library, join(h.dir, "walkthroughs"));
    expect(restarted.list()[0]?.corrupt).toEqual(["steps/01.strudel"]);
  });

  test("MIME types are safe and video types require a video entry", async () => {
    const cases: [string, WalkthroughFileKind, string][] = [
      ["helper.js", "helper", "text/plain; charset=utf-8"],
      ["pack.json", "samples", "application/json; charset=utf-8"],
      ["clip.webm", "video", "video/webm"],
      ["sample.webm", "samples", "audio/webm"],
      ["sample.wav", "samples", "audio/wav"],
      ["sample.mp4", "samples", "application/octet-stream"],
      ["unknown.xyz", "soundfont", "application/octet-stream"],
      ["steps/%2F.strudel", "step", "text/plain; charset=utf-8"],
    ];
    const data = "local test bytes";
    const other = await harness({
      content: {
        ...fixtureContent(),
        walkthroughs: [
          {
            ...SAMPLE_WALKTHROUGH,
            files: cases.map(([path, kind]) => ({
              path,
              kind,
              source: "oak:test",
              bytes: data.length,
              sha256: sha256(new TextEncoder().encode(data)),
              backup: false,
            })),
          },
        ],
      },
    });
    try {
      const local = join(other.dir, "walkthroughs/wt.sample");
      await writeSampleWalkthrough(local);
      for (const [path, , mime] of cases) {
        writeFileSync(join(local, path), data);
        const res = await other.req("GET", fileUrl(path));
        expect([path, res.status, res.headers.get("content-type")]).toEqual([path, 200, mime]);
        expect(await res.text()).toBe(data);
      }
      for (const mime of ["video/mp4", "video/webm"]) {
        expect(mediaType(mime, "opaque.bin")).toBe("application/octet-stream");
        expect(mediaType(mime, "opaque.bin", { video: true })).toBe(mime);
      }
      expect(mediaType("text/html", "opaque.bin", { video: true })).toBe("application/octet-stream");
    } finally {
      await other.close();
    }
  });

  test("lists the registry, checks oak: files, and detects missing and corrupt files", async () => {
    expect(await status()).toEqual({
      id: "wt.sample",
      fetched: true,
      missing: [],
      corrupt: [],
      progress: null,
      trackId: null,
    });
    rmSync(join(dir, "steps/02.strudel"));
    expect(await status()).toMatchObject({ fetched: false, missing: ["steps/02.strudel"], corrupt: [] });
    writeFileSync(join(dir, "steps/01.strudel"), "changed");
    expect(await status()).toMatchObject({
      fetched: false,
      missing: ["steps/02.strudel"],
      corrupt: ["steps/01.strudel"],
    });
  });

  test("hash cache uses path, mtime and size; recheck clears it", async () => {
    const path = join(dir, "steps/01.strudel");
    const fixed = new Date("2026-01-01T00:00:00Z");
    utimesSync(path, fixed, fixed);
    expect((await status()).fetched).toBe(true);
    writeFileSync(path, "x".repeat(statSync(path).size));
    utimesSync(path, fixed, fixed);
    expect((await status()).fetched).toBe(true);
    expect((await status(true)).corrupt).toEqual(["steps/01.strudel"]);
  });

  test("Hono decodes once; buildPath encodes the relative path and the route serves it", async () => {
    const app = new Hono();
    app.get("/files/:path", (c) => c.text(c.req.param("path")));
    expect(await (await app.request("/files/steps%2F01.strudel")).text()).toBe("steps/01.strudel");
    expect(await (await app.request("/files/steps%252F01.strudel")).text()).toBe("steps%2F01.strudel");
    const url = buildPath(contract["walkthroughs.file"], { id: "wt.sample", path: "steps/01.strudel" });
    expect(url).toBe(`${base}/files/steps%2F01.strudel`);
    const res = await h.req("GET", url, undefined, { "x-oak": "" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe(SAMPLE_STEP_FILES["steps/01.strudel"] as string);
    expect((await h.req("GET", `${base}/files/steps%252F01.strudel`)).status).toBe(404);
  });

  test("video supports ranges without X-Oak", async () => {
    const res = await h.req("GET", fileUrl("video.mp4"), undefined, { range: "bytes=0-99", "x-oak": "" });
    expect(res.status).toBe(206);
    expect(res.headers.get("content-range")).toBe(`bytes 0-99/${statSync(join(dir, "video.mp4")).size}`);
    expect(res.headers.get("content-type")).toBe("video/mp4");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(
      new Uint8Array(readFileSync(join(dir, "video.mp4")).subarray(0, 100)),
    );
  });

  test("refuses traversal, absolute paths, unknown files and ids, and symlink escapes", async () => {
    writeFileSync(join(dir, "secret.txt"), "not in definition");
    for (const path of [
      "../oak.db",
      "steps/../video.mp4",
      "/video.mp4",
      "C:\\video.mp4",
      "secret.txt",
      "steps\\01.strudel",
      "%2e%2e/video.mp4",
    ])
      expect([path, (await h.req("GET", fileUrl(path))).status]).toEqual([path, 404]);
    for (const id of ["bad", "wt.unknown", "..%2Fwt.sample"])
      expect((await h.req("GET", `/api/walkthroughs/${id}/files/video.mp4`)).status).toBe(404);
    const path = join(dir, "steps/01.strudel");
    rmSync(path);
    symlinkSync(join(h.dir, "oak.db"), path);
    expect((await h.req("GET", fileUrl("steps/01.strudel"))).status).toBe(404);
  });
});

describe("walkthrough progress", () => {
  test("new tables are STRICT with the specified columns and foreign keys", () => {
    const db = h.server.deps.db;
    for (const [table, columns] of [
      [
        "walkthrough_progress",
        ["walkthrough_id", "sketch_id", "step", "started_at", "finished_at", "updated_at"],
      ],
      ["walkthrough_tracks", ["track_id", "walkthrough_id"]],
    ] as const) {
      const rows = db.query(`PRAGMA table_info(${table})`).all() as { name: string }[];
      expect(rows.map((r) => r.name)).toEqual([...columns]);
      const ddl = db.query("SELECT sql FROM sqlite_master WHERE name = ?").get(table) as { sql: string };
      expect(ddl.sql).toMatch(/STRICT$/);
      expect(ddl.sql).not.toMatch(/CHECK/i);
      expect(db.query(`PRAGMA foreign_key_list(${table})`).all()).toHaveLength(1);
    }
  });

  test("step and finish require start; unknown and invalid ids are refused", async () => {
    expect((await h.req("PUT", `${base}/step`, { step: 1 })).status).toBe(409);
    expect((await h.req("POST", `${base}/finish`)).status).toBe(409);
    for (const id of ["bad", "wt.unknown"])
      for (const action of ["start", "step", "finish", "release"])
        expect(
          (
            await h.req(
              action === "step" ? "PUT" : "POST",
              `/api/walkthroughs/${id}/${action}`,
              action === "step" ? { step: 1 } : undefined,
            )
          ).status,
        ).toBe(404);
  });

  test("release rolls back the track when its walkthrough link fails", async () => {
    await start();
    await h.req("POST", `${base}/finish`);
    h.server.deps.db.run(
      "CREATE TRIGGER fail_link BEFORE INSERT ON walkthrough_tracks BEGIN SELECT RAISE(ABORT, 'test failure'); END",
    );
    expect((await h.req("POST", `${base}/release`)).status).toBe(500);
    expect(h.server.deps.db.query("SELECT count(*) AS n FROM album_tracks").get()).toEqual({ n: 0 });
  });

  test("start is idempotent and creates one empty free sketch", async () => {
    const first = await start();
    expect(first.status).toBe(200);
    expect(await start()).toEqual(first);
    const sketch = h.server.deps.services.library.sketch(first.body.sketchId);
    expect(sketch).toMatchObject({
      title: SAMPLE_WALKTHROUGH.title,
      originKind: "free",
      originId: "wt.sample",
    });
    expect(sketch.versions[0]?.code).toBe("");
    expect((await status()).progress).toEqual({ sketchId: first.body.sketchId, step: 1, finishedAt: null });
    expect(h.server.deps.db.query("SELECT count(*) AS n FROM sketches").get()).toEqual({ n: 1 });
  });

  test("deleting a walkthrough sketch resets progress and allows a fresh start", async () => {
    const first = await start();
    expect(first.status).toBe(200);
    expect((await h.req("PUT", `${base}/step`, { step: 2 })).status).toBe(200);

    h.server.deps.services.library.deleteSketch(first.body.sketchId);

    expect((await status()).progress).toBeNull();
    expect(h.server.deps.repos.sketches.get(first.body.sketchId)).toBeNull();
    const restarted = await start();
    expect(restarted.status).toBe(200);
    expect(restarted.body.sketchId).not.toBe(first.body.sketchId);
    expect((await status()).progress).toEqual({
      sketchId: restarted.body.sketchId,
      step: 1,
      finishedAt: null,
    });
  });

  test("deleting a walkthrough track removes only its link and preserves progress and sketch", async () => {
    const { walkthroughs, library } = h.server.deps.services;
    const { sketchId } = walkthroughs.start("wt.sample");
    walkthroughs.finish("wt.sample");
    const { trackId } = walkthroughs.release("wt.sample");
    const before = await status();
    expect(before.trackId).toBe(trackId);

    library.deleteTrack(trackId);

    const after = await status();
    expect(after.trackId).toBeNull();
    expect(after.progress).toEqual(before.progress);
    expect(library.sketch(sketchId).id).toBe(sketchId);
    expect(h.server.deps.repos.album.track(trackId)).toBeNull();
    expect(h.server.deps.db.query("SELECT * FROM walkthrough_tracks").all()).toEqual([]);
  });

  test("start rolls back the sketch when progress insertion fails", async () => {
    h.server.deps.db.run(
      "CREATE TRIGGER fail_progress BEFORE INSERT ON walkthrough_progress BEGIN SELECT RAISE(ABORT, 'test failure'); END",
    );
    expect((await start()).status).toBe(500);
    expect(h.server.deps.db.query("SELECT count(*) AS n FROM sketches").get()).toEqual({ n: 0 });
  });

  test("step rejects out of range and noninteger values with 400", async () => {
    await start();
    for (const step of [0, -1, 4, 1.5, "2"])
      expect((await h.req("PUT", `${base}/step`, { step })).status).toBe(400);
    expect((await h.req("PUT", `${base}/step`, { step: 3 })).status).toBe(200);
    expect((await status()).progress?.step).toBe(3);
  });

  test("release requires finish; finish sets its timestamp once", async () => {
    expect((await h.req("POST", `${base}/release`)).status).toBe(409);
    await start();
    expect((await h.req("POST", `${base}/release`)).status).toBe(409);
    expect((await h.req("POST", `${base}/finish`)).status).toBe(200);
    const at = h.clock.now().toISOString();
    h.clock.advance(60_000);
    expect((await h.req("POST", `${base}/finish`)).status).toBe(200);
    expect((await status()).progress?.finishedAt).toBe(at);
  });

  test("release creates one unshelved B-side and one walkthrough link, idempotently", async () => {
    const {
      body: { sketchId },
    } = await start();
    await h.req("POST", `${base}/finish`);
    const first = await h.json<{ trackId: string }>("POST", `${base}/release`);
    expect(first.status).toBe(200);
    expect(await h.json("POST", `${base}/release`)).toEqual(first);
    expect(h.server.deps.services.library.track(first.body.trackId)).toMatchObject({
      capstoneId: null,
      side: "Bside",
      shelved: false,
      sketchId,
    });
    expect(h.server.deps.db.query("SELECT * FROM walkthrough_tracks").all()).toEqual([
      { track_id: first.body.trackId, walkthrough_id: "wt.sample" },
    ]);
    expect((await status()).trackId).toBe(first.body.trackId);
  });
});

test("backup contains steps but never video, even without audio", async () => {
  for (const audio of [0, 1]) {
    const res = await h.req("GET", `/api/backup/export?audio=${audio}`);
    expect(res.status).toBe(200);
    const files = readZip(new Uint8Array(await res.arrayBuffer()));
    expect([...files.keys()].sort()).toEqual(
      ["backup.json", ...Object.keys(SAMPLE_STEP_FILES).map((p) => `walkthroughs/wt.sample/${p}`)].sort(),
    );
  }
});

test("every walkthrough route rejects foreign hosts; progress routes require X-Oak", async () => {
  for (const [method, path, body] of [
    ["GET", "/api/walkthroughs", undefined],
    ["GET", fileUrl("video.mp4"), undefined],
    ["POST", `${base}/start`, undefined],
    ["PUT", `${base}/step`, { step: 1 }],
    ["POST", `${base}/finish`, undefined],
    ["POST", `${base}/release`, undefined],
  ] as const) {
    expect([path, (await h.req(method, path, body, { host: "rebind.example:8787" })).status]).toEqual([
      path,
      403,
    ]);
    if (!path.includes("/files/"))
      expect((await h.req(method, path, body, { "x-oak": "" })).status).toBe(403);
  }
});
