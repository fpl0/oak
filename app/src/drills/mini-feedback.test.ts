import { expect, test } from "bun:test";
import type { Trial } from "@oak/api";
import { rat } from "@oak/content-kit";
import {
  bindFamily,
  DEFAULT_PROFILE,
  FAMILIES,
  generateTrial,
  parseMiniCode,
  type TrialResponse,
} from "@oak/drills";
import { promptOf } from "./copy.ts";
import { expectedText, expectedValueOf, sequenceCue, surfaceOf, writtenCue } from "./model.ts";

function required<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing Mini test fixture");
  return value;
}

const def = required(FAMILIES.find((d) => d.generator === "code-mini"));
const family = bindFamily(def);

function generate(category: string, seed: number) {
  const level = def.levels.findIndex((l) => l.categories.includes(category));
  return generateTrial(
    family,
    { family: def.id, category, level: level + 1, index: 0, seed },
    DEFAULT_PROFILE,
    required(def.levels[level]).categories,
  );
}

// Make a fresh two-bar stimulus, independent of the patterns in the exercise bank.
function written(code: string): Trial {
  const t = generate("seq", 18);
  const pattern = parseMiniCode(code, 2);
  if (!pattern.ok) throw Error(pattern.error);
  return {
    ...t,
    params: { mode: "code", ui: "code", answerBars: 2, bars: 2, patternBars: 1, meter: "4/4" },
    expected: { text: [code] },
    events: pattern.events.map(({ t: at, v }) => ({
      ...required(t.events[0]),
      onset: rat(Math.round(at * 960), 960),
      s: v,
    })),
  };
}

function check(t: Trial, code: string, performed?: TrialResponse["performed"]) {
  const result = family.grade(
    t,
    { answer: { text: [code] }, replays: 0, rtMs: 234, ...(performed ? { performed } : {}) },
    DEFAULT_PROFILE,
  );
  return { ...result, cue: sequenceCue(t, result, false) };
}

test("Mini gives the playback length in both modes and distinguishes a longer pattern from repetition", () => {
  for (const op of ["seq", "alt"]) {
    const trials = Array.from({ length: 20 }, (_, i) => generate(op, i + 1));
    for (const mode of ["choice", "code"]) {
      const trial = required(trials.find((t) => t.params.mode === mode));
      const { bars, patternBars } = trial.params;
      const prompt = promptOf(trial, def);
      if (op === "seq") {
        expect([patternBars, bars]).toEqual([1, 2]);
        expect(prompt).toContain("One bar plays twice");
        if (trial.params.mode === "code") expect(prompt).toContain("one pass");
      } else {
        expect(patternBars).toEqual(bars);
        expect(prompt).toContain(`${bars} bars play once`);
      }
    }
  }
});

test("Mini choice feedback keeps repeat operators but drops the label's Markdown", () => {
  const id = "cp*2 hh*2";
  const t = {
    ...generate("seq", 1),
    expected: { choice: [id] },
    params: {
      mode: "choice",
      options: [id],
      optionLabels: { [id]: `\`${id}\`` },
    },
  };
  const surface = surfaceOf(t, def);
  if (surface.kind !== "widget") throw Error("No choice widget");
  expect(expectedText(surface.spec, t.expected, false, def.generator)).toBe(id);
});

test("Mini describes the first early or late drum in the bar without giving the whole pattern", () => {
  const t = written("rim ~ sd");
  const early = check(t, "rim sd");
  expect(early.credit).toBe(0.5);
  expect(early.diagnostics.map((d) => [d.id, d.params.n])).toEqual([
    ["rhythm.extra", 2],
    ["rhythm.missing", 2],
  ]);
  expect(early.cue).toMatch(/snare.*halfway through bar 1.*later.*two thirds/i);
  expect(early.cue).not.toContain("rim ~ sd");
  expect(check(t, "rim ~ ~ sd").cue).toMatch(/snare.*earlier/i);
});

test("Mini accepts equivalent subdivisions with no cue and leaves the example out of the code widget", () => {
  const t = written("rim ~ sd");
  for (const code of ["rim ~ ~ ~ sd ~", "rim ~ ~ ~ ~ ~ sd ~ ~"]) {
    expect(check(t, code)).toMatchObject({ correct: true, credit: 1, diagnostics: [], cue: null });
  }
  expect(check(written("hh*3"), "hh ~ ~ hh ~ ~ hh ~ ~")).toMatchObject({
    correct: true,
    credit: 1,
    cue: null,
  });
  expect(expectedValueOf({ ui: "code", starter: 's("")' }, t.expected)).toBeNull();
});

