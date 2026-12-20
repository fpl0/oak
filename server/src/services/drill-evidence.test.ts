import { beforeAll, expect, test } from "bun:test";
import type { DrillFinish, DrillSession, DrillTrialRecord } from "@oak/api";
import { skillOf } from "@oak/content-kit";
import { bindFamily, DEFAULT_PROFILE, focusSeed, generateTrial, repairSkill, trialSkills } from "@oak/drills";
import { ContentIndex } from "../content/index.ts";
import { realCourse } from "../testing/course.ts";
import { harness } from "../testing/harness.ts";
import { canScheduleRepair } from "./checkpoint-repair.ts";
import { drillEvidence } from "./drill-evidence.ts";
import { evidenceWeight } from "./mastery.ts";

let content: ContentIndex;
beforeAll(async () => {
  content = new ContentIndex(await realCourse());
});

function get(id: string) {
  const f = content.family(id);
  if (!f) throw Error(id);
  return f;
}

function mark(id: string, category: string, credit = 1, seed = 1): DrillTrialRecord {
  const f = get(id);
  const level = f.levels.findIndex((l) => l.categories.includes(category)) + 1;
  if (!level) throw Error(`${id} ${category}`);
  const trial = generateTrial(
    bindFamily(f),
    { index: 0, family: f.id, category, level, seed },
    DEFAULT_PROFILE,
    f.categories.map((c) => c.id),
  );
  return {
    idx: 0,
    familyId: f.id,
    category: trial.category,
    seed,
    level,
    params: trial.params,
    response: { answer: trial.expected, taps: null, sung: null, skipped: false },
    credit,
    correct: credit === 1,
    rtMs: 2000,
    replays: 0,
    confusion: null,
    centsError: null,
    at: "2026-11-11T12:01:00.000Z",
  };
}
const scales = "fam.key.scale-spell";
const rows = (id: string, ...marks: DrillTrialRecord[]) =>
  drillEvidence(content, get(id), marks, "srs", "set");

test("every declared target exists and can be generated with its real skill, even within a mixed spelling category", () => {
  for (const f of content.source.families) {
    for (const c of f.categories) {
      if (!c.skill) continue;
      const skill = skillOf(c.skill);
      expect(content.skill(skill)).not.toBeNull();
      expect(content.familiesOfSkill(skill).map((f) => f.id)).toContain(f.id);
      const level = f.levels.findIndex((l) => l.categories.includes(c.id)) + 1;
      for (const seed of [1, 5, 21]) {
        const trial = mark(f.id, c.id, 1, focusSeed(f, level, c.id, seed));
        expect(trialSkills(f, trial.category, trial.params)).toContain(c.skill);
      }
    }
  }
});

test("sight reading a tied or dotted figure exercises its written and rhythmic skills together", () => {
  const id = "fam.rhy.read";
  const plain = mark(id, "quarters");
  const tied = mark(id, "tied");
  const dotted = mark(id, "dotted", 0);
  expect(rows(id, plain).map((r) => r.skillId)).toEqual(["N01"]);
  const marks = rows(id, plain, tied, dotted);
  expect(marks.map((r) => r.skillId)).toEqual(["N01", "N08", "R09"]);
  for (const id of ["N08", "R09"]) {
    const r = marks.find((x) => x.skillId === id);
    expect(r?.weight).toBeCloseTo(1 / 6);
    expect(r?.score).toBe(0.5);
  }
  expect(
    rows(id, { ...tied, revealed: true }, { ...dotted, response: { ...dotted.response, skipped: true } }),
  ).toEqual([]);
  const dict = "fam.rhy.dictation";
  for (const fig of ["dotted", "syncopation"]) {
    const written = mark(dict, fig);
    expect(written.params.ui).toBe("staff-input");
    expect(rows(dict, written).map((r) => r.skillId)).toEqual(["E14", "N08"]);
  }
  expect(rows(dict, mark(dict, "triplets")).map((r) => r.skillId)).toEqual(["E14"]);
});

