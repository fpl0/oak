import { expect, test } from "bun:test";
import { practicePiano } from "./piano-levels.ts";
import { notesPlan } from "./plans.ts";

test("the stock drill piano trim follows sample boundaries, never the question or intended answer", () => {
  const original = notesPlan([52, 53, 55, 56, 58, 59, 70, 71, 72, 75, 76], 1, "piano", 0.8);
  const saved = structuredClone(original);
  const balanced = practicePiano(original);
  const gains = balanced.events.map((e) => Number(e.value.gain));
  expect(original).toEqual(saved);
  expect(balanced.events.map((e) => e.at)).toEqual(original.events.map((e) => e.at));
  expect(balanced.durationSec).toBe(original.durationSec);
  expect(gains[0]).toBe(0.8);
  expect(gains[1]).toBe(gains[2]);
  expect(gains[1]).toBeGreaterThan(0.8);
  expect(gains[3]).toBe(gains[4]);
  expect(gains[3]).toBeGreaterThan(Number(gains[1]));
  expect(gains[5]).toBe(0.8);
  expect(gains[6]).toBe(0.8);
  expect(gains[7]).toBe(gains[9]);
  expect(gains[8]).toBeGreaterThan(0.8);
  expect(gains[10]).toBe(0.8);
});
test("chord voicings, quiet notes, other instruments and sound controls stay unchanged", () => {
  const plan = notesPlan([56, 60, 71, 72, 72, 72, 72], 0.8);
  const [left, right, silent, other, filtered, sample, processed] = plan.events;
  if (!left || !right || !silent || !other || !filtered || !sample || !processed)
    throw Error("Missing QA note");
  right.at = left.at;
  silent.value.gain = 0;
  other.value.s = "rhodes";
  filtered.value.cutoff = 750;
  sample.value.bank = "custom";
  processed.value.delay = 0.1;
  const saved = structuredClone(plan);
  expect(practicePiano(plan)).toEqual(saved);
});
