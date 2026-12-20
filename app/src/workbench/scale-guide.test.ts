import { beforeAll, expect, test } from "bun:test";
import { evaluateForGrading, initRealm } from "@oak/grader";
import { buildModel } from "./model.ts";
import { scaleSteps } from "./scale-guide.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function analyse(code: string, bars = 1) {
  const evaluation = await evaluateForGrading(code, { mode: "lesson", bars, lint: null });
  const result = buildModel(code, evaluation, { meter: "4/4", key: null, staff: "auto" });
  if (!result.ok) throw Error(result.error.message);
  return result.model;
}
async function guide(pattern: string, key: string, bars = 1) {
  const m = await analyse(`mel: n("${pattern}").scale("${key}").s("piano")`, bars);
  return [...scaleSteps(m.code, m.events).values()].map((s) => `${s.token} ${s.degree} ${s.note}`);
}

test("major keeps home at either octave and accepts a negative step", async () => {
  expect(await guide("-1 0 2 4 7 ~", "C4:major")).toEqual([
    "-1 7 B3",
    "0 1 C4",
    "2 3 E4",
    "4 5 G4",
    "7 1 C5",
  ]);
  expect(await guide("7 .. 4", "C4:major")).toEqual(["7 1 C5", "6 7 B4", "5 6 A4", "4 5 G4"]);
});

test("five and six notes per octave in U11, preserving major-relative degree labels", async () => {
  expect(await guide("0 .. 5", "C4:major:pentatonic")).toEqual([
    "0 1 C4",
    "1 2 D4",
    "2 3 E4",
    "3 5 G4",
    "4 6 A4",
    "5 1 C5",
  ]);
  expect(await guide("-1 0 1 4 5", "A3:minor:pentatonic")).toEqual([
    "-1 ♭7 G3",
    "0 1 A3",
    "1 ♭3 C4",
    "4 ♭7 G4",
    "5 1 A4",
  ]);
  expect(await guide("3 4 5 6", "C4:blues")).toEqual(["3 ♭5 G♭4", "4 5 G4", "5 ♭7 B♭4", "6 1 C5"]);
});

test("the scale and octave come from each note, even in a patterned scale and flat keys", async () => {
  expect(await guide("0 2 6 7", "<eb4:major Gb4:major>", 2)).toEqual([
    "0 1 E♭4",
    "2 3 G4",
    "6 7 D5",
    "7 1 E♭5",
    "0 1 G♭4",
    "2 3 B♭4",
    "6 7 F5",
    "7 1 G♭5",
  ]);
  expect(await guide("6 7", "F#4:major")).toEqual(["6 7 E♯5", "7 1 F♯5"]);
  expect(await guide("-1 0 7", "Cb4:major")).toEqual(["-1 7 B♭3", "0 1 C♭4", "7 1 C♭5"]);
});

test("modes, minor and chromatic steps follow the roll spelling", async () => {
  expect(await guide("2 5 6", "D4:dorian")).toEqual(["2 ♭3 F4", "5 6 B4", "6 ♭7 C5"]);
  expect(await guide("3", "C4:lydian")).toEqual(["3 ♯4 F♯4"]);
  expect(await guide("6", "G3:mixolydian")).toEqual(["6 ♭7 F4"]);
  expect(await guide("1", "E3:phrygian")).toEqual(["1 ♭2 F3"]);
  expect(await guide("2 5 6", "D4:harmonic:minor")).toEqual(["2 ♭3 F4", "5 ♭6 B♭4", "6 7 C♯5"]);
  expect(await guide("2b 2 3#", "C4:major")).toEqual(["2b ♭3 E♭4", "2 3 E4", "3# ♯4 F♯4"]);
});

test("only mapped steps on the visible line, no drums, band, note names or transposed pitches", async () => {
  const m = await analyse(
    'mel: n("2").scale("C4:major").s("piano")\nbass: note("c3").s("sine")\ndrums: s("bd sd")',
  );
  const found = scaleSteps(m.code, m.events);
  expect([...found.values()].map((s) => s.event.track)).toEqual(["mel"]);
  expect(
    scaleSteps(
      m.code,
      m.events.map((e) => ({ ...e, band: true })),
    ).size,
  ).toBe(0);
  expect(
    scaleSteps(
      m.code,
      m.events.map((e) => ({ ...e, nScale: "C4 unsupported" })),
    ).size,
  ).toBe(0);
  expect(
    scaleSteps(
      m.code,
      m.events.map((e) => ({ ...e, nScale: "C3 major" })),
    ).size,
  ).toBe(0);
  const moved = await analyse('mel: n("0 2 4").scale("C4:major").transpose(12).s("piano")');
  expect(scaleSteps(moved.code, moved.events).size).toBe(0);
});