test("Mini uses the performed drum, even when the text and event order suggest a different first hit", () => {
  const t = written("rim hh");
  const r = check(t, "rim hh", [
    { t: 1, midi: null, v: "sd" },
    { t: 0.5, midi: null, v: "oh" },
    { t: 0, midi: null, v: "rim" },
  ]);
  expect(r.cue).toMatch(/open hi-hat.*halfway through bar 1.*closed hi-hat/i);
  expect(r.credit).toBe(2 / 7);
});

test("Mini separates missing and extra hits and respects simultaneous duplicates", () => {
  const t = written("rim sd");
  expect(check(t, "rim ~").cue).toMatch(/listen for.*snare.*halfway through bar 1/i);
  const double = check(t, "rim sd, rim ~");
  expect(double.cue).toMatch(/extra.*rim.*start of bar 1/i);
  expect(double.credit).toBe(0.8);
  const last = check(t, "rim <sd ~>");
  expect(last.cue).toMatch(/snare.*halfway through bar 2/i);
});

test("Mini coaches the first repeated hit even when its onset earns credit for a later one", () => {
  const t = written("rim oh*4 cp");
  const late = check(t, "rim ~ oh*4 cp");
  // The downbeat and one hi-hat still match exactly on each pass.
  expect(late.credit).toBe(1 / 3);
  expect(late.diagnostics.map((d) => [d.id, d.params.n, d.where?.beatLabel])).toEqual([
    ["rhythm.missing", 8, "2-trip"],
    ["rhythm.extra", 8, "3e"],
  ]);
  expect(late.cue).toMatch(/first open hi-hat.*beat 3.*earlier.*a third.*three equal slots.*four beats/i);
  expect(late.cue).toMatch(/rest.*slot/i);
  expect(late.cue).not.toMatch(/3e|rim oh/);
  // Saved summaries from before ordinal pairing have counts and positions only.
  const legacy = late.diagnostics.map((d) => ({
    ...d,
    params: { n: 8, [d.id === "rhythm.missing" ? "exp" : "got"]: "oh" },
  }));
  expect(writtenCue(legacy)).toMatch(/open hi-hat.*third/);
  expect(writtenCue(legacy)).not.toMatch(/3e|earlier|later/);
  const early = check(written("rim ~ oh*4 cp"), "rim oh*4 cp");
  expect(early.credit).toBe(1 / 3);
  expect(early.cue).toMatch(/first open hi-hat.*a third.*later.*beat 3/i);
  expect(early.cue).not.toContain("3e");
});

test("Mini counts in order for each sound and bar, including out-of-order performed events", () => {
  const t = written("sd*4, hh*8");
  const notes = parseMiniCode("sd <sd ~> sd [sd <~ sd>], hh*8", 2);
  if (!notes.ok) throw new Error(notes.error);
  const shifted = check(t, "unrelated", [...notes.events].reverse());
  expect(shifted.credit).toBe(23 / 24);
  expect(shifted.cue).toMatch(/second snare.*bar 2.*beat 3.*earlier.*quarter/i);
  expect(shifted.cue).not.toContain("hi-hat");
});

test("Mini separates count differences, swaps and shifts obscured by another instrument", () => {
  const partial = check(written("cp*4"), "cp*3");
  expect(partial.credit).toBe(2 / 7);
  expect(partial.cue).toMatch(/clap.*3.*4/i);
  expect(partial.cue).not.toMatch(/earlier|later/);
  const extra = check(written("cp*3"), "cp*4");
  expect(extra.cue).toMatch(/clap.*4.*3/i);
  expect(extra.cue).not.toMatch(/earlier|later/);
  const fewerAndEarly = check(written("~ cp cp cp"), "cp ~ cp ~");
  expect(fewerAndEarly.cue).toMatch(/clap.*2.*3/i);
  expect(fewerAndEarly.cue).not.toMatch(/extra|earlier|later/);
  const swap = check(written("cp ~ sd cp"), "sd ~ cp cp");
  expect(swap.credit).toBe(1 / 3);
  expect(swap.cue).toMatch(/snare.*start of bar 1.*clap/i);
  expect(swap.cue).not.toMatch(/earlier|later/);
  const mixed = check(written("hh*2"), "hh ~ ~ hh, ~ ~ [~ rim] ~");
  expect(mixed.credit).toBe(0.4);
  expect(mixed.cue).toMatch(/second closed hi-hat.*three quarters.*earlier.*halfway/i);
});
