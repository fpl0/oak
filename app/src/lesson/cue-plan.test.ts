import { beforeAll, expect, test } from "bun:test";
import { flattenExercise, type KeySpec } from "@oak/content-kit";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { loadLessons } from "../../../content/lib/load.bun.ts";
import { awaitCue, awaitVoiceCue, homeCuePlan, singingReference } from "./cue-plan.ts";
import { findHomeByEar, homeMode, onlySinging, tonicPc } from "./rules.ts";
import { singHowText } from "./wave6.ts";

const { lessons } = await loadLessons();
const sung = lessons
  .filter((l) => !l.sample)
  .flatMap(({ def }) =>
    def.steps.flatMap((step) =>
      step.exercise
        ? flattenExercise(step.exercise).flatMap((ex) =>
            ex.kind === "sing" ? [{ ex, key: ex.key ?? def.key, owner: def.id, group: step.exercise }] : [],
          )
        : [],
    ),
  );

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

test("only a completed singing cue can count as a full listen", async () => {
  const runtime = { plays: 0 };
  const active = new AbortController();
  const clip = { stop: () => {}, done: Promise.resolve(), interrupted: false };
  await awaitVoiceCue(null, active.signal, runtime);
  await expect(awaitVoiceCue({ ...clip, interrupted: true }, active.signal, runtime)).rejects.toThrow(
    "interrupted",
  );
  const stopped = new AbortController();
  const pending = awaitVoiceCue(clip, stopped.signal, runtime);
  stopped.abort();
  await pending;
  expect(runtime.plays).toBe(0);
  await awaitVoiceCue(clip, active.signal, runtime);
  expect(runtime.plays).toBe(1);
});

test("leaving a cue stops a pending call and releases an already completed one", async () => {
  let stops = 0;
  const clip = { stop: () => stops++, done: Promise.resolve() };
  const before = new AbortController();
  before.abort();
  await awaitCue(clip, before.signal);
  expect(stops).toBe(1);
  const during = new AbortController();
  const pending = awaitCue(clip, during.signal);
  during.abort();
  await pending;
  expect(stops).toBe(2);
  const after = new AbortController();
  await awaitCue(clip, after.signal);
  after.abort();
  expect(stops).toBe(2);
});

test("finding a home note has no preliminary tonic or cadence, even in a group", async () => {
  const questions = sung.filter(({ ex }) => findHomeByEar(ex));
  expect(questions.map((q) => q.ex.id)).toEqual(["home-of-loop-1", "home-of-loop-2", "do-in-c", "do-in-g"]);
  for (const { ex, key, owner, group } of questions) {
    expect(onlySinging(group)).toBe(true);
    expect(ex.fallback).toBe("identify");
    expect(singingReference(ex, key)).toMatchObject({ findHome: true, chords: false });
    expect(homeCuePlan(key, ex.cue.context, 0.4)).toBeNull();
    if (ex.stimulus.src !== "code") throw Error(ex.id);
    expect(ex.stimulus.showCode).toBe(false);
    if (owner === "U14.L06") {
      expect(ex.showTrace).toBe("after");
      const result = await evaluateForGrading(ex.stimulus.code, {
        mode: "lesson",
        bars: 4,
        meter: "4/4",
        lint: null,
      });
      if (!result.ok) throw Error(result.error.message);
      const music = normalize(result, { key, meter: "4/4" });
      const bass = music.byTrack.bass;
      const first = bass?.[0]?.midi;
      const last = bass?.at(-1)?.midi;
      if (first == null || last == null) throw Error("Missing bass");
      expect(first % 12).toBe(tonicPc(key.tonic));
      expect(last % 12).toBe(tonicPc(key.tonic));
      const notes = music.all.flatMap((e) => (e.midi === null ? [] : [e.midi % 12]));
      expect([...new Set(notes)].sort((a, b) => a - b)).toEqual([1, 2, 4, 6, 7, 9, 11]);
    } else {
      expect(owner).toBe("U17.L03");
    }
  }
});

test("every optional home chord matches the cue played before the take", () => {
  for (const { key, ex } of sung) {
    const ref = singingReference(ex, key);
    expect(ref.tonic % 12).toBe(tonicPc(key.tonic));
    if (ex.cue.context === "tonic-chord") {
      const plan = homeCuePlan(key, ex.cue.context, 0.4);
      expect(plan?.events.map((e) => e.value.note)).toEqual(ref.tonicChord);
    } else expect(ref.tonicChord).toBeUndefined();
    if (ex.cue.context === "none") expect(ref.chords).toBe(false);
  }
  expect(singHowText({ mode: "pitch", countIn: false, labels: "numbers" })).toContain("hum it back");
});

test("Dorian keeps its minor third, the blues backing keeps its major third", () => {
  const chord = (mode: KeySpec["mode"]) =>
    homeCuePlan({ tonic: "D", mode }, "tonic-chord", 0.4)?.events.map((e) => Number(e.value.note) % 12);
  for (const mode of [
    "minor",
    "dorian",
    "minor pentatonic",
    "phrygian",
    "harmonic minor",
    "melodic minor",
  ] as const) {
    expect(homeMode({ tonic: "D", mode })).toBe("minor");
    expect(chord(mode)).toEqual([2, 5, 9, 2]);
  }
  for (const mode of ["major", "mixolydian", "lydian", "blues"] as const)
    expect(chord(mode)).toEqual([2, 6, 9, 2]);
  expect(chord("locrian")).toEqual([2, 5, 8, 2]);
  const key = { tonic: "D", mode: "major" } as const;
  expect(homeCuePlan(key, "drone", 0.4)?.events.map((e) => e.value.note)).toEqual([50]);
  const short = homeCuePlan(key, "short-cadence", 0.4);
  expect(short?.events.slice(0, 4).map((e) => e.value.note)).toEqual(
    short?.events.slice(-4).map((e) => e.value.note),
  );
});
