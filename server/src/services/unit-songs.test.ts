// Unit songs on the server (spec docs/superpowers/specs/2026-11-24-unit-songs-design.md §5.4, §5.6a; plan Task 5):
// songs.start/get/list, takes, the backfill from lesson-make sketches, frozen release snapshots, the style change,
// SessionPlan.song, and what a backup import does to songs. Real content (the U01 song and its lessons), an
// in-memory-like temp database with the real migrations, the HTTP API as the app calls it.
import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import type { SessionPlan, UnitSongDetail, UnitSongSnapshot, UnitSongSummary } from "@oak/api";
import { claimsOf, type TakeStep, type UnitSongDef } from "@oak/content-kit";
import { startupTasks } from "../app.ts";
import type { ContentSource } from "../content/types.ts";
import { readZip, writeZip } from "../lib/zip.ts";
import { realCourse } from "../testing/course.ts";
import { type Harness, harness } from "../testing/harness.ts";
import { markForReview } from "./backup.ts";
import { codeBpm } from "./unit-songs.ts";

let course: ContentSource;
let U01: UnitSongDef;
const open: Harness[] = [];

beforeAll(async () => {
  course = await realCourse();
  const def = course.unitSongs?.find((s) => s.unit === "U01");
  if (def === undefined) throw new Error("the real content has no U01 song");
  U01 = def;
});

afterEach(async () => {
  for (const h of open.splice(0)) await h.close();
});

async function server(): Promise<Harness> {
  const h = await harness({ content: course, now: "2026-11-20T10:00:00.000Z" });
  open.push(h);
  return h;
}

const takeStep = (lessonId: string): TakeStep => {
  const step = U01.plan.find((s) => s.lesson === lessonId);
  if (step === undefined || step.kind !== "take") throw new Error(`${lessonId} is not a take step of U01`);
  return step;
};
/** The cells a take of `lessonId` claims when it plays exactly its declared parts. */
const declared = (lessonId: string): string[] =>
  claimsOf(U01, takeStep(lessonId), { parts: new Set(), playsChords: false });

/** A Make sketch of a lesson, saved as the app saves it (one minute later on the server's clock). */
async function makeSketch(
  h: Harness,
  lessonId: string,
  code = 'kick: s("bd ~ bd ~")',
  tutorAssisted = false,
) {
  h.clock.advance(60_000);
  const r = await h.json<{ sketch: { id: string; currentVersion: number } }>("POST", "/api/sketches", {
    title: `${lessonId} Make`,
    originKind: "lesson-make",
    originId: lessonId,
    sessionId: null,
    code,
    bpm: 100,
    meter: "4/4",
    key: null,
    analysis: null,
    note: null,
    tutorAssisted,
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: true,
  });
  expect(r.status).toBe(200);
  return { sketchId: r.body.sketch.id, sketchVersion: r.body.sketch.currentVersion };
}

/** The lesson as completed (the course service's own row), without walking its steps. */
function complete(h: Harness, lessonId: string): void {
  const at = h.clock.now().toISOString();
  h.server.deps.repos.lessons.saveProgress({
    lessonId: lessonId as never,
    status: "completed",
    currentStep: null,
    splitPart: null,
    startedAt: at,
    completedAt: at,
    bestScore: 1,
    completedVersion: 1,
    contentHash: "h",
    updatedAt: at,
  });
}

function passCheckpoint(h: Harness, cpId: string): void {
  const at = h.clock.now().toISOString();
  const cps = h.server.deps.repos.checkpoints;
  cps.start(cpId, 1, at, []);
  cps.finish(cpId, 1, {
    finishedAt: at,
    score: 0.9,
    passed: true,
    softPass: false,
    perSkill: [],
    detail: null,
  });
}

async function start(h: Harness, flavour = "flavour.funk", key?: string) {
  return h.json<UnitSongDetail>("POST", "/api/songs/U01/start", {
    flavour,
    ...(key === undefined ? {} : { idempotencyKey: key }),
  });
}

async function take(
  h: Harness,
  lessonId: string,
  over: Record<string, unknown> = {},
): Promise<{ status: number; body: UnitSongDetail }> {
  const sk = await makeSketch(h, lessonId);
  return h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", {
    lessonId,
    ...sk,
    cells: "cells" in over ? over.cells : declared(lessonId),
    labels: { kick: "kick", snare: "snare" },
    bpm: 104,
    ...over,
  });
}

const song = async (h: Harness) => (await h.json<UnitSongDetail>("GET", "/api/songs/U01")).body;

