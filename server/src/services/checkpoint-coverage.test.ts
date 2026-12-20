import { afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import {
  CheckpointAttemptStartSchema,
  CheckpointOutcomeSchema,
  type CheckpointSubmit,
  CheckpointSubmitSchema,
} from "@oak/api";
import { practiceCategories, skillOf } from "@oak/content-kit";
import { bindFamily, DEFAULT_PROFILE, generateTrial, levelUsesMic, trialSkills } from "@oak/drills";
import { type GradeContext, gradeExercise, initRealm } from "@oak/grader";
import { atMasteryForGraduation, checkpointCredits, scoreCheckpoint, stepLevel } from "@oak/srs";
import { courseGraph } from "../../../content/index.ts";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";
import { buildSeed } from "./dev-seed.ts";
import { openFamilyLevels } from "./family-levels.ts";

const context = (exerciseGlobalId: string): GradeContext => ({
  exerciseGlobalId,
  mode: "lesson",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: 100,
  params: {},
  attemptNo: 1,
  firstAttempt: true,
  rung: 0,
  tutorHints: 0,
  extraReplays: 0,
  lint: { profile: "graded", unlocked: new Set(), allowPreview: false, meter: "4/4", key: null },
});
let h: Harness;
let real: Awaited<ReturnType<typeof realCourse>>;
beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
  real = await realCourse();
});
beforeEach(async () => {
  h = await harness({ content: real });
});
afterEach(async () => {
  await h.close();
});

test("every recipe fits its time budget and keeps its graded skills, including in Quiet mode", () => {
  const { content, services } = h.server.deps;
  expect(content.checkpoints()).toHaveLength(17);
  for (const cp of content.checkpoints()) {
    for (const { meta, unit } of content.allLessons()) {
      if (cp.covers.includes(unit.id) || unit.id === "U00")
        h.server.deps.repos.lessons.saveProgress({
          ...services.gates.lessonProgress(meta.id),
          status: "completed",
        });
    }
    const def = content.checkpointDef(cp.id);
    if (!def) throw Error(cp.id);
    for (const quiet of [true, false]) {
      for (const attemptNo of [1, 2, 3]) {
        const items = services.gates.composeCheckpoint(cp.id, attemptNo, { quiet });
        const start = { cpId: cp.id, attemptNo, startedAt: h.clock.now().toISOString(), items };
        expect(CheckpointAttemptStartSchema.parse(start)).toEqual(start);
        expect(items.length).toBeGreaterThanOrEqual(def.recipe.items[0]);
        expect(items.length).toBeLessThanOrEqual(def.recipe.items[1]);
        expect(items.at(-1)?.source.kind).toBe("make");
        expect(items.filter((i) => i.source.kind === "authored")).toHaveLength(def.authored.length);
        for (const item of items) {
          if (item.source.kind !== "family") continue;
          const family = content.family(item.source.familyId);
          if (!family) throw Error(item.source.familyId);
          expect(family.id.startsWith("fam.mix.")).toBe(false);
          const { level, category, seed, openCategories } = item.source;
          const open = family.categories
            .filter((c) => services.gates.lessonCompleted(c.unlockAt))
            .map((c) => c.id);
          expect(openCategories).toEqual(open);
          expect(open).toContain(category as string);
          expect(family.levels[level - 1]?.categories).toContain(category as string);
          expect(services.gates.lessonCompleted(family.unlock.lesson)).toBe(true);
          const targets = practiceCategories(family, item.skillId);
          if (level > family.masteryLevel) {
            expect(targets.length).toBeGreaterThan(0);
            expect(
              family.levels.slice(0, level - 1).some((l) => l.categories.some((c) => targets.includes(c))),
            ).toBe(false);
          }
          if (targets.length) {
            expect(targets).toContain(category as string);
            const trial = generateTrial(
              bindFamily(family),
              { index: 0, family: family.id, level, category: category ?? "", seed },
              DEFAULT_PROFILE,
              open,
            );
            expect(trialSkills(family, trial.category, trial.params).map(skillOf)).toContain(item.skillId);
          }
          if (levelUsesMic(family, level)) {
            expect(quiet).toBe(false);
            expect(item.role).toBe("level-setting");
          }
        }
        const marks = new Map(
          items.map((item) => [item.idx, { score: item.role === "gating" ? 0.85 : 0, skipped: false }]),
        );
        const result = scoreCheckpoint(items, marks, attemptNo);
        expect(result.passed).toBe(true);
        const tested = result.perSkill.filter((p) => p.role === "gating").map((p) => p.skillId);
        expect([cp.id, cp.gated.filter((id) => !tested.includes(id))]).toEqual([cp.id, []]);
      }
    }
  }
});

