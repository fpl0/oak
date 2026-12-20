import { expect, test } from "bun:test";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, generateTrial } from "@oak/drills";
import { qualityOf } from "@oak/theory";
import { practicePiano } from "./piano-levels.ts";
import { triadExamples, triadPreview } from "./triad-preview.ts";

const id = "fam.chd.quality-triad";
const family = createRegistry(FAMILIES, []).family(id);
const { def } = family;
const taught = new Set(["U05.L02", "U05.L03"]);
const first = ["maj", "min"];
const all = [...first, "dim", "aug"];
const preview = (level: number, openCategories = all) => {
  const setup = triadPreview(def, level, { openCategories }, taught);
  if (!setup) throw new Error("Missing triad comparisons");
  return setup;
};

test("Practice offers only taught contrasts and defaults to the chosen starting level", () => {
  expect(triadPreview({ ...def, id: "fam.chd.quality-7th" }, 1, { openCategories: all }, taught)).toBeNull();
  expect(triadPreview(def, 1, undefined, new Set())).toBeNull();
  expect(triadPreview(def, 0, { openCategories: all }, taught)).toBeNull();
  expect(triadPreview(def, 1, undefined, new Set(["U05.L02"]))?.pairs.map((c) => c.second)).toEqual(["min"]);
  expect(preview(1, first).pairs.map((c) => c.second)).toEqual(["min"]);
  expect(preview(3, [...first, "dim"]).pairs.map((c) => c.second)).toEqual(["min", "dim"]);
  for (const level of [1, 2, 3, 4, 5, 6]) {
    const setup = preview(level);
    expect(setup.pairs.map((c) => c.second)).toEqual(["min", "dim", "aug"]);
    expect(setup.initial.second).toBe(level <= 2 ? "min" : level === 3 ? "dim" : "aug");
    expect(setup.extra.map((p) => p.second)).toEqual(
      level <= 2 ? ["dim", "aug"] : level === 3 ? ["aug"] : [],
    );
  }
});

test("the first root uses identical piano loudness trims on both sides of each contrast", () => {
  for (const pair of preview(4).pairs) {
    const models = triadExamples(pair, "D");
    for (const clips of [models.whole, models.focus]) {
      const settings = clips.map((c) =>
        practicePiano(c.example).events.map(({ at, dur, value: { note, ...rest } }) => ({
          at,
          dur,
          ...rest,
        })),
      );
      expect(settings[0]).toEqual(settings[1]);
    }
  }
});

test("one voice changes a half step, with matching level, timing, spelling and root in every view", () => {
  for (const root of ["C", "D"] as const) {
    for (const pair of preview(4).pairs) {
      const sounds = triadExamples(pair, root);
      const midis = sounds.whole.map((c) => c.example.events.map((e) => Number(e.value.note)));
      expect(sounds.first.spelling[0]).toBe(root);
      expect(sounds.second.spelling[0]).toBe(root);
      expect(sounds.second.spelling.filter((n, i) => n !== sounds.first.spelling[i])).toEqual([
        sounds.second.spelling[pair.voice] as string,
      ]);
      expect(sounds.first.spelling[pair.voice]).toBe(
        root === "C" ? (pair.voice === 1 ? "E" : "G") : pair.voice === 1 ? "F♯" : "A",
      );
      expect(sounds.second.spelling[pair.voice]).toBe(
        (root === "C" ? { min: "E♭", dim: "G♭", aug: "G♯" } : { min: "F", dim: "A♭", aug: "A♯" })[
          pair.second
        ],
      );
      const rootMidi = root === "C" ? 48 : 50;
      const changed = pair.second === "aug" ? 1 : -1;
      expect(midis[1]?.map((note, i) => note - Number(midis[0]?.[i]))).toEqual(
        pair.voice === 1 ? [0, changed, 0, 0] : [0, 0, changed, 0],
      );
      expect(midis.map((chord) => qualityOf(chord.slice(0, 3).map((n) => n - rootMidi)))).toEqual([
        pair.first,
        pair.second,
      ]);
      for (const [i, whole] of sounds.whole.entries()) {
        expect(whole.example.events.map((e) => e.at)).toEqual([0, 0, 0, 0]);
        expect(midis[i]?.[3]).toBe(rootMidi + 12);
        const focus = sounds.focus[i]?.example.events;
        expect(focus?.map((e) => e.value.note)).toEqual([rootMidi, midis[i]?.[pair.voice]]);
        expect(focus?.[1]?.at).toBeGreaterThan(0);
        expect(focus?.[1]?.at).toBeLessThan(whole.example.durationSec / 2);
      }
      for (const clip of [...sounds.whole, ...sounds.focus]) {
        expect(clip.example.preload).toEqual(["piano"]);
        for (const { at, dur, value } of clip.example.events) {
          expect(value.s).toBe("piano");
          expect(value.gain).toBe(0.62);
          expect(at + dur + Number(value.release)).toBeLessThan(clip.example.durationSec);
        }
      }
    }
  }
});

test("the complete models use the same close voicing and register as the early drill", () => {
  for (const pair of preview(4).pairs) {
    const level = pair.second === "min" ? 1 : pair.second === "dim" ? 3 : 4;
    for (const root of ["C", "D"] as const) {
      const examples = triadExamples(pair, root);
      for (const [i, category] of [pair.first, pair.second].entries()) {
        let sample: number[] | undefined;
        for (let seed = 0; seed < 256; seed++) {
          const trial = generateTrial(
            family,
            { family: id, index: 0, category, level, seed },
            DEFAULT_PROFILE,
            all,
          );
          const notes = trial.params.midis as number[];
          if (notes[0] !== (root === "C" ? 48 : 50)) continue;
          sample = notes;
          break;
        }
        expect(sample).toEqual(examples.whole[i]?.example.events.map((e) => Number(e.value.note)));
      }
    }
  }
});
