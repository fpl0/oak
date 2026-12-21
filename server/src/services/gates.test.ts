import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { type CheckpointItemSpec, CheckpointOutcomeSchema } from "@oak/api";
import { fixtureContent, fixtureLesson, GATE_EXERCISE } from "../content/fixture.ts";
import { ContentIndex } from "../content/index.ts";
import { ApiError } from "../errors.ts";
import { LearnerAdapter } from "../srs-wiring.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";
import { canScheduleRepair, checkpointRepairs, practiceTargets } from "./checkpoint-repair.ts";
import { GatesService, interleave, softPassOffered } from "./gates.ts";
import type { Services } from "./index.ts";

let h: Harness;
let s: Services;
beforeEach(async () => {
  h = await harness();
  // A learner whose mic works (onboarding's mic step): without one Quiet mode skips the sing items (§8.5).
  h.server.deps.repos.profile.patch({ timezone: "UTC", inputKind: "builtin" });
  s = h.server.deps.services;
});
afterEach(async () => {
  await h.close();
});

function sketch(): string {
  return s.library.createSketch({
    title: "Make",
    originKind: "lesson-make",
    originId: null,
    sessionId: null,
    code: 's("bd ~ sd hh")',
    bpm: 96,
    meter: "4/4",
    key: null,
    analysis: null,
    note: null,
    tutorAssisted: false,
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: true,
  }).sketch.id;
}
async function complete(...ids: string[]) {
  for (const id of ids)
    await s.course.complete(id, {
      sessionId: null,
      sketchId: sketch(),
      lessonVersion: 1,
      contentHash: "h",
      splitPart: null,
    });
}
async function attempt(
  lessonId: string,
  stepId: string,
  exerciseId: string,
  score: number,
  revealed = false,
) {
  return s.course.attempt(lessonId, stepId, {
    sessionId: null,
    exerciseId,
    exerciseVersion: 1,
    seriesNo: 0,
    params: null,
    response: { code: "x" },
    result: gradeResult({
      exerciseId: `${lessonId}/${exerciseId}`,
      score,
      assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed },
    }),
    extraReplays: 0,
    activeMs: 1000,
    tutorAssisted: false,
  });
}
function passCheckpoint(cpId: string, score = 1, accept = false) {
  const start = s.course.checkpointStart(cpId);
  return s.course.checkpointSubmit(cpId, {
    sessionId: null,
    attemptNo: start.attemptNo,
    items: start.items.map((i) => ({
      idx: i.idx,
      score,
      skipped: false,
      response: { skipped: true },
      result: null,
    })),
    makeSketchId: null,
    acceptSoftPass: accept,
  });
}
const status = (id: string) => s.gates.lessonStatus(id);

describe("first attempts and lesson reviews", () => {
  beforeEach(async () => {
    await complete("U01.L01");
  });

  test.each(["in_progress", "completed"])(
    "checking an earlier step during review keeps the active resume point (%s)",
    async (state) => {
      const lesson = "U01.L02";
      await attempt(lesson, "S2", "rest-on-three", 1);
      if (state === "completed") await complete(lesson);
      s.course.position(lesson, { sessionId: null, stepId: "S3", splitPart: null, wrapped: false });
      const replay = await attempt(lesson, "S2", "rest-on-three", 0);
      expect(replay.attempt.practice).toBe(true);
      expect(replay.evidence).toEqual([]);
      expect(s.course.lessonSteps(lesson).progress).toMatchObject({ status: state, currentStep: "S3" });
    },
  );

  test.each([0, 1])("a test-out only skips the scaffold without help (%i hints)", async (hints) => {
    if (hints) s.course.hint("U01.L02", "S3", { reveal: false });
    const result = await attempt("U01.L02", "S3", "test-out", 1);
    expect(result.testedOut).toEqual(hints ? [] : ["S1"]);
    expect(s.course.stepState("U01.L02", "S1").passed).toBe(!hints);
  });

  const check = async (
    lesson: string,
    opts: { hints?: number; replays?: number; fallback?: boolean; ungraded?: boolean; error?: boolean },
  ) => {
    for (let i = 0; i < (opts.hints ?? 0); i++) s.course.hint(lesson, "S2", { reveal: false });
    return s.course.attempt(lesson, "S2", {
      sessionId: null,
      exerciseId: "rest-on-three",
      exerciseVersion: 1,
      seriesNo: 0,
      params: null,
      response: { code: "draft" },
      result: gradeResult({
        exerciseId: `${lesson}/rest-on-three`,
        status: opts.error ? "error" : opts.ungraded ? "ungraded" : "pass",
        score: opts.error ? 0 : 1,
        modality: opts.fallback ? "fallback" : "normal",
      }),
      extraReplays: opts.replays ?? 0,
      activeMs: 2000,
      tutorAssisted: false,
    });
  };

  test.each([
    [{}, "Good"],
    [{ hints: 2 }, "Hard"],
    [{ replays: 1 }, "Hard"],
    [{ fallback: true }, null],
    [{ ungraded: true }, null],
  ] as const)("a due card uses the lesson grade map for %j", async (opts, expected) => {
    await complete("U01.L02");
    const family = "fam.ear.pulse";
    const ex = s.course.step("U01.L03", "S2").exercise;
    if (!ex) throw Error("missing fixture exercise");
    ex.skills = [{ skill: "E01", w: 1 }];
    ex.srs = [{ family, mode: "review-if-due" }];
    const before = h.server.deps.repos.srs.card(family);
    expect(before?.card.status).toBe("active");
    const { reviews } = await check("U01.L03", opts);
    expect(reviews.map((r) => r.rating)).toEqual(expected ? [expected] : []);
    if (!expected) expect(h.server.deps.repos.srs.card(family)).toEqual(before);
  });

  test.each([
    [{}, 3],
    [{ replays: 1 }, 2],
    [{ hints: 2 }, 2],
  ] as const)("a new concept uses the first judged take, including its help %j", async (opts, rating) => {
    await check("U01.L02", { error: true });
    await check("U01.L02", opts);
    await complete("U01.L02");
    expect(h.server.deps.repos.srs.revlog("fam.rhy.read").map((r) => r.rating)).toEqual([rating]);
  });
});