test("the first melody placement and same-day retake stay within the taught range, without holding back review", () => {
  const { repos, content, services } = h.server.deps;
  const { course, gates } = services;
  const complete = (id: string) =>
    repos.lessons.saveProgress({ ...gates.lessonProgress(id), status: "completed" });
  for (const { meta, unit } of content.allLessons()) {
    if (unit.id <= "U03" && unit.id.startsWith("U") && !meta.optional) complete(meta.id);
  }
  repos.profile.patch({ quiet: true });
  const dictation = content.family("fam.mel.dictation");
  if (!dictation) throw Error();
  const limit = () => openFamilyLevels(dictation, (l) => gates.lessonCompleted(l));
  const first = course.checkpointStart("U03.CP");
  const marked = (attempt: typeof first, score: number) =>
    CheckpointSubmitSchema.parse({
      sessionId: null,
      attemptNo: attempt.attemptNo,
      startedAt: attempt.startedAt,
      makeSketchId: null,
      acceptSoftPass: true,
      items: attempt.items.map((it) => ({
        idx: it.idx,
        score: it.role === "gating" ? score : 0,
        skipped: false,
        response: { answer: { number: 0 } },
        result: null,
      })),
    });
  const melody = (a: typeof first) => a.items.find((it) => it.skillId === "E07");
  expect(melody(first)).toMatchObject({
    role: "level-setting",
    source: {
      kind: "family",
      level: 4,
      category: "leaps",
      openCategories: ["contour", "stepwise", "sixths", "leaps"],
    },
  });
  expect(course.checkpointStart("U03.CP")).toEqual(first);
  expect(course.checkpointSubmit("U03.CP", marked(first, 0.8))).toMatchObject({
    passed: false,
    softPass: false,
  });
  const second = course.checkpointStart("U03.CP");
  expect(second.attemptNo).toBe(2);
  expect(melody(second)?.source).toMatchObject({ kind: "family", level: 4 });
  expect(melody(second)?.source).not.toEqual(melody(first)?.source);
  expect(course.checkpointSubmit("U03.CP", marked(second, 0.8))).toMatchObject({
    passed: false,
    softPass: true,
  });
  expect(gates.checkpointStatus("U03.CP").status).toBe("soft-passed");
  expect(dictation.masteryLevel).toBe(5);
  const held = () =>
    atMasteryForGraduation({
      level: 4,
      masteryLevel: dictation.masteryLevel,
      maxOpenLevel: limit().maxOpenLevel,
    });
  expect(held()).toBe(true);
  expect(stepLevel({ level: 5, promoDay: null }, 1, 2, limit()).level).toBe(5);
  expect(limit().maxOpenLevel).toBe(4);
  complete("U07.L01");
  complete("U07.L02");
  expect(limit().maxOpenLevel).toBe(4);
  complete("U07.L03");
  expect(limit().maxOpenLevel).toBe(5);
  expect(held()).toBe(false);
  complete("U07.L04");
  expect(limit().maxOpenLevel).toBe(6);
});

