// `fam.mel.nct`: name the non-chord tone (exercises §4.4, contracts §7.3). One bar in a major key: a
// half-bar of each of two chords and a melody with exactly one non-chord tone, marked on the staff (from
// level 4, heard only). Each pattern is the textbook shape of its kind:
//   passing      step, step, same direction, between two chord tones, unaccented
//   neighbour    step away and back to the same chord tone, unaccented
//   appoggiatura reached by leap, on the strong beat of the new chord, resolved by step
//   suspension   the same pitch held over the chord change (prepared as a chord tone), resolved down by step
// (Anticipation and escape tones are not taught by a lesson of the course, so the family never asks them.)
import type { KeySpec } from "@oak/content-kit";
import { type ApproachKind, approachKind, approachTones, chordOf as chordId } from "@oak/theory";
import { buildPiece } from "../build.ts";
import { mod, type RnChord, rnRootPc, spellMidi, stepToMidi } from "../kernel.ts";
import { rn, voiceChord, voiceProgression } from "../music.ts";
import { atom, type Node, rest, seq } from "../pat.ts";
import {
  cueOf,
  type GenCtx,
  type Generator,
  jitter,
  pickKey,
  pickSound,
  pickTempo,
  trialOf,
} from "./common.ts";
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
        [2, 2],
        [0, 2],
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

// --- the bass's approach note (U08.L03) ---------------------------------------------------------------

/** The three answers of U08.L03 S5 ("Which side?"), in its words and ids. */
export const APPROACH_SIDES: readonly { id: string; label: string }[] = [
  { id: "above", label: "From a step above" },
  { id: "below", label: "From a step below, in the key" },
  { id: "outside", label: "From a half step below, outside the key" },
];
/** The answer of each approach as `@oak/theory`'s `approachKind` names it. */
export const SIDE_OF_KIND: Readonly<Partial<Record<ApproachKind, string>>> = {
  "diatonic-above": "above",
  "diatonic-below": "below",
  "chromatic-below": "outside",
};
/** The diatonic triads a bass walks between: degree (0-based scale step) and quality. */
const TRIADS: readonly { step: number; chord: RnChord }[] = [
  { step: 0, chord: rn("1", "maj") },
  { step: 1, chord: rn("2", "min") },
  { step: 2, chord: rn("3", "min") },
  { step: 3, chord: rn("4", "maj") },
  { step: 4, chord: rn("5", "maj") },
  { step: 5, chord: rn("6", "min") },
];

/**
 * "Which side?" by ear (`fam.mel.nct`'s approach category, U08.L03): three bars in a major key, chords with their
 * roots in the bass. Bar 1 is home (I), bar 2 another chord whose root plays on beats 1 and 3 and an approach note
 * on beat 4, bar 3 the next chord's root. The approach is the key's next scale degree above or below the new root
 * (a whole or a half step: E into F and B into C are half steps in C major, so a step in the key), or the half
 * step below it from outside the key (F♯ into G), as `approachTones` gives them; the answer is what
 * `approachKind` reads in the notes, so a half step is never the answer by itself.
 */