describe("legal orders (contracts §7.6)", () => {
  test("core lessons are linear across unit boundaries", async () => {
    expect([status("U01.L01"), status("U01.L02")]).toEqual(["available", "locked"]);
    await complete("U01.L01");
    expect([status("U01.L01"), status("U01.L02")]).toEqual(["completed", "available"]);
    await complete("U01.L02", "U01.L03");
    expect(status("U02.L01")).toBe("available");
  });

  test("L01 and L02 need nothing else; L03 needs the most recent checkpoint before the unit", async () => {
    await complete("U01.L01", "U01.L02", "U01.L03");
    await attempt("U02.L01", "S2", "hand-voiced-cadence", 1);
    await complete("U02.L01", "U02.L02");
    expect(status("U02.L03")).toBe("locked");
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("open");
    passCheckpoint("U01.CP");
    expect(status("U02.L03")).toBe("available");
  });

  test("a unit after one without its own checkpoint still needs the last checkpoint (U03 needs U01.CP)", () => {
    expect(h.server.deps.content.checkpointBefore("U03")).toBe("U01.CP");
    expect(h.server.deps.content.checkpointBefore("U02")).toBe("U01.CP");
    expect(h.server.deps.content.checkpointBefore("U01")).toBeNull();
  });

  test("a checkpoint opens when the last lesson it covers is completed", async () => {
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("locked");
    expect(() => s.course.checkpointStart("U01.CP")).toThrow(ApiError);
    await complete("U01.L01", "U01.L02");
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("locked");
    await complete("U01.L03");
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("open");
  });

  test("tracks: a gate plus the previous lesson; an optional lesson can be passed over", async () => {
    expect(status("J1.L01")).toBe("locked");
    await complete("U01.L01", "U01.L02", "U01.L03");
    passCheckpoint("U01.CP");
    expect(status("J1.L01")).toBe("available");
    await complete("J1.L01");
    expect(status("J1.L02")).toBe("locked"); // its own gate: U03.CP
    expect(status("J2.L01")).toBe("available"); // J1.L02 is optional
  });

  test("side lessons A1.L01–A1.L04 open in order after U03.L02 while non-side A1.L05 can pass them over", async () => {
    const base = fixtureContent();
    const a1Lessons = [
      fixtureLesson("A1.L01", "Waves"),
      fixtureLesson("A1.L02", "Filters"),
      fixtureLesson("A1.L03", "Envelopes"),
      fixtureLesson("A1.L04", "Space"),
      fixtureLesson("A1.L05", "Grit"),
    ];
    const sideMeta = (l: (typeof a1Lessons)[number], side: boolean) => ({
      id: l.id,
      title: l.title,
      objective: l.objective,
      introduces: l.introduces,
      practises: l.practises,
      ...(side ? { optional: true, side: true } : {}),
    });
    const content: typeof base = {
      ...base,
      lessons: [...base.lessons, ...a1Lessons],
      syllabus: {
        ...base.syllabus,
        units: [
          ...base.syllabus.units,
          {
            id: "A1" as const,
            title: "Sound Design",
            track: "A" as const,
            lessons: a1Lessons.map((l, i) => sideMeta(l, i < 4)),
          },
        ],
        tracks: [
          ...base.syllabus.tracks,
          { id: "A" as const, title: "Sound", units: ["A1" as const], checkpoints: [], capstones: [] },
        ],
        trackGates: [
          ...base.syllabus.trackGates,
          {
            gate: { lessonsCompleted: ["U03.L02"] },
            opens: ["A1.L01", "A1.L02", "A1.L03", "A1.L04"],
          },
          { gate: { checkpoints: ["U03.CP"] }, opens: ["A1.L05"] },
        ],
      },
    };
    const sh = await harness({ content });
    try {
      const ss = sh.server.deps.services;
      const st = (id: string) => ss.gates.lessonStatus(id);
      const makeSketch = () =>
        ss.library.createSketch({
          title: "Make",
          originKind: "lesson-make",
          originId: null,
          sessionId: null,
          code: 's("bd ~ sd hh")',
          bpm: 96,
          meter: "4/4",
          key: null,
          analysis: null,
          note: null,
          tutorAssisted: false,
          band: null,
          flags: { lockedTools: [], previewTools: [] },
          ranOk: true,
        }).sketch.id;
      const done = async (...ids: string[]) => {
        for (const id of ids)
          await ss.course.complete(id, {
            sessionId: null,
            sketchId: makeSketch(),
            lessonVersion: 1,
            contentHash: "h",
            splitPart: null,
          });
      };
      // Before U03.L02, every side lesson is locked.
      expect(["A1.L01", "A1.L02", "A1.L03", "A1.L04"].map(st)).toEqual([
        "locked",
        "locked",
        "locked",
        "locked",
      ]);

      await done("U01.L01", "U01.L02", "U01.L03");
      await ss.course.attempt("U02.L01", "S2", {
        sessionId: null,
        exerciseId: "hand-voiced-cadence",
        exerciseVersion: 1,
        seriesNo: 0,
        params: null,
        response: { code: "x" },
        result: gradeResult({
          exerciseId: "U02.L01/hand-voiced-cadence",
          score: 1,
          assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
        }),
        extraReplays: 0,
        activeMs: 1000,
        tutorAssisted: false,
      });
      await done("U02.L01", "U02.L02");
      const cp1 = ss.course.checkpointStart("U01.CP");
      ss.course.checkpointSubmit("U01.CP", {
        sessionId: null,
        attemptNo: cp1.attemptNo,
        items: cp1.items.map((i) => ({
          idx: i.idx,
          score: 1,
          skipped: false,
          response: { skipped: true },
          result: null,
        })),
        makeSketchId: null,
        acceptSoftPass: false,
      });
      await done("U02.L03", "U03.L01", "U03.L02");

      // After U03.L02, ONLY A1.L01 unlocks; A1.L02–A1.L04 stay locked until their predecessor is completed.
      expect(["A1.L01", "A1.L02", "A1.L03", "A1.L04"].map(st)).toEqual([
        "available",
        "locked",
        "locked",
        "locked",
      ]);
      expect(ss.sideLessons.list().items.map((i) => i.status)).toEqual([
        "open",
        "locked",
        "locked",
        "locked",
      ]);

      // Non-side A1.L05 still passes over the skipped optional side lessons once its gate opens.
      sh.server.deps.repos.checkpoints.start("U03.CP", 1, sh.clock.now().toISOString(), []);
      sh.server.deps.repos.checkpoints.finish("U03.CP", 1, {
        finishedAt: sh.clock.now().toISOString(),
        score: 1,
        passed: true,
        softPass: false,
        perSkill: [],
        detail: null,
      });
      expect(st("A1.L05")).toBe("available");

      // Side lessons unlock strictly one by one.
      await done("A1.L01");
      expect(["A1.L01", "A1.L02", "A1.L03", "A1.L04"].map(st)).toEqual([
        "completed",
        "available",
        "locked",
        "locked",
      ]);
      expect(ss.sideLessons.list().items.map((i) => i.status)).toEqual(["done", "open", "locked", "locked"]);
      await done("A1.L02");
      expect(["A1.L01", "A1.L02", "A1.L03", "A1.L04"].map(st)).toEqual([
        "completed",
        "completed",
        "available",
        "locked",
      ]);
      await done("A1.L03");
      expect(["A1.L01", "A1.L02", "A1.L03", "A1.L04"].map(st)).toEqual([
        "completed",
        "completed",
        "completed",
        "available",
      ]);
    } finally {
      await sh.close();
    }
  });

  test("capstones open by their gates and never gate a lesson", async () => {
    expect(s.gates.capstoneStatus("C0").status).toBe("locked");
    await complete("U01.L01", "U01.L02", "U01.L03");
    passCheckpoint("U01.CP");
    expect(s.gates.capstoneStatus("C0").status).toBe("open");
    expect(s.gates.capstoneStatus("C1")).toMatchObject({ status: "locked" });
    expect(s.gates.capstoneStatus("C1").lockedReason).toContain("releasing First loop");
    expect(status("U02.L01")).toBe("available"); // C0 not started: lessons go on
  });

  test("the next map item follows the default order", async () => {
    expect(s.gates.nextMapItem()).toBe("U01.L01");
    await complete("U01.L01", "U01.L02", "U01.L03");
    expect(s.gates.nextMapItem()).toBe("U02.L01");
  });
});

