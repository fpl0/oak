// Check what a learner can actually hear within the playback window of a comparison.
import { describe, expect, test } from "bun:test";
import { type Exercise, flattenExercise } from "@oak/content-kit";
import { evalHeadless, type HeadlessEvent } from "@oak/grader/testing";
import { loadCheckpointFiles, loadLessons } from "../lib/load.bun.ts";

const { lessons } = await loadLessons();
const { defs: checkpoints } = await loadCheckpointFiles();
const steps = lessons
  .filter((l) => !l.sample)
  .flatMap(({ def }) =>
    def.steps.flatMap((step) =>
      step.exercise
        ? [{ where: `${def.id} ${step.id}`, exercise: step.exercise, seconds: step.minutes * 60 }]
        : [],
    ),
  );
const checkpointItems = checkpoints.flatMap((cp) =>
  cp.authored.map((exercise) => ({
    where: `${cp.id} ${exercise.id}`,
    exercise,
    seconds: Infinity,
  })),
);

function stepAt(where: string) {
  const step = steps.find((s) => s.where === where);
  if (!step) throw new Error(`Missing exercise at ${where}`);
  return step.exercise;
}

function cards(ex: Exercise) {
  return "answer" in ex && ex.answer?.ui === "choice" && ex.answer.layout === "audio-cards"
    ? ex.answer.options.filter((o) => o.audio)
    : [];
}

async function play(code: string | undefined, bars: number | undefined) {
  if (!code || !bars) throw new Error("Missing audio or playback length");
  return evalHeadless(code.replaceAll(".scope()", ""), bars);
}

function pitches(events: HeadlessEvent[], track: string, bar?: number) {
  return events.flatMap((e) =>
    e.track === track && e.midi !== null && (bar === undefined || Math.floor(e.onset) === bar)
      ? [e.midi]
      : [],
  );
}

