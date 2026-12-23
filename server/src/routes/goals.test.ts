import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { BackupManifest, Goal, GoalCreate, GoalUpdate, SketchSaved } from "@oak/api";
import { createServer } from "../app.ts";
import { testConfig } from "../config.ts";
import { fixtureContent } from "../content/fixture.ts";
import { openDb, schemaVersion, tableNames } from "../db/index.ts";
import { loadMigrations, migrate } from "../db/migrate.ts";
import { readZip, writeZip } from "../lib/zip.ts";
import { makeWav } from "../services/dev-seed.ts";
import { type Harness, harness } from "../testing/harness.ts";

let h: Harness;
beforeEach(async () => {
  h = await harness();
});
afterEach(() => h.close());

const project: GoalCreate = {
  title: "Finish the chorus",
  note: "Keep it singable.",
  targetDate: "2026-12-01",
  kind: "project",
  target: null,
  steps: [
    { text: "Write a bass part", destination: "studio", done: true },
    { text: "Listen back", destination: "album", done: false },
  ],
  pinned: true,
  source: "canopy",
};

async function create(body: GoalCreate) {
  const r = await h.json<Goal>("POST", "/api/goals", body);
  expect(r.status).toBe(200);
  return r.body;
}
async function automatic(kind: "days" | "sessions" | "lessons", target = 2) {
  return create({ title: kind, kind, note: "", targetDate: null, target, steps: [], pinned: false });
}
async function list() {
  const r = await h.json<{ items: Goal[] }>("GET", "/api/goals");
  expect(r.status).toBe(200);
  return r.body.items;
}
async function update(g: Goal, changes: Omit<GoalUpdate, "revision">) {
  const r = await h.json<Goal>("PUT", `/api/goals/${g.id}`, { revision: g.revision, ...changes });
  expect(r.status).toBe(200);
  return r.body;
}
async function sketch() {
  const r = await h.json<SketchSaved>("POST", "/api/sketches", {
    title: "Chorus",
    originKind: "lesson-make",
    originId: "U01.L01",
    sessionId: null,
    code: 'drums: s("bd ~ sd hh")',
    bpm: 96,
    meter: "4/4",
    key: null,
    analysis: null,
    note: null,
    tutorAssisted: false,
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: true,
  });
  expect(r.status).toBe(200);
  return r.body.sketch.id;
}