describe("checkpoint scoring (pure)", () => {
  const items: CheckpointItemSpec[] = [
    { idx: 0, skillId: "R03", role: "gating", source: { kind: "make" }, debt: false },
    { idx: 1, skillId: "R03", role: "gating", source: { kind: "make" }, debt: false },
    { idx: 2, skillId: "R06", role: "gating", source: { kind: "make" }, debt: false },
    { idx: 3, skillId: "R06", role: "gating", source: { kind: "make" }, debt: false },
    { idx: 4, skillId: "E01", role: "level-setting", source: { kind: "make" }, debt: false },
  ];
  const run = (scores: number[], attemptNo = 1, skipped: number[] = []) =>
    GatesService.scoreCheckpoint(
      items,
      new Map(scores.map((sc, i) => [i, { score: sc, skipped: skipped.includes(i) }])),
      attemptNo,
    );

  test.each<[string, number[], number, { score: number; passed: boolean; softPassOffered: boolean }]>([
    ["all right", [1, 1, 1, 1, 0], 1, { score: 1, passed: true, softPassOffered: false }],
    [
      "level-setting items never block",
      [1, 1, 0.9, 0.9, 0],
      1,
      { score: 0.95, passed: true, softPassOffered: false },
    ],
    [
      "0.85 exactly passes",
      [1, 0.7, 0.85, 0.85, 1],
      1,
      { score: 0.85, passed: true, softPassOffered: false },
    ],
    ["below 0.85 fails", [1, 0.7, 0.8, 0.8, 1], 1, { score: 0.825, passed: false, softPassOffered: false }],
    [
      "a gated skill under 0.70 fails even at 0.85",
      [1, 1, 1, 0.38, 1],
      1,
      { score: 0.845, passed: false, softPassOffered: false },
    ],
    [
      "second attempt ≥ 0.75 offers Continue anyway",
      [1, 0.5, 0.8, 0.8, 1],
      2,
      { score: 0.775, passed: false, softPassOffered: true },
    ],
    [
      "second attempt < 0.75 does not",
      [0.5, 0.5, 0.8, 0.8, 1],
      2,
      { score: 0.65, passed: false, softPassOffered: false },
    ],
    [
      "third attempt offers it whatever the score",
      [0, 0, 0, 0, 0],
      3,
      { score: 0, passed: false, softPassOffered: true },
    ],
  ])("%s", (_n, scores, attemptNo, expected) => {
    const r = run(scores, attemptNo);
    expect(r.score).toBeCloseTo(expected.score, 10);
    expect({ passed: r.passed, softPassOffered: r.softPassOffered }).toEqual({
      passed: expected.passed,
      softPassOffered: expected.softPassOffered,
    });
  });

  test("a skipped level-setting item is left out; a skipped gating item scores 0", () => {
    const r = run([1, 1, 1, 1, 0], 1, [4]);
    expect(r.perSkill.find((p) => p.skillId === "E01")).toBeUndefined();
    const g = run([1, 1, 1, 1, 1], 1, [0]);
    expect(g.score).toBeCloseTo(0.75, 10);
  });

  test("softPassOffered and interleave", () => {
    expect([
      softPassOffered(1, 1),
      softPassOffered(2, 0.75),
      softPassOffered(2, 0.74),
      softPassOffered(3, 0),
    ]).toEqual([false, true, false, true]);
    const xs = ["a", "a", "a", "b", "b", "c"].map((skillId, i) => ({ skillId, i }));
    const out = interleave(xs, 7);
    expect(out).toHaveLength(6);
    expect(new Set(out.map((x) => x.i)).size).toBe(6);
    for (let i = 1; i < out.length; i++)
      if (out[i]?.skillId === out[i - 1]?.skillId)
        expect(out.slice(i).every((x) => x.skillId === out[i]?.skillId)).toBe(true);
    expect(interleave(xs, 7)).toEqual(out); // deterministic
  });

  test("the bar met exactly on every item of a real-sized checkpoint passes (floating-point sums, Wave 3 review)", () => {
    // 12–18 items at 0.85 sum to a mean of 0.8499999999999998: before the fix every one of these failed.
    for (let n = 12; n <= 18; n++) {
      const many: CheckpointItemSpec[] = Array.from({ length: n }, (_, idx) => ({
        idx,
        skillId: idx % 2 ? "R03" : "R06",
        role: "gating",
        source: { kind: "make" },
        debt: false,
      }));
      const at = (s: number, attemptNo = 1) =>
        GatesService.scoreCheckpoint(
          many,
          new Map(many.map((i) => [i.idx, { score: s, skipped: false }])),
          attemptNo,
        );
      expect({ n, passed: at(0.85).passed }).toEqual({ n, passed: true });
      expect({ n, passed: at(0.84).passed }).toEqual({ n, passed: false });
      expect({ n, offered: at(0.75, 2).softPassOffered }).toEqual({ n, offered: true });
    }
    // The per-skill bar too: 0.85 overall with one gated skill at exactly 0.70 on 15 items.
    const fifteen: CheckpointItemSpec[] = Array.from({ length: 30 }, (_, idx) => ({
      idx,
      skillId: idx < 15 ? "R03" : "R06",
      role: "gating",
      source: { kind: "make" },
      debt: false,
    }));
    const r = GatesService.scoreCheckpoint(
      fifteen,
      new Map(fifteen.map((i) => [i.idx, { score: i.idx < 15 ? 0.7 : 1, skipped: false }])),
      1,
    );
    expect(r.perSkill.find((p) => p.skillId === "R03")?.ok).toBe(true);
    expect(r.passed).toBe(true);
  });
});

