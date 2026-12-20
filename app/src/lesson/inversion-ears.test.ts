import { expect, test } from "bun:test";
import type { Exercise, GradeResult } from "@oak/api";
import { ExerciseSchema } from "@oak/content-kit/zod";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, generateTrial } from "@oak/drills";
import { evalHeadless } from "@oak/grader/testing";
import lesson from "../../../content/core/U05/L05/lesson.ts";
import { earAfterAnswer } from "../drills/listen.ts";
import { shapeOf, summaryOf, viewFor } from "./feedback.ts";

test("the listening observation belongs to both finished loops and describes the bass actually heard", async () => {
  const ex = lesson.steps.find((s) => s.id === "S1")?.exercise;
  if (ex?.kind !== "listen") throw new Error("Missing two-loop comparison");
  expect(ExerciseSchema.parse(ex)).toMatchObject({ showObservationByEar: true });
  const bass = [];
  for (const item of ex.items) {
    const take = await evalHeadless(item.code, item.bars);
    bass.push(
      [0, 1, 2].map((b) =>
        Math.min(
          ...take.events
            .filter((e) => Math.floor(e.onset) === b && e.midi != null)
            .map((e) => Number(e.midi)),
        ),
      ),
    );
  }
  expect(bass).toEqual([
    [60, 59, 57],
    [60, 55, 57],
  ]);
});

test("inversion replays use the three distinct voices and the upper pair, excluding the bass doubling", () => {
  const id = "fam.chd.inversion";
  const f = createRegistry(FAMILIES, []).family(id);
  for (const category of ["root", "first"]) {
    for (let seed = 0; seed < 32; seed++) {
      const trial = generateTrial(f, { family: id, index: 1, category, level: 1, seed }, DEFAULT_PROFILE, [
        "root",
        "first",
      ]);
      const notes = trial.events
        .filter((e) => e.track === "chords")
        .map((e) => Number(e.midi))
        .sort((a, b) => a - b);
      expect(notes).toHaveLength(4);
      expect(Number(notes[3]) - Number(notes[0])).toBe(12);
      const review = earAfterAnswer(trial);
      expect(review.alone?.label).toBe("Low to high");
      expect(review.alone?.plan.events.map((e) => e.value.note)).toEqual(notes.slice(0, 3));
      expect(review.inversion?.bass.plan.events.map((e) => e.value.note)).toEqual(notes.slice(0, 1));
      expect(review.inversion?.upper.plan.events.map((e) => e.value.note)).toEqual(notes.slice(1, 3));
      const distance = Number(notes[2]) - Number(notes[1]);
      expect(category === "root" ? [3, 4] : [5]).toContain(distance);
      for (const clip of [review.alone, review.inversion?.upper, review.inversion?.bass]) {
        expect(clip?.plan.events[0]?.at).toBe(0);
        for (const e of clip?.plan.events ?? []) {
          expect(e.value.s).toBe("piano");
          expect(e.dur + Number(e.value.release)).toBeLessThan(0.7);
        }
      }
    }
  }
  const later = generateTrial(
    f,
    { family: id, index: 1, category: "second", level: 2, seed: 1 },
    DEFAULT_PROFILE,
    ["root", "first", "second"],
  );
  expect(earAfterAnswer(later).inversion).toBeUndefined();
});

test("a miss suggests the actual controls and the changing upper gap", () => {
  const ex = lesson.steps.find((s) => s.id === "S5")?.exercise as Exercise;
  const r = {
    status: "fail",
    score: 0,
    dims: {},
    diagnostics: [{ id: "id.wrong", severity: "error", params: {} }],
    messages: [],
  } as unknown as GradeResult;
  const cue = summaryOf(
    viewFor(r, 0, false, () => ""),
    r,
    shapeOf(ex),
  );
  expect(cue).toContain("Low to high");
  expect(cue).toContain("Upper gap");
  expect(cue).toContain("4th");
});