describe("personal goals", () => {
  const newSketch = { title: "Canal turn", meter: "6/8", bpm: 72 } as const;
  const custom = { ...project, source: null, newSketch };

  test("replaying a goal creation keeps one sketch and leaves a later pin alone", async () => {
    const request = { ...custom, idempotencyKey: "canal_turn_1" };
    const [first, replay] = await Promise.all([create(request), create(request)]);
    expect(replay).toEqual(first);
    expect(first).not.toHaveProperty("idempotencyKey");
    expect(await list()).toEqual([first]);
    expect(h.server.deps.repos.sketches.list()).toHaveLength(1);
    const edited = { ...request, newSketch: { ...newSketch, bpm: 88 } };
    expect((await h.req("POST", "/api/goals", edited)).status).toBe(409);

    const anotherRequest = { ...request, idempotencyKey: "canal_turn_2" };
    const second = await create(anotherRequest);
    expect(second.id).not.toBe(first.id);
    expect(second.sketchId).not.toBe(first.sketchId);
    expect(await create(request)).toEqual(first);
    expect(await list()).toEqual([second, { ...first, pinned: false, revision: 2 }]);
    expect(h.server.deps.repos.sketches.list()).toHaveLength(2);
  });

  test("recording links survive backup and removal never drops a composition or ticks a step", async () => {
    const up = await h.json<{ id: string }>("POST", "/api/audio?name=opening.wav", makeWav(8000, 0.1, 220), {
      "content-type": "audio/wav",
    });
    const t = await h.json<{ id: string }>("POST", "/api/transcriptions", {
      sourceKind: "own-audio",
      audioId: up.body.id,
      songId: null,
      title: "Opening",
      artist: null,
      ladderLevel: null,
      templateId: null,
    });
    expect(t.status).toBe(200);
    const id = t.body.id;
    const code = 'mel: note("a3 d4")';
    await h.json("POST", `/api/transcriptions/${id}/versions`, {
      sessionId: null,
      code,
      result: null,
      ranOk: false,
    });
    const listen = {
      text: "Hear the opening",
      destination: "transcribe" as const,
      done: true,
      transcriptionId: id,
    };
    const again = { ...listen, text: "Sing before pressing play", done: false };
    const write = { text: "Answer in Studio", destination: "studio" as const, done: false };
    const steps = [listen, again, write];
    for (const invalid of [
      [{ ...write, transcriptionId: id }],
      [listen, { ...again, transcriptionId: "another" }],
    ])
      expect((await h.req("POST", "/api/goals", { ...custom, steps: invalid })).status).toBe(400);
    expect(
      (await h.req("POST", "/api/goals", { ...custom, steps: [{ ...again, transcriptionId: "gone" }] }))
        .status,
    ).toBe(404);
    expect(h.server.deps.repos.sketches.list()).toHaveLength(0);
    const untouched = await automatic("days");
    const goal = await create({ ...custom, steps });
    const second = await create({ ...project, source: null, pinned: false, steps: [again] });
    const before = [goal, second, untouched];
    expect(await list()).toEqual(before);
    const { backup } = h.server.deps.services;
    for (const withAudio of [true, false]) {
      const { bytes } = backup.export(withAudio);
      backup.reset();
      backup.import(bytes);
      expect(await list()).toEqual(before);
      const restored = await h.json("GET", `/api/transcriptions/${id}`);
      expect(restored.body).toMatchObject({ versions: [{ code, reviewBeforeRun: true }] });
    }
    const manifest = JSON.parse(
      new TextDecoder().decode(readZip(backup.export(false).bytes).get("backup.json")),
    ) as BackupManifest;
    const row = manifest.tables.goals?.find((r) => r.id === goal.id);
    if (!row) throw new Error("Goal missing in export");
    row.steps_json = JSON.stringify([{ ...again, transcriptionId: "missing" }]);
    const damaged = writeZip([
      { name: "backup.json", data: new TextEncoder().encode(JSON.stringify(manifest)) },
    ]);
    expect(() => backup.import(damaged)).toThrow(/invalid goal/);
    expect(await list()).toEqual(before);
    expect(
      (await h.destructive("DELETE", `/api/transcriptions/${id}`, "transcription.delete", id)).status,
    ).toBe(200);
    const after = await list();
    expect(after[0]).toMatchObject({ id: goal.id, revision: 2, progress: 1, sketchId: goal.sketchId });
    expect(after[1]).toMatchObject({ id: second.id, revision: 2, progress: 0 });
    expect(after[2]).toEqual(untouched);
    expect(after.flatMap((g) => g.steps).every((s) => !s.transcriptionId)).toBe(true);
    expect((await h.req("PUT", `/api/goals/${goal.id}`, { revision: 1, steps })).status).toBe(409);
    expect((await h.req("PUT", `/api/goals/${goal.id}`, { revision: 2, steps })).status).toBe(404);
    expect(await list()).toEqual(after);
  });

  test("a custom project and its own blank save together, with no automatic practice credit", async () => {
    const days = await automatic("days");
    const goal = await create(custom);
    expect(goal.source).toBeNull();
    expect(goal.sketchId).toBeTruthy();
    expect(goal).not.toHaveProperty("newSketch");
    const { sketches } = h.server.deps.repos;
    expect(sketches.list()).toMatchObject([
      { id: goal.sketchId, title: newSketch.title, originKind: "free", currentVersion: 1 },
    ]);
    const first = sketches.versions(goal.sketchId ?? "");
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ bpm: 72, meter: "6/8", band: null, analysis: null });
    expect(first[0]?.code).toStartWith("setcpm(72/2)\n");
    expect(await list()).toEqual([goal, days]);
    const edit = await update(goal, { note: "Listen through the turnaround." });
    expect(edit.sketchId).toBe(goal.sketchId);
    expect(sketches.list()).toHaveLength(1);
  });

  test("editing a custom project can attach a fresh sketch, and stale or invalid requests leave no extras", async () => {
    const { sketches } = h.server.deps.repos;
    const goal = await create({ ...project, source: null });
    const updated = await update(goal, { newSketch });
    expect(updated.sketchId).toBeTruthy();
    expect(updated.revision).toBe(2);
    const path = `/api/goals/${goal.id}`;
    expect((await h.req("PUT", path, { revision: 1, newSketch })).status).toBe(409);
    expect((await h.req("PUT", path, { revision: 2, newSketch })).status).toBe(400);
    const next = await update(updated, { sketchId: null, newSketch: { ...newSketch, title: "Bridge" } });
    expect(next.sketchId).not.toEqual(updated.sketchId);
    expect(sketches.get(updated.sketchId ?? "")?.title).toBe(newSketch.title);
    const automaticGoal = await automatic("lessons");
    expect((await h.req("PUT", `/api/goals/${automaticGoal.id}`, { revision: 1, newSketch })).status).toBe(
      400,
    );
    for (const invalid of [
      { ...project, newSketch },
      { ...custom, sketchId: updated.sketchId },
      { ...custom, kind: "lessons", steps: [], target: 3 },
      { ...custom, newSketch: { ...newSketch, bpm: 0 } },
      { ...custom, newSketch: { ...newSketch, meter: "4/5" } },
      { ...custom, newSketch: { ...newSketch, title: " " } },
      { ...custom, newSketch: { ...newSketch, code: 's("bd")', ranOk: true } },
    ])
      expect((await h.req("POST", "/api/goals", invalid)).status).toBe(400);
    expect(sketches.list()).toHaveLength(2);
    expect(await list()).toEqual([next, automaticGoal]);
  });

  test("a failure after inserting the sketch rolls back both rows and restores the previous pin", async () => {
    const old = await create(project);
    const { db, sketches } = h.server.deps.repos;
    db.exec(`CREATE TEMP TRIGGER fail_after_sketch BEFORE INSERT ON goals
      WHEN EXISTS (SELECT 1 FROM sketch_versions WHERE sketch_id = NEW.sketch_id)
      BEGIN SELECT RAISE(ABORT, 'goal insert failed'); END;`);
    await expect(h.server.deps.services.goals.create(custom)).rejects.toThrow("goal insert failed");
    expect(sketches.list()).toEqual([]);
    expect(db.query("SELECT COUNT(*) AS n FROM sketch_versions").get()).toEqual({ n: 0 });
    expect(await list()).toEqual([old]);
  });

  test("a project can be completed, renamed and reopened, with exactly one pin across tabs", async () => {
    expect(await list()).toEqual([]);
    const g = await create(project);
    expect(g).toMatchObject({ ...project, revision: 1, total: 2, progress: 1, sketchId: null });
    h.clock.advance(1000);
    const done = await update(g, { steps: g.steps.map((s) => ({ ...s, done: true })) });
    expect(done).toMatchObject({ progress: 2, revision: 2, createdAt: g.createdAt });
    expect(done.updatedAt).not.toBe(g.updatedAt);
    const open = await update(done, { title: "  Sing it  ", steps: project.steps, targetDate: null });
    expect(open).toMatchObject({ title: "Sing it", targetDate: null, progress: 1, revision: 3 });
    const another = await automatic("days");
    expect(await list()).toEqual([open, another]);
    const pinned = await update(another, { pinned: true });
    expect(await list()).toEqual([pinned, { ...open, pinned: false, revision: 4 }]);
    // The test clock did not tick. A stale copy must still fail, including a stale pin.
    expect((await h.req("PUT", `/api/goals/${g.id}`, { revision: 3, pinned: true })).status).toBe(409);
    expect((await list())[0]).toEqual(pinned);
    const third = await create({ ...project, title: "Coda" });
    expect((await list()).filter((item) => item.pinned)).toEqual([third]);
  });

  test("only a matching nonce and the latest revision delete a goal, leaving its sketch intact", async () => {
    const id = await sketch();
    const g = await create({ ...project, sketchId: id });
    const next = await update(g, { note: "Changed in another tab." });
    const path = `/api/goals/${g.id}?revision=`;
    expect((await h.req("DELETE", path + next.revision)).status).toBe(428);
    expect((await h.destructive("DELETE", path + g.revision, "goal.delete", g.id)).status).toBe(409);
    expect(await list()).toEqual([next]);
    expect((await h.destructive("DELETE", path + next.revision, "goal.delete", g.id)).status).toBe(200);
    expect(await list()).toEqual([]);
    expect(h.server.deps.repos.sketches.get(id)).not.toBeNull();
    expect((await h.req("PUT", `/api/goals/${g.id}`, { revision: next.revision, note: "Lost" })).status).toBe(
      404,
    );
  });

  test("a sketch can be linked and deleted without losing the goal or awarding steps", async () => {
    const g = await create(project);
    const sketchId = await sketch();
    const linked = await update(g, { sketchId });
    expect(linked).toMatchObject({ sketchId, progress: g.progress });
    const other = await create({ ...project, pinned: false, sketchId });
    const unlinked = await update(other, { sketchId: null });
    expect(h.server.deps.repos.sketches.get(sketchId)).not.toBeNull();
    const shared = await create({ ...project, pinned: false, sketchId });
    h.clock.advance(500);
    expect(
      (await h.destructive("DELETE", `/api/sketches/${sketchId}`, "sketch.delete", sketchId)).status,
    ).toBe(200);
    const [remaining, second, third] = await list();
    expect(remaining).toMatchObject({
      id: g.id,
      revision: linked.revision + 1,
      sketchId: null,
      progress: g.progress,
    });
    expect(remaining?.updatedAt).not.toBe(linked.updatedAt);
    expect(second).toMatchObject({ id: shared.id, sketchId: null, revision: shared.revision + 1 });
    expect(third).toEqual(unlinked);
    expect((await h.req("PUT", `/api/goals/${g.id}`, { revision: linked.revision, sketchId })).status).toBe(
      409,
    );
    expect((await h.req("POST", "/api/goals", { ...project, sketchId })).status).toBe(404);
  });

  test("a late session counts once across the learner's Monday rollover, and a repaired day is one day", async () => {
    h.server.deps.repos.profile.patch({ timezone: "Europe/Dublin" });
    h.clock.set("2026-11-16T03:59:59.000Z");
    const { streak, sessions } = h.server.deps.services;
    const days = await automatic("days", 5);
    const finished = await automatic("sessions");
    const late = sessions.start({ kind: "keepalive", mapItemId: null, targetMinutes: 15 });
    expect(late.day).toBe("2026-11-15");
    h.clock.advance(1000);
    const monday = streak.qualify("review");
    expect(monday.thisWeek.weekStart).toBe("2026-11-16");
    const finish = () =>
      sessions.end(late.id, {
        wrappedEarly: false,
        phaseMs: { warmup: 120_000, main: 0, make: 0, coda: 0 },
      });
    finish();
    finish();
    const counts = async () => {
      const goals = await list();
      return [days, finished].map(({ id }) => goals.find((g) => g.id === id)?.progress);
    };
    expect(await counts()).toEqual([2, 1]);
    h.clock.advance(-2000); // A small backward clock step must not create another day.
    streak.qualify("sketch");
    expect(await counts()).toEqual([2, 1]);
    h.clock.advanceDays(7);
    streak.qualify("review");
    expect(await counts()).toEqual([3, 1]);
    expect(await update(days, { targetDate: "2028-02-29" })).toMatchObject({
      targetDate: "2028-02-29",
      progress: 3,
    });
  });

  test("new lessons, qualifying days and finished sessions count independently, including target edits", async () => {
    const { streak, sessions } = h.server.deps.services;
    const start = () => sessions.start({ kind: "lesson", mapItemId: "U01.L01", targetMinutes: 20 });
    const finish = (id: string) =>
      sessions.end(id, {
        wrappedEarly: false,
        phaseMs: { warmup: 60_000, main: 600_000, make: 240_000, coda: 30_000 },
      });
    finish(start().id);
    streak.qualify("review");
    const lesson = await automatic("lessons");
    const day = await automatic("days");
    const session = await automatic("sessions", 1);
    const pending = start();
    const sketchId = await sketch(); // another qualifying action on the same day
    expect((await list()).map((g) => g.progress)).toEqual([0, 0, 0]);
    const complete = () =>
      h.req("POST", "/api/lessons/U01.L01/complete", {
        sessionId: pending.id,
        sketchId,
        lessonVersion: 1,
        contentHash: "h1",
        splitPart: null,
      });
    expect((await complete()).status).toBe(200);
    expect((await complete()).status).toBe(200);
    finish(pending.id);
    finish(pending.id);
    expect((await list()).find((g) => g.id === lesson.id)?.progress).toBe(1);
    expect((await list()).find((g) => g.id === day.id)?.progress).toBe(0);
    expect((await list()).find((g) => g.id === session.id)?.progress).toBe(1);
    h.clock.advanceDays(1);
    streak.addMinutes(2);
    expect((await list()).find((g) => g.id === day.id)?.progress).toBe(0);
    streak.qualify("review");
    streak.qualify("review");
    expect((await list()).find((g) => g.id === day.id)?.progress).toBe(1);
    finish(start().id);
    expect((await list()).find((g) => g.id === session.id)?.progress).toBe(1);
    expect(await update(session, { target: 3 })).toMatchObject({ progress: 2, total: 3 });
    expect(await update(lesson, { target: 1 })).toMatchObject({ progress: 1, total: 1 });
  });

  test("invalid projects, impossible dates, fabricated progress and changing the tracking method are refused", async () => {
    for (const changes of [
      { title: "   " },
      { note: "a".repeat(501) },
      { targetDate: "2026-02-29" },
      { targetDate: "0000-01-01" },
      { targetDate: "2026-03-01T00:00:00.000Z" },
      { steps: [] },
      { steps: Array(13).fill(project.steps[0]) },
      { steps: [{ text: " ", done: false, destination: "today" }] },
      { steps: [{ text: "Link", destination: "elsewhere", done: false }] },
      { target: 3 },
      { kind: "lessons", steps: [], target: 0, source: null },
      { kind: "days", steps: [], target: 366, source: null },
      { kind: "sessions", steps: [], target: null, source: null },
      { kind: "days", steps: [], target: 7, source: "canopy" },
      { kind: "sessions", steps: [], target: 3, source: null, sketchId: "sketch" },
      { progress: 2 },
      { source: "unknown" },
    ])
      expect((await h.req("POST", "/api/goals", { ...project, ...changes })).status).toBe(400);
    const g = await create(project);
    for (const changes of [{}, { steps: [] }, { kind: "days" }, { target: 1 }, { progress: 2 }]) {
      expect((await h.req("PUT", `/api/goals/${g.id}`, { revision: 1, ...changes })).status).toBe(400);
    }
    expect(await list()).toEqual([g]);
  });
});