describe("checkpoint attempts", () => {
  beforeEach(async () => {
    await complete("U01.L01", "U01.L02", "U01.L03");
  });

  test("composition: 12 to 18 items, ≥ 2 per skill, authored items, the Make last", () => {
    const start = s.course.checkpointStart("U01.CP");
    expect(start.attemptNo).toBe(1);
    expect(start.items.length).toBeGreaterThanOrEqual(12);
    expect(start.items.length).toBeLessThanOrEqual(18);
    const per = new Map<string, number>();
    for (const i of start.items) per.set(i.skillId, (per.get(i.skillId) ?? 0) + 1);
    for (const skill of ["R03", "R06", "E01", "V01"]) expect(per.get(skill) ?? 0).toBeGreaterThanOrEqual(2);
    expect(
      start.items
        .filter((i) => i.source.kind === "authored")
        .map((i) => (i.source as { exerciseId: string }).exerciseId)
        .sort(),
    ).toEqual(["U01.CP/cp-pulse", "U01.CP/cp-rest"]);
    expect(start.items.at(-1)?.source.kind).toBe("make");
    expect(start.items.find((i) => i.skillId === "E01")?.role).toBe("level-setting");
    expect(start.items.find((i) => i.skillId === "R03")?.role).toBe("gating");
    // Resuming returns the same attempt.
    expect(s.course.checkpointStart("U01.CP")).toEqual(start);
  });

  test("Quiet mode leaves production items out", () => {
    h.server.deps.repos.profile.patch({ quiet: true });
    const start = s.course.checkpointStart("U01.CP");
    expect(start.items.some((i) => i.skillId === "V01")).toBe(false);
  });

  test("an unfinished attempt older than 3 days restarts with new items", () => {
    const first = s.course.checkpointStart("U01.CP");
    expect(s.gates.checkpointStatus("U01.CP").pendingAttemptAt).toBe(first.startedAt);
    h.clock.advanceDays(4);
    expect(s.gates.checkpointStatus("U01.CP").pendingAttemptAt).toBeNull();
    const again = s.course.checkpointStart("U01.CP");
    expect(again.attemptNo).toBe(first.attemptNo);
    expect(again.startedAt).not.toBe(first.startedAt);
    expect(() =>
      s.course.checkpointSubmit("U01.CP", {
        attemptNo: first.attemptNo,
        startedAt: first.startedAt,
        items: [],
        sessionId: null,
        makeSketchId: null,
        acceptSoftPass: false,
      }),
    ).toThrow(/restarted/);
    expect(s.course.checkpointStart("U01.CP")).toEqual(again);
  });

  test("a pass opens the next lessons and the capstone, sets provisional on ear skills, clears repairs", () => {
    const out = passCheckpoint("U01.CP");
    expect(out.passed).toBe(true);
    expect(out.opened).toEqual(expect.arrayContaining(["C0", "J1.L01"]));
    expect(h.server.deps.repos.mastery.state("E01")?.provisional).toBe(true);
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("passed");
    expect(() => s.course.checkpointStart("U01.CP")).toThrow(ApiError);
    const ev = h.server.deps.repos.mastery.evidenceOf("R03").filter((e) => e.sourceKind === "checkpoint");
    expect(ev.length).toBeGreaterThan(0);
    expect(ev.every((e) => e.weight === 2)).toBe(true);
  });

  test("missing 85% despite clearing each floor chooses a single counted focus", () => {
    const fail = passCheckpoint("U01.CP", 0.8);
    expect(fail.passed).toBe(false);
    expect(fail.perSkill.every((s) => s.ok)).toBe(true);
    expect(fail.repairQueue).toHaveLength(1);
    expect(fail.repairQueue[0]).toMatchObject({ familyId: "fam.rhy.read", sets: 2 });
    const optional = { skillId: "V01", mean: 0, items: 1, role: "level-setting", ok: false } as const;
    const better = { skillId: "R03", mean: 0.81, items: 2, role: "gating", ok: true } as const;
    const focus = { ...better, skillId: "R06", mean: 0.73 } as const;
    expect(practiceTargets([optional, better, focus])).toEqual([focus]);
    const tied = { ...focus, mean: better.mean - Number.EPSILON };
    expect(practiceTargets([tied, better])).toEqual([better]);
    expect(practiceTargets([better, tied])).toEqual([better]);
    expect(practiceTargets([optional, { ...better, mean: 1 }])).toEqual([]);
    expect(
      practiceTargets([
        { ...better, ok: false, mean: 0.67 },
        { ...focus, ok: false, mean: 0.2 },
        optional,
      ]).map((s) => s.skillId),
    ).toEqual(["R06", "R03"]);
  });

  test("an inactive card gets a lesson revisit, never phantom warm-up sets, and keeps the marks", () => {
    const { repos } = h.server.deps;
    repos.srs.setCardStatus("fam.rhy.read", "graduated", h.clock.now().toISOString());
    const fail = passCheckpoint("U01.CP", 0.52);
    expect(CheckpointOutcomeSchema.parse(fail).repairQueue).toEqual([
      { skillId: "R03", familyId: null, sets: 0 },
      { skillId: "R06", familyId: null, sets: 0 },
    ]);
    expect(repos.checkpoints.repairs()).toEqual([]);
    expect(repos.checkpoints.attempt("U01.CP", 1)?.perSkill).toEqual(fail.perSkill);
    expect(repos.srs.card("fam.rhy.read")?.card.status).toBe("graduated");
  });

  test("the recipe cannot substitute a different skill, a mix or a closed level", () => {
    const { repos, content } = h.server.deps;
    const family = content.family("fam.rhy.read");
    if (!family) throw new Error("Missing rhythm fixture");
    expect(canScheduleRepair(family, repos, true)).toBe(true);
    expect(canScheduleRepair({ ...family, generator: "pending:fixture" }, repos, false)).toBe(false);
    expect(
      canScheduleRepair({ ...family, categories: [{ id: "basic", unlockAt: "U03.L01" }] }, repos, false),
    ).toBe(false);
    expect(
      canScheduleRepair(
        { ...family, unlock: { lesson: "U01.L02", levelGates: { 1: ["U01.L03", "U03.L01"] } } },
        repos,
        false,
      ),
    ).toBe(false);
    const marks = [{ skillId: "R03", mean: 0.3, items: 2, role: "gating", ok: false }] as const;
    const planWith = (patch: Partial<typeof family>) =>
      checkpointRepairs(
        new ContentIndex({
          ...content.source,
          families: content.source.families.map((f) => (f.id === family.id ? { ...f, ...patch } : f)),
        }),
        repos,
        "U01.CP",
        marks,
        false,
      );
    const expected: ReturnType<typeof planWith> = [{ skillId: "R03", familyId: null, sets: 0 }];
    expect(planWith({ skills: [{ skill: "R06", w: 1 }] })).toEqual(expected);
    expect(planWith({ generator: "mix.rhythm" })).toEqual(expected);
  });

  test("Quiet, absent mic and inactive cards suppress a saved set without spending or deleting it", () => {
    const { repos, content, services } = h.server.deps;
    const learner = new LearnerAdapter(repos, content, services);
    const now = h.clock.now().toISOString();
    // Simulate a live drill that needs a microphone. The tiny fixture's voice family has no real player.
    const family = content.family("fam.rhy.read");
    if (!family) throw new Error("Missing rhythm fixture");
    family.mic = true;
    repos.checkpoints.setRepairs(
      "U01.CP",
      [
        { skillId: "R03", familyId: "fam.rhy.read", sets: 2 },
        { skillId: "E01", familyId: "fam.rhy.read", sets: 2 },
      ],
      now,
    );
    const saved = repos.checkpoints.repairs();
    expect(learner.repairFamilies()).toEqual(["fam.rhy.read"]);
    repos.profile.patch({ quiet: true });
    expect(learner.repairFamilies()).toEqual([]);
    repos.profile.patch({ quiet: false, inputKind: "none" });
    expect(learner.repairFamilies()).toEqual([]);
    repos.profile.patch({ inputKind: "builtin" });
    repos.srs.setCardStatus("fam.rhy.read", "paused", now);
    expect(learner.repairFamilies()).toEqual([]);
    repos.srs.setCardStatus("fam.rhy.read", "active", now);
    expect(learner.repairFamilies()).toEqual(["fam.rhy.read"]);
    expect(repos.checkpoints.repairs()).toEqual(saved);
    repos.checkpoints.setRepairs("U01.CP", [{ skillId: "E01", familyId: family.id, sets: 2 }], now);
    expect(learner.repairFamilies()).toEqual([]);
  });

  test("a fail queues 2 repair sets per failed gated skill; a retake offers Continue anyway; soft pass sets debt", () => {
    const fail = passCheckpoint("U01.CP", 0.5);
    expect(fail.passed).toBe(false);
    expect(fail.softPassOffered).toBe(false);
    expect(fail.repairQueue.map((r) => [r.skillId, r.sets]).sort()).toEqual([
      ["R03", 2],
      ["R06", 2],
    ]);
    expect(h.server.deps.repos.checkpoints.repairs()).toHaveLength(2);
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("failed");
    const soft = passCheckpoint("U01.CP", 0.5, true); // third attempt rule not yet: attempt 2 at 0.5 < 0.75
    expect(soft).toMatchObject({ passed: false, softPass: false, softPassOffered: false });
    const third = passCheckpoint("U01.CP", 0.5, true);
    expect(third).toMatchObject({ attemptNo: 3, passed: false, softPass: true, softPassOffered: true });
    expect(third.debts).toEqual(expect.arrayContaining(["R03", "R06"]));
    expect(h.server.deps.repos.mastery.state("R03")).toMatchObject({ debt: true, debtReason: "soft-pass" });
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("soft-passed");
    expect(h.server.deps.repos.checkpoints.repairs()).toHaveLength(0);
    // A soft pass opens everything a pass opens.
    expect(status("J1.L01")).toBe("available");
  });

  test("soft pass with all per-skill floors met still records a soft-pass debt on the weakest non-perfect gating skill", () => {
    // Attempt 1: fail overall (0.8 < 0.85) with every gating skill >= 0.70 (all floors met).
    const first = passCheckpoint("U01.CP", 0.8);
    expect(first.passed).toBe(false);
    expect(first.perSkill.filter((p) => p.role === "gating").every((p) => p.ok)).toBe(true);
    // Attempt 2: R03 at 0.75, R06 at 0.85 -> overall 0.80 (< 0.85, >= 0.75 -> softPassOffered), both floors met.
    const attempt = s.course.checkpointStart("U01.CP");
    const items = attempt.items.map((it) => {
      const score = it.skillId === "R03" ? 0.75 : it.skillId === "R06" ? 0.85 : 1;
      return {
        idx: it.idx,
        score,
        skipped: false,
        response: { code: 's("bd")' },
        result: gradeResult({ exerciseId: `U01.CP/${it.idx}`, score }),
      };
    });
    const second = s.course.checkpointSubmit("U01.CP", {
      attemptNo: attempt.attemptNo,
      startedAt: attempt.startedAt,
      sessionId: null,
      items,
      acceptSoftPass: true,
      makeSketchId: null,
    });
    expect(second.passed).toBe(false);
    expect(second.softPassOffered).toBe(true);
    expect(second.softPass).toBe(true);
    expect(second.perSkill.filter((p) => p.role === "gating").every((p) => p.ok)).toBe(true);
    expect(second.debts).toContain("R03");
    expect(second.debts).not.toContain("R06");
    expect(h.server.deps.repos.mastery.state("R03")).toMatchObject({ debt: true, debtReason: "soft-pass" });
    expect(h.server.deps.repos.mastery.state("R06")?.debt ?? false).toBe(false);
  });

  test("checkpointStatus exposes lastAttempt with perSkill, score, passed, softPass, makeSketchId, finishedAt", () => {
    expect(s.gates.checkpointStatus("U01.CP").lastAttempt).toBeNull();
    const attempt = s.course.checkpointStart("U01.CP");
    const out = s.course.checkpointSubmit("U01.CP", {
      attemptNo: attempt.attemptNo,
      startedAt: attempt.startedAt,
      sessionId: null,
      items: attempt.items.map((it) => ({
        idx: it.idx,
        score: 1,
        skipped: false,
        response: { code: 's("bd")' },
        result: gradeResult({ exerciseId: `U01.CP/${it.idx}`, score: 1 }),
      })),
      makeSketchId: "sk_make_1",
      acceptSoftPass: false,
    });
    const st = s.gates.checkpointStatus("U01.CP");
    expect(st.lastAttempt).toEqual({
      attemptNo: out.attemptNo,
      finishedAt: expect.any(String),
      score: out.score,
      passed: true,
      softPass: false,
      perSkill: out.perSkill,
      makeSketchId: "sk_make_1",
    });
  });

  test("soft-passed checkpoint allows a real retake without regressing unlocks and upgrades to passed", () => {
    passCheckpoint("U01.CP", 0.5);
    passCheckpoint("U01.CP", 0.5);
    passCheckpoint("U01.CP", 0.5, true);
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("soft-passed");
    expect(status("J1.L01")).toBe("available");

    // Failing retake keeps soft-passed status, keeps unlocks, and queues no blocking repairs.
    const failRetake = passCheckpoint("U01.CP", 0.6);
    expect(failRetake.passed).toBe(false);
    expect(failRetake.softPassOffered).toBe(false);
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("soft-passed");
    expect(status("J1.L01")).toBe("available");
    expect(h.server.deps.repos.checkpoints.repairs()).toHaveLength(0);

    // Passing retake upgrades status from soft-passed to passed.
    const passRetake = passCheckpoint("U01.CP", 1);
    expect(passRetake.passed).toBe(true);
    expect(s.gates.checkpointStatus("U01.CP").status).toBe("passed");
    expect(s.gates.checkpointStatus("U01.CP").lastAttempt?.passed).toBe(true);
  });

  test("passed checkpoint supports ungraded practice runs without mutating gates, mastery, or SRS", () => {
    passCheckpoint("U01.CP", 1);
    const beforeStatus = s.gates.checkpointStatus("U01.CP");
    const beforeEvidence = h.server.deps.repos.mastery.evidenceOf("R03").length;
    const beforeAttempts = h.server.deps.repos.checkpoints.attempts("U01.CP").length;

    const practice = s.course.checkpointStart("U01.CP", { practice: true });
    expect(practice.practice).toBe(true);
    expect(practice.items.length).toBeGreaterThanOrEqual(1);
    // Starting practice writes no pending attempt.
    expect(s.gates.checkpointStatus("U01.CP").pendingAttemptAt).toBeNull();
    expect(h.server.deps.repos.checkpoints.attempts("U01.CP").length).toBe(beforeAttempts);

    const outcome = s.course.checkpointSubmit("U01.CP", {
      attemptNo: practice.attemptNo,
      startedAt: practice.startedAt,
      sessionId: null,
      items: practice.items.map((it) => ({
        idx: it.idx,
        score: 0.5,
        skipped: false,
        response: { code: 's("bd")' },
        result: null,
      })),
      makeSketchId: null,
      acceptSoftPass: false,
      practice: true,
    });
    expect(outcome.practice).toBe(true);
    expect(outcome.passed).toBe(false);
    expect(outcome.score).toBeCloseTo(0.5);
    expect(outcome.perSkill.length).toBeGreaterThan(0);
    // Status, attempts, lastScore, and mastery evidence are completely untouched.
    expect(s.gates.checkpointStatus("U01.CP")).toEqual(beforeStatus);
    expect(h.server.deps.repos.mastery.evidenceOf("R03").length).toBe(beforeEvidence);
    expect(h.server.deps.repos.checkpoints.attempts("U01.CP").length).toBe(beforeAttempts);
  });

  test("old successes cannot clear the follow-up promised at a checkpoint", () => {
    const skillId = "E01";
    const practice = (id: string, score: number, self = false) =>
      s.mastery.addEvidence([
        {
          skillId,
          category: null,
          score,
          sourceKind: self ? "self-transcription" : "srs-set",
          sourceId: id,
          weight: self ? 0.3 : 1,
        },
      ]);
    for (let day = 0; day < 14; day++) {
      practice(`set-${day}`, 1);
      h.clock.advanceDays(1);
    }

    const start = s.course.checkpointStart("U01.CP");
    const result = s.course.checkpointSubmit("U01.CP", {
      sessionId: null,
      attemptNo: start.attemptNo,
      items: start.items.map((i) => ({
        idx: i.idx,
        score: i.skillId === skillId ? 0.55 : 1,
        skipped: false,
        response: { answer: { choice: ["a"] } },
        result: null,
      })),
      makeSketchId: null,
      acceptSoftPass: false,
    });
    expect(result.passed).toBe(true);
    expect(result.debts).toContain(skillId);
    const node = () => s.mastery.map().nodes.find((n) => n.skillId === skillId);
    expect(node()?.P).toBeGreaterThan(0.8);
    expect(s.mastery.debts()).toContain(skillId);
    expect(node()).toMatchObject({ debt: true, debtReason: "checkpoint-level" });
    h.clock.advanceDays(1);
    s.mastery.recomputeAll();
    practice("own-audio", 1, true);
    practice("another miss", 0.5);
    expect(node()).toMatchObject({ debt: true });
    practice("next checked set", 1);
    expect(node()).toMatchObject({ debt: false, debtReason: null });
    expect(s.mastery.debts()).not.toContain(skillId);
  });
});

