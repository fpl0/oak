import { afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { DrillFinish, DrillSession, StepAttemptCreate } from "@oak/api";
import { adjustScore, stripMarkers } from "@oak/content-kit";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";
import { familyForLayer } from "./capstone-sessions.ts";

let h: Harness;
let real: Awaited<ReturnType<typeof realCourse>>;
beforeAll(async () => {
  real = await realCourse();
});
beforeEach(async () => {
  h = await harness({ content: real });
  const { repos, services } = h.server.deps;
  for (const id of [
    "U00.L02",
    "U01.L01",
    "U07.L06",
    "U07.L10",
    "U09.L01",
    "U11.L08",
    "U17.L04",
    "U10.L09",
    "U02.L07",
  ])
    repos.lessons.saveProgress({
      ...services.gates.lessonProgress(id),
      status: "in_progress",
    });
});
afterEach(async () => {
  await h.close();
});

function attempt(
  lesson: string,
  step: string,
  response: StepAttemptCreate["response"],
  opts: {
    fallback?: boolean;
    tutor?: boolean;
    optional?: boolean;
    fail?: boolean;
    score?: number;
    partScores?: number[];
    replay?: number;
    revealed?: boolean;
  } = {},
) {
  const { course } = h.server.deps.services;
  const ex = course.step(lesson, step).exercise;
  if (!ex) throw Error("missing exercise");
  const rules = ex.kind === "code-make" || ex.kind === "compose-brief" ? ex.rubric : [];
  return course.attempt(lesson, step, {
    sessionId: null,
    exerciseId: ex.id,
    exerciseVersion: ex.version,
    seriesNo: 0,
    params: null,
    response,
    result: gradeResult({
      exerciseId: `${lesson}/${ex.id}`,
      exerciseVersion: ex.version,
      score: opts.score ?? (opts.fail ? 0 : 1),
      ...(opts.partScores && { partScores: opts.partScores }),
      modality: opts.fallback ? "fallback" : "normal",
      assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: !!opts.revealed },
      rubric: [
        ...rules.map((r) => ({
          ruleId: r.id,
          required: r.required,
          ok: r.required ? !opts.fail : !!opts.optional,
        })),
        { ruleId: "unlisted", required: true, ok: true },
      ],
    }),
    extraReplays: opts.replay ?? 0,
    activeMs: 1000,
    tutorAssisted: opts.tutor ?? false,
  });
}