describe("songs.start and songs.get", () => {
  test("start is idempotent and stores the flavour", async () => {
    const h = await server();
    const before = await song(h);
    expect(before).toMatchObject({ unitId: "U01", songId: "usong.U01", status: "new", takes: [] });
    expect(before.flavour).toBe("flavour.pop"); // the profile's, until the learner picks one

    const first = await start(h, "flavour.funk", "start-key-0001");
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      unitId: "U01",
      songId: "usong.U01",
      songVersion: U01.version,
      contentVersion: U01.version,
      flavour: "flavour.funk",
      title: U01.title,
      status: "open",
      changedSinceRelease: false,
      releasable: false,
      backfilled: false,
      styleSeen: true,
      takes: [],
      takesCount: 0,
      releases: [],
    });
    // The same key answers the stored response; another start (another tab) keeps the song as it is.
    expect((await start(h, "flavour.funk", "start-key-0001")).body).toEqual(first.body);
    const again = await start(h, "flavour.indie");
    expect(again.status).toBe(200);
    expect(again.body.flavour).toBe("flavour.funk");
    expect(await song(h)).toEqual(first.body);
    const list = await h.json<{ items: UnitSongSummary[] }>("GET", "/api/songs");
    expect(list.body.items.map((s) => [s.unitId, s.flavour, s.takesCount, s.lessonsCount])).toEqual([
      ["U01", "flavour.funk", 0, 0],
    ]);
    expect(list.body.items[0]).not.toHaveProperty("takes");
    // A unit with no song, and a unit id that is not one.
    expect((await h.json("POST", "/api/songs/U00/start", { flavour: "flavour.pop" })).status).toBe(404);
    expect((await h.json("GET", "/api/songs/X9")).status).toBe(400);
  });

  test("rename and the one-time style card", async () => {
    const h = await server();
    await start(h);
    expect((await h.json("POST", "/api/songs/U01/title", { title: "" })).status).toBe(400);
    expect((await h.json("POST", "/api/songs/U01/title", { title: "x".repeat(61) })).status).toBe(400);
    const named = await h.json<UnitSongDetail>("POST", "/api/songs/U01/title", { title: "  Night bus  " });
    expect(named.body.title).toBe("Night bus");
    const seen = await h.json<UnitSongDetail>("POST", "/api/songs/U01/style-seen");
    expect(seen.body.styleSeen).toBe(true);
    // Writes to a song that has not started are refused.
    expect((await h.json("POST", "/api/songs/U02/title", { title: "Riff" })).status).toBe(409);
  });
});

describe("songs.recordTake", () => {
  test("songs.list counts the lessons in a song once each, however many takes they have", async () => {
    const h = await server();
    await start(h);
    // U01.L01 made twice (a redo), then U01.L02.
    for (const l of ["U01.L01", "U01.L01", "U01.L02"]) expect((await take(h, l)).status).toBe(200);
    const list = await h.json<{ items: UnitSongSummary[] }>("GET", "/api/songs");
    expect(list.body.items.map((s) => [s.unitId, s.takesCount, s.lessonsCount])).toEqual([["U01", 3, 2]]);
  });

  test("recordTake refuses a lesson outside the song and a side step", async () => {
    const h = await server();
    await start(h);
    // U02.L01 belongs to U02's song.
    expect((await take(h, "U02.L01", { cells: ["kick@verse"] })).status).toBe(400);
    // U01.L08 is a side step (3/4): its Make stays a sketch of its own.
    expect((await take(h, "U01.L08", { cells: [] })).status).toBe(400);
    // A cell outside the step's sections, a part the song does not have, a sketch of another lesson.
    expect((await take(h, "U01.L01", { cells: ["kick@chorus1"] })).status).toBe(400);
    expect((await take(h, "U01.L01", { cells: ["tuba@intro"] })).status).toBe(400);
    expect((await take(h, "U01.L01", { labels: { kick: "tuba" } })).status).toBe(400);
    const other = await makeSketch(h, "U01.L02");
    expect(
      (
        await h.json("POST", "/api/songs/U01/takes", {
          lessonId: "U01.L01",
          ...other,
          cells: declared("U01.L01"),
          labels: {},
          bpm: 100,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await h.json("POST", "/api/songs/U01/takes", {
          lessonId: "U01.L01",
          sketchId: "sk_missing",
          sketchVersion: 1,
          cells: declared("U01.L01"),
          labels: {},
          bpm: 100,
        })
      ).status,
    ).toBe(404);
    expect((await song(h)).takes).toEqual([]);
    // The take Make itself is recorded, with its code from the sketch version.
    const ok = await take(h, "U01.L01");
    expect(ok.status).toBe(200);
    expect(ok.body.takes.map((t) => [t.lessonId, t.cells, t.bpm, t.backfilled, t.code])).toEqual([
      ["U01.L01", declared("U01.L01"), 104, false, 'kick: s("bd ~ bd ~")'],
    ]);
  });

  test("recordTake with the same idempotency key stores one take", async () => {
    const h = await server();
    await start(h);
    const sk = await makeSketch(h, "U01.L01");
    const body = {
      lessonId: "U01.L01",
      ...sk,
      cells: declared("U01.L01"),
      labels: { kick: "kick" },
      bpm: 100,
      idempotencyKey: "take-U01-L01-0001",
    };
    const a = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", body);
    const b = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", body);
    expect(a.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect(a.body.takes.length).toBe(1);
    // The same key with another body is a conflict.
    expect((await h.json("POST", "/api/songs/U01/takes", { ...body, bpm: 90 })).status).toBe(409);
    // Another key for the same saved version (a second tab) refines that take instead of adding one.
    const refined = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", {
      ...body,
      cells: ["kick@intro"],
      idempotencyKey: "take-U01-L01-0002",
    });
    const expected: unknown[] = [[a.body.takes[0]?.id, ["kick@intro"]]];
    expect(refined.body.takes.map((t): unknown => [t.id, t.cells])).toEqual(expected);
  });

  test("a take of a song that has not started starts it in the profile's style", async () => {
    const h = await server();
    const r = await take(h, "U01.L01");
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "open", flavour: "flavour.pop", styleSeen: false, takesCount: 1 });
  });
});

