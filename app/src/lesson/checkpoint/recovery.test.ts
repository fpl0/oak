import { expect, test } from "bun:test";
import type { CheckpointOutcome } from "@oak/api";
import { ContentIndex } from "../../../../server/src/content/index.ts";
import { loadContent } from "../../../../server/src/content/loader.ts";
import { CONTENT_DIR } from "../../../../server/src/testing/course.ts";
import { nextStep, practiceLesson, practiceLine, practiceRows, practiceStep } from "./recovery.ts";

test("every gated skill, including those without drills, has a reachable exercise at its checkpoint", async () => {
  const source = await loadContent({ contentDir: CONTENT_DIR });
  const course = new ContentIndex(source);
  const routes = new Map<string, string>();
  const guided = new Set<string>();
  for (const cp of source.syllabus.checkpoints) {
    // Includes only completed lessons. Later tracks, the second Jazz checkpoint and later units are locked.
    const completed = new Set<string>(course.lessonsCovered(cp.id));
    for (const skillId of cp.gated) {
      const lesson = practiceLesson(source.syllabus, completed, cp.id, skillId);
      const def = lesson && course.lessonDef(lesson.id);
      if (!def) throw new Error(`${cp.id} / ${skillId} has no completed lesson`);
      const step = practiceStep(def, skillId);
      if (!step?.exercise) throw new Error(`${cp.id} / ${skillId} has no task in ${def.id}`);
      expect(completed.has(def.id)).toBe(true);
      expect(step.id).toMatch(/^S\d+$/);
      expect(!!step.optional).toBe(false);
      expect(step.exercise.skills.some((s) => s.skill.split("/")[0] === skillId)).toBe(true);
      expect(["sing", "listen", "code-make", "compose-brief", "all", "generator"]).not.toContain(
        step.exercise.kind,
      );
      if (!step.graded) guided.add(skillId);
      routes.set(skillId, `${def.id}/${step.id}`);
    }
  }
  expect(routes.size).toBeGreaterThanOrEqual(121);
  expect(routes.get("D01")).toBe("U02.L06/S5"); // sound design was first heard in U00
  expect(routes.get("D05")).toBe("A1.L04/S4");
  expect(routes.get("F01")).toBe("U07.L06/S3"); // U09's graded version is still locked
  expect(routes.get("J02")).toBe("J2.L02/S3");
  expect(guided).toEqual(new Set(["F01", "J02"]));
  expect(practiceLesson(source.syllabus, new Set(), "U01.CP", "R03")).toBeUndefined();
});

test("the plan distinguishes an immediate revisit from an actual warm-up", () => {
  expect(practiceLine({ skillId: "R03", familyId: null, sets: 0 })).toBe("No warm-up sets scheduled.");
  expect(practiceLine({ skillId: "R03", familyId: null, sets: 2 })).toBe("No warm-up sets scheduled.");
  expect(practiceLine({ skillId: "R03", familyId: "fam.rhy.read", sets: 2 })).toBe(
    "2 short sets queued for warm-ups.",
  );
});

test("the next step names the chosen skill and ignores optional checks", () => {
  const outcome: CheckpointOutcome = {
    cpId: "U01.CP",
    attemptNo: 1,
    score: 0.8,
    passed: false,
    softPass: false,
    softPassOffered: false,
    perSkill: [
      { skillId: "E01", role: "level-setting", items: 2, mean: 0.1, ok: false },
      { skillId: "R03", role: "gating", items: 2, mean: 0.8, ok: true },
    ],
    repairQueue: [{ skillId: "R03", familyId: null, sets: 0 }],
    debts: [],
    opened: [],
    unlocks: [],
  };
  const name = (id: string) => (id === "R03" ? "Beat and rest" : "Listening");
  expect(nextStep(outcome, name)).toContain("85% overall, start with Beat and rest");
  expect(
    nextStep(
      { ...outcome, perSkill: [{ skillId: "R03", role: "gating", items: 2, mean: 0.6, ok: false }] },
      name,
    ),
  ).toContain("Start with Beat and rest");
  expect(nextStep({ ...outcome, repairQueue: [] }, name)).toBeNull();
  expect(nextStep({ ...outcome, softPass: true }, name)).toBeNull();
  expect(practiceRows(outcome)).toEqual([{ skillId: "R03", line: "No warm-up sets scheduled." }]);
});

test("after a soft pass only weak counted skills get optional revisits, without promising queued sets", () => {
  const outcome: CheckpointOutcome = {
    cpId: "U01.CP",
    attemptNo: 3,
    score: 0.52,
    passed: false,
    softPass: true,
    softPassOffered: true,
    perSkill: [
      { skillId: "R03", role: "gating", items: 1, mean: 0.68, ok: false },
      { skillId: "R04", role: "gating", items: 1, mean: 0.36, ok: false },
      { skillId: "R05", role: "gating", items: 1, mean: 0.75, ok: true },
      { skillId: "E01", role: "level-setting", items: 2, mean: 0.1, ok: false },
    ],
    repairQueue: [],
    debts: ["R03", "R04", "E01"],
    opened: [],
    unlocks: [],
  };
  expect(practiceRows(outcome)).toEqual([
    { skillId: "R04", line: null },
    { skillId: "R03", line: null },
  ]);
  expect(practiceRows({ ...outcome, perSkill: outcome.perSkill.slice(2) })).toEqual([]);
  expect(practiceRows({ ...outcome, passed: true, softPass: false })).toEqual([]);
});