test("bass dictation credits only sounded moves, using first-answer note marks at both ends", () => {
  const id = "fam.har.bass";
  const t = mark(id, "lines");
  const line = (moves: string[], hits: boolean[]) => ({
    ...t,
    params: { ...t.params, moves, bassHits: hits },
    credit: hits.filter(Boolean).length / hits.length,
  });
  const a = rows(
    id,
    line(["fifth", "approach", "octave", "approach"], [true, true, true, false, true, true, true, true]),
  );
  expect(a.map((x) => [x.skillId, x.score])).toEqual([
    ["E09", 7 / 8],
    ["B02", 1],
    ["B03", 0.5],
  ]);
  const b = rows(
    id,
    line(["approach", "octave", "approach", "octave"], [true, true, false, true, true, true, true, true]),
  );
  expect(b.map((x) => [x.skillId, x.score])).toEqual([
    ["E09", 7 / 8],
    ["B03", 0.5],
  ]);
  // A repeated degree cannot tell an octave from a repeated root.
  expect(rows(id, line(["octave"], [true, true])).map((x) => x.skillId)).toEqual(["E09"]);
  expect(rows(id, mark(id, "minor")).map((x) => x.skillId)).toEqual(["E09"]);
  // Older partial sets don't show which movements were missed.
  expect(rows(id, { ...t, credit: 0.75 }).map((x) => x.skillId)).toEqual(["E09"]);
  expect(rows(id, { ...t, revealed: true })).toEqual([]);
});

test("scores and category bonuses belong to the concept actually practised", () => {
  const h = mark(scales, "harmonic-minor", 0);
  const m = mark(scales, "melodic-minor");
  const mixed = rows(
    scales,
    h,
    h,
    m,
    { ...h, revealed: true },
    { ...m, response: { ...m.response, skipped: true } },
  );
  expect(mixed.map((r) => [r.skillId, r.score])).toEqual([
    ["S07", 0],
    ["S08", 1],
  ]);
  const base = evidenceWeight("srs-set");
  expect(mixed[0]?.weight).toBeCloseTo(0.5 * ((base * 2) / 3 + evidenceWeight("srs-set", 1) - base));
  expect(mixed[1]?.weight).toBeCloseTo((0.5 * base) / 3);
  expect(rows(scales, { ...h, category: "retired" })).toEqual([]);
  const seq = mark("fam.code.mini", "seq");
  expect(rows(seq.familyId, seq)).toMatchObject([{ skillId: "R03", category: "R03/code.mini.seq" }]);
  expect(rows(seq.familyId, seq, mark(seq.familyId, "repeat"))).toMatchObject([
    { skillId: "R03", category: null },
  ]);
});

test("sounds, notation and harmony are specific to the stimulus, including the quality behind a random triad", () => {
  for (const [id, cat, skill] of [
    ["fam.int.in-key", "i8", "P01"],
    ["fam.int.in-key", "i3", "E06"],
    ["fam.jzz.ii-v", "minor-ii-V", "J06"],
    ["fam.jzz.ii-v", "locate", "J05"],
    ["fam.rhy.meter", "7/8", "R16"],
    ["fam.rhy.meter", "6/8", "R11"],
    ["fam.not.read", "lead-sheet", "N07"],
    ["fam.chd.spell", "sevenths", "C07"],
    ["fam.jzz.guide", "v7-i-voice", "J07"],
  ] as const)
    expect(rows(id, mark(id, cat)).map((r) => r.skillId)).toEqual([skill]);
  const heard = new Set<string>();
  for (let seed = 0; seed < 32; seed++) {
    const t = mark("fam.chd.spell", "triads", 1, seed);
    const skill = ["aug", "dim"].includes(String(t.params.quality)) ? "C03" : "C02";
    heard.add(skill);
    expect(rows(t.familyId, t).map((e) => e.skillId)).toEqual([skill]);
    const changes = mark("fam.snd.params", "two-changes", 1, seed);
    const expected = Array.from(
      new Set(
        changes.response.answer?.choice?.map((x) =>
          ["room", "delay"].includes(x) ? "D05" : ["slow-attack", "long-release"].includes(x) ? "D04" : "D03",
        ),
      ),
    ).sort();
    expect(
      rows(changes.familyId, changes)
        .map((e) => e.skillId)
        .sort(),
    ).toEqual(expected);
  }
  expect(heard.size).toBe(2);
  const sung = mark("fam.jzz.guide", "sing-3-7");
  expect(rows(sung.familyId, sung, { ...sung, modality: "quiet" })).toEqual([]);
});