describe("the backfill (spec §5.6a)", () => {
  test("backfills a started unit from lesson-make sketches", async () => {
    const h = await server();
    // A learner whose U01 Makes predate songs: four completed lessons, each with its Make sketch.
    const lessons = ["U01.L01", "U01.L02", "U01.L03", "U01.L04"];
    const saved: { sketchId: string; sketchVersion: number }[] = [];
    for (const l of lessons) {
      saved.push(await makeSketch(h, l, `// ${l}\nkick: s("bd*4")`));
      complete(h, l);
    }
    expect((await song(h)).status).toBe("new");
    startupTasks(h.server.deps);
    const s = await song(h);
    expect(s).toMatchObject({ status: "open", flavour: "flavour.pop", backfilled: true, styleSeen: false });
    const expected: unknown[] = lessons.map((l, i) => [
      l,
      saved[i]?.sketchId,
      saved[i]?.sketchVersion,
      declared(l),
      true,
    ]);
    expect(
      s.takes.map((t): unknown => [t.lessonId, t.sketchId, t.sketchVersion, t.cells, t.backfilled]),
    ).toEqual(expected);
    expect(s.takes.map((t) => t.code)).toEqual(lessons.map((l) => `// ${l}\nkick: s("bd*4")`));
    // Idempotent: the next start-up adds nothing.
    startupTasks(h.server.deps);
    expect((await song(h)).takes.map((t) => t.id)).toEqual(s.takes.map((t) => t.id));
    // The app refines a backfilled take when it saves that version again with the cells it computed.
    const first = s.takes[0];
    if (first === undefined) throw new Error("no take");
    const refined = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", {
      lessonId: first.lessonId,
      sketchId: first.sketchId,
      sketchVersion: first.sketchVersion,
      cells: ["kick@intro"],
      labels: { kick: "kick" },
      bpm: 100,
    });
    expect(refined.body.takes.map((t) => [t.id, t.backfilled])).toEqual(
      s.takes.map((t, i) => [t.id, i !== 0]),
    );
    expect(refined.body.takes[0]?.cells).toEqual(["kick@intro"]);
  });

  test("a start-up after a restore keeps the song's takes and adds only the take a completed lesson lacks", async () => {
    const h = await server();
    await start(h);
    expect((await take(h, "U01.L01")).status).toBe(200);
    complete(h, "U01.L01");
    // U01.L02 was finished and its Make saved, but its take never reached the server.
    const l2 = await makeSketch(h, "U01.L02");
    complete(h, "U01.L02");
    const archive = new Uint8Array(await (await h.req("GET", "/api/backup/export?audio=0")).arrayBuffer());
    expect((await h.destructive("POST", "/api/backup/import", "backup.import", "*", archive)).status).toBe(
      200,
    );
    // The import restores the song exactly as the backup holds it (read from the database, not through songs.get,
    // which fills the gap too).
    const rows = () => h.server.deps.repos.unitSongs.takes("U01");
    const restored = rows();
    expect(restored.map((t) => t.lessonId)).toEqual(["U01.L01"]);
    startupTasks(h.server.deps);
    const after = rows();
    // The restored take is untouched (same row, cells, order); the missing lesson's take comes after it.
    expect(after[0]).toEqual(restored[0] as (typeof after)[number]);
    expect(
      after.slice(1).map((t) => [t.lessonId, t.sketchId, t.sketchVersion, t.cells, t.backfilled]),
    ).toEqual([["U01.L02", l2.sketchId, l2.sketchVersion, declared("U01.L02"), true]]);
    const s = await song(h);
    // The song stays the learner's: their style, no "Oak made this song" card.
    expect(s).toMatchObject({ flavour: "flavour.funk", backfilled: false, styleSeen: true, takesCount: 2 });
    // Idempotent: another start-up, and another start (a second tab), keep it as it is.
    startupTasks(h.server.deps);
    expect(await song(h)).toEqual(s);
    expect((await start(h, "flavour.indie")).body).toEqual(s);
  });

  test("a completed lesson whose take never landed joins the song at the next read, without a restart", async () => {
    const h = await server();
    await start(h);
    const first = (await take(h, "U01.L01")).body.takes[0];
    complete(h, "U01.L01");
    const l2 = await makeSketch(h, "U01.L02");
    complete(h, "U01.L02");
    const s = await song(h);
    expect(s.takes.map((t): unknown => [t.id, t.lessonId, t.cells, t.backfilled])).toEqual([
      [first?.id, "U01.L01", first?.cells, false],
      [expect.any(Number), "U01.L02", declared("U01.L02"), true],
    ] as unknown[]);
    expect(s.takes[1]).toMatchObject({ sketchId: l2.sketchId, sketchVersion: l2.sketchVersion });
    // The app's next saved take refines it (same row, the cells it computed).
    const refined = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", {
      lessonId: "U01.L02",
      ...l2,
      cells: ["snare@stop"],
      labels: { snare: "snare" },
      bpm: 100,
    });
    expect(refined.status).toBe(200);
    expect(refined.body.takes.map((t): unknown => [t.id, t.lessonId, t.cells, t.backfilled])).toEqual([
      [first?.id, "U01.L01", first?.cells, false],
      [s.takes[1]?.id, "U01.L02", ["snare@stop"], false],
    ] as unknown[]);
  });

  test("a take of a later lesson also brings in an earlier completed lesson's missing take, in order", async () => {
    const h = await server();
    await start(h);
    expect((await take(h, "U01.L01")).status).toBe(200);
    complete(h, "U01.L01");
    await makeSketch(h, "U01.L02");
    complete(h, "U01.L02");
    // No read in between: the L03 take is the next thing the server hears.
    const before = h.server.deps.repos.unitSongs.takes("U01").map((t) => t.lessonId);
    expect(before).toEqual(["U01.L01"]);
    const r = await take(h, "U01.L03");
    expect(r.status).toBe(200);
    expect(r.body.takes.map((t) => [t.lessonId, t.backfilled])).toEqual([
      ["U01.L01", false],
      ["U01.L02", true],
      ["U01.L03", false],
    ]);
    expect(r.body.takes[2]?.cells).toEqual(declared("U01.L03"));
  });

  test("a lesson completed before its own take lands still counts once", async () => {
    const h = await server();
    await start(h);
    expect((await take(h, "U01.L01")).status).toBe(200);
    complete(h, "U01.L01");
    // The lesson completes, a read fills the gap from the saved Make, then the app's take of that Make lands.
    const l2 = await makeSketch(h, "U01.L02");
    complete(h, "U01.L02");
    const filled = (await song(h)).takes.find((t) => t.lessonId === "U01.L02");
    const r = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", {
      lessonId: "U01.L02",
      ...l2,
      cells: declared("U01.L02"),
      labels: {},
      bpm: 100,
    });
    expect(
      r.body.takes.filter((t) => t.lessonId === "U01.L02").map((t): unknown => [t.id, t.backfilled]),
    ).toEqual([[filled?.id, false]] as unknown[]);
    // Without the read in between, the take of the lesson being recorded is never backfilled first.
    const l3 = await makeSketch(h, "U01.L03");
    complete(h, "U01.L03");
    const r3 = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", {
      lessonId: "U01.L03",
      ...l3,
      cells: declared("U01.L03"),
      labels: {},
      bpm: 100,
    });
    expect(r3.body.takes.map((t) => [t.lessonId, t.backfilled])).toEqual([
      ["U01.L01", false],
      ["U01.L02", false],
      ["U01.L03", false],
    ]);
  });

  test("a take Oak adds to a song that exists never takes a cell from a take it already has", async () => {
    const h = await server();
    await start(h);
    // The learner's recorded takes: U01.L03 (the verse) and U01.L06 (the drums of chorus2).
    expect((await take(h, "U01.L03")).status).toBe(200);
    const l6 = (await take(h, "U01.L06")).body.takes.find((t) => t.lessonId === "U01.L06");
    // Made later and never recorded: U01.L02 (the stop, shared with no take) and U01.L04 (chorus1 and chorus2).
    await makeSketch(h, "U01.L02");
    complete(h, "U01.L02");
    await makeSketch(h, "U01.L04");
    complete(h, "U01.L04");
    startupTasks(h.server.deps);
    const s = await song(h);
    // L02 keeps the place its Make dates it to; L04 goes before L06, so L06 still owns the drums of chorus2 and L04
    // only takes chorus1, where Oak was playing.
    expect(s.takes.map((t) => [t.lessonId, t.backfilled])).toEqual([
      ["U01.L03", false],
      ["U01.L04", true],
      ["U01.L06", false],
      ["U01.L02", true],
    ]);
    expect(s.takes.find((t) => t.lessonId === "U01.L06")).toEqual(l6 as UnitSongDetail["takes"][number]);
    expect(s.takes.find((t) => t.lessonId === "U01.L04")?.cells).toEqual(declared("U01.L04"));
  });

  test("a backfilled take plays at the tempo its code sets", async () => {
    const h = await server();
    // The sketch says 100 BPM; its code's setcpm says 96 (a comment's does not count).
    await makeSketch(h, "U01.L02", '// setcpm(120/4)\nsetcpm(96/4)\nkick: s("bd*4")');
    complete(h, "U01.L02");
    await makeSketch(h, "U01.L01", 'kick: s("bd*4")');
    complete(h, "U01.L01");
    startupTasks(h.server.deps);
    const s = await song(h);
    expect(s.takes.map((t) => [t.lessonId, t.bpm])).toEqual([
      ["U01.L02", 96],
      ["U01.L01", 100],
    ]);
  });

  test("songs.start runs the unit's backfill and keeps the learner's style choice", async () => {
    const h = await server();
    await makeSketch(h, "U01.L01");
    complete(h, "U01.L01");
    const r = await start(h, "flavour.jazz-soul");
    expect(r.body).toMatchObject({ flavour: "flavour.jazz-soul", backfilled: true, styleSeen: true });
    expect(r.body.takes.map((t) => t.lessonId)).toEqual(["U01.L01"]);
  });
});

