// `fam.mel.nct`: name the non-chord tone (exercises §4.4, contracts §7.3). One bar in a major key: a
// half-bar of each of two chords and a melody with exactly one non-chord tone, marked on the staff (from
// level 4, heard only). Each pattern is the textbook shape of its kind:
//   passing      step, step, same direction, between two chord tones, unaccented
//   neighbour    step away and back to the same chord tone, unaccented
//   appoggiatura reached by leap, on the strong beat of the new chord, resolved by step
//   suspension   the same pitch held over the chord change (prepared as a chord tone), resolved down by step
// (Anticipation and escape tones are not taught by a lesson of the course, so the family never asks them.)
import type { KeySpec } from "@oak/content-kit";
import { buildPiece } from "../build.ts";
import { mod, type RnChord, stepToMidi } from "../kernel.ts";
import { closeVoices, rn } from "../music.ts";
import { atom, type Node, seq } from "../pat.ts";
import { cueOf, type Generator, jitter, pickKey, pickSound, pickTempo, trialOf } from "./common.ts";
import { chordTrack, pickOctave } from "./keyed.ts";

type Chord = "I" | "IV" | "V";
const CHORD: Readonly<Record<Chord, RnChord>> = {
  I: rn("1", "maj"),
  IV: rn("4", "maj"),
  V: rn("5", "maj"),
};
/** Scale steps (mod 7) of each chord's tones. */
const TONES: Readonly<Record<Chord, readonly number[]>> = { I: [0, 2, 4], IV: [3, 5, 0], V: [4, 6, 1] };

export interface NctPattern {
  /** The chord of each half bar. */
  chords: [Chord, Chord];
  /** Melody: [scale step, length in eighths]; the lengths fill the bar (8). */
  mel: [number, number][];
  /** Index in `mel` of the non-chord tone. */
  marked: number;
}
export const NCT_PATTERNS: Readonly<Record<string, readonly NctPattern[]>> = {
  passing: [
    {
      chords: ["I", "V"],
      mel: [
        [2, 2],
        [3, 2],
        [4, 2],
        [4, 2],
      ],
      marked: 1,
    },
    {
      chords: ["I", "V"],
      mel: [
        [0, 2],
        [2, 1],
        [3, 1],
        [4, 4],
      ],
      marked: 2,
    },
    {
      chords: ["I", "IV"],
      mel: [
        [7, 2],
        [7, 1],
        [6, 1],
        [5, 4],
      ],
      marked: 2,
    },
    {
      chords: ["I", "V"],
      mel: [
        [0, 1],
        [1, 1],
        [2, 2],
        [1, 4],
      ],
      marked: 1,
    },
    {
      chords: ["I", "IV"],
      mel: [
        [4, 1],
        [3, 1],
        [2, 2],
        [3, 4],
      ],
      marked: 1,
    },
  ],
  neighbour: [
    {
      chords: ["I", "V"],
      mel: [
        [2, 1],
        [3, 1],
        [2, 2],
        [1, 4],
      ],
      marked: 1,
    },
    {
      chords: ["I", "V"],
      mel: [
        [4, 1],
        [3, 1],
        [4, 2],
        [4, 2],
        [6, 2],
      ],
      marked: 1,
    },
    {
      chords: ["I", "IV"],
      mel: [
        [0, 1],
        [-1, 1],
        [0, 2],
        [0, 2],
        [3, 2],
      ],
      marked: 1,
    },
    {
      chords: ["I", "V"],
      mel: [
        [2, 2],
        [3, 1],
        [2, 1],
        [1, 4],
      ],
      marked: 1,
    },
    {
      chords: ["I", "V"],
      mel: [
        [4, 2],
        [4, 1],
        [5, 1],
        [4, 4],
      ],
      marked: 2,
    },
    {
      chords: ["I", "IV"],
      mel: [
        [2, 2],
        [0, 1],
        [1, 1],
        [0, 4],
      ],
      marked: 2,
    },
  ],
  appoggiatura: [
    {
      chords: ["I", "V"],
      mel: [
        [2, 2],
        [0, 2],
        [5, 2],
        [4, 2],
      ],
      marked: 2,
    },
    {
      chords: ["I", "V"],
      mel: [
        [4, 2],
        [2, 2],
        [7, 2],
        [6, 2],
      ],
      marked: 2,
    },
    {
      chords: ["I", "IV"],
      mel: [
        [0, 2],
        [2, 2],
        [6, 2],
        [5, 2],
      ],
      marked: 2,
    },
  ],
  suspension: [
    {
      chords: ["I", "V"],
      mel: [
        [2, 2],
        [0, 4],
        [-1, 2],
      ],
      marked: 1,
    },
    {
      chords: ["IV", "I"],
      mel: [
        [5, 2],
        [3, 4],
        [2, 2],
      ],
      marked: 1,
    },
    {
      chords: ["I", "V"],
      mel: [
        [4, 2],
        [7, 4],
        [6, 2],
      ],
      marked: 1,
    },
  ],
};

export const isChordTone = (step: number, chord: Chord): boolean => TONES[chord].includes(mod(step, 7));