describe("evidence from playing and creating music", () => {
  test("checking the lesson's own starter, including a note in the margin, never changes the map", async () => {
    const make = h.server.deps.services.course.step("U07.L10", "S7").exercise;
    if (make?.kind !== "code-make" || !make.code.starter) throw Error("missing Make starter");
    const { code } = stripMarkers(make.code.starter);
    const draft = await attempt(
      "U07.L10",
      "S7",
      { code: `// Listen for the hook\n${code}\n` },
      { fail: true },
    );
    expect(draft.evidence).toEqual([]);
    const edited = await attempt("U07.L10", "S7", { code: 'mel: n("0 1 4 2")' });
    expect(edited.evidence).toMatchObject([{ skillId: "M09", score: 1 }]);
  });
  test("a hook earns its required rule. Optional challenges only add evidence if met", async () => {
    const first = await attempt("U07.L10", "S7", { code: 'mel: n("0 1 4 2")' });
    expect(first.evidence).toMatchObject([{ skillId: "M09", score: 1, weight: 1.5 }]);
    expect((await attempt("U07.L10", "S7", { code: "revision" }, { optional: true })).evidence).toEqual([]);
  });
  test("a compact range and a chance operator cannot substitute for the return of a hook", async () => {
    const first = await attempt("U07.L10", "S7", { code: "first" }, { fail: true });
    expect(first.evidence).toMatchObject([{ skillId: "M09", score: 0 }]);
    const second = await attempt("U07.L10", "S7", { code: "second" }, { optional: true, replay: 3 });
    expect(second.evidence.map((e) => e.score)).toEqual([adjustScore(1, 0, 3)]);
  });
  test("a repeated motif alone does not demonstrate two phrase endings", async () => {
    const partial = await attempt("U07.L06", "S7", { code: "draft" }, { optional: true, fail: true });
    expect(partial.evidence.filter((e) => e.skillId === "M06").map((e) => e.score)).toEqual([0]);
    expect(partial.evidence.some((e) => e.skillId === "M02" && e.score === 1)).toBe(true);
  });
  test("later sections and blues riffs give a second independent task for each skill", async () => {
    for (const [first, next, skill] of [
      ["U07.L06", "U09.L01", "M06"],
      ["U07.L10", "U11.L08", "M09"],
    ] as const) {
      const a = await attempt(first, "S7", { code: "first" });
      const b = await attempt(next, "S7", { code: "second" });
      const pieces = [...a.evidence, ...b.evidence].filter((e) => e.skillId === skill && e.score === 1);
      expect(pieces).toHaveLength(2);
      expect(new Set(pieces.map((e) => e.sourceId.split("#")[0])).size).toBe(2);
    }
  });
  test.each([{ tutor: true }, { revealed: true }])(
    "a copied hook gives no creative evidence (%j)",
    async (options) => {
      expect((await attempt("U07.L10", "S7", { code: "copy" }, options)).evidence).toEqual([]);
    },
  );
  test("the server's hint rung limits credit even when the submitted result claims no help", async () => {
    const hint = h.server.deps.services.course.hint("U07.L10", "S7", { reveal: false });
    expect(hint.rung).toBe(1);
    const first = await attempt("U07.L10", "S7", { code: "draft" });
    expect(first.evidence.map((e) => e.score)).toEqual([adjustScore(1, 1, 0)]);
  });
  test("reading a chart, keeping a supplied tune or adding a layer is not an ear test", async () => {
    const roots = await attempt(
      "U17.L04",
      "S6",
      { code: 'bass: note("<f2 d2 bb1 c2 g2 e2 c2 d2>")' },
      { optional: true },
    );
    expect(roots.evidence.some((e) => e.skillId === "B01")).toBe(true);
    expect(roots.evidence.some((e) => e.skillId === "E13")).toBe(false);
    const read = await attempt("U10.L09", "S4", { code: 'mel: n("0 -1 -2 -3")' });
    expect(read.evidence.map((e) => e.skillId)).toEqual(["N07"]);
    const arrange = await attempt("U10.L09", "S5", { code: 'mel: n("0 -1 -2 -3")' }, { optional: true });
    expect(arrange.evidence.some((e) => e.skillId === "E07")).toBe(false);
    const byEar = await attempt("U02.L07", "S5", { code: 'mel: note("e4 d4 c4 ~")' });
    expect(byEar.evidence.some((e) => e.skillId === "E02")).toBe(true);
    expect(familyForLayer(h.server.deps.content, "melody")?.skills.some((s) => s.skill === "E07")).toBe(true);
  });
  test("all hearing skills referenced in a Make still have a direct practice family", () => {
    const { content } = h.server.deps;
    const touched = new Set<string>();
    for (const lesson of real.lessons)
      for (const { exercise: ex } of lesson.steps) {
        if (ex?.kind !== "code-make") continue;
        for (const rule of ex.rubric)
          for (const ref of rule.skills) {
            const id = ref.split("/")[0] ?? "";
            if (content.skill(id)?.kind === "perceptual") touched.add(id);
          }
      }
    expect(touched.size).toBeGreaterThan(0);
    for (const id of touched)
      expect(
        content.familiesOfSkill(id).some((f) => !f.id.startsWith("fam.mix.") && f.kind === "perceptual"),
        id,
      ).toBe(true);
  });
  test("a written tune cannot demonstrate a sung pitch", async () => {
    const typed = await attempt("U00.L02", "S6", { code: 'mel: note("a3")' });
    expect(typed.evidence.some((e) => e.skillId === "V01")).toBe(false);
    const sung = await attempt("U00.L02", "S5", { sung: [{ midi: 57, cents: 3, credit: 1 }] });
    expect(sung.evidence).toMatchObject([{ skillId: "V01", score: 1 }]);
  });
  test("a quiet alternative is not a recorded pitch", async () => {
    const quiet = await attempt(
      "U00.L02",
      "S5",
      { sung: [{ midi: 57, cents: 3, credit: 1 }] },
      { fallback: true },
    );
    expect(quiet.evidence).toEqual([]);
  });
  test("tapping still counts without a microphone", async () => {
    const { services, repos } = h.server.deps;
    repos.profile.patch({ inputKind: "none" });
    const tap = await attempt("U01.L01", "S2", { taps: [0, 0.625, 1.25, 1.875, 2.5, 3.125, 3.75, 4.375] });
    expect(tap.evidence.map((e) => e.skillId)).toEqual(["R01", "E01"]);
    expect(services.mastery.inputOf("R01")?.noMic).toBe(false);
    expect(services.mastery.inputOf("E01")?.noMic).toBe(false);
    expect(services.mastery.inputOf("V01")?.noMic).toBe(true);
  });
  test("a bass transcription cannot teach Oak that the learner sang the bass", () => {
    const { content } = h.server.deps;
    expect(familyForLayer(content, "bass")?.skills.map((s) => s.skill)).toEqual(["E09"]);
    expect(content.familiesOfSkill("E01").every((f) => f.answer === "tap")).toBe(true);
    expect(content.familiesOfSkill("V05").every((f) => f.mic === true)).toBe(true);
  });
  test("mixed reviews never satisfy the melodic dictation level", () => {
    const { repos, services } = h.server.deps;
    const set = (familyId: string, level: number) =>
      repos.srs.saveFamily({
        familyId,
        level,
        promoDay: null,
        categoryStats: {},
        confusion: {},
        blockedRemaining: 0,
        compositeId: null,
        graduatedAt: null,
        updatedAt: h.clock.now().toISOString(),
      });
    const mastered = () => services.mastery.inputOf("E07")?.familyAtMastery;
    expect(mastered()).toBe(false);
    set("fam.mel.dictation", 1);
    set("fam.mix.pitch", 1);
    expect(mastered()).toBe(false);
    set("fam.mel.dictation", 5);
    expect(mastered()).toBe(true);
  });
});