test.each([
  { before: 1, mark: 0.85, after: 4 },
  { before: 1, mark: 0.84, after: 1 },
  { before: 4, mark: 0.95, after: 4 },
  { before: 4, mark: 0.5, after: 3 },
])(
  "checkpoint placement from $before at $mark keeps a promotion day only at the same level",
  ({ before, mark, after }) => {
    const { repos, content, services } = h.server.deps;
    for (const { meta, unit } of content.allLessons()) {
      if (unit.id <= "U03" && unit.id.startsWith("U") && !meta.optional)
        repos.lessons.saveProgress({ ...services.gates.lessonProgress(meta.id), status: "completed" });
    }
    const familyId = "fam.mel.dictation";
    const promoDay = "2026-03-01";
    repos.srs.saveFamily({
      familyId,
      level: before,
      promoDay,
      blockedRemaining: 1,
      categoryStats: {},
      confusion: {},
      compositeId: null,
      graduatedAt: null,
      updatedAt: h.clock.now().toISOString(),
    });
    const start = services.course.checkpointStart("U03.CP");
    const outcome = services.course.checkpointSubmit(
      "U03.CP",
      CheckpointSubmitSchema.parse({
        sessionId: null,
        attemptNo: start.attemptNo,
        makeSketchId: null,
        acceptSoftPass: false,
        items: start.items.map((it) => ({
          idx: it.idx,
          score: it.source.kind === "family" && it.source.familyId === familyId ? mark : 1,
          skipped: false,
          response: { answer: { number: 0 } },
          result: null,
        })),
      }),
    );
    expect(outcome.passed).toBe(true);
    expect(repos.srs.family(familyId)).toMatchObject({
      level: after,
      promoDay: before === after ? promoDay : null,
      blockedRemaining: 1,
    });
  },
);

test("families rotate independently and a debt re-test never jumps a gate or requires a mic in Quiet mode", () => {
  const { repos, content, services } = h.server.deps;
  const { gates, mastery } = services;
  const familyNames = () =>
    gates
      .composeCheckpoint("U06.CP", 1)
      .flatMap((it) => (it.skillId === "E09" && it.source.kind === "family" ? [it.source.familyId] : []));
  expect(familyNames()).toHaveLength(0);
  mastery.setDebt("V05", "checkpoint-level");
  mastery.setDebt("E04", "checkpoint-level");
  const retests = (quiet: boolean) => gates.composeCheckpoint("U09.CP", 1, { quiet }).filter((it) => it.debt);
  expect(retests(false)).toHaveLength(0);
  for (const name of ["V05", "E04"]) {
    for (const f of content.familiesOfSkill(name)) {
      repos.lessons.saveProgress({ ...gates.lessonProgress(f.unlock.lesson), status: "completed" });
    }
  }
  expect(
    retests(false)
      .map((it) => it.skillId)
      .sort(),
  ).toEqual(["E04", "V05"]);
  expect(retests(true).map((it) => it.skillId)).toEqual(["E04"]);
  expect(retests(true)[0]?.source).toMatchObject({ kind: "family", familyId: "fam.deg.fet-major", level: 1 });
  for (const { meta, unit } of content.allLessons()) {
    if (unit.id === "U06")
      repos.lessons.saveProgress({ ...gates.lessonProgress(meta.id), status: "completed" });
  }
  expect(new Set(familyNames()).size).toBe(2);
});

