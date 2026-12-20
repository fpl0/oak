import { expect, test } from "bun:test";
import { createRegistry, DECKS, FAMILIES, gradeTrial, parseMiniCode } from "@oak/drills";
import { midisOf } from "@oak/grader/testing";
import { Note } from "tonal";
import { promptOf } from "../../drills/copy.ts";
import { codeStarterOf, sequenceCue } from "../../drills/model.ts";
import { mineFromCode, sourcePlan } from "../../drills/plans.ts";
import { answerEvents } from "../../drills/staff.ts";
import { trialAbc } from "../../drills/TrialVisual.tsx";
import { familyTrial, NEUTRAL_PROFILE, openCategories } from "../grading.ts";
import { memoryPair, moves, nextComparison } from "../pitch-memory.ts";
import { familyAnswerSpec, familyResponse } from "./model.ts";

const registry = createRegistry(FAMILIES, DECKS);
const read = registry.family("fam.not.read");
const keyboard = registry.family("fam.pit.keyboard");
test("the signature pool respects both the level and the lesson, including old unfinished draws", () => {
  const sharps = openCategories(read.def.id, "U03.L06", () => true);
  const all = openCategories(read.def.id, "U03.L07", () => true);
  expect(sharps).toEqual(["treble", "accidentals", "ctx.sharp-keys"]);
  const draw = (seed: number, categories: string[]) =>
    familyTrial(read.def.id, 2, "accidentals", seed, NEUTRAL_PROFILE, categories);
  const tonics = (categories: string[]) =>
    new Set(
      Array.from(
        { length: 100 },
        (_, seed) => (draw(seed, categories).params.key as { tonic: string }).tonic,
      ),
    );
  expect(tonics(sharps)).toEqual(new Set(["C", "G", "D"]));
  expect(tonics(all)).toEqual(new Set(["C", "G", "D", "F", "Bb"]));
  expect(draw(123, all).params.key).toEqual({ tonic: "G", mode: "major" });
  const saved = familyTrial(read.def.id, 2, "accidentals", 123, NEUTRAL_PROFILE, undefined, true);
  expect(saved.params.key).toEqual({ tonic: "A", mode: "major" });
  for (const category of [null, "ctx.flat-keys", "bass", "accidentals"]) {
    const trial = familyTrial(read.def.id, 2, category, 55, NEUTRAL_PROFILE, ["treble", "ctx.sharp-keys"]);
    expect(trial.category).toBe("treble");
  }
});

test("the lesson, checkpoint and review use the same melody without asking the learner to write a cue or backing", async () => {
  const dict = registry.family("fam.mel.dictation");
  for (const [family, level, category, bars] of [
    [dict, 4, "leaps", 1],
    [dict, 5, "two-bars", 2],
    [dict, 6, "nct", 2],
    [read, 1, "treble", 2],
    [read, 2, "accidentals", 2],
    [read, 3, "bass", 2],
  ] as const) {
    for (let seed = 10; seed < 30; seed++) {
      const trial = familyTrial(family.def.id, level, category, seed, NEUTRAL_PROFILE);
      const starter = codeStarterOf(trial);
      const code = String(trial.params.answerCode);
      const grade = (answer: string) =>
        gradeTrial(
          family,
          trial,
          familyResponse({ code: answer }, 2000, 0, 0, trial.expected, trial),
          NEUTRAL_PROFILE,
        );
      expect(starter.match(/~/g)?.length).toBe(4 * bars);
      expect(grade(starter).credit).toBe(0);
      expect(grade(code).credit).toBe(1);
      expect(code).not.toContain("chords:");
      expect(code).not.toContain("<~ ");
      const melody = answerEvents(trial);
      const written = mineFromCode(trial, code);
      expect(written?.map((n) => n.midi)).toEqual(melody.map((e) => e.midi));
      expect(written?.map((n) => n.t)).toEqual(melody.map((e) => e.onset[0] / e.onset[1]));
      expect(sourcePlan(trial).events.map((e) => e.value.note)).toEqual(melody.map((e) => e.midi));
      if (seed < 13) expect(await midisOf(code, bars)).toEqual(melody.map((e) => e.midi));
      if (family === dict) {
        expect(promptOf(trial, family.def)).toContain(bars === 1 ? "one bar" : "2 bars");
        expect(grade(trial.code).credit).toBeLessThan(1);
      } else {
        expect(trial.params.playFirst).toBe(false);
        expect(trialAbc(trial)).toBeTruthy();
      }
    }
  }
});