const phrase = (n: number, hit = true) => ({
  sung: Array.from({ length: n }, (_, i) => ({ midi: 60 + i, cents: hit ? 0 : 100, credit: Number(hit) })),
});
const phrases = { parts: [phrase(2), phrase(3)] };
const echo = "U02.L07";
function markCompleted(id: string) {
  const { repos, services } = h.server.deps;
  repos.lessons.saveProgress({ ...services.gates.lessonProgress(id), status: "completed" });
}
function review(skillId: "V01" | "E02" | "V02" | "V03", family: string) {
  const { services } = h.server.deps;
  const id = `qa-${h.clock.now().toISOString()}#${family}`;
  const rows = services.mastery.addEvidence([
    { skillId, score: 1, category: null, sourceKind: "srs-set", weight: 1, sourceId: id },
  ]);
  expect(rows).toHaveLength(1);
  services.cando.evaluate({ skills: [skillId], evidence: { kind: "set", id } });
}
const status = (id = "cd.sing.echo") =>
  h.server.deps.services.cando.list().find((c) => c.candoId === id)?.status;
const completeEcho = () =>
  h.server.deps.services.course.complete(
    echo,
    {
      sessionId: null,
      sketchId: "",
      lessonVersion: 1,
      contentHash: "test",
      splitPart: null,
    },
    { sketchOptional: true },
  );

function previousPractice() {
  markCompleted("U00.L02");
  markCompleted("U02.L01");
  for (let day = 0; day < 2; day++) {
    review("E02", "fam.pit.compare");
    review("V01", "fam.pit.match");
    h.clock.advanceDays(1);
  }
}

async function singingPractice(category = "stepwise", level = 1) {
  const familyId = category === "stepwise" ? "fam.mel.echo" : "fam.deg.resolve";
  const result = await practiceSet(familyId, level, () => ({
    category,
    verdict: "hit",
    notes: category === "stepwise" ? 3 : category.split("-").length,
  }));
  expect(result.evidence).toMatchObject([{ skillId: "V03", score: 1 }]);
}