test("a missed blues scale survives grading, the wire and hand-in, with one item's evidence divided among three skills", async () => {
  const { repos, content, services } = h.server.deps;
  const cpId = "U11.CP";
  const items = services.gates.composeCheckpoint(cpId, 1);
  repos.checkpoints.start(cpId, 1, h.clock.now().toISOString(), items);
  const target = items.find(
    (it) => it.source.kind === "authored" && it.source.exerciseId.endsWith("/build-the-scales"),
  );
  const exercise = content.checkpointDef(cpId)?.authored.find((ex) => ex.id === "build-the-scales");
  if (!target || !exercise) throw Error("missing the scale task");
  const response = {
    parts: [
      { answer: { midi: [62, 64, 66, 69, 71] } },
      { answer: { midi: [64, 67, 69, 71, 74] } },
      { answer: { midi: [57, 60] } },
    ],
  };
  const result = await gradeExercise({
    exercise,
    response,
    ctx: context("U11.CP/build-the-scales"),
  });
  expect(result.partScores).toEqual([1, 1, 0.5]);
  const answers: CheckpointSubmit["items"] = items.map(({ idx }) =>
    idx === target.idx
      ? { idx, response, score: result.score, skipped: false, result }
      : { idx, score: 1, skipped: false, response: { code: 's("bd")' }, result: null },
  );
  const body = CheckpointSubmitSchema.parse({
    sessionId: null,
    attemptNo: 1,
    items: [{ ...answers[target.idx], score: 1, result: null }, ...answers],
    makeSketchId: null,
    acceptSoftPass: false,
  });
  const outcome = CheckpointOutcomeSchema.parse(services.course.checkpointSubmit(cpId, body));
  expect(outcome.passed).toBe(false);
  expect(outcome.score).toBeGreaterThan(0.9);
  expect(outcome.perSkill.filter((p) => !p.ok).map((p) => p.skillId)).toEqual(["S11"]);
  for (const [skill, weight, score] of [
    ["S09", 0.68, 1],
    ["S10", 0.66, 1],
    ["S11", 0.66, 0.5],
  ] as const) {
    const evidence = repos.mastery.evidenceOf(skill);
    expect(evidence).toHaveLength(1);
    expect(evidence[0]?.weight).toBeCloseTo(weight);
    expect(evidence[0]?.score).toBe(score);
  }
  expect(outcome.perSkill.find((p) => p.skillId === "H10")?.shared).toBe(1);
});

test("separate required rules distinguish landing on chord tones from moving by step", () => {
  const items = h.server.deps.services.gates.composeCheckpoint("U07.CP", 1);
  const target = items.find(
    (it) => it.source.kind === "authored" && it.source.exerciseId.endsWith("/land-and-pass"),
  );
  if (!target) throw Error("missing required rules");
  const result = gradeResult({
    exerciseId: "U07.CP/land-and-pass",
    score: 0.5,
    rubric: [
      { ruleId: "land", required: true, ok: true },
      { ruleId: "pass", required: true, ok: false },
    ],
  });
  expect(checkpointCredits(target, { result, score: 0.5, skipped: false })).toEqual([
    { skillId: "M03", share: 0.6, score: 1, shared: false },
    { skillId: "M04", share: 0.4, score: 0, shared: false },
  ]);
  expect(checkpointCredits(target, { result, score: 1, skipped: true }).map((x) => x.score)).toEqual([0, 0]);
  expect(
    checkpointCredits(target, { score: 0.5, skipped: false }).every((x) => x.shared && x.score === 0.5),
  ).toBe(true);
});

test("grader retains the independent marks of an actual code edit", async () => {
  const { content, services } = h.server.deps;
  const exercise = content.checkpointDef("U07.CP")?.authored.find((e) => e.id === "land-and-pass");
  const target = services.gates
    .composeCheckpoint("U07.CP", 1)
    .find((it) => it.source.kind === "authored" && it.source.exerciseId.endsWith("/land-and-pass"));
  if (!target || exercise?.kind !== "code-modify") throw Error("missing the chord-tone task");
  const response = { code: exercise.code.starter.replaceAll(/[⟪⟫]/g, "").replace("[0 1 2 1]", "[-1 0 1 2]") };
  const result = await gradeExercise({ exercise, response, ctx: context("U07.CP/land-and-pass") });
  expect(result.rubric?.map((row) => [row.ruleId, row.ok])).toEqual([
    ["land", false],
    ["pass", true],
  ]);
  expect(
    checkpointCredits(target, { result, score: result.score, skipped: false }).map((p) => p.score),
  ).toEqual([0, 1]);
});

