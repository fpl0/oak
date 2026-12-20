import { expect, test } from "bun:test";
import { type CodeRange, type Exercise, flattenExercise, stripMarkers } from "@oak/content-kit";
import { capstones } from "../capstones.ts";
import { loadCheckpointFiles, loadLessons } from "../lib/load.bun.ts";

// `packages/strudel` is a browser-only package excluded from `tsconfig.server.json`; load the real
// `draftRanges` dynamically so server typecheck stays DOM-free while runtime tests the live implementation.
const EDITABLE_DRAFT_PATH = "../../packages/strudel/src/editable-draft.ts";
type DraftRangesFn = (starter: string, ranges: readonly CodeRange[], draft: string) => CodeRange[] | null;

function hasEditOnlyRegions(ex: Exercise): boolean {
  if ("constraints" in ex && ex.constraints?.some((c) => c.c === "edit-only-regions")) return true;
  if ("answer" in ex && ex.answer && typeof ex.answer === "object" && "constraints" in ex.answer) {
    return ex.answer.constraints?.some((c) => c.c === "edit-only-regions") ?? false;
  }
  return false;
}

function starterOf(ex: Exercise): string | null {
  if ("code" in ex && ex.code && typeof ex.code === "object" && "starter" in ex.code) {
    return ex.code.starter;
  }
  if ("answer" in ex && ex.answer && typeof ex.answer === "object" && ex.answer.ui === "code") {
    return ex.answer.starter;
  }
  return null;
}

function solutionsOf(ex: Exercise): readonly string[] {
  if ("reference" in ex && ex.reference && typeof ex.reference === "object" && "solutions" in ex.reference) {
    return ex.reference.solutions;
  }
  return [];
}

test("every edit-only-regions exercise with ⟪...⟫ unlocks all reference solutions and passing tests in CodeMirror", async () => {
  const { draftRanges } = (await import(EDITABLE_DRAFT_PATH)) as { draftRanges: DraftRangesFn };
  const { lessons, errors: lessonErrors } = await loadLessons();
  const { defs: checkpoints, errors: cpErrors } = await loadCheckpointFiles();
  expect(lessonErrors).toEqual([]);
  expect(cpErrors).toEqual([]);

  const items: { where: string; ex: Exercise }[] = [];
  for (const l of lessons) {
    if (l.sample) continue;
    for (const s of l.def.steps) {
      if (!s.exercise) continue;
      for (const ex of flattenExercise(s.exercise)) {
        items.push({ where: `${l.def.id}/${s.id}/${ex.id}`, ex });
      }
    }
  }
  for (const cp of checkpoints) {
    for (const authored of cp.authored) {
      for (const ex of flattenExercise(authored)) {
        items.push({ where: `${cp.id}/${ex.id}`, ex });
      }
    }
    if (cp.make) {
      for (const ex of flattenExercise(cp.make)) {
        items.push({ where: `${cp.id}/${ex.id}`, ex });
      }
    }
  }
  for (const cap of capstones) {
    if (!cap.brief) continue;
    for (const ex of flattenExercise(cap.brief)) {
      items.push({ where: `${cap.id}/${ex.id}`, ex });
    }
  }

  let checked = 0;
  const failures: string[] = [];

  for (const { where, ex } of items) {
    if (!hasEditOnlyRegions(ex)) continue;
    const rawStarter = starterOf(ex);
    if (!rawStarter) continue;
    const { code: clean, editable } = stripMarkers(rawStarter);
    if (!editable || editable.length === 0) continue;

    checked += 1;
    const solutions = solutionsOf(ex);
    for (const [i, sol] of solutions.entries()) {
      if (draftRanges(clean, editable, sol) === null) {
        failures.push(`${where} reference.solutions[${i}] rejected by draftRanges`);
      }
    }
    for (const t of ex.tests ?? []) {
      if (t.expect !== "pass") continue;
      if (!("code" in t.response) || typeof t.response.code !== "string") continue;
      if (draftRanges(clean, editable, t.response.code) === null) {
        failures.push(`${where} passing test "${t.name}" rejected by draftRanges`);
      }
    }
  }

  expect(checked).toBeGreaterThan(0);
  expect(failures).toEqual([]);
});