async function practiceSet(
  familyId: string,
  level: number,
  question: (idx: number) => { category: string; verdict: "hit" | "retry" | "show"; notes?: number },
) {
  const root = "/api/drills/sessions";
  const start = await h.json<DrillSession>("POST", root, {
    sessionId: null,
    purpose: "practice",
    familyIds: [familyId],
    warmupItemId: null,
  });
  expect(start.status).toBe(200);
  const trials = Array.from({ length: start.body.trialsPlanned }, (_, idx) => {
    const { category, verdict, notes } = question(idx);
    expect(start.body.openCategories[familyId]).toContain(category);
    const sung = notes ? phrase(notes, verdict === "hit").sung : null;
    return {
      idx,
      familyId,
      seed: idx,
      level,
      category,
      params: {},
      response: {
        answer: sung || verdict === "show" ? null : { choice: ["synthetic"] },
        sung,
        taps: null,
        skipped: false,
      },
      correct: verdict === "hit",
      credit: Number(verdict === "hit"),
      revealed: verdict === "show",
      rtMs: 3000,
      replays: 0,
      centsError: sung ? (verdict === "hit" ? 0 : 100) : null,
      confusion: null,
      at: h.clock.now().toISOString(),
    };
  });
  const path = `${root}/${start.body.id}`;
  expect((await h.req("POST", `${path}/trials`, { trials })).status).toBe(200);
  const fixes = trials
    .filter((t) => !t.correct && !t.revealed)
    .map((t) => ({
      ...t,
      credit: 1,
      correct: true,
      retries: 1,
      response: t.response.sung ? { ...t.response, ...phrase(t.response.sung.length) } : t.response,
    }));
  if (fixes.length) expect((await h.req("POST", `${path}/trials`, { trials: fixes })).status).toBe(200);
  const result = await h.json<DrillFinish>("POST", `${path}/finish`);
  expect(result.status).toBe(200);
  return result.body;
}

test("in a mixed meter review, reveals for an optional skill leave the core skill day intact", async () => {
  for (const id of ["U01.L08", "U13.L04", "R2.L01", "R2.L02"]) markCompleted(id);
  const core = "cd.hear.meter";
  const side = "cd.hear.odd-grooves";
  const play = async (reveal: boolean) =>
    practiceSet("fam.rhy.meter", 5, (i) => ({
      category: i < 3 ? (i % 2 ? "3/4" : "4/4") : i % 2 ? "5/4" : "7/8",
      verdict: reveal && i >= 4 ? "show" : "hit",
    }));
  await play(false);
  expect(status(core)).toBe("emerging");
  expect(status(side)).toBe("emerging");
  h.clock.advanceDays(1);
  expect((await play(true)).meanCredit).toBeCloseTo(4 / 6);
  expect(status(core)).toBe("solid");
  expect(status(side)).toBe("emerging");
  h.clock.advanceDays(1);
  await practiceSet("fam.rhy.odd-grouping", 1, (i) => ({
    category: i % 2 ? "5/4:2+3" : "5/4:3+2",
    verdict: "hit",
  }));
  expect(status(side)).toBe("solid");
});

test("a sight-singing correction and repeated weak practice still need a separate successful day", async () => {
  const id = "U03.L09";
  const claim = "cd.sing.sight";
  const { repos, services } = h.server.deps;
  repos.lessons.saveProgress({ ...services.gates.lessonProgress(id), status: "in_progress" });
  await attempt(id, "S5", phrase(8, false), { fail: true });
  await attempt(id, "S5", phrase(8));
  markCompleted(id);
  services.cando.evaluate({ sourceId: id, evidence: { kind: "lesson", id } });
  expect(status(claim)).toBe("emerging");
  const play = (hits: number) =>
    practiceSet("fam.mel.sight", 1, (i) => ({
      category: "stepwise",
      verdict: i < hits ? "hit" : "retry",
      notes: 4,
    }));
  for (const hits of [1, 2]) {
    h.clock.advanceDays(1);
    expect((await play(hits)).meanCredit).toBe(hits / 4);
    expect(status(claim)).toBe("emerging");
  }
  h.clock.advanceDays(1);
  await play(4);
  expect(status(claim)).toBe("solid");
  const earned = repos.cando.history(claim);
  h.clock.advanceDays(1);
  await play(0);
  expect(repos.cando.history(claim)).toEqual(earned);
  expect(repos.mastery.evidenceOf("V04").map((e) => e.score)).toEqual([0, 1, 0.25, 0.5, 1, 0]);
});

