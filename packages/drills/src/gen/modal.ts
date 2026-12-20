// U14. A pair of one-bar lines changes a single pitch. A four-bar vamp puts the same change in
// a chord. Both can be worked out from the named keys, even when the learner cannot hear the change yet.
import type { KeySpec } from "@oak/content-kit";
import { buildPiece } from "../build.ts";
import { diatonicChord, formatRn, rnRoot, scaleNames, spellChord } from "../kernel.ts";
import { voiceProgression } from "../music.ts";
import { line } from "../pat.ts";
import { cueOf, type Generator, pickKey, pickSound, pickTempo, trialOf } from "./common.ts";
import { chordTrack, pickOctave, stepTrack } from "./keyed.ts";

type Mode = "mixolydian" | "dorian" | "lydian" | "phrygian";
interface Colour {
  source: "major" | "minor";
  changed: number; // Scale degree, counted from 1.
  hint: string;
  // A single changed attack per bar, always approached or left by step. 0 and 7 are home.
  lines: (number | null)[][];
  vamp: number[]; // Degrees of the mode. Its characteristic chord always sounds in bar 2.
}
const COLOURS: Record<Mode, Colour> = {
  mixolydian: {
    source: "major",
    changed: 7,
    hint: "lowered 7th",
    lines: [
      [7, 6, 4, 7],
      [4, 5, 6, 7],
      [7, null, 4, 5, 6, 7, 4, null],
    ],
    vamp: [1, 7, 4, 1],
  },
  dorian: {
    source: "minor",
    changed: 6,
    hint: "raised 6th",
    lines: [
      [2, 4, 5, 4],
      [7, 6, 5, 4],
      [0, 2, 4, null, 5, 4, 2, null],
    ],
    vamp: [1, 4, 1, 4],
  },
  lydian: {
    source: "major",
    changed: 4,
    hint: "raised 4th",
    lines: [
      [0, 2, 3, 4],
      [4, 3, 2, 0],
      [0, null, 2, 3, 4, 2, 0, null],
    ],
    vamp: [1, 2, 1, 2],
  },
  phrygian: {
    source: "minor",
    changed: 2,
    hint: "lowered 2nd",
    lines: [
      [0, 2, 1, 0],
      [4, 2, 1, 0],
      [0, null, 2, 4, 2, 1, 0, null],
    ],
    vamp: [1, 2, 1, 2],
  },
};
const title = (mode: Mode) => mode.charAt(0).toUpperCase() + mode.slice(1);
const shown = (tonic: string) => tonic.replace("b", "♭").replace("#", "♯");

// The two pairs of modes have separate families. Correctly spelling Mixolydian and Dorian
// contributes to S12 only. Lydian and Phrygian contribute to S13.
export const modalNote: Generator = {
  name: "key-modal-note",
  generate(ctx) {
    const mode = ctx.category as Mode;
    const colour = COLOURS[mode];
    const key = pickKey(ctx, mode);
    const source: KeySpec = { tonic: key.tonic, mode: colour.source };
    const sourceName = colour.source === "minor" ? "natural minor" : "major";
    const reverse = ctx.levelNo >= 3 && ctx.rng.next() < 0.5;
    const pair = reverse ? [key, source] : [source, key];
    const octave = pickOctave(ctx.rng, key, 57, 68);
    const notes = ctx.rng.pick(colour.lines);
    const sound = pickSound(ctx);
    const tracks = pair.map((scale, i) =>
      stepTrack(scale, octave, i === 0 ? [line(notes), null] : [null, line(notes)], sound, {
        label: i === 0 ? "mel" : "vox",
      }),
    );
    const piece = buildPiece({ bpm: pickTempo(ctx), bars: 2, tracks });
    const text = pair.map((scale) => scaleNames(scale)[colour.changed - 1] as string);
    const keys = pair.map((scale) => `${shown(key.tonic)} ${scale === source ? sourceName : title(mode)}`);
    const ask =
      ctx.levelNo === 1
        ? `Spell the ${colour.hint} you hear in bar 2.`
        : ctx.levelNo === 2
          ? "Which note in bar 2 gives the mode its colour? Write its name."
          : "Spell the note that changes, first as it sounds in bar 1, then in bar 2. Separate the names with a space.";
    return trialOf(piece, { text: ctx.levelNo < 3 ? text.slice(1) : text }, cueOf(ctx), {
      key,
      ui: "text",
      textKind: "note",
      prompt: `The line moves from ${keys[0]} to ${keys[1]}. ${ask} Use # or b as needed.`,
    });
  },
};

export const modalChord: Generator = {
  name: "harmony-modal-chord",
  generate(ctx) {
    const mode = ctx.category as Mode;
    const key = pickKey(ctx, mode);
    const chords = COLOURS[mode].vamp.map((degree) => diatonicChord(key, degree));
    const target = chords[1] as (typeof chords)[number];
    const text = spellChord(rnRoot(target, key), target.quality);
    const loop = chords.map((c) => formatRn(c).replace(/^b/, "♭")).join(" ");
    const voiced = voiceProgression(chords, key, { center: ctx.rng.int(60, 67) });
    const part = chordTrack(
      ctx,
      key,
      voiced.map((v) => [v]),
      { sound: pickSound(ctx) },
    );
    const piece = buildPiece({ bpm: pickTempo(ctx), bars: 4, tracks: [part] });
    return trialOf(piece, { text }, cueOf(ctx), {
      key,
      ui: "text",
      textKind: "note",
      prompt: `In ${shown(key.tonic)} ${title(mode)}, the band plays ${loop}, one chord per bar. Spell the chord in bar 2 from the root up. Separate the three notes with spaces and use # or b as needed.`,
    });
  },
};