describe("goal storage", () => {
  test("reset clears goals, backup restores links and counts, and malformed restored steps cannot replace them", async () => {
    const id = await sketch();
    const linked = await create({ ...project, sketchId: id });
    await automatic("days");
    h.clock.advanceDays(1);
    h.server.deps.services.streak.qualify("review");
    const before = await list();
    expect(before[1]?.progress).toBe(1);
    const { backup } = h.server.deps.services;
    const { bytes } = backup.export(false);
    backup.reset();
    expect(await list()).toEqual([]);
    backup.import(bytes);
    expect(await list()).toEqual(before);
    const manifest = JSON.parse(
      new TextDecoder().decode(readZip(bytes).get("backup.json")),
    ) as BackupManifest;
    const row = manifest.tables.goals?.find((r) => r.id === linked.id);
    if (!row) throw new Error("Goal missing in export");
    const damaged = () =>
      writeZip([{ name: "backup.json", data: new TextEncoder().encode(JSON.stringify(manifest)) }]);
    const auto = manifest.tables.goals?.find((r) => r.kind === "days");
    if (!auto) throw new Error("Missing practice goal");
    auto.baseline = 99;
    expect(() => backup.import(damaged())).toThrow(/missing progress records/);
    expect(await list()).toEqual(before);
    auto.baseline = 1;
    auto.pinned = 1;
    expect(() => backup.import(damaged())).toThrow(/invalid goal/);
    auto.pinned = 0;
    row.steps_json = JSON.stringify([{ text: "Invalid", done: true, destination: "elsewhere" }]);
    expect(() => backup.import(damaged())).toThrow(/invalid goal/);
    expect(await list()).toEqual(before);
  });

  test("opening an older database keeps the original schema and learner rows in a private safety copy", async () => {
    const config = testConfig(join(h.dir, "previous"));
    const old = openDb(config.dbPath, { migrate: false });
    migrate(old, loadMigrations().slice(0, 13));
    old.run(
      "INSERT INTO sketches (id, title, origin_kind, created_at, updated_at) VALUES ('s', 'Keep me', 'free', 'then', 'then')",
    );
    old.close();
    const upgraded = await createServer({
      config,
      content: fixtureContent(),
      graders: h.server.deps.graders,
      clock: h.clock,
      tutor: false,
      env: {},
    });
    try {
      expect(upgraded.deps.repos.sketches.get("s")?.title).toBe("Keep me");
      expect(upgraded.deps.services.goals.list()).toEqual([]);
      const name = readdirSync(config.backupsDir).find((f) => f.startsWith("pre-migration-v13-"));
      if (!name) throw new Error("Safety copy missing");
      const copy = openDb(join(config.backupsDir, name), { migrate: false });
      expect(schemaVersion(copy)).toBe(13);
      expect(tableNames(copy)).not.toContain("goals");
      expect(copy.query("SELECT title FROM sketches").get()).toEqual({ title: "Keep me" });
      copy.close();
    } finally {
      await upgraded.close();
    }
  });
});