test("a piano key can be named without a pitch-class widget or audio", () => {
  for (const category of ["white", "black"]) {
    const t = familyTrial(keyboard.def.id, category === "white" ? 1 : 2, category, 42, NEUTRAL_PROFILE);
    expect(t.params.showKey).toBeNumber();
    expect(t.events).toHaveLength(0);
    expect(familyAnswerSpec("text", t, [], keyboard.def)).toMatchObject({ ui: "text", normalize: "note" });
    const written = t.expected.text?.[0] ?? "";
    expect(
      gradeTrial(
        keyboard,
        t,
        { answer: { text: [written.toLowerCase()] }, rtMs: 2100, replays: 0 },
        NEUTRAL_PROFILE,
      ).credit,
    ).toBe(1);
  }
});

test("another comparison changes pitch and a replay keeps it", () => {
  for (const previous of [null, ...moves]) {
    const heard = new Set([0, 0.34, 0.51, 0.99].map((r) => nextComparison(previous, r)));
    expect(heard).toEqual(new Set(moves.filter((m) => m !== previous)));
    for (const move of heard) expect(memoryPair(60, move).events[0]?.value.note).toBe(60);
  }
});

test("pitch memory leaves a second of silence before the comparison", () => {
  for (const [move, second] of [
    ["Lower", 63],
    ["Same", 65],
    ["Higher", 67],
  ] as const) {
    const events = memoryPair(65, move).events;
    expect(events.map((e) => e.value.note)).toEqual([65, second]);
    if (!events[1] || !events[0]) throw new Error("Missing a note");
    expect(events[1].at - events[0].dur).toBeGreaterThanOrEqual(1);
  }
});

test("white-key reading at U02 never needs a signature, an unfamiliar note or an undeclared subdivision", () => {
  const lines = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    const t = familyTrial(read.def.id, 1, "treble", seed, NEUTRAL_PROFILE);
    expect(t.params.key).toEqual({ tonic: "C", mode: "major" });
    expect(t.params.starter).toContain("~ ~ ~ ~");
    expect(t.params.playFirst).toBe(false);
    expect(trialAbc(t)).toContain("K:C");
    for (const e of t.events) {
      expect(e.midi).toBeGreaterThanOrEqual(60);
      expect(e.midi).toBeLessThanOrEqual(77);
      expect([0, 2, 4, 5, 7, 9, 11]).toContain((e.midi ?? -1) % 12);
      expect((4 * e.onset[0]) / e.onset[1]).toBeInteger();
    }
    lines.add(t.events.map((e) => e.midi).join());
    const response = familyResponse({ code: t.code }, 2000, 0, 0, t.expected, t);
    expect(gradeTrial(read, t, response, NEUTRAL_PROFILE).credit).toBe(1);
  }
  expect(lines.size).toBeGreaterThan(48);
});

test("the two-bar fs4 staff answer uses the same accidentals as the lesson editor", () => {
  const code = 'setcpm(90/4)\nmel: note("<[fs4 [d4 g4] d4 fs4] [d4 e4 ~ ~]>").s("piano")';
  const parsed = parseMiniCode(code, 2);
  if (!parsed.ok) throw new Error(parsed.error);
  expect(parsed.events.map((e) => [e.t, e.midi])).toEqual([
    [0, 66],
    [0.25, 62],
    [0.375, 67],
    [0.5, 62],
    [0.75, 66],
    [1, 62],
    [1.25, 64],
  ]);
  const flats = parseMiniCode('note("ef4 f4 fs4")', 1);
  expect(flats.ok && flats.events.map((e) => e.midi)).toEqual([63, 65, 66]);
});

