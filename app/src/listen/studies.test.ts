import { beforeAll, expect, test } from "bun:test";
import { GoalStepSchema, ListeningResultSchema } from "@oak/api";
import { initRealm } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { lint } from "../../../content/validate/harness.ts";
import { previewContext } from "../lib/preview-context.ts";
import { puzzles } from "./rebuild/puzzles.ts";
import { completeLine, score, solve } from "./rebuild/score.ts";
import { studies, take } from "./studies.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});
for (const study of studies)
  test(study.name, async () => {
    const focus = study.lines[0].split(":")[0];
    const [one, two] = await Promise.all(
      [false, true].map(async (changed) => {
        const song = take(study, changed);
        const ctx = previewContext(song);
        expect(ctx.lessonCtx.meter).toBe(study.meter ?? "4/4");
        expect(ctx.lint.meter).toBe(ctx.lessonCtx.meter);
        expect(ctx.lint.key).toEqual(song.key);
        const result = lint(song.code, { session: "U00.L01", ...ctx.lint });
        expect(result.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
        const r = await evalHeadless(song.code, song.bars);
        expect(
          r.logs.filter((l) => /\[(mini|tonal|voicing|query|eval)\]|error|unknown chord/i.test(l)),
        ).toEqual([]);
        expect(new Set(r.events.map((e) => e.track)).size).toBe(study.band.length + 1);
        const events = (solo: boolean) =>
          r.events.filter((e) => (e.track === focus) === solo).map((e) => [e.onset, e.end, e.value]);
        return { band: events(false), part: events(true) };
      }),
    );
    expect(two?.band).toEqual(one?.band);
    expect(two?.part).not.toEqual(one?.part);
  });

test("every comparison leads to a playable missing part, a backing-only review and valid Studio goal steps", async () => {
  expect([...puzzles.keys()].sort()).toEqual(studies.map((s) => s.unit).sort());
  for (const study of studies) {
    for (const take of [undefined, 0, 1, 2]) {
      ListeningResultSchema.parse({ unit: study.unit, take, result: "independent" });
    }
    const puzzle = puzzles.get(study.unit);
    if (!puzzle) throw new Error(study.unit);
    const answer = solve(puzzle);
    expect(puzzle.line.split("{{}}").length - 1).toBe(answer.length);
    for (const text of [study.cue, study.tryIt, puzzle.cue, puzzle.tryIt])
      GoalStepSchema.parse({ text, destination: "studio", done: false });
    const solution = score(puzzle, answer);
    const clip = previewContext(solution);
    expect(clip.lint.meter).toBe(puzzle.meter ?? "4/4");
    const result = lint(solution.code, { session: "U00.L01", ...clip.lint });
    expect(result.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const focal = completeLine(puzzle, answer).split(":")[0];
    const full = await evalHeadless(solution.code, solution.bars);
    const band = await evalHeadless(score(puzzle, [], "band").code, solution.bars);
    const part = await evalHeadless(score(puzzle, answer, "solo").code, solution.bars);
    const notes = (r: typeof full) => r.events.map((e) => [e.track, e.onset, e.end, e.value]);
    expect(notes(part).length).toBeGreaterThan(0);
    expect(notes(full).filter(([track]) => track === focal)).toEqual(notes(part));
    expect(notes(full).filter(([track]) => track !== focal)).toEqual(notes(band));
    for (const [i, slot] of puzzle.slots.entries()) {
      // A distractor which plays the answer is impossible to distinguish by ear.
      for (const other of slot.choices.filter((choice) => choice !== slot.answer)) {
        const choices = answer.map((a, n) => (i === n ? other : a));
        const changed = await evalHeadless(score(puzzle, choices, "solo").code, solution.bars);
        expect(notes(changed), `${study.unit} ${slot.label}`).not.toEqual(notes(part));
      }
    }
  }
}, 15000);

test("the tempo check shares the preview clock even with lint settings from an earlier meter", () => {
  const inherited = previewContext({
    meter: "4/4",
    key: { tonic: "G", mode: "major" },
    bars: 2,
    bpm: 96,
  }).lint;
  const waltz = previewContext({ meter: "3/4", key: null, bpm: 90, bars: 2, lint: inherited });
  expect(waltz.cps).toBe(0.5);
  expect(waltz.lint.meter).toBe("3/4");
  expect(waltz.lint.key).toBeNull();
  expect(inherited.meter).toBe("4/4");
  const compound = previewContext({ meter: "6/8", bpm: 60, bars: 2, lint: inherited });
  expect(compound.cps).toBe(0.5);
  expect(compound.lint.key).toEqual(inherited.key);
});

test("voicing anchors stay above octave-2 LIL, non-C-major keys are explicit, J5 avoids LIL/crossings, and J1/R3 mixes are balanced", async () => {
  // No study or rebuild puzzle should use .anchor("c4") (which puts voiced chords in octave-2 LIL mud).
  for (const study of studies) {
    const src = [...study.band, ...study.lines].join("\n");
    expect(src, study.unit).not.toContain('.anchor("c4")');
  }
  for (const [unit, puzzle] of puzzles) {
    const src = [...puzzle.band, puzzle.line].join("\n");
    expect(src, unit).not.toContain('.anchor("c4")');
  }
  // Explicit key metadata on non-C-major studies.
  const keyOf = (unit: string) => studies.find((s) => s.unit === unit)?.key;
  expect(keyOf("A1")).toEqual({ tonic: "C", mode: "dorian" });
  expect(keyOf("U11")).toEqual({ tonic: "C", mode: "blues" });
  expect(keyOf("R1")).toEqual({ tonic: "C", mode: "mixolydian" });
  expect(keyOf("R3")).toEqual({ tonic: "C", mode: "mixolydian" });

  // J5 Rhodes voicings avoid close-position C3/Db3 LIL thirds, share the B3-F4 tritone, and stay below melody.
  const j5 = studies.find((s) => s.unit === "J5");
  if (!j5) throw new Error("Missing J5 study");
  for (const changed of [false, true]) {
    const r = await evalHeadless(take(j5, changed).code, j5.bars);
    for (let bar = 0; bar < j5.bars; bar++) {
      const inBar = r.events.filter((e) => Math.floor(e.onset + 1e-9) === bar && typeof e.midi === "number");
      const keys = inBar
        .filter((e) => e.track === "keys")
        .map((e) => e.midi as number)
        .sort((a, b) => a - b);
      const mel = inBar.filter((e) => e.track === "mel").map((e) => e.midi as number);
      expect(keys.length).toBe(4);
      // Lowest interval must be >= P5 (7 semitones) whenever bottom voice is <= E3 (52) to stay clear of LIL.
      if ((keys[0] ?? 99) <= 52) expect((keys[1] ?? 0) - (keys[0] ?? 0)).toBeGreaterThanOrEqual(7);
      // Keys never cross above the piano melody.
      expect(Math.max(...keys)).toBeLessThanOrEqual(Math.min(...mel));
    }
  }
  // J1 and R3 rebuild mix balance.
  const j1 = puzzles.get("J1");
  const r3 = puzzles.get("R3");
  expect(j1?.band[0]).toContain(".gain(.55)");
  expect(j1?.line).toContain(".gain(.68)");
  expect(r3?.line).toContain(".gain(.5)");

  // U07 bar 2 backs D4 F4 A4 with Dm7 (no E4 vs F4 avoid-note clash against C^7).
  const u07 = studies.find((s) => s.unit === "U07");
  if (!u07) throw new Error("Missing U07 study");
  const u07Eval = await evalHeadless(take(u07, true).code, u07.bars);
  const bar2Chords = u07Eval.events
    .filter((e) => e.track === "chords" && Math.floor(e.onset + 1e-9) === 1 && typeof e.midi === "number")
    .map((e) => (e.midi as number) % 12);
  const bar2Mel = u07Eval.events
    .filter((e) => e.track === "mel" && Math.floor(e.onset + 1e-9) === 1 && typeof e.midi === "number")
    .map((e) => (e.midi as number) % 12);
  expect(bar2Mel).toEqual([2, 5, 9]);
  expect(bar2Chords).not.toContain(4);
});
