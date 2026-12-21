import { afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import type { DueBatch } from "@oak/api";
import { CatalogAdapter } from "../srs-wiring.ts";
import { realCourse } from "../testing/course.ts";
import { gradeResult, type Harness, harness } from "../testing/harness.ts";

let source: Awaited<ReturnType<typeof realCourse>>;
let h: Harness;
beforeAll(async () => {
  source = await realCourse();
});
beforeEach(async () => {
  h = await harness({ content: source });
});
afterEach(() => h.close());

test("a mixed deck does not assign every card to the leaf that opened the deck", () => {
  const { content, services } = h.server.deps;
  const catalog = new CatalogAdapter(content, services);
  for (const [cardId, skill, parent] of [
    ["fact.snd.control.postgain", "D10", "D03"],
    ["fact.snd.control.attack", "D04", "D03"],
    ["fact.staff.bass.C3", "N04", "N02"],
    ["fact.scale.blues-degrees", "S11", "S05"],
    ["fact.mode.lydian-degree", "S13", "S12"],
    ["fact.jzz.form.rhythm-bars", "J12", "J10"],
    ["fact.rhy.meter.polymeter-3-4", "R17", "R16"],
    ["fact.keysig.order-sharps", "N03", "S04"],
    ["fact.int.spelled-F4-B4", "I03", "I02"],
  ] as const) {
    expect(catalog.fact(cardId)?.skills, cardId).toEqual([skill]);
    expect(content.practiceIds(skill)).toContain(cardId);
    expect(content.practiceIds(parent)).not.toContain(cardId);
  }
  expect(catalog.fact("fact.snd.control.lpf")?.skills).toEqual(["D03"]);
});

const markComplete = (id: string) => {
  const { services, repos } = h.server.deps;
  repos.lessons.saveProgress({
    ...services.gates.lessonProgress(id),
    status: "completed",
    completedAt: h.clock.now().toISOString(),
  });
};

async function reviewDay() {
  const due = await h.json<DueBatch>("GET", "/api/srs/due");
  expect(due.status).toBe(200);
  const cards = due.body.items.flatMap((item) => item.cardIds);
  for (const cardId of cards) {
    const res = await h.req("POST", "/api/srs/review", {
      cardId,
      drillSessionId: null,
      outcome: {
        meanCredit: 1,
        medianRtMs: 1300,
        extraReplays: 0,
        hintRung: 0,
        revealed: false,
        playedLevel: null,
        meanAbsCents: null,
      },
    });
    expect(res.status).toBe(200);
  }
  return cards;
}

test("the earlier bass family cannot supply recall to a yet unavailable skill category", async () => {
  const {
    repos,
    srs,
    services: { mastery },
  } = h.server.deps;
  const id = "fam.har.bass";
  for (const name of ["U06.L05", "U06.L08", "U08.L02"]) markComplete(name);
  await srs()?.seedLesson("U06.L05");
  repos.srs.setCardStatus(id, "active", h.clock.now().toISOString());
  h.clock.advanceDays(1);
  await srs()?.review({
    cardId: id,
    drillSessionId: null,
    outcome: {
      meanCredit: 1,
      medianRtMs: 3000,
      extraReplays: 0,
      hintRung: 0,
      revealed: false,
      playedLevel: 1,
      meanAbsCents: null,
    },
  });
  const linked = (skill: string) => mastery.shadingCards(skill).some((c) => c.cardId === id);
  expect(linked("E09")).toBe(true);
  expect(linked("B02")).toBe(false);
  expect(linked("B03")).toBe(false);
  markComplete("U08.L03");
  expect(linked("B02")).toBe(true);
  expect(linked("B03")).toBe(true);
});

test("hearing bass movements or tapping a score cannot by itself claim independent writing", () => {
  const {
    repos,
    services: { mastery, cando },
  } = h.server.deps;
  for (const id of ["U08.L01", "U08.L02", "U08.L03", "U13.L03"]) {
    markComplete(id);
    cando.evaluate({ sourceId: id, evidence: { kind: "lesson", id } });
  }
  const pairs = [
    ["B01", "cd.write.bass-line"],
    ["B02", "cd.write.bass-line"],
    ["B03", "cd.compose.approach-tones"],
    ["R09", "cd.read.ties-dots"],
    ["N08", "cd.read.ties-dots"],
  ] as const;
  for (let day = 0; day < 2; day++) {
    h.clock.advanceDays(1);
    for (const [skillId] of pairs) {
      const sourceId = `test-${day}#${skillId.startsWith("B") ? "fam.har.bass" : "fam.rhy.read"}`;
      mastery.addEvidence([
        { skillId, category: null, sourceKind: "srs-set", sourceId, weight: 0.5, score: 1 },
      ]);
      cando.evaluate({ skills: [skillId], evidence: { kind: "set", id: sourceId } });
    }
  }
  for (const [, claim] of pairs) expect(repos.cando.history(claim).at(-1)?.status, claim).toBe("emerging");
  h.clock.advanceDays(1);
  for (const [skillId, claim] of pairs.slice(1)) {
    if (skillId === "R09") continue;
    const written = skillId === "N08";
    const sourceId = written ? "test#fam.rhy.dictation" : "test-writing";
    mastery.addEvidence([
      {
        skillId,
        category: null,
        sourceKind: written ? "srs-set" : "rubric-rule",
        sourceId,
        weight: 1,
        score: 1,
      },
    ]);
    cando.evaluate({ skills: [skillId], evidence: { kind: "set", id: sourceId } });
    expect(repos.cando.history(claim).at(-1)?.status, claim).toBe("solid");
  }
});

test("writing alone also needs a reading mark for the combined rhythm claim", () => {
  const {
    repos,
    services: { mastery, cando },
  } = h.server.deps;
  const claim = "cd.read.ties-dots";
  markComplete("U13.L03");
  cando.evaluate({ sourceId: "U13.L03", evidence: { kind: "lesson", id: "U13.L03" } });
  for (let day = 0; day < 2; day++) {
    h.clock.advanceDays(1);
    for (const skillId of ["R09", "N08"] as const) {
      const sourceId = `test-${day}`;
      mastery.addEvidence([
        { skillId, category: null, sourceKind: "rubric-rule", sourceId, weight: 1, score: 1 },
      ]);
      cando.evaluate({ skills: [skillId], evidence: { kind: "set", id: sourceId } });
    }
  }
  expect(repos.cando.history(claim).at(-1)?.status).toBe("emerging");
  mastery.addEvidence([
    {
      skillId: "N08",
      category: null,
      sourceKind: "srs-set",
      sourceId: "new#fam.rhy.read",
      weight: 0.5,
      score: 1,
    },
  ]);
  cando.evaluate({ skills: ["N08"], evidence: { kind: "set", id: "new" } });
  expect(repos.cando.history(claim).at(-1)?.status).toBe("solid");
});

test("written answers alone cannot establish hearing the harmonics", async () => {
  const {
    repos,
    services: { cando },
  } = h.server.deps;
  markComplete("A1.L01");
  markComplete("A1.L02");
  cando.evaluate({ sourceId: "A1.L01", evidence: { kind: "lesson", id: "A1.L01" } });
  for (let day = 0; day < 8; day++) {
    h.clock.advanceDays(1);
    await reviewDay();
  }
  const scores = repos.mastery.evidenceOf("D02");
  expect(new Set(scores.map((e) => e.day)).size).toBeGreaterThanOrEqual(2);
  expect(scores.every((e) => e.sourceKind === "srs-set")).toBe(true);
  expect(repos.cando.history("cd.code.harmonics").at(-1)?.status).toBe("emerging");
});

test("a side lesson taken months before the Sound checkpoint can reach mastery through spaced retrieval", async () => {
  const {
    repos,
    content,
    services: { mastery, course, gates },
  } = h.server.deps;
  const lesson = "A1.L01";
  repos.lessons.saveProgress({ ...gates.lessonProgress(lesson), status: "in_progress" });
  const def = course.lesson(lesson);
  for (const step of def.steps) {
    const ex = step.exercise;
    if (!ex || ex.kind === "listen" || ex.kind === "run-investigate") continue;
    await course.attempt(lesson, step.id, {
      sessionId: null,
      exerciseId: ex.id,
      exerciseVersion: ex.version,
      seriesNo: 0,
      params: null,
      response: { code: "synthetic check" },
      result: gradeResult({
        exerciseId: `${lesson}/${ex.id}`,
        exerciseVersion: ex.version,
        ...(ex.kind === "code-make"
          ? { rubric: ex.rubric.map((rule) => ({ ruleId: rule.id, required: rule.required, ok: true })) }
          : {}),
      }),
      extraReplays: 0,
      activeMs: 2000,
      tutorAssisted: false,
    });
  }
  markComplete(lesson);
  expect(mastery.inputOf("D02")?.evidence.reduce((sum, e) => sum + e.weight, 0)).toBeCloseTo(4);
  expect(await reviewDay()).toHaveLength(0);
  h.clock.advanceDays(1);
  markComplete("A1.L02");
  // Later rehearsals of the same lesson are practice only. Use actual admitted reviews.
  for (let day = 0; day < 150; day++) {
    if (day === 1) markComplete("A1.L03");
    if (day === 2) markComplete("A1.L04");
    if (day === 130) markComplete("A1.L05");
    if (day === 131) markComplete("A1.L06");
    if (day === 132) markComplete("A1.L07");
    h.clock.advanceDays(1);
    await reviewDay();
  }
  expect(repos.mastery.evidenceOf("D02").some((e) => e.sourceKind === "srs-set")).toBe(true);
  expect(repos.cando.history("cd.code.harmonics").at(-1)?.status).toMatch(/solid|strong/);
  for (const id of content.lessonsCovered("A.CP")) if (!gates.lessonCompleted(id)) markComplete(id);
  h.clock.advanceDays(1);
  const items = gates.composeCheckpoint("A.CP", 1, { quiet: false });
  repos.checkpoints.start("A.CP", 1, h.clock.now().toISOString(), items);
  const result = course.checkpointSubmit("A.CP", {
    sessionId: null,
    attemptNo: 1,
    items: items.map((x) => ({
      idx: x.idx,
      response: { code: "synthetic check" },
      score: 1,
      skipped: false,
      result: gradeResult({ exerciseId: "A.CP" }),
    })),
    makeSketchId: null,
    acceptSoftPass: false,
  });
  expect(result.passed).toBe(true);
  const states = () => mastery.map().nodes.find((s) => s.skillId === "D02");
  for (let day = 0; day < 50 && states()?.level !== "mastered"; day++) {
    h.clock.advanceDays(1);
    await reviewDay();
  }
  expect(states()?.level).toBe("mastered");
  const cards = mastery.shadingCards("D02").map((x) => x.cardId);
  expect(cards.length).toBeGreaterThan(0);
  for (const card of cards) {
    expect(mastery.shadingCards("D03").some((x) => x.cardId === card)).toBe(false);
    expect(repos.mastery.evidenceOf("D03").some((x) => x.sourceId.startsWith(`${card}#`))).toBe(false);
  }
});

test("the saved level and map agree on correct and weak returns after a year away", () => {
  const {
    repos,
    services: { mastery },
  } = h.server.deps;
  const skillId = "R04";
  markComplete("U01.L03");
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
  const mapState = () => mastery.map().nodes.find((s) => s.skillId === skillId);
  for (let day = 0; day < 2; day++) {
    h.clock.advanceDays(1);
    mastery.addEvidence(
      [0, 1, 2].map((n) => ({
        skillId,
        score: 1,
        category: null,
        sourceKind: "step" as const,
        weight: 1,
        sourceId: `check-${day}-${n}`,
      })),
    );
  }
  expect(mapState()?.level).toBe("mastered");
  h.clock.advanceDays(359);
  const thinReturn = { skillId, category: null, sourceKind: "srs-set", weight: 0.1 } as const;
  mastery.addEvidence([{ ...thinReturn, sourceId: "correct", score: 1 }]);
  expect(repos.mastery.state(skillId)?.level).toBe("mastered");
  expect(mapState()).toMatchObject({ level: "mastered", D: 1 });
  expect(mapState()?.P).toBeLessThan(0.7);
  h.clock.advanceDays(1);
  mastery.addEvidence([{ ...thinReturn, sourceId: "miss", score: 0 }]);
  expect(repos.mastery.state(skillId)?.level).toBe("learning");
  expect(mapState()?.level).toBe("learning");
  expect(repos.mastery.evidenceOf(skillId)).toHaveLength(8);
});
