import { beforeAll, expect, test } from "bun:test";
import { evaluateForGrading, initRealm } from "@oak/grader";
import { buildModel } from "../workbench/model.ts";
import { readBar } from "./bar-reading.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function score(code: string, meter: "4/4" | "7/8" = "4/4") {
  const result = await evaluateForGrading(code, { mode: "lesson", bars: 2, lint: null, meter });
  const out = buildModel(code, result, { meter, key: null, staff: false });
  if (!out.ok) throw new Error(out.error.message);
  return out.model.events;
}

test("a bass and two sets of drum accents can be inspected independently", async () => {
  const events = await score(
    'drums: s("bd sd bd sd").gain(".4 .8 .4 .8")\nbass: note("<[c2 e2 g2 c3] ~>").s("piano")',
  );
  const drums = readBar(events, "drums", 1, "tb.gain");
  expect(drums.attacks.map((a) => a.beat)).toEqual(["1", "2", "3", "4"]);
  expect(drums.cue).toContain("Counts 2 and 4 share the highest gain");
  expect(readBar(events, "bass", 1, "tb.note").cue).toContain("12 half steps above");
  expect(readBar(events, "bass", 2, "tb.note").cue).toContain("No new attacks");
});
test("stacked tones count as one attack and keep the code links and chord roles", async () => {
  const events = await score('keys: chord("C G").voicing().s("piano")');
  const { attacks } = readBar(events, "keys", 1, "tb.chord");
  expect(attacks).toHaveLength(2);
  expect(attacks[0]?.ids.length).toBeGreaterThanOrEqual(3);
  expect(attacks[0]?.name).toContain("3 of C");
  expect(attacks[1]?.name).toContain("R of G");
});
test("zero-based scale steps become named pitches and scale degrees in the chosen key", async () => {
  const events = await score('mel: n("0 2 4 0").scale("D4:major").s("piano")');
  const { attacks, cue } = readBar(events, "mel", 1, "tb.scale");
  expect(attacks[1]?.name).toBe("F♯4 (degree 3)");
  expect(cue).toContain("starting pitch");
});
test("zero gain drops out and the spacing includes the wrap around", async () => {
  const events = await score('hats: s("hh*8").gain("1 0 0 1 0 0 1 0")');
  const { attacks, cue } = readBar(events, "hats", 1, "tb.mini.euclid");
  expect(attacks).toHaveLength(3);
  expect(cue).toContain("long gap");
  const odd = await score('hats: s("hh*7")', "7/8");
  const reading = readBar(odd, "hats", 1, "tb.meter.odd");
  expect(reading.attacks[4]?.beat).toContain("group 3");
  expect(reading.cue).toContain("evenly spaced");
});