test("hearing the reverb but missing the release separates the two skills", () => {
  const t = mark("fam.snd.params", "two-changes", 0, 3);
  expect(t.response.answer?.choice).toEqual(["room", "long-release"]);
  const partial = { ...t, response: { ...t.response, answer: { choice: ["room", "resonance"] } } };
  expect(rows(t.familyId, partial).map((r) => [r.skillId, r.score])).toEqual([
    ["D04", 0],
    ["D05", 1],
  ]);
  const same = mark("fam.snd.params", "two-changes", 0, 1);
  expect(same.response.answer?.choice).toEqual(["resonance", "darker"]);
  const oneFilter = { ...same, response: { ...t.response, answer: { choice: ["brighter", "resonance"] } } };
  expect(rows(t.familyId, oneFilter).map((r) => [r.skillId, r.score])).toEqual([["D03", 0.5]]);
});

test("two missed scales can share one active card and only the assigned, attempted skill spends a set", async () => {
  const h = await harness({ content: content.source });
  try {
    const { services, repos, srs } = h.server.deps;
    const complete = (id: string) =>
      repos.lessons.saveProgress({ ...services.gates.lessonProgress(id), status: "completed" });
    for (const id of ["U03.L01", "U03.L07", "U10.L01", "U10.L06"]) complete(id);
    await srs()?.seedLesson("U03.L01");
    const now = h.clock.now().toISOString();
    repos.srs.setCardStatus(scales, "active", now);
    expect(canScheduleRepair(get(scales), repos, true, "S07")).toBe(true);
    expect(canScheduleRepair(get(scales), repos, true, "S08")).toBe(false);
    complete("U10.L08");
    repos.checkpoints.setRepairs(
      "U10.CP",
      ["S07", "S08"].map((skillId) => ({ skillId, familyId: scales, sets: 1 })),
      now,
    );
    const outstanding = () => repos.checkpoints.repairs().map((r) => r.skillId);
    const set = async (skill: string, records: DrillTrialRecord[]) => {
      const { body } = await h.json<DrillSession>("POST", "/api/drills/sessions", {
        sessionId: null,
        purpose: "repair",
        familyIds: [scales],
        warmupItemId: null,
      });
      expect(repairSkill(body.focus[scales])).toBe(skill);
      expect(body.levels[scales]).toBe(3);
      const path = `/api/drills/sessions/${body.id}`;
      const post = await h.json("POST", `${path}/trials`, {
        trials: records.map((r, idx) => ({ ...r, idx, at: now })),
      });
      expect(post.status).toBe(200);
      const finish = () => h.json<DrillFinish>("POST", `${path}/finish`);
      const result = await finish();
      expect(result.status).toBe(200);
      expect((await finish()).body.evidence).toEqual([]);
      return result.body.evidence.map((e) => e.skillId);
    };
    const h7 = mark(scales, "harmonic-minor", 0);
    const m = mark(scales, "melodic-minor");
    expect(await set("S07", [{ ...h7, revealed: true }, m])).toEqual(["S08"]);
    expect(outstanding()).toEqual(["S07", "S08"]);
    expect(await set("S07", [h7, m])).toEqual(["S07", "S08"]);
    expect(outstanding()).toEqual(["S08"]);
    expect(await set("S08", [m])).toEqual(["S08"]);
    expect(outstanding()).toEqual([]);
    expect(repos.mastery.evidenceOf("S07").map((e) => e.score)).toEqual([0]);
    expect(repos.mastery.evidenceOf("S08")).toHaveLength(3);
    expect(repos.mastery.evidenceOf("S01")).toEqual([]);
  } finally {
    await h.close();
  }
});