test("upgraded checkpoint skills compose at least two items across attempts and quiet mode", async () => {
  const checks: readonly [string, readonly string[]][] = [
    ["U05.CP", ["C01", "N04", "N05"]],
    ["U06.CP", ["H01", "H06", "H15", "C10"]],
    ["U07.CP", ["M02", "M03", "M06", "M07", "M09", "M10", "F01"]],
    ["U09.CP", ["B02", "B03", "F05", "F06"]],
    ["U11.CP", ["C06", "M08"]],
    ["U13.CP", ["C08", "R09", "N08", "N09"]],
    ["A.CP", ["D02", "D06", "D07", "D09", "D10", "D11"]],
    ["J.CP1", ["C09", "J01", "J06", "J07"]],
    ["J.CP2", ["J10", "J12", "B05"]],
    ["R.CP", ["R15"]],
  ];
  const graph = courseGraph();
  type NodeId = Parameters<typeof graph.nodes.get>[0];
  const prereqLessons = (cpId: string) => {
    const seen = new Set<string>();
    const stack: NodeId[] = [cpId as NodeId];
    while (stack.length) {
      const id = stack.pop();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      for (const req of graph.nodes.get(id)?.requires ?? []) stack.push(req);
    }
    return seen;
  };
  for (const [cpId, skills] of checks) {
    const iso = await harness({ content: real });
    try {
      const { content, repos, services } = iso.server.deps;
      const needed = prereqLessons(cpId);
      for (const { meta } of content.allLessons()) {
        if (needed.has(meta.id)) {
          repos.lessons.saveProgress({ ...services.gates.lessonProgress(meta.id), status: "completed" });
        }
      }
      for (const quiet of [false, true]) {
        for (const attemptNo of [1, 2, 3]) {
          const items = services.gates.composeCheckpoint(cpId, attemptNo, { quiet });
          const counts = new Map<string, number>();
          for (const item of items) {
            for (const skillId of item.skills?.map((s) => s.skillId) ?? [item.skillId]) {
              counts.set(skillId, (counts.get(skillId) ?? 0) + 1);
            }
          }
          for (const skill of skills) {
            expect([cpId, quiet, attemptNo, skill, (counts.get(skill) ?? 0) >= 2]).toEqual([
              cpId,
              quiet,
              attemptNo,
              skill,
              true,
            ]);
          }
          if (cpId === "J.CP1") {
            const j07Fam = items.filter(
              (it) =>
                it.skillId === "J07" && it.source.kind === "family" && it.source.familyId === "fam.jzz.guide",
            );
            expect(j07Fam.length).toBeGreaterThanOrEqual(1);
            for (const it of j07Fam) {
              expect(it.role).toBe("gating");
              if (it.source.kind === "family") {
                expect(it.source.level).toBe(1);
                expect(it.source.category).toBe("v7-i-voice");
              }
            }
            const v06Fam = items.filter((it) => it.skillId === "V06");
            if (quiet) expect(v06Fam).toHaveLength(0);
            else {
              expect(v06Fam.length).toBeGreaterThanOrEqual(1);
              for (const it of v06Fam) expect(it.role).toBe("level-setting");
            }
          }
        }
      }
    } finally {
      await iso.close();
    }
  }
});

test("dev-seed completes every trial of a guided ear-set step on seeded lessons", async () => {
  const iso = await harness({ content: real, dev: true });
  try {
    await buildSeed(iso.server.deps, { point: "after U01.L04" });
    const def = iso.server.deps.content.lessonDef("U01.L04");
    const earStep = def?.steps.find((s) => s.earTrials !== undefined);
    if (!earStep || earStep.earTrials === undefined) throw Error("missing earTrials step in U01.L04");
    const state = iso.server.deps.services.course.stepState("U01.L04", earStep.id);
    expect(state.passed).toBe(true);
    expect(state.earSet?.answered).toBe(earStep.earTrials);
    expect(state.earSet?.firstCorrect).toBe(earStep.earTrials);
  } finally {
    await iso.close();
  }
});
