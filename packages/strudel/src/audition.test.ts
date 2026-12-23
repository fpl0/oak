import { expect, test } from "bun:test";
import { auditionSource, compareBars, previewPlan } from "./audition.ts";
import type { LiveHap } from "./types.ts";

const hit = (begin: number, start: number): LiveHap => ({
  track: "mel",
  begin,
  end: begin + 0.125,
  value: { note: "g4" },
  locations: [{ start, end: start + 2 }],
});
test("one phrase preview keeps written repeats and includes both alternatives only once", () => {
  const range = { from: 3, to: 9 };
  const haps = [hit(0, 3), hit(0.125, 3), hit(1, 6), hit(2, 3), hit(2.125, 3), hit(3, 6)];
  const opts = { cps: 0.5, bars: 4, range };
  expect(previewPlan(haps, range, opts).events.map((e) => e.at)).toEqual([0, 0.25, 2]);
  expect(previewPlan(haps, { from: 3, to: 5 }, opts).events.map((e) => e.at)).toEqual([0, 0.25]);
  expect(previewPlan(haps, range, { ...opts, atom: true, onset: 2.125 }).events).toHaveLength(1);
});
test("line audition keeps leading rests and chords, even when starting later in the loop", () => {
  const range = { from: 5, to: 5 };
  const haps = [hit(0.25, 5), hit(1.25, 5), hit(1.25, 8), hit(2, 5)];
  expect(
    previewPlan(haps, range, { range, bar: 1, bars: 4, cps: 0.5, line: true }).events.map((e) => e.at),
  ).toEqual([0.5, 0.5]);
  expect(previewPlan(haps, range, { range, cps: 0.01, bars: 4 }).durationSec).toBeLessThanOrEqual(8);
});
test("labels keep their dependencies and token offsets after isolation", () => {
  const code = 'const voice = "triangle"\nkit: s("bd")\nmel: note("f4")\n .s(voice)';
  const at = code.indexOf("f4");
  const { text, offset } = auditionSource(code, { from: at, to: at + 2 });
  expect(text).toContain("const voice");
  expect(text).not.toContain("kit:");
  expect(text.slice(at - offset, at - offset + 2)).toBe("f4");
});

test("clicking a stack sounds every simultaneous pitch on its track, selecting one note sounds that note", () => {
  const range = { from: 3, to: 5 };
  const haps = [hit(0, 3), hit(0, 6), hit(0, 9), { ...hit(0, 12), track: "bass" }];
  const opts = { cps: 0.5, bars: 1, range, atom: true };
  expect(previewPlan(haps, range, { ...opts, onset: 0 }).events).toHaveLength(3);
  expect(previewPlan(haps, range, opts).events).toHaveLength(1);
});

test("a paged phrase follows the changes in that bar and maps its playhead back to selected text", () => {
  const range = { from: 3, to: 9 };
  const haps = [hit(0, 3), hit(0.25, 6), hit(1, 3), hit(1.5, 6)].map((h) =>
    h.begin < 1 ? h : { ...h, value: { note: "d4" } },
  );
  const plan = previewPlan(haps, range, { cps: 0.5, bars: 2, bar: 1, range });
  expect(plan.events.map((e) => e.value.note)).toEqual(["d4", "d4"]);
  expect(plan.cues).toEqual([
    { from: 0, to: 2, at: 0, end: 0.25 },
    { from: 3, to: 5, at: 1, end: 1.25 },
  ]);
});

test("comparing bars keeps the rests between takes and cues relative to their own downbeat", () => {
  const range = { from: 5, to: 7 };
  const opts = { range, cps: 0.5, bars: 1, line: true };
  const original = previewPlan([hit(0, 5)], range, opts);
  const variation = previewPlan([hit(0.5, 5)], range, opts);
  const pair = compareBars(original, variation, opts.cps);
  expect(pair.durationSec).toBe(4);
  expect(pair.events.map((event) => event.at)).toEqual([0, 3]);
  expect(pair.variation).toEqual({ at: 2, cues: variation.cues });
  expect(pair.variation?.cues[0]?.at).toBe(1);
  expect(variation.events[0]?.at).toBe(1);
});
