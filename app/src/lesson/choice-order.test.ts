import { expect, test } from "bun:test";
import type { Exercise, InvestigateQ } from "@oak/api";
import { loadLessons } from "../../../content/lib/load.bun.ts";
import { answerSpecOf, comparisonCards, partsOf, questionSpec } from "./model.ts";

const lessons = (await loadLessons()).lessons;
test("comparisons keep their own card audio without a duplicate target, genuine reference notes stay", () => {
  const found = new Set<string>();
  const kept = new Set<string>();
  for (const { def } of lessons)
    for (const step of def.steps) {
      if (!step.exercise) continue;
      for (const ex of partsOf(step.exercise)) {
        if (ex.kind !== "identify" || ex.answer.ui !== "choice" || ex.answer.layout !== "audio-cards")
          continue;
        const key = `${def.id} ${step.id}`;
        const cards = comparisonCards(ex);
        if (!cards) {
          kept.add(key);
          continue;
        }
        found.add(key);
        expect(cards.map((c) => [c.id, c.label, c.stimulus.code, c.stimulus.bars])).toEqual(
          ex.answer.options.map((o) => [o.id, o.label, o.audio, o.audioBars]),
        );
        expect(comparisonCards({ ...ex, correct: { choice: [] } })).toEqual(cards);
        expect(comparisonCards({ ...ex, cue: { ...ex.cue, click: true } })).toBeNull();
        expect(comparisonCards({ ...ex, cue: { ...ex.cue, replays: 1 } })).toBeNull();
      }
    }
  expect(found.size).toBeGreaterThan(30);
  expect(found.has("U08.L06 S2")).toBe(true);
  expect(kept.has("U03.L01 S6")).toBe(true);
  expect(kept.has("U03.L02 S6")).toBe(true);
  expect([...kept].some((k) => k.startsWith("U06.L04 "))).toBe(true);
});

test("a favourite button is no advantage across the course, and order is independent of the key", () => {
  const counts = { predict: [0, 0, 0], investigate: [0, 0, 0] };
  for (const { def } of lessons)
    for (const step of def.steps) {
      if (!step.exercise) continue;
      for (const ex of partsOf(step.exercise)) {
        if (ex.kind === "run-investigate")
          for (const q of ex.questions) {
            if (q.q !== "choice") continue;
            const before = q.options.map((o) => o.id);
            const shown = questionSpec(q);
            if (shown.ui !== "choice") throw Error(def.id);
            expect(q.options.map((o) => o.id)).toEqual(before);
            expect(shown.options.map((o) => o.id).sort()).toEqual([...before].sort());
            expect(questionSpec({ ...q, correct: [] })).toEqual(shown);
            if (q.options.length === 3 && q.correct.length === 1) {
              const n = shown.options.findIndex((o) => o.id === q.correct[0]);
              counts.investigate[n] = (counts.investigate[n] ?? 0) + 1;
            }
          }
        if (
          (ex.kind === "predict" && ex.mode === "choose") ||
          (ex.kind === "fact" && ex.answer.ui === "choice")
        ) {
          const spec = answerSpecOf(ex);
          if (spec?.ui !== "choice") throw Error(def.id);
          const noAnswer = { ...ex, correct: ex.kind === "predict" ? [] : {} };
          expect(answerSpecOf(noAnswer as Exercise)).toEqual(spec);
          if (ex.kind === "predict" && spec.options.length === 3) {
            const n = spec.options.findIndex((o) => Array.isArray(ex.correct) && ex.correct.includes(o.id));
            counts.predict[n] = (counts.predict[n] ?? 0) + 1;
          }
        }
      }
    }
  for (const buckets of Object.values(counts)) {
    const total = buckets.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(85);
    for (const n of buckets) {
      expect(n / total).toBeGreaterThan(0.22);
      expect(n / total).toBeLessThan(0.45);
    }
  }
});

test("bar and beat choices keep their musical order", () => {
  for (const noun of ["Bar", "Beat"]) {
    const labels = [1, 2, 3, 4].map((n) => ({ id: String(n), label: `${noun} ${n}` }));
    const q: InvestigateQ = {
      q: "choice",
      prompt: "Where is the first change?",
      options: labels,
      correct: ["2"],
    };
    expect(questionSpec(q)).toEqual({ ui: "choice", options: labels });
  }
});