describe("unlocks (contracts §3.1, §11.7)", () => {
  const ids = () => [...s.unlocks.ids()].sort();

  test("rows are granted when their session completes, never twice", async () => {
    await complete("U01.L01");
    expect(ids()).toEqual(["snd.piano", "tb.mini.rest"]);
    const u = h.server.deps.repos.unlocks.get("tb.mini.rest");
    expect(u).toMatchObject({ sourceKind: "session-complete", sourceId: "U01.L01", seen: false });
    expect(s.unlocks.onComplete("U01.L01")).toEqual([]);
  });

  test("a START row is granted at session start; its fallback grants it silently when the start site has not happened", async () => {
    await complete("U01.L01", "U01.L02");
    expect(s.unlocks.ids().has("tb.lpf")).toBe(false);
    await complete("U01.L03"); // fallbackAt U01.L03, C0.S1 not started
    expect(h.server.deps.repos.unlocks.get("tb.lpf")).toMatchObject({ sourceKind: "fallback", seen: true });
  });

  test("starting the first capstone session grants START rows and the album", async () => {
    await complete("U01.L01", "U01.L02", "U01.L03");
    passCheckpoint("U01.CP");
    s.sessions.start({ kind: "capstone", mapItemId: "C0.S1", targetMinutes: 20 });
    expect(h.server.deps.repos.unlocks.get("tb.feature.album")).toMatchObject({
      sourceKind: "session-start",
      sourceId: "C0.S1",
    });
    expect(h.server.deps.repos.capstones.get("C0")?.status).toBe("in_progress");
  });

  test("alternative sites: whichever completes first grants the tool", async () => {
    await complete("U01.L01", "U01.L02", "U01.L03");
    passCheckpoint("U01.CP");
    await complete("J1.L01");
    expect(h.server.deps.repos.unlocks.get("tb.fast")).toMatchObject({ sourceId: "J1.L01" });
  });

  test("the voicing gate: no grant and no completion without a ≥ 0.9 unrevealed attempt", async () => {
    await complete("U01.L01", "U01.L02", "U01.L03");
    await attempt("U02.L01", "S2", "hand-voiced-cadence", 0.85);
    await attempt("U02.L01", "S2", "hand-voiced-cadence", 0.95, true); // revealed: does not count
    await complete("U02.L01");
    expect(
      s.unlocks.conditionMet({ exercise: GATE_EXERCISE as never, minScore: 0.9, unrevealed: true }),
    ).toBe(false);
    expect(
      s.unlocks
        .blockedAt("U02.L02")
        .map((t) => t.id)
        .sort(),
    ).toEqual(["chord.triad", "tb.voicing"]);
    expect(s.unlocks.usableIn("U02.L02").has("tb.voicing" as never)).toBe(false);
    await expect(complete("U02.L02")).rejects.toThrow(/gate check/);
    // Lesson attempts are open again in a replay of U02.L01: the gate passes at 0.9.
    const r = await attempt("U02.L01", "S2", "hand-voiced-cadence", 0.9);
    expect(r.unlocked).toEqual([]); // U02.L02 is neither done nor the lesson of this attempt
    expect(s.unlocks.usableIn("U02.L02").has("tb.voicing" as never)).toBe(true);
    await complete("U02.L02");
    expect(ids()).toEqual(expect.arrayContaining(["chord.triad", "tb.voicing"]));
  });

  test("backfill grants rows of completed sessions silently; rows are never deleted", () => {
    h.server.deps.repos.lessons.saveProgress({
      lessonId: "U01.L01" as never,
      status: "completed",
      currentStep: null,
      splitPart: null,
      startedAt: null,
      completedAt: "2026-11-01T10:00:00.000Z",
      bestScore: 1,
      completedVersion: 1,
      contentHash: null,
      updatedAt: "2026-11-01T10:00:00.000Z",
    });
    const granted = s.unlocks.backfill();
    expect(granted.map((u) => u.itemId).sort()).toEqual(["snd.piano", "tb.mini.rest"]);
    expect(granted.every((u) => u.sourceKind === "backfill" && u.seen)).toBe(true);
    expect(() => h.server.deps.db.run("DELETE FROM unlocks")).toThrow(/never deleted/);
  });

  test("backfill does not grant CAP.Sn (n > 1) start unlocks when only S1 is completed", async () => {
    const { fixtureContent } = await import("../content/fixture.ts");
    const base = fixtureContent();
    const template = base.toolbox.find((t) => t.id === "snd.piano");
    if (!template) throw new Error("Missing snd.piano template");
    const content = {
      ...base,
      toolbox: [
        ...base.toolbox,
        {
          ...template,
          id: "snd.horns" as const,
          label: "Horns",
          unlock: { at: "U15.L05" as never, when: "complete" as const },
        },
      ],
    };
    const custom = await harness({ content });
    try {
      const { repos, services } = custom.server.deps;
      const at = custom.clock.now().toISOString();
      // Only RC1.S1 is done; RC1.S2 has NOT started yet.
      repos.capstones.save({
        capstoneId: "RC1",
        status: "in_progress",
        sessions: ["RC1.S1"],
        sketchId: null,
        trackId: null,
        flavour: null,
        lastResult: null,
        startedAt: at,
        releasedAt: null,
        updatedAt: at,
      });
      expect(services.unlocks.backfill().map((u) => u.itemId)).not.toContain("snd.horns");
      expect(services.unlocks.ids().has("snd.horns")).toBe(false);

      // Once RC1.S2 is actually started (session row exists), backfill grants snd.horns.
      repos.sessions.create({
        id: "ses_rc1_s2",
        day: "2026-11-11",
        kind: "capstone",
        mapItemId: "RC1.S2",
        targetMinutes: 20,
        contentVersion: null,
        phase: "warmup",
        startedAt: at,
        endedAt: null,
        activeMinutes: 0,
      });
      expect(services.unlocks.backfill().map((u) => u.itemId)).toContain("snd.horns");
    } finally {
      await custom.close();
    }
  });
});