function approachTrial(ctx: GenCtx) {
  const key: KeySpec = pickKey(ctx, "major");
  const side = ctx.rng.pick(APPROACH_SIDES).id;
  // Into a root whose half step below lies outside the key only (2, 3, 5, 6): below 1 and 4 is a note of the key.
  const targets = side === "outside" ? TRIADS.filter((t) => [1, 2, 4, 5].includes(t.step)) : TRIADS;
  const target = ctx.rng.pick(targets);
  // The roots in a bass player's octave (E2–E♭3); the new root the nearer of its octaves to bar 2's root.
  const rootMidi = (step: number) => {
    const m = stepToMidi(step, key, 2);
    return m < 40 ? m + 12 : m > 51 ? m - 12 : m;
  };
  const kind = (Object.keys(SIDE_OF_KIND) as ApproachKind[]).find(
    (k) => SIDE_OF_KIND[k] === side,
  ) as ApproachKind;
  const near = (pc: number, to: number) => to - 6 + mod(pc - (to - 6), 12);
  // Bar 2's chord: neither home nor the target, and its root is not the approach note (beat 4 must move).
  const froms = TRIADS.filter((t) => {
    if (t.step === 0 || t.step === target.step) return false;
    const tm = near(rootMidi(target.step), rootMidi(t.step));
    return mod(approachTones(tm, key)[kind].midi - rootMidi(t.step), 12) !== 0;
  });
  const from = ctx.rng.pick(froms);
  const fromMidi = rootMidi(from.step);
  const targetMidi = near(rootMidi(target.step), fromMidi);
  const tone = approachTones(targetMidi, key)[kind];
  // The answer is what the theory package reads in the notes, not the side asked for.
  const answer = SIDE_OF_KIND[
    approachKind(
      tone.midi,
      chordId(spellMidi(targetMidi, key).pc, target.chord.quality as "maj" | "min"),
      key,
    ) as ApproachKind
  ] as string;
  const name = (m: number) => spellMidi(m, key).code;
  const homeMidi = rootMidi(0);
  const bass: Node = {
    t: "alt",
    items: [
      seq([atom(name(homeMidi)), rest, atom(name(homeMidi)), atom(name(homeMidi))]),
      seq([atom(name(fromMidi)), rest, atom(name(fromMidi)), atom(tone.name.toLowerCase())]),
      atom(name(targetMidi)),
    ],
  };
  // The chords above the bass, voice-led (their own bass left out: the bass line plays the roots).
  const voiced = voiceProgression([rn("1", "maj"), from.chord, target.chord], key).map((v) => ({
    ...v,
    midis: v.midis.slice(1),
  }));
  const piece = buildPiece({
    bpm: pickTempo(ctx),
    bars: 3,
    tracks: [
      chordTrack(
        ctx,
        key,
        voiced.map((v) => [v]),
        { gain: 0.35 },
      ),
      { label: "bass", src: "note", pat: bass, s: "ebass", gain: jitter(ctx, 0.8) },
    ],
  });
  return trialOf(piece, { choice: [answer] }, cueOf(ctx), {
    mode: "choice",
    key,
    options: APPROACH_SIDES.map((o) => o.id),
    optionLabels: Object.fromEntries(APPROACH_SIDES.map((o) => [o.id, o.label])),
    approach: { midi: tone.midi, target: targetMidi, from: fromMidi, kind },
    prompt:
      "Bar 1 is home. Where does the bass's note on beat 4 of bar 2 come from into the next chord: a step above, a step below in the key, or a half step below from outside the key?",
  });
}

export const melodyNct: Generator = {
  name: "melody-nct",
  generate(ctx) {
    if (ctx.category === "approach") return approachTrial(ctx);
    const pats = NCT_PATTERNS[ctx.category] ?? (NCT_PATTERNS.passing as NctPattern[]);
    const p = ctx.rng.pick(pats);
    const key: KeySpec = pickKey(ctx, "major");
    const octave = pickOctave(ctx.rng, key, 60, 67);
    const chords = p.chords.map((c) => CHORD[c]);
    // The chords sit under the melody (bass in the second octave, upper voices from D3), so the melody and
    // its marked note stand out on top.
    const voiced = chords.map((c) =>
      voiceChord(rnRootPc(c, key), c.quality, { bass: [36, 47], upperFloor: 50 }),
    );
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
          (c) => c !== "approach" && (ctx.openCategories.includes(c) || c === ctx.category),
        ),
        ctx.category,
      ]),
    ];
    return trialOf(piece, { choice: [ctx.category] }, cueOf(ctx), {
      mode: "choice",
      key,
      options,
      chords: p.chords,
      melody: p.mel.map(([s]) => stepToMidi(s, key, octave)),
      markedIndex: p.marked,
      /** 1-based beat of the marked note ("2.5" = the "and" of 2). */
      markedBeat: 1 + (onsets[p.marked] as number) / 2,
      showStaff: !earOnly,
      prompt: earOnly
        ? "One melody note is not in the chord. What kind of note is it?"
        : "What kind of non-chord tone is the marked note?",
    });
  },
};