const CHORD_TONE_OPTIONS = ["both", "beat-1", "beat-3"] as const;
const CHORD_TONE_LABELS: Readonly<Record<(typeof CHORD_TONE_OPTIONS)[number], string>> = {
  both: "Both beats 1 and 3 are chord tones",
  "beat-1": "Beat 1 is not in the chord",
  "beat-3": "Beat 3 is not in the chord",
};
const CHORD_TONE_PATTERNS: Readonly<
  Record<(typeof CHORD_TONE_OPTIONS)[number], readonly [Chord, Chord, number[]][]>
> = {
  both: [
    ["I", "V", [2, 3, 4, 1]],
    ["I", "IV", [4, 2, 3, 5]],
    ["IV", "I", [5, 4, 2, 0]],
  ],
  "beat-1": [
    ["I", "V", [1, 2, 4, 6]],
    ["I", "IV", [3, 2, 5, 3]],
    ["IV", "I", [4, 3, 2, 0]],
  ],
  "beat-3": [
    ["I", "V", [2, 1, 0, 1]],
    ["I", "IV", [4, 2, 4, 3]],
    ["IV", "I", [5, 3, 1, 2]],
  ],
};

function chordToneTrial(ctx: Parameters<Generator["generate"]>[0]) {
  const kind = ctx.rng.pick(CHORD_TONE_OPTIONS);
  const [c1, c2, steps] = ctx.rng.pick(CHORD_TONE_PATTERNS[kind]);
  const key: KeySpec = pickKey(ctx, "major");
  let octave = pickOctave(ctx.rng, key, 60, 71);
  const voiced = closeVoices([CHORD[c1], CHORD[c2]], key, 57);
  const maxChord = Math.max(...voiced.flatMap((v) => v.midis));
  while (Math.min(...steps.map((s) => stepToMidi(s, key, octave))) <= Math.max(maxChord, 62)) octave++;
  const melNode: Node = seq(
    steps.map((s) => atom(s)),
    steps.map(() => 2),
  );
  const piece = buildPiece({
    bpm: pickTempo(ctx),
    bars: 1,
    tracks: [
      chordTrack(ctx, key, [voiced], { gain: 0.4 }),
      { label: "mel", src: "n", pat: melNode, key, octave, s: pickSound(ctx), gain: jitter(ctx, 0.75) },
    ],
  });
  const earOnly = ctx.level.earOnly === true;
  return trialOf(piece, { choice: [kind] }, cueOf(ctx), {
    mode: "choice",
    key,
    options: [...CHORD_TONE_OPTIONS],
    optionLabels: CHORD_TONE_LABELS,
    chords: [c1, c2],
    melody: steps.map((s) => stepToMidi(s, key, octave)),
    showStaff: !earOnly,
    ...(earOnly ? {} : { staff: { clef: "grand" } }),
    prompt: "Listen to the strong beats (beats 1 and 3) against the chords. Do both land on chord tones?",
  });
}

export const melodyNct: Generator = {
  name: "melody-nct",
  generate(ctx) {
    if (ctx.category === "chord-tone") return chordToneTrial(ctx);
    const pats = NCT_PATTERNS[ctx.category] ?? (NCT_PATTERNS.passing as NctPattern[]);
    const p = ctx.rng.pick(pats);
    const key: KeySpec = pickKey(ctx, "major");
    let octave = pickOctave(ctx.rng, key, 60, 71);
    const chords = p.chords.map((c) => CHORD[c]);
    // Keep the close-voiced accompaniment within acoustic low-interval limits (≥ C3 / 48) and strictly below the melody.
    const voiced = closeVoices(chords, key, 57);
    const maxChord = Math.max(...voiced.flatMap((v) => v.midis));
    while (Math.min(...p.mel.map(([s]) => stepToMidi(s, key, octave))) <= Math.max(maxChord, 62)) octave++;
    const melNode: Node = seq(
      p.mel.map(([s]) => atom(s)),
      p.mel.map(([, l]) => l),
    );
    const melSound = pickSound(ctx);
    const piece = buildPiece({
      bpm: pickTempo(ctx),
      bars: 1,
      tracks: [
        chordTrack(ctx, key, [voiced], { gain: 0.4 }),
        { label: "mel", src: "n", pat: melNode, key, octave, s: melSound, gain: jitter(ctx, 0.75) },
      ],
    });
    let at = 0;
    const onsets = p.mel.map(([, l]) => {
      const o = at;
      at += l;
      return o;
    });
    const earOnly = ctx.level.earOnly === true;
    const options = [
      ...new Set([
        ...ctx.level.categories.filter(
          (c) => c !== "chord-tone" && (ctx.openCategories.includes(c) || c === ctx.category),
        ),
        ctx.category,
      ]),
    ];
    const markedBeat = ctx.category === "suspension" ? 3 : 1 + (onsets[p.marked] as number) / 2;
    return trialOf(piece, { choice: [ctx.category] }, cueOf(ctx), {
      mode: "choice",
      key,
      options,
      chords: p.chords,
      melody: p.mel.map(([s]) => stepToMidi(s, key, octave)),
      markedIndex: p.marked,
      /** 1-based beat where the marked note clashes with the chord ("2.5" = the "and" of 2; suspensions clash on beat 3). */
      markedBeat,
      showStaff: !earOnly,
      ...(earOnly ? {} : { staff: { clef: "grand" } }),
      prompt: earOnly
        ? "One melody note is not in the chord. What kind of note is it?"
        : "One melody note is not in the chord. What kind of non-chord tone is it?",
    });
  },
};