describe("listening time and audible differences", () => {
  test("a listening question cannot be solved by reading the card labels", () => {
    // These are comparisons of two anonymous performances. A reference labelled by degree, as
    // in U03.L02, is a different task: the learner matches a target to the named references.
    for (const where of [
      "U03.L01 S2",
      "U03.L03 S5",
      "U04.L03 S3",
      "U05.L01 S7",
      "U05.L03 S2",
      "U06.L12 S5",
      "U07.L01 S5",
      "U07.L02 S6",
      "U07.L05 S2",
      "U08.L02 S6",
    ]) {
      expect(cards(stepAt(where)).map((c) => c.label)).toEqual(["Card A", "Card B"]);
    }
  });

  test("one pass through every clip fits the step, including nested pairs", async () => {
    const problems: string[] = [];
    for (const { where, exercise, seconds } of [...steps, ...checkpointItems]) {
      let total = 0;
      for (const ex of flattenExercise(exercise)) {
        if (ex.kind === "listen") {
          for (const item of ex.items) total += item.bars / (await play(item.code, item.bars)).cps;
        }
        const options = cards(ex);
        const heard = new Set<string>();
        for (const option of options) {
          const at = `${where}/${ex.id}/${option.id}`;
          if (!option.audioBars) {
            problems.push(`${at} lacks an audition length`);
            continue;
          }
          const { events, cps } = await play(option.audio, option.audioBars);
          total += option.audioBars / cps;
          // Ignore code locations and track names. Include sound parameters for timbre comparisons.
          const sound = JSON.stringify(events.map(({ begin, end, value }) => [begin, end, value]));
          if (!events.length || heard.has(sound)) problems.push(`${at} is empty or duplicates another card`);
          heard.add(sound);
        }
      }
      if (total > seconds) problems.push(`${where} needs ${total.toFixed(1)} seconds in ${seconds}`);
    }
    expect(problems).toEqual([]);
  }, 30_000);

  test("the hook keeps its rhythm and only one card repeats the opening in bar 3", async () => {
    const opening = stepAt("U07.L10 S1");
    if (opening.kind !== "listen") throw new Error("Expected a listening example");
    const item = opening.items[0];
    const hook = await play(item?.code, item?.bars);
    expect(hook.events.filter((e) => e.track === "mel" && e.midi === 65).map((e) => e.onset)).toEqual([7.75]);
    const ex = stepAt("U07.L10 S2");
    if (ex.kind !== "identify") throw new Error("Expected a comparison");
    const matches = [];
    const onsets = new Set<string>();
    for (const card of cards(ex)) {
      const { events } = await play(card.audio, card.audioBars);
      onsets.add(events.map((e) => e.begin).join(" "));
      const first = pitches(events, "mel", 0);
      const third = pitches(events, "mel", 2);
      expect(third).toHaveLength(3);
      if (third.join() === first.join()) matches.push(card.id);
    }
    expect(onsets.size).toBe(1);
    expect(matches).toEqual(ex.correct.choice ?? []);
  });

  test("each Aeolian pair has exactly one tune landing on A twice", async () => {
    const exercise = stepAt("U10.L05 S5");
    if (exercise.kind !== "all") throw new Error("Expected pairs");
    expect(exercise.parts).toHaveLength(4);
    for (const ex of exercise.parts) {
      if (ex.kind !== "identify") throw new Error("Expected a comparison");
      const matches = [];
      for (const card of cards(ex)) {
        const { events } = await play(card.audio, card.audioBars);
        const endings = [0, 1].map((bar) => Number(pitches(events, "mel", bar).at(-1)) % 12);
        if (endings[0] === 9) matches.push(card.id);
        expect(endings).toEqual(endings[0] === 9 ? [9, 9] : [0, 0]);
      }
      expect(matches).toEqual(ex.correct.choice ?? []);
    }
  });

  test("five and seven notes share attack times, endpoints and melodic contour in each direction", async () => {
    const ex = stepAt("U11.L01 S5");
    if (ex.kind !== "all") throw new Error("Expected scale phrases");
    const shapes = new Map<number, Set<string>>();
    const pairs = new Map<number, Set<string>>();
    for (const part of ex.parts) {
      if (part.kind !== "identify" || part.stimulus.src !== "code")
        throw new Error("Expected recorded phrase");
      const { events } = await play(part.stimulus.code, part.stimulus.bars);
      const mel = events.filter((e) => e.track === "mel");
      const notes = pitches(mel, "mel");
      expect(notes).toHaveLength(8);
      const pcs = [...new Set(notes.map((n) => n % 12))].sort((a, b) => a - b);
      const five = part.correct.choice?.[0] === "five";
      expect(pcs).toEqual(five ? [0, 2, 4, 7, 9] : [0, 2, 4, 5, 7, 9, 11]);
      const gaps = notes.slice(1).map((n, i) => n - Number(notes[i]));
      expect(gaps.some((gap) => Math.abs(gap) === 1)).toBe(!five);
      const first = Number(notes[0]);
      const pair = pairs.get(first) ?? new Set<string>();
      pair.add(String(part.correct.choice?.[0]));
      pairs.set(first, pair);
      const shape = JSON.stringify([mel.map((e) => e.begin), gaps.map(Math.sign), notes.at(-1)]);
      const group = shapes.get(first) ?? new Set<string>();
      group.add(shape);
      shapes.set(first, group);
    }
    expect([...shapes.values()].map((s) => s.size)).toEqual([1, 1]);
    for (const pair of pairs.values()) expect([...pair].sort()).toEqual(["five", "seven"]);
  });

  test("only the chosen dominant keeps the same Rhodes note on top", async () => {
    const ex = stepAt("J2.L03 S3");
    if (ex.kind !== "identify") throw new Error("Expected a comparison");
    const matches = [];
    for (const card of cards(ex)) {
      const { events } = await play(card.audio, card.audioBars);
      const top = [0, 1].map((bar) => Math.max(...pitches(events, "chords", bar)));
      expect(top[1]).toBe(72);
      if (top[0] === top[1]) matches.push(card.id);
    }
    expect(matches).toEqual(ex.correct.choice ?? []);
  });
});