test("Quiet after two days of note matching keeps the listening claim and progression, without a sung phrase", async () => {
  previousPractice();
  const { repos, services } = h.server.deps;
  repos.profile.patch({ quiet: true, inputKind: "none" });
  const at = h.clock.now().toISOString();
  repos.checkpoints.start("U01.CP", 1, at, []);
  repos.checkpoints.finish("U01.CP", 1, {
    finishedAt: at,
    score: 1,
    passed: true,
    softPass: false,
    perSkill: [],
    detail: null,
  });
  expect(services.gates.lessonStatus("U02.L08")).toBe("locked");
  const prior = repos.mastery.evidenceOf("V01");
  const result = await attempt(
    echo,
    "S4",
    { parts: [{ skipped: true }, { skipped: true }] },
    { fallback: true },
  );
  expect(result.evidence.some((e) => e.skillId === "V01")).toBe(false);
  expect((await completeEcho()).progress.status).toBe("completed");
  expect(services.gates.lessonStatus("U02.L08")).toBe("available");
  expect(status("cd.hear.higher-lower")).toBe("solid");
  expect(repos.mastery.evidenceOf("V01")).toEqual(prior);
  expect(status()).toBeUndefined();
  repos.profile.patch({ quiet: false, inputKind: "builtin" });
  markCompleted("U03.L03");
  review("V03", "fam.int.sing");
  expect(status()).toBeUndefined();
  markCompleted("U03.L10");
  await singingPractice();
  expect(status()).toBe("solid");
});

test("two successful phrases can accompany a failed practice note without changing either grade", async () => {
  previousPractice();
  const { repos } = h.server.deps;
  await attempt(echo, "S2", phrase(1));
  await attempt(echo, "S2", phrase(1), { fail: true });
  await attempt(echo, "S4", phrases, { partScores: [1, 1] });
  await completeEcho();
  expect(status()).toBe("solid");
  expect(repos.lessons.attemptsOfStep(echo, "S2")).toMatchObject([
    { practice: false, score: 1, passed: true },
    { practice: true, score: 0, passed: false },
  ]);
  expect(repos.mastery.evidenceOf("V01").map((e) => e.score)).toEqual([1, 1, 1, 1]);
  const history = repos.cando.history("cd.sing.echo");
  h.clock.advanceDays(1);
  markCompleted("U03.L03");
  markCompleted("U03.L10");
  await singingPractice();
  expect(status()).toBe("solid");
  expect(repos.cando.history("cd.sing.echo")).toEqual(history);
});

test.each([
  [1, 0.8],
  [1, 0],
])("a weak or missed phrase with scores %f and %f cannot hide in the mean", async (a, b) => {
  previousPractice();
  const take = b ? phrases : { parts: [phrase(2), { skipped: true }] };
  await attempt(echo, "S4", take, { score: b ? 0.9 : 1, partScores: [a, b] });
  await completeEcho();
  expect(status()).toBe("emerging");
  const { repos, services } = h.server.deps;
  repos.lessons.saveProgress({ ...services.gates.lessonProgress("U03.L10"), status: "in_progress" });
  h.clock.advanceDays(1);
  await attempt("U03.L10", "S4", phrase(4));
  expect(status()).toBe("solid");
  expect(repos.lessons.attemptsOfStep(echo, "S4")[0]?.result?.partScores).toEqual([a, b]);
});