test("read both parts of a lead sheet before playback, without a unique contour or bar choices", () => {
  const seen = new Set<string>();
  const starts = new Set<number>();
  for (let seed = 0; seed < 100; seed++) {
    const t = familyTrial(read.def.id, 4, "lead-sheet", seed, NEUTRAL_PROFILE);
    const abc = trialAbc(t);
    expect(abc).toBeTruthy();
    expect(t.params.playFirst).toBe(false);
    expect(t.params.options).toBeUndefined();
    const barNumber = Number(t.params.readBar);
    expect(promptOf(t, read.def)).toContain(`Read bar ${barNumber}.`);
    const names = t.params.leadSheet as string[];
    const [chord = "", pitch = ""] = t.expected.text ?? [];
    let rising = 0;
    for (const [bar, symbol] of names.entries()) {
      const m = /^([A-G])([b#]?)/.exec(symbol);
      if (!m?.[1]) throw new Error(symbol);
      const root = ("C D EF G A B".indexOf(m[1]) + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
      const inBar = t.events.filter((e) => Math.floor(e.onset[0] / e.onset[1]) === bar);
      const tune = inBar.filter((e) => e.track === "mel");
      expect(tune).toHaveLength(2);
      const tones = inBar.filter((e) => e.track === "chords").map((e) => (e.midi ?? -1) % 12);
      expect(tones).toContain(root);
      const first = tune[0]?.midi ?? -1;
      const last = tune[1]?.midi ?? -1;
      for (const midi of [first, last]) {
        expect(tones).toContain(midi % 12);
        expect(midi).toBeWithin(60, 80);
      }
      expect(Math.abs(first - last)).toBeWithin(3, 8);
      if (first < last) rising++;
      if (bar + 1 === barNumber) {
        expect(chord).toBe(symbol);
        expect(Note.midi(pitch)).toBe(first);
        seen.add(`${barNumber}-${first < last}`);
        starts.add((first - root) % 12);
      }
    }
    expect(
      (abc?.match(/"[^"]+"/g) ?? []).map((s) => s.slice(1, -1).replace("♭", "b").replace("♯", "#")),
    ).toEqual(names);
    expect(rising).toBe(2);
    const spec = familyAnswerSpec(read.def.answer, t, [], read.def);
    expect(spec).toMatchObject({ ui: "text", normalize: "free" });
    const attempt = (text: string) =>
      gradeTrial(
        read,
        t,
        familyResponse({ answer: { text: [text] } }, 1800, 0, 0, t.expected, t),
        NEUTRAL_PROFILE,
      );
    expect(attempt(`${chord} ${pitch}`).correct).toBe(true);
    const typed = `${chord}, ${pitch}`.replaceAll("b", "♭").replaceAll("#", "♯").toLowerCase();
    expect(attempt(typed).correct).toBe(true);
    expect(attempt(String(barNumber)).credit).toBe(0);
    const quality = attempt(`${chord.endsWith("m") ? chord.slice(0, -1) : `${chord}m`} ${pitch}`);
    const octave = attempt(`${chord} ${pitch.slice(0, -1)}3`);
    expect(quality.credit).toBe(0.5);
    expect(octave.credit).toBe(0.5);
    expect(sequenceCue(t, quality, false)).toContain(`symbol above bar ${barNumber}`);
    expect(sequenceCue(t, octave, false)).toContain(`first note in bar ${barNumber}`);
  }
  expect(seen.size).toBe(8);
  expect(starts).toEqual(new Set([0, 3, 4, 7]));
});