describe("can-do ledger", () => {
  test("a lesson's can-do is emerging on completion and solid after ≥ 0.85 on two days", async () => {
    await complete("U01.L01");
    expect(s.cando.list()).toEqual([
      expect.objectContaining({ candoId: "cd.hear.pulse", status: "emerging" }),
    ]);
    h.server.deps.services.mastery.addEvidence([
      { skillId: "R03", category: null, score: 0.9, weight: 1, sourceKind: "step", sourceId: "a#1" },
    ]);
    h.clock.advanceDays(1);
    h.server.deps.services.mastery.addEvidence([
      { skillId: "R03", category: null, score: 0.95, weight: 1, sourceKind: "step", sourceId: "a#2" },
    ]);
    s.cando.evaluate({ skills: ["R03"], evidence: { kind: "set", id: "x" } });
    expect(s.cando.list()[0]?.status).toBe("solid");
    expect(h.server.deps.repos.cando.history("cd.hear.pulse").map((r) => r.status)).toEqual([
      "emerging",
      "solid",
    ]);
  });
});

describe("QA disputes", () => {
  const report = (attemptId: number, lessonId: "U01.L02" | "U01.L03") =>
    s.ops.addQa({
      kind: "lesson-step",
      lessonId,
      stepId: "S2",
      exerciseId: "rest-on-three",
      exerciseVersion: 1,
      familyId: null,
      trialSeed: null,
      params: null,
      response: { code: "x" },
      gradeResult: null,
      hintRung: 0,
      note: null,
      attemptId,
    });

  test("a report restores the linked schedule and family, even with another rating at the same instant", async () => {
    await complete("U01.L01", "U01.L02");
    const family = "fam.ear.pulse";
    const ex = s.course.step("U01.L03", "S2").exercise;
    if (!ex) throw Error("missing fixture exercise");
    ex.skills = [{ skill: "E01", w: 1 }];
    ex.srs = [{ family, mode: "review-if-due" }];
    const repo = h.server.deps.repos.srs;
    repo.addRevlog({
      cardId: family,
      reviewedAt: h.clock.now().toISOString(),
      rating: 1,
      revlog: null,
      drillSessionId: null,
      meanCredit: 0,
      trialsTotal: null,
      medianRtMs: null,
    });
    const snapshot = () => ({
      card: repo.card(family)?.card,
      family: repo.family(family),
      log: repo.revlog(family),
      recall: h.server.deps.srs()?.recall(family),
    });
    const before = snapshot();
    const r = await attempt("U01.L03", "S2", "rest-on-three", 1);
    expect(r.reviews).toHaveLength(1);
    expect(snapshot().recall).not.toBeNull();
    report(r.attempt.id, "U01.L03");
    expect(snapshot()).toEqual(before);
    report(r.attempt.id, "U01.L03");
    expect(snapshot()).toEqual(before);
  });

  test("disputing a seed leaves the card unlocked and replays its later valid review", async () => {
    await complete("U01.L01");
    const r = await attempt("U01.L02", "S2", "rest-on-three", 1);
    await complete("U01.L02");
    const family = "fam.rhy.read";
    const repo = h.server.deps.repos.srs;
    expect(repo.card(family)?.card.reps).toBe(1);
    h.clock.advanceDays(7);
    await h.server.deps.srs()?.review({
      cardId: family,
      drillSessionId: null,
      outcome: {
        meanCredit: 0,
        medianRtMs: 1800,
        extraReplays: 0,
        hintRung: 0,
        revealed: false,
        playedLevel: null,
        meanAbsCents: null,
      },
    });
    const valid = repo.revlog(family).at(-1);
    expect(repo.card(family)?.card.reps).toBe(2);
    report(r.attempt.id, "U01.L02");
    expect(repo.revlog(family)).toHaveLength(1);
    expect(repo.revlog(family)[0]).toMatchObject({
      id: valid?.id,
      reviewedAt: valid?.reviewedAt,
      rating: 1,
      revlog: { prev: { reps: 0 } },
    });
    expect(repo.card(family)?.card).toMatchObject({
      status: "active",
      reps: 1,
      lastRatings: [1],
      lastReviewAt: valid?.reviewedAt,
    });
  });

  test("a failed grading report leaves the review, evidence and attempt intact", async () => {
    await complete("U01.L01");
    const r = await attempt("U01.L02", "S2", "rest-on-three", 1);
    await complete("U01.L02");
    const { db, repos, srs } = h.server.deps;
    const snapshot = () => ({
      attempt: repos.lessons.attempt(r.attempt.id),
      evidence: repos.mastery.evidenceOf("R06"),
      log: repos.srs.revlog("fam.rhy.read"),
      card: repos.srs.card("fam.rhy.read"),
      recall: srs()?.recall("fam.rhy.read"),
    });
    const before = snapshot();
    expect(before.log).toHaveLength(1);
    db.run(
      "CREATE TEMP TRIGGER fail_report BEFORE INSERT ON qa_reports BEGIN SELECT RAISE(ABORT, 'report unavailable'); END",
    );
    expect(() => report(r.attempt.id, "U01.L02")).toThrow("report unavailable");
    expect(snapshot()).toEqual(before);
  });

  test("a disputed attempt loses its evidence", async () => {
    await complete("U01.L01");
    const r = await attempt("U01.L02", "S2", "rest-on-three", 1);
    expect(h.server.deps.repos.mastery.evidenceOf("R06")).toHaveLength(1);
    report(r.attempt.id, "U01.L02");
    expect(h.server.deps.repos.mastery.evidenceOf("R06")).toHaveLength(0);
    expect(h.server.deps.repos.lessons.attempt(r.attempt.id)?.disputed).toBe(true);
  });
});