describe("releases (spec §5.4)", () => {
  async function songWithTakes(h: Harness) {
    await start(h, "flavour.funk");
    for (const l of ["U01.L01", "U01.L02"]) {
      expect((await take(h, l)).status).toBe(200);
      complete(h, l);
    }
  }

  test("release is refused before releaseAfter, then writes the snapshot with Oak's code", async () => {
    const h = await server();
    await songWithTakes(h);
    const early = await h.json("POST", "/api/songs/U01/release", { title: "First groove" });
    expect(early.status).toBe(409);
    expect((await song(h)).releasable).toBe(false);
    passCheckpoint(h, U01.releaseAfter);
    expect((await song(h)).releasable).toBe(true);
    const r = await h.json<{ albumTrackId: string; albumVersion: number; releaseId: number }>(
      "POST",
      "/api/songs/U01/release",
      { title: "First groove" },
    );
    expect(r.status).toBe(200);
    expect(r.body.albumVersion).toBe(1);
    const s = await song(h);
    expect(s).toMatchObject({ status: "released", title: "First groove", changedSinceRelease: false });
    expect(s.releases).toEqual([
      {
        id: r.body.releaseId,
        albumTrackId: r.body.albumTrackId,
        albumVersion: 1,
        flavour: "flavour.funk",
        title: "First groove",
        createdAt: expect.any(String),
      },
    ]);
    const snap = await h.json<UnitSongSnapshot>("GET", `/api/songs/U01/releases/${r.body.releaseId}`);
    expect(snap.status).toBe(200);
    expect(snap.body).toMatchObject({
      unitId: "U01",
      albumTrackId: r.body.albumTrackId,
      albumVersion: 1,
      songId: "usong.U01",
      songVersion: U01.version,
      flavour: "flavour.funk",
      title: "First groove",
      bpm: 104,
      oakCode: U01.code["flavour.funk"],
      reviewBeforeRun: false,
    });
    expect(snap.body.def.sections).toEqual(U01.sections);
    expect(snap.body.def.parts).toEqual(U01.parts);
    expect(snap.body.takes.map((t) => [t.lessonId, t.cells, t.code])).toEqual(
      s.takes.map((t) => [t.lessonId, t.cells, t.code]),
    );
    // The album row: a track with no capstone, its unit, a version pointing at the newest take and the snapshot.
    const db = h.server.deps.db;
    const track = db.query("SELECT * FROM album_tracks WHERE id = ?").get(r.body.albumTrackId) as Record<
      string,
      unknown
    >;
    expect(track).toMatchObject({
      capstone_id: null,
      unit_id: "U01",
      title: "First groove",
      flavour: "flavour.funk",
    });
    const version = db
      .query("SELECT * FROM album_track_versions WHERE track_id = ? AND version = 1")
      .get(r.body.albumTrackId) as Record<string, unknown>;
    const newest = s.takes.at(-1);
    expect(version).toMatchObject({
      sketch_id: newest?.sketchId,
      sketch_version: newest?.sketchVersion,
      song_release_id: r.body.releaseId,
    });
    // A retried release with nothing changed adds no album version.
    const again = await h.json<{ albumTrackId: string; albumVersion: number }>(
      "POST",
      "/api/songs/U01/release",
      {
        title: "First groove",
      },
    );
    expect(again.body).toMatchObject({ albumTrackId: r.body.albumTrackId, albumVersion: 1 });
    expect((await song(h)).releases.length).toBe(1);
  });

  test("a stale release cannot overwrite a more recent title, even when the music still matches", async () => {
    const h = await server();
    await songWithTakes(h);
    passCheckpoint(h, U01.releaseAfter);
    const post = (title: string) =>
      h.json<{ releaseId: number }>("POST", "/api/songs/U01/release", { title });
    const first = await post("Original");
    expect(first.status).toBe(200);
    expect((await h.json("POST", "/api/songs/U01/title", { title: "New live title" })).status).toBe(200);
    const stale = await post("Old tab");
    expect(stale.body.releaseId).toBe(first.body.releaseId);
    const current = await song(h);
    expect(current.title).toBe("New live title");
    expect(current.releases.map((r) => r.title)).toEqual(["Original"]);
  });

  test("a take after release leaves the snapshot and marks the song changed", async () => {
    const h = await server();
    await songWithTakes(h);
    passCheckpoint(h, U01.releaseAfter);
    const r = await h.json<{ albumTrackId: string; releaseId: number }>("POST", "/api/songs/U01/release", {
      title: "First groove",
    });
    const path = `/api/songs/U01/releases/${r.body.releaseId}`;
    const before = (await h.json<UnitSongSnapshot>("GET", path)).body;
    // The learner replays U01.L01 after the release.
    expect((await take(h, "U01.L01", { bpm: 92 })).status).toBe(200);
    const s = await song(h);
    expect(s).toMatchObject({ status: "released", changedSinceRelease: true, takesCount: 3 });
    expect((await h.json<UnitSongSnapshot>("GET", path)).body).toEqual(before);
    // "Release again" adds an album version with a new snapshot.
    const again = await h.json<{ albumTrackId: string; albumVersion: number; releaseId: number }>(
      "POST",
      "/api/songs/U01/release",
      { title: "First groove" },
    );
    expect(again.body).toMatchObject({ albumTrackId: r.body.albumTrackId, albumVersion: 2 });
    expect(again.body.releaseId).not.toBe(r.body.releaseId);
    expect((await song(h)).changedSinceRelease).toBe(false);
    const snap2 = (await h.json<UnitSongSnapshot>("GET", `/api/songs/U01/releases/${again.body.releaseId}`))
      .body;
    expect(snap2.bpm).toBe(92);
    expect(snap2.takes.length).toBe(3);
    expect((await h.json<UnitSongSnapshot>("GET", path)).body).toEqual(before);
  });

  test("a take refined to another tempo or labels is a change since the release", async () => {
    const h = await server();
    await start(h, "flavour.funk");
    const sk = await makeSketch(h, "U01.L01");
    const body = {
      lessonId: "U01.L01",
      ...sk,
      cells: declared("U01.L01"),
      labels: { kick: "kick" },
      bpm: 100,
    };
    expect((await h.json("POST", "/api/songs/U01/takes", body)).status).toBe(200);
    complete(h, "U01.L01");
    passCheckpoint(h, U01.releaseAfter);
    const first = await h.json<{ releaseId: number }>("POST", "/api/songs/U01/release", { title: "First" });
    expect((await song(h)).changedSinceRelease).toBe(false);
    // The same saved version, now at 120 BPM: the cells are the same, the music is not.
    const faster = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", { ...body, bpm: 120 });
    expect(faster.body.changedSinceRelease).toBe(true);
    const second = await h.json<{ releaseId: number }>("POST", "/api/songs/U01/release", { title: "First" });
    expect(second.body.releaseId).not.toBe(first.body.releaseId);
    expect((await song(h)).changedSinceRelease).toBe(false);
    // A label mapped to another part changes what plays where.
    const relabelled = await h.json<UnitSongDetail>("POST", "/api/songs/U01/takes", {
      ...body,
      bpm: 120,
      labels: { kick: "snare" },
    });
    expect(relabelled.body.changedSinceRelease).toBe(true);
  });

  test("a release credits an earlier tutor-assisted part until its last cell is replaced", async () => {
    const h = await server();
    await start(h);
    const lessonId = "U01.L01";
    const assisted = await makeSketch(h, lessonId, undefined, true);
    const recorded = await h.json("POST", "/api/songs/U01/takes", {
      lessonId,
      ...assisted,
      cells: declared(lessonId),
      labels: {},
      bpm: 104,
    });
    expect(recorded.status).toBe(200);
    expect((await take(h, "U01.L02")).status).toBe(200);
    passCheckpoint(h, U01.releaseAfter);
    const release = async () => {
      const { body } = await h.json<{ albumTrackId: string }>("POST", "/api/songs/U01/release", {
        title: "Mixed takes",
      });
      const track = await h.json<{ versions: { tutorAssisted: boolean }[] }>(
        "GET",
        `/api/album/tracks/${body.albumTrackId}`,
      );
      return track.body.versions.map((v) => v.tutorAssisted);
    };
    expect(await release()).toEqual([true]);
    expect((await take(h, lessonId)).status).toBe(200);
    expect(await release()).toEqual([true, false]);
  });

  test("release again names the album track as the newest release", async () => {
    const h = await server();
    await songWithTakes(h);
    passCheckpoint(h, U01.releaseAfter);
    const r = await h.json<{ albumTrackId: string }>("POST", "/api/songs/U01/release", { title: "First" });
    await h.json("POST", "/api/songs/U01/flavour", { flavour: "flavour.indie" });
    expect((await take(h, "U01.L01", { bpm: 92 })).status).toBe(200);
    const again = await h.json<{ albumTrackId: string; albumVersion: number }>(
      "POST",
      "/api/songs/U01/release",
      {
        title: "Second",
      },
    );
    expect(again.body).toMatchObject({ albumTrackId: r.body.albumTrackId, albumVersion: 2 });
    const track = h.server.deps.db
      .query("SELECT title, flavour FROM album_tracks WHERE id = ?")
      .get(r.body.albumTrackId) as Record<string, unknown>;
    expect(track).toEqual({ title: "Second", flavour: "flavour.indie" });
    const source = await h.json<{ fileName: string }>(
      "GET",
      `/api/album/tracks/${r.body.albumTrackId}/versions/2/source`,
    );
    expect(source.body.fileName).toContain("second");
    const first = await h.json<{ title: string; fileName: string }>(
      "GET",
      `/api/album/tracks/${r.body.albumTrackId}/versions/1/source`,
    );
    expect(first.body.title).toBe("First");
    expect(first.body.fileName).toEndWith("-first-v1");
  });

  test("album.source of a released song names the frozen release it plays", async () => {
    const h = await server();
    await songWithTakes(h);
    passCheckpoint(h, U01.releaseAfter);
    const r = await h.json<{ albumTrackId: string; releaseId: number }>("POST", "/api/songs/U01/release", {
      title: "First",
    });
    expect((await take(h, "U01.L03")).status).toBe(200);
    const again = await h.json<{ releaseId: number }>("POST", "/api/songs/U01/release", { title: "First" });
    const v1 = await h.json<{ songRelease?: unknown }>(
      "GET",
      `/api/album/tracks/${r.body.albumTrackId}/versions/1/source`,
    );
    expect(v1.status).toBe(200);
    expect(v1.body.songRelease).toEqual({ unitId: "U01", releaseId: r.body.releaseId });
    const v2 = await h.json<{ songRelease?: unknown }>(
      "GET",
      `/api/album/tracks/${r.body.albumTrackId}/versions/2/source`,
    );
    expect(v2.body.songRelease).toEqual({ unitId: "U01", releaseId: again.body.releaseId });
  });

  test("album.source of a released song survives the deletion of its newest take's sketch", async () => {
    const h = await server();
    await songWithTakes(h);
    passCheckpoint(h, U01.releaseAfter);
    const r = await h.json<{ albumTrackId: string; releaseId: number }>("POST", "/api/songs/U01/release", {
      title: "First",
    });
    const newest = (await song(h)).takes.at(-1);
    if (newest === undefined) throw new Error("no take");
    expect(
      (await h.destructive("DELETE", `/api/sketches/${newest.sketchId}`, "sketch.delete", newest.sketchId))
        .status,
    ).toBe(200);
    const src = await h.json<{ code: string; songRelease?: unknown }>(
      "GET",
      `/api/album/tracks/${r.body.albumTrackId}/versions/1/source`,
    );
    expect(src.status).toBe(200);
    expect(src.body.songRelease).toEqual({ unitId: "U01", releaseId: r.body.releaseId });
    expect(src.body.code).toBe(newest.code);
  });

  test("a song whose album track was deleted is a change since the release and can be released again", async () => {
    const h = await server();
    await songWithTakes(h);
    passCheckpoint(h, U01.releaseAfter);
    const r = await h.json<{ albumTrackId: string }>("POST", "/api/songs/U01/release", { title: "First" });
    expect((await song(h)).changedSinceRelease).toBe(false);
    expect(
      (
        await h.destructive(
          "DELETE",
          `/api/album/tracks/${r.body.albumTrackId}`,
          "track.delete",
          r.body.albumTrackId,
        )
      ).status,
    ).toBe(200);
    const s = await song(h);
    expect(s).toMatchObject({ status: "released", changedSinceRelease: true, releasable: true });
    expect(s.releases.map((x) => x.albumTrackId)).toEqual([null]);
    const again = await h.json<{ albumTrackId: string }>("POST", "/api/songs/U01/release", {
      title: "First",
    });
    expect(again.status).toBe(200);
    expect(again.body.albumTrackId).not.toBe(r.body.albumTrackId);
    expect((await song(h)).changedSinceRelease).toBe(false);
  });

  test("a release made from takes flagged for review is frozen flagged; album.source hands out none of their code", async () => {
    const h = await server();
    await start(h);
    // A take whose code fails the strict lint, then flagged as a backup import flags it (contracts §11.3).
    const bad = 'setcpm(100/4)\nkick: s("bd").x(fetch("http://e.x"))';
    expect((await take(h, "U01.L01")).status).toBe(200);
    complete(h, "U01.L01");
    const t = (await song(h)).takes[0];
    if (t === undefined) throw new Error("no take");
    const db = h.server.deps.repos.db;
    db.run("UPDATE sketch_versions SET code = ? WHERE sketch_id = ?", [bad, t.sketchId]);
    markForReview(db);
    expect((await song(h)).takes.map((x) => x.reviewBeforeRun)).toEqual([true]);
    passCheckpoint(h, U01.releaseAfter);
    const r = await h.json<{ albumTrackId: string; releaseId: number }>("POST", "/api/songs/U01/release", {
      title: "From backup",
    });
    expect(r.status).toBe(200);
    const snap = await h.json<UnitSongSnapshot>("GET", `/api/songs/U01/releases/${r.body.releaseId}`);
    expect(snap.body.reviewBeforeRun).toBe(true);
    const src = await h.json<{ code: string; songRelease?: unknown }>(
      "GET",
      `/api/album/tracks/${r.body.albumTrackId}/versions/1/source`,
    );
    expect(src.status).toBe(200);
    expect(src.body.songRelease).toEqual({ unitId: "U01", releaseId: r.body.releaseId });
    expect(src.body.code).toBe("");
  });

  test("setFlavour keeps takes and never touches a release snapshot", async () => {
    const h = await server();
    await songWithTakes(h);
    passCheckpoint(h, U01.releaseAfter);
    const r = await h.json<{ releaseId: number }>("POST", "/api/songs/U01/release", {
      title: "First groove",
    });
    const path = `/api/songs/U01/releases/${r.body.releaseId}`;
    const before = (await h.json<UnitSongSnapshot>("GET", path)).body;
    const takes = (await song(h)).takes;
    const changed = await h.json<UnitSongDetail>("POST", "/api/songs/U01/flavour", {
      flavour: "flavour.indie",
    });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({
      flavour: "flavour.indie",
      changedSinceRelease: true,
      styleSeen: true,
    });
    expect(changed.body.takes).toEqual(takes);
    const after = (await h.json<UnitSongSnapshot>("GET", path)).body;
    expect(after).toEqual(before);
    expect(after.flavour).toBe("flavour.funk");
    expect(after.oakCode).toBe(U01.code["flavour.funk"]);
    expect(changed.body.releases[0]?.flavour).toBe("flavour.funk");
  });
});