test("no non-vocal achievement needs a microphone, and Quiet-only study never implies a sung take", () => {
  const { repos, services, content } = h.server.deps;
  repos.profile.patch({ quiet: true, inputKind: "none" });
  for (const def of real.canDos) {
    if (def.area === "sing") markCompleted(def.source);
    else
      expect(
        def.skills.some((id) => content.skill(id)?.category === "voice"),
        def.id,
      ).toBe(false);
  }
  markCompleted("U02.L01");
  review("E02", "fam.pit.compare");
  h.clock.advanceDays(1);
  review("E02", "fam.pit.compare");
  services.cando.evaluate({ evidence: { kind: "lesson", id: echo } });
  expect(status("cd.hear.higher-lower")).toBe("solid");
  expect(services.cando.list().filter((row) => row.candoId.startsWith("cd.sing."))).toEqual([]);
});
test("singing intervals cannot stand in for degree singing and leading neighbours home", () => {
  for (const id of ["U03.L02", "U03.L03", "U03.L08"]) markCompleted(id);
  for (let day = 0; day < 2; day++) {
    review("V02", "fam.deg.sing");
    review("V03", "fam.int.sing");
    h.clock.advanceDays(1);
  }
  expect(status("cd.sing.neighbours")).toBeUndefined();
  expect(status("cd.sing.degrees")).toBeUndefined();
  review("V03", "fam.deg.sing");
  expect(status("cd.sing.degrees")).toBe("solid");
  expect(status("cd.sing.neighbours")).toBeUndefined();
});

test("the neighbours claim needs both named paths and accepts them in later practice", async () => {
  markCompleted("U03.L03");
  markCompleted("U03.L04");
  await singingPractice("7-1");
  expect(status("cd.sing.neighbours")).toBeUndefined();
  h.clock.advanceDays(1);
  await singingPractice("2-1");
  expect(status("cd.sing.neighbours")).toBe("emerging");
  h.clock.advanceDays(1);
  await singingPractice("4-3-2-1", 3);
  expect(status("cd.sing.neighbours")).toBe("solid");
});

test("a silent resolution preserves the ear answer, the due voice card and the neighbours claim", async () => {
  const { repos, srs } = h.server.deps;
  const familyId = "fam.deg.fet-major";
  const voice = "fam.deg.resolve";
  const claim = "cd.sing.neighbours";
  repos.profile.patch({ quiet: false, inputKind: "builtin" });
  for (const id of ["U03.L03", "U03.L04"]) markCompleted(id);
  const unlock = real.families.find((f) => f.id === voice)?.unlock.lesson;
  if (!unlock) throw new Error("Missing resolution family");
  await srs()?.seedLesson(unlock);
  h.clock.advanceDays(7);
  const card = repos.srs.card(voice);
  expect(card?.card.status).toBe("active");
  const run = async (voiced: boolean) => {
    const path = "/api/drills/sessions";
    const start = await h.json<DrillSession>("POST", path, {
      sessionId: null,
      purpose: "practice",
      familyIds: [familyId],
      warmupItemId: null,
    });
    expect(start.status).toBe(200);
    const set = `${path}/${start.body.id}`;
    const trials = [2, 4].map((degree, idx) => ({
      idx,
      familyId,
      seed: idx,
      level: 1,
      category: `deg.${degree}`,
      params: {},
      response: { answer: null, taps: null, sung: null, skipped: false },
      credit: 1,
      correct: true,
      rtMs: 2000,
      replays: 0,
      confusion: null,
      centsError: null,
      at: h.clock.now().toISOString(),
      sungResolution: {
        path: Array.from({ length: degree }, (_, i) => String(degree - i)),
        order: "play-first",
        notes: voiced
          ? phrase(degree).sung
          : Array.from({ length: degree }, () => ({ midi: null, cents: null, credit: 0 })),
        credit: voiced ? 1 : 0,
        passed: voiced,
        skipped: false,
        quiet: false,
        tolCents: 50,
      },
    }));
    expect((await h.req("POST", `${set}/trials`, { trials })).status).toBe(200);
    const result = await h.json<DrillFinish>("POST", `${set}/finish`);
    expect(result.status).toBe(200);
    expect(result.body.meanCredit).toBe(1);
    return result.body;
  };
  const silent = await run(false);
  expect(silent.evidence.some((e) => e.sourceId.endsWith(`#${voice}`))).toBe(false);
  expect(silent.reviews.some((r) => r.cardId === voice)).toBe(false);
  expect(repos.srs.card(voice)).toEqual(card);
  expect(status(claim)).toBeUndefined();
  const heard = await run(true);
  expect(heard.evidence.some((e) => e.sourceId.endsWith(`#${voice}`))).toBe(true);
  expect(heard.reviews.filter((r) => r.cardId === voice)).toHaveLength(1);
  expect(status(claim)).toBe("emerging");
});