describe("SessionPlan.song", () => {
  test("SessionPlan.song names today's line for a planned take lesson", async () => {
    const h = await server();
    for (const l of ["U00.L01", "U00.L02"]) complete(h, l);
    const plan = (await h.json<SessionPlan>("GET", "/api/session/today")).body;
    expect(plan.mapItemId).toBe("U01.L01");
    expect(plan.song).toEqual({
      unitId: "U01",
      songId: "usong.U01",
      title: U01.title,
      flavour: "flavour.pop",
      status: "new",
      takesCount: 0,
      lessonIndex: 1,
      lessonsInSong: U01.plan.length,
      today: takeStep("U01.L01").today,
      side: false,
    });
    // With the song started and two takes in it, Today plans U01.L03 inside it.
    await start(h, "flavour.indie");
    for (const l of ["U01.L01", "U01.L02"]) {
      await take(h, l);
      complete(h, l);
    }
    const next = (await h.json<SessionPlan>("GET", "/api/session/today")).body;
    expect(next.mapItemId).toBe("U01.L03");
    expect(next.song).toMatchObject({
      flavour: "flavour.indie",
      status: "open",
      takesCount: 2,
      lessonIndex: 3,
      today: takeStep("U01.L03").today,
    });
  });
});

describe("backups (spec §5.4, §5.6a)", () => {
  /** The archive with its manifest rewritten by `edit`. */
  function rewrite(archive: Uint8Array, edit: (m: Record<string, unknown>) => void): Uint8Array {
    const files = readZip(archive);
    const manifest = JSON.parse(new TextDecoder().decode(files.get("backup.json"))) as Record<
      string,
      unknown
    >;
    edit(manifest);
    return writeZip([
      { name: "backup.json", data: new TextEncoder().encode(JSON.stringify(manifest)) },
      ...[...files].filter(([n]) => n !== "backup.json").map(([name, data]) => ({ name, data })),
    ]);
  }

  test("imported takes and releases are flagged for review", async () => {
    const h = await server();
    await start(h);
    await take(h, "U01.L01");
    complete(h, "U01.L01");
    passCheckpoint(h, U01.releaseAfter);
    const r = await h.json<{ releaseId: number }>("POST", "/api/songs/U01/release", { title: "Groove" });
    const archive = new Uint8Array(await (await h.req("GET", "/api/backup/export?audio=0")).arrayBuffer());
    const imported = await h.destructive("POST", "/api/backup/import", "backup.import", "*", archive);
    expect(imported.status).toBe(200);
    expect((await song(h)).takes.map((t) => t.reviewBeforeRun)).toEqual([true]);
    const snap = await h.json<UnitSongSnapshot>("GET", `/api/songs/U01/releases/${r.body.releaseId}`);
    expect(snap.body.reviewBeforeRun).toBe(true);
  });

  test("a backup without audio recovers both song mixes in a fresh library after deleting a sketch", async () => {
    const h = await server();
    await start(h);
    passCheckpoint(h, U01.releaseAfter);
    for (const title of ["First", "Second"]) {
      expect((await take(h, "U01.L01")).status).toBe(200);
      expect((await h.json("POST", "/api/songs/U01/release", { title })).status).toBe(200);
    }
    const before = await song(h);
    const first = before.takes[0];
    if (!first) throw new Error("Missing first take");
    const removed = await h.destructive(
      "DELETE",
      `/api/sketches/${first.sketchId}`,
      "sketch.delete",
      first.sketchId,
    );
    expect(removed.status).toBe(200);
    const archive = new Uint8Array(await (await h.req("GET", "/api/backup/export?audio=0")).arrayBuffer());
    const fresh = await server();
    expect(
      (await fresh.destructive("POST", "/api/backup/import", "backup.import", "*", archive)).status,
    ).toBe(200);
    const recovered = await song(fresh);
    expect(recovered.releases).toEqual(before.releases);
    expect(recovered.takes.map((t) => t.id)).toEqual(before.takes.slice(1).map((t) => t.id));
    for (const release of recovered.releases) {
      const { albumTrackId, albumVersion, title, id } = release;
      const source = await fresh.json(
        "GET",
        `/api/album/tracks/${albumTrackId}/versions/${albumVersion}/source`,
      );
      expect(source.body).toMatchObject({ title, songRelease: { unitId: "U01", releaseId: id } });
      const frozen = await fresh.json<UnitSongSnapshot>("GET", `/api/songs/U01/releases/${id}`);
      expect(frozen.body.reviewBeforeRun).toBe(true);
      expect(frozen.body.takes.map((t) => t.takeId)).toEqual(
        before.takes.slice(0, albumVersion).map((t) => t.id),
      );
      expect(frozen.body.takes[0]?.code).toBe(first.code);
    }
  });

  test("an import of a backup from before songs backfills them; a current one is restored as it was", async () => {
    const h = await server();
    for (const l of ["U01.L01", "U01.L02"]) {
      await makeSketch(h, l);
      complete(h, l);
    }
    const archive = new Uint8Array(await (await h.req("GET", "/api/backup/export?audio=0")).arrayBuffer());
    // Same schema: the learner's songs are exactly the backup's (none here).
    expect((await h.destructive("POST", "/api/backup/import", "backup.import", "*", archive)).status).toBe(
      200,
    );
    expect((await song(h)).status).toBe("new");
    // A backup made before migration 0011: the import migrates it forward and the songs are backfilled.
    const older = rewrite(archive, (m) => {
      m.schemaVersion = 10;
      const tables = m.tables as Record<string, unknown>;
      for (const t of ["unit_songs", "unit_song_takes", "unit_song_releases"]) delete tables[t];
    });
    const res = await h.destructive("POST", "/api/backup/import", "backup.import", "*", older);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { migratedFrom: number | null }).migratedFrom).toBe(10);
    const s = await song(h);
    expect(s).toMatchObject({ status: "open", backfilled: true, styleSeen: false });
    expect(s.takes.map((t) => t.lessonId)).toEqual(["U01.L01", "U01.L02"]);
  });
});

describe("codeBpm", () => {
  test("delegates to tempoOfCode with the song's meter for fractional and bare setcpm", () => {
    expect(codeBpm("setcpm(96/4)\ns('bd')", "4/4")).toBe(96);
    expect(codeBpm("setcpm(120/2)\ns('bd')", "4/4")).toBe(240);
    expect(codeBpm("setcpm(120/2)\ns('bd')", "6/8")).toBe(120);
    expect(codeBpm("setcpm(24)\ns('bd')", "4/4")).toBe(96);
    expect(codeBpm("setcpm(24)\ns('bd')", "3/4")).toBe(72);
    expect(codeBpm("// setcpm(140/4)\nsetcpm(25)\ns('bd')", "4/4")).toBe(100);
    expect(codeBpm("s('bd')", "4/4")).toBeNull();
  });
});