test("the ledger waits for a performance and two days on every part of a combined claim", async () => {
  const { repos } = h.server.deps;
  markCompleted("U00.L02");
  markCompleted("U02.L01");
  review("E02", "fam.pit.compare");
  h.clock.advanceDays(1);
  review("E02", "fam.pit.compare");
  expect(status()).toBeUndefined();
  await attempt(echo, "S2", phrase(1), { fail: true });
  await attempt(echo, "S4", phrases, { partScores: [1, 1] });
  await completeEcho();
  expect(status()).toBe("emerging");
  review("V01", "fam.pit.match");
  expect(status()).toBe("emerging");
  h.clock.advanceDays(1);
  review("V01", "fam.pit.match");
  expect(status()).toBe("solid");
  expect(repos.lessons.attemptsOfStep(echo, "S2")[0]?.passed).toBe(false);
  expect(repos.mastery.evidenceOf("V01").map((e) => e.score)).toEqual([0, 1, 1, 1]);
});

describe("direct performance behind a playing claim", () => {
  for (const [claim, id, first, second, make] of [
    ["cd.code.polyrhythm", "R2.L04", ["R2.L03", "S4"], ["R2.L04", "S5"], "S6"],
    ["cd.code.coltrane-changes", "J5.L05", ["J5.L03", "S5"], ["J5.L04", "S2"], "S4"],
    ["cd.code.first-loop", "U00.L01", ["U00.L02", "S2"], ["U00.L02", "S4"], "S5"],
  ] as const) {
    for (const help of [false, true])
      test(`${claim} needs an independent Make even after two days of identification (tutor ${help})`, async () => {
        const { repos, services } = h.server.deps;
        for (const source of [id, first[0], second[0]])
          repos.lessons.saveProgress({ ...services.gates.lessonProgress(source), status: "in_progress" });
        const send = async (lesson: string, step: string, tutor = false) => {
          const ex = services.course.step(lesson, step).exercise;
          if (!ex) throw Error(step);
          const parts = ex.kind === "all" ? ex.parts : [ex];
          const responses = parts.map((p) => {
            const pass = p.tests.find((t) => t.expect === "pass");
            if (!pass) throw Error(step);
            return pass.response;
          });
          const response = ex.kind === "all" ? { parts: responses } : responses[0];
          await attempt(lesson, step, response as StepAttemptCreate["response"], { tutor });
        };
        await send(first[0], first[1]);
        h.clock.advanceDays(1);
        await send(second[0], second[1]);
        await send(id, make, help);
        repos.lessons.saveProgress({
          ...services.gates.lessonProgress(id),
          status: "completed",
          completedAt: h.clock.now().toISOString(),
        });
        const status = () => {
          services.cando.evaluate({ sourceId: id, evidence: { kind: "lesson", id } });
          return repos.cando.history(claim).at(-1)?.status;
        };
        expect(status()).toBe(help ? "emerging" : "solid");
      });
  }
});

test("onboarding saves a sketch without a grade and the next independent Make can demonstrate loop editing", async () => {
  const { services, repos } = h.server.deps;
  await services.onboarding.put({ finished: true });
  expect(repos.lessons.attemptsOfStep("U00.L01", "S5")).toHaveLength(0);
  const status = () => services.cando.list().find((c) => c.candoId === "cd.code.first-loop")?.status;
  await attempt("U00.L02", "S2", { answer: { choice: ["a"] } });
  h.clock.advanceDays(1);
  await attempt("U00.L02", "S4", { answer: { choice: ["b"] } });
  expect(status()).toBe("emerging");
  await attempt("U00.L02", "S6", { code: 'mel: n("0 2 4 0").scale("C4:major")' });
  expect(status()).toBe("solid");
});
