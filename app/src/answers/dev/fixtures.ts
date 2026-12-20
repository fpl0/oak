// The answer gallery's examples: one or two per kind, each with the expected answer and a partly wrong sample, so
// every state (idle, pending, correct, wrong, revealed) can be drawn from real data. Musical claims are checked
// in `fixtures.test.ts` with headless Strudel and @oak/theory.
import type { KeySpec } from "@oak/api";
import type { MeterSpec, Rat } from "@oak/content-kit";
import { CADENCE_OPTIONS, FUNCTION_OPTIONS, formLetters, R } from "@oak/content-kit";
import { parseNoteList } from "@oak/notation";
import { METERS } from "@oak/theory";
import { barGridStart } from "../bar-grid.ts";
import { type AnswerEnv, appAudio, NEUTRAL_PROFILE } from "../env.tsx";
import { formMapSections } from "../form-map.ts";
import { rnMidis } from "../harmony.ts";
import { parseSignatureValue } from "../keys/circle.ts";
import { readsAs, type TextKind } from "../normalize.ts";
import { emptyValue } from "../response.ts";
import { groupingMarks, lanesReport, sameEuclid, splitLanes } from "../rhythm7.ts";
import { valueDegrees } from "../scale.ts";
import { centsText, DEFAULT_SING_TOL, degreeNotes } from "../sing.ts";
import { engrave, normalizeStaffValue, staffChords, staffContext, staffNotes } from "../staff/model.ts";
import { padGrid, tapReport, targetPlace, targetSeconds } from "../tap.ts";
import type {
  AnswerFeedback,
  AnswerKind,
  AnswerSpec,
  AnswerSpecOf,
  AnswerValue,
  PartMark,
  SungSummary,
} from "../types.ts";
import { WAVE5_FIXTURES } from "./fixtures-wave5.ts";
import { WAVE6_FIXTURES } from "./fixtures-wave6.ts";
import { WAVE7_FIXTURES } from "./fixtures-wave7.ts";

export interface Fixture<K extends AnswerKind = AnswerKind> {
  id: string;
  kind: K;
  title: string;
  /** The question, as a host would show it above the widget. */
  prompt: string;
  spec: AnswerSpecOf<K>;
  expected: AnswerValue<K>;
  /** A filled answer with at least one wrong part (the pending and wrong states). */
  sample: AnswerValue<K>;
  /** The host's message on the wrong state. */
  wrongMessage?: string;
  env?: AnswerEnv;
}

const fx = <K extends AnswerKind>(f: Fixture<K>): Fixture => f as unknown as Fixture;

/** One bar of quarters plus the "and" of 3 at 90 BPM: the tap gallery's rhythm, in bars from bar 1. */
export const TAP_RHYTHM = [0, 0.25, 0.5, 0.625, 0.75] as const;
export const TAP_BPM = 90;

export const CLICK_CODE = 'setcpm(90/4)\n\nkick: s("bd ~ bd ~")\nsnare: s("~ sd ~ sd")';
/** The first `sd` atom of CLICK_CODE (the snare on beat 2). */
export const CLICK_CODE_SNARE = { from: CLICK_CODE.indexOf("sd"), to: CLICK_CODE.indexOf("sd") + 2 };
export const MELODY_CODE = 'setcpm(90/4)\n\nmel: n("0 2 4 2").scale("C4:major").s("piano")';

/** U02.L04's staff answer, and a G-major line with rhythm (1 2 3 1 | 5 1). */
export const STAFF_C_MAJOR = "C4:4 E4:4 G4:4 C5:4";
export const STAFF_G_MAJOR = "G4:4 A4:4 B4:4 G4:4 | D5:2 G4:2";
/** 1 3 5 in A major from A3, one per second after a four-beat count-in at 120 (the fake-mic WAVs sing it). */
export const SING_TONIC = 57;
export const SING_PATTERN = degreeNotes(SING_TONIC, ["1", "3", "5"], { beat: 1, start: 0 });
/** Wave 4: C, then G/B, as staff chords. */
export const STAFF_CHORDS = "[C4,E4,G4]:2 [B3,D4,G4]:2";
export const C_MAJOR: KeySpec = { tonic: "C", mode: "major" };
export const F_MAJOR: KeySpec = { tonic: "F", mode: "major" };
/** The function strip's loop, one numeral per bar. */
export const FUNCTION_LOOP = ["I", "IV", "V", "I"] as const;

/** Plays a numeral in a key on the app's piano (the gallery's stand-in for a host's Band). */
export function playNumeral(rn: string, key: KeySpec): void {
  const m = rnMidis(rn, key);
  if (m) appAudio.playNote(m, { dur: 1 });
}

export const FIXTURES: Fixture[] = [
  fx({
    id: "choice",
    kind: "choice",
    title: "Single choice",
    prompt: "In C major, which chord is IV?",
    spec: {
      ui: "choice",
      options: [
        { id: "C", label: "C" },
        { id: "F", label: "F" },
        { id: "G", label: "G" },
        { id: "Am", label: "Am" },
      ],
    },
    expected: ["F"],
    sample: ["G"],
    wrongMessage: "G is V. Count four letters up from C: C D E F.",
  }),
  fx({
    id: "choice-multi",
    kind: "choice",
    title: "Multiple choice, audio cards",
    prompt: "Pick every loop with a backbeat: the snare on 2 and 4.",
    spec: {
      ui: "choice",
      multi: true,
      layout: "audio-cards",
      options: [
        {
          id: "a",
          label: "`kick` + `snare`",
          audio: 'setcpm(90/4)\n\nkick: s("bd ~ bd ~")\nsnare: s("~ sd ~ sd")',
        },
        { id: "b", label: "Kick on every beat", audio: 'setcpm(90/4)\n\nkick: s("bd*4")' },
        {
          id: "c",
          label: "Snare and **hats**",
          audio: 'setcpm(90/4)\n\nsnare: s("~ sd ~ sd")\nhats: s("hh*8")',
        },
      ],
    },
    expected: ["a", "c"],
    sample: ["a", "b"],
  }),
  fx({
    id: "degree-pad",
    kind: "degree-pad",
    title: "Degree pad",
    prompt: "Which degree was the last note?",
    spec: { ui: "degree-pad", set: ["1", "2", "3", "4", "5", "6", "7"], syllables: false },
    expected: ["5"],
    sample: ["4"],
  }),
  fx({
    id: "degree-seq",
    kind: "degree-pad",
    title: "Degree slots, with syllables",
    prompt: "Mary Had a Little Lamb starts on 3. Enter its first four degrees.",
    spec: { ui: "degree-pad", set: ["1", "2", "3", "4", "5"], sequenceLen: 4, syllables: true },
    expected: ["3", "2", "1", "2"],
    sample: ["3", "2", "2", "2"],
  }),
  fx({
    id: "degree-minor",
    kind: "degree-pad",
    title: "Minor pad",
    prompt: "In A minor, which degree is C?",
    spec: { ui: "degree-pad", set: ["1", "2", "b3", "4", "5", "b6", "b7"], syllables: false },
    expected: ["b3"],
    sample: ["b6"],
  }),
  fx({
    id: "quality-pad",
    kind: "quality-pad",
    title: "Chord quality",
    prompt: "What quality is the chord A C E?",
    spec: { ui: "quality-pad", set: ["maj", "min", "dim", "aug"] },
    expected: ["min"],
    sample: ["maj"],
  }),
  fx({
    id: "rn-palette",
    kind: "rn-palette",
    title: "Roman numerals",
    prompt: "Name the four chords: C G Am F.",
    spec: { ui: "rn-palette", slots: 4, allow: ["triads", "sevenths", "inversions", "borrowed"] },
    expected: ["I", "V", "vi", "IV"],
    sample: ["I", "V", "IV", "IV"],
  }),
  fx({
    id: "text-note",
    kind: "text",
    title: "Text: a note name",
    prompt: "Which note is a whole step below F?",
    spec: { ui: "text", normalize: "note" },
    expected: "Eb",
    sample: "E",
    wrongMessage: "E is a half step below F. A whole step is two half steps.",
  }),
  fx({
    id: "text-interval",
    kind: "text",
    title: "Text: an interval",
    prompt: "C up to G is a…",
    spec: { ui: "text", normalize: "interval" },
    expected: "P5",
    sample: "P4",
  }),
  fx({
    id: "number",
    kind: "number",
    title: "Number",
    prompt: "How many eighth notes fit in one bar of 3/4?",
    spec: { ui: "number" },
    expected: 6,
    sample: 3,
  }),
  fx({
    id: "keyboard",
    kind: "keyboard",
    title: "Keyboard: one key",
    prompt: "Click middle C.",
    spec: { ui: "keyboard", range: ["C3", "B4"], mode: "single" },
    expected: [60],
    sample: [48],
    wrongMessage: "That C is an octave lower: C3. Middle C is C4.",
  }),
  fx({
    id: "keyboard-chord",
    kind: "keyboard",
    title: "Keyboard: a chord",
    prompt: "Build an F major triad from F4.",
    spec: { ui: "keyboard", range: ["C4", "C6"], mode: "chord" },
    expected: [65, 69, 72],
    sample: [65, 68, 72],
  }),
  fx({
    id: "grid",
    kind: "grid",
    title: "Rhythm grid, one row",
    prompt: "Enter the tresillo: 3 + 3 + 2 eighths.",
    spec: { ui: "grid", rows: ["hit"], stepsPerBar: 8, bars: 1 },
    expected: [[true, false, false, true, false, false, true, false]],
    sample: [[true, false, true, false, false, false, true, false]],
  }),
  fx({
    id: "grid-drums",
    kind: "grid",
    title: "Rhythm grid, drums",
    prompt: "Kick on 1 and 3, snare on 2 and 4, hats on every eighth.",
    spec: { ui: "grid", rows: ["kick", "snare", "hatClosed"], stepsPerBar: 8, bars: 1 },
    expected: [
      [true, false, false, false, true, false, false, false],
      [false, false, true, false, false, false, true, false],
      [true, true, true, true, true, true, true, true],
    ],
    sample: [
      [true, false, false, false, true, false, false, false],
      [false, false, false, true, false, false, true, false],
      [true, true, true, true, true, true, true, true],
    ],
  }),
  fx({
    id: "tap",
    kind: "tap",
    title: "Tap capture",
    prompt: "Tap the rhythm: 1, 2, 3 and, 4.",
    spec: { ui: "tap" },
    expected: TAP_RHYTHM.map((b) => 100 + (b * 4 * 60) / TAP_BPM),
    // Four of the five onsets, each a little off; the "and" of 3 is missing.
    sample: [
      [0, 0.012],
      [0.25, -0.02],
      [0.5, 0.03],
      [0.75, 0.01],
    ].map(([b = 0, off = 0]) => 100 + (b * 4 * 60) / TAP_BPM + off),
    env: { tap: { bars: 1, bpm: TAP_BPM, stepsPerBeat: 2, targets: [...TAP_RHYTHM], startAt: 100 } },
  }),
  fx({
    id: "mic",
    kind: "mic",
    title: "Sing capture",
    prompt: "Sing an A. Any octave is fine.",
    spec: { ui: "mic" },
    expected: [{ midi: 57.02, cents: 2.1, credit: 1 }],
    sample: [{ midi: 58.01, cents: 100.6, credit: 0.5 }],
    env: { sing: { notes: [{ midi: 69, at: 0, dur: 1.6, label: "A" }], mode: "pitch", leadIn: 0.8 } },
  }),
  fx({
    id: "hum",
    kind: "hum",
    title: "Hum to predict",
    prompt: "Before you run it: hum what this will play.",
    spec: { ui: "hum", bars: 2 },
    expected: [{ midi: null, cents: null, credit: 1 }],
    sample: [{ midi: null, cents: null, credit: 1 }],
    env: { hum: { seconds: 3 } },
  }),
  fx({
    id: "bar-buttons",
    kind: "bar-buttons",
    title: "Bar buttons",
    prompt: "Which bar has the wrong note?",
    spec: { ui: "bar-buttons", bars: 4 },
    expected: [3],
    sample: [2],
  }),
  fx({
    id: "click-code",
    kind: "click-code",
    title: "Click the code",
    prompt: "Click the snare that lands on beat 2.",
    spec: { ui: "click-code", target: { drum: "snare", nth: 1 } },
    expected: CLICK_CODE_SNARE,
    sample: { from: CLICK_CODE.indexOf("bd"), to: CLICK_CODE.indexOf("bd") + 2 },
    env: { code: CLICK_CODE },
  }),
  fx({
    id: "click-staff",
    kind: "click-staff",
    title: "Staff pick",
    prompt: "Click the note on degree 3.",
    spec: { ui: "click-staff", target: { degree: "3" } },
    expected: "oak-e1",
    sample: "oak-e2",
  }),
  fx({
    id: "click-roll",
    kind: "click-roll",
    title: "Roll pick",
    prompt: "Click the highest note.",
    spec: { ui: "click-roll", target: { nth: 3 } },
    // Event IDs come from the analysed model; the gallery fills these in at runtime.
    expected: null,
    sample: null,
  }),
  fx({
    id: "order",
    kind: "order",
    title: "Ordering",
    prompt: "Put the chords in the order you heard: I, V, vi, IV in C.",
    spec: {
      ui: "order",
      assemble: "chord-seq",
      blocks: [
        { id: "c", text: "C", audition: 'chords: note("[c3,e3,g3]").s("piano")' },
        { id: "g", text: "G", audition: 'chords: note("[g2,b2,d3]").s("piano")' },
        { id: "am", text: "Am", audition: 'chords: note("[a2,c3,e3]").s("piano")' },
        { id: "f", text: "F", audition: 'chords: note("[f2,a2,c3]").s("piano")' },
      ],
      distractors: [{ id: "dm", text: "Dm", audition: 'chords: note("[d3,f3,a3]").s("piano")' }],
    },
    expected: ["c", "g", "am", "f"],
    sample: ["c", "am", "g", "f"],
  }),
  fx({
    id: "order-lines",
    kind: "order",
    title: "Parsons lines",
    prompt: "Assemble a loop: the tempo first, then kick, snare and hats.",
    spec: {
      ui: "order",
      assemble: "lines",
      blocks: [
        { id: "tempo", text: "setcpm(90/4)" },
        { id: "kick", text: 'kick: s("bd ~ bd ~")' },
        { id: "snare", text: 'snare: s("~ sd ~ sd")' },
        { id: "hats", text: 'hats: s("hh*8").gain(.6)' },
      ],
      distractors: [{ id: "solo", text: 'Snare: s("~ sd ~ sd")' }],
    },
    expected: ["tempo", "kick", "snare", "hats"],
    sample: ["kick", "tempo", "snare", "hats"],
  }),
  fx({
    id: "blanks",
    kind: "blanks",
    title: "Code with blanks",
    prompt: "Fill in the C major arpeggio, 1 3 5 8, on the piano.",
    spec: {
      ui: "blanks",
      starter: 'setcpm(90/4)\n\nmel: n("⟦steps⟧").scale("C4:major").s("⟦sound⟧")',
      blanks: [
        { id: "steps", input: "text", maxLen: 16 },
        { id: "sound", input: "select", options: ["piano", "sawtooth", "triangle"] },
      ],
    },
    expected: { steps: "0 2 4 7", sound: "piano" },
    sample: { steps: "1 3 5 8", sound: "piano" },
    wrongMessage: "Steps count from 0: degree 1 is step 0.",
  }),
  fx({
    id: "code",
    kind: "code",
    title: "Code field",
    prompt: "Move the snare to beats 2 and 4.",
    spec: { ui: "code", starter: 'setcpm(90/4)\n\nkick: s("bd ~ bd ~")\nsnare: s("sd ~ sd ~")' },
    expected: 'setcpm(90/4)\n\nkick: s("bd ~ bd ~")\nsnare: s("~ sd ~ sd")',
    sample: 'setcpm(90/4)\n\nkick: s("bd ~ bd ~")\nsnare: s("sd ~ sd ~")',
  }),
  fx({
    id: "same-different",
    kind: "same-different",
    title: "A/B same or different",
    prompt: "Do A and B play the same melody?",
    spec: {
      ui: "same-different",
      a: 'setcpm(90/4)\n\nmel: n("0 2 4").scale("C4:major").s("piano")',
      b: 'setcpm(90/4)\n\nmel: n("0 2 5").scale("C4:major").s("piano")',
    },
    expected: ["different"],
    sample: ["same"],
  }),
  fx({
    id: "slider-tempo",
    kind: "slider",
    title: "Slider: tempo",
    prompt: "Estimate the tempo.",
    spec: { ui: "slider", min: 60, max: 180, step: 1, unit: "BPM" },
    expected: 96,
    sample: 120,
  }),
  fx({
    id: "slider-swing",
    kind: "slider",
    title: "Slider: swing amount",
    prompt: "How much swing? Straight is 0, triplet swing is 1/3.",
    spec: {
      ui: "slider",
      min: 0,
      max: 0.5,
      step: 0.01,
      format: "swing",
      marks: [
        { at: 0, label: "" },
        { at: 1 / 3, label: "triplet" },
      ],
    },
    expected: 1 / 3,
    sample: 0.15,
  }),
  fx({
    id: "text-interval-quality",
    kind: "text",
    title: "Interval: number, then quality",
    prompt: "C up to E♭ is a…",
    spec: { ui: "text", normalize: "interval" },
    expected: "m3",
    sample: "M3",
    wrongMessage: "Count the half steps: C to E♭ is three, a minor 3rd. Four would be major.",
  }),
  fx({
    id: "text-key",
    kind: "text",
    title: "Key: the circle of fifths",
    prompt: "Which major key has three flats?",
    spec: { ui: "text", normalize: "key" },
    expected: "Eb major",
    sample: "Ab major",
    wrongMessage: "A♭ major has four flats. One step back clockwise.",
  }),
  fx({
    id: "degree-lens",
    kind: "degree-pad",
    title: "Degree pad, solfège lens on",
    prompt: "After the chords, which degree was the note?",
    spec: { ui: "degree-pad", set: ["1", "2", "3", "4", "5", "6", "7"], syllables: false },
    expected: ["6"],
    sample: ["4"],
    env: { lenses: { degrees: true, solfege: true, noteNames: false } },
  }),
  fx({
    id: "staff-input",
    kind: "staff-input",
    title: "Staff input: treble",
    prompt: "Write C4 E4 G4 C5 on the staff, one note per beat.",
    spec: {
      ui: "staff-input",
      clef: "treble",
      bars: 1,
      palette: { durations: ["4"], accidentals: false, ties: false, rests: false },
    },
    expected: STAFF_C_MAJOR,
    sample: "C4:4 F4:4 G4:4 C5:4",
    wrongMessage: "The second note is one space too high: E4 is the bottom line.",
  }),
  fx({
    id: "staff-key",
    kind: "staff-input",
    title: "Staff input: G major, with rhythm",
    prompt: "In G major, write 1 2 3 1 as quarters, then 5 and 1 as half notes.",
    spec: {
      ui: "staff-input",
      clef: "treble",
      bars: 2,
      key: { tonic: "G", mode: "major" },
      palette: { durations: ["4", "2"], accidentals: true, ties: false, rests: true },
    },
    expected: STAFF_G_MAJOR,
    sample: "G4:4 A4:4 B4:4 G4:4 | D5:2 F#4:2",
  }),
  fx({
    id: "staff-bass",
    kind: "staff-input",
    title: "Staff input: bass clef",
    prompt: "Write C3 E3 G3 C4 in the bass clef.",
    spec: {
      ui: "staff-input",
      clef: "bass",
      bars: 1,
      palette: { durations: ["4"], accidentals: false, ties: false, rests: false },
    },
    expected: "C3:4 E3:4 G3:4 C4:4",
    sample: "C3:4 E3:4 A3:4 C4:4",
  }),
  fx({
    id: "staff-grand",
    kind: "staff-input",
    title: "Staff input: grand staff in D",
    prompt: "In D major, write D3 A3 F♯4 D5: from the bass staff up to the treble.",
    spec: {
      ui: "staff-input",
      clef: "grand",
      bars: 1,
      key: { tonic: "D", mode: "major" },
      palette: { durations: ["4"], accidentals: true, ties: false, rests: false },
    },
    expected: "D3:4 A3:4 F#4:4 D5:4",
    sample: "D3:4 A3:4 F4:4 D5:4",
  }),
  fx({
    id: "keysig",
    kind: "staff-input",
    title: "Key signature: D major",
    prompt: "Write D major's key signature, in order.",
    spec: {
      ui: "staff-input",
      clef: "treble",
      bars: 1,
      mode: "key-signature",
      palette: { durations: ["4"], accidentals: true, ties: false, rests: false },
    },
    expected: "F# C#",
    sample: "C# F#",
    wrongMessage: "Sharps are written in the order F C G D A E B.",
  }),
  fx({
    id: "keysig-bass",
    kind: "staff-input",
    title: "Key signature: E♭ major, bass clef",
    prompt: "Write E♭ major's key signature in the bass clef.",
    spec: {
      ui: "staff-input",
      clef: "bass",
      bars: 1,
      mode: "key-signature",
      palette: { durations: ["4"], accidentals: true, ties: false, rests: false },
    },
    expected: "Bb Eb Ab",
    sample: "Bb Eb",
  }),
  fx({
    id: "sing-degrees",
    kind: "mic",
    title: "Sing a degree pattern",
    prompt: "After the chords, sing 1 3 5 in A major.",
    spec: { ui: "mic" },
    expected: [
      { midi: 57.03, cents: 3, credit: 1 },
      { midi: 61.05, cents: 5, credit: 1 },
      { midi: 63.9, cents: -10, credit: 1 },
    ],
    sample: [
      { midi: 57.03, cents: 3, credit: 1 },
      { midi: 61.05, cents: 5, credit: 1 },
      { midi: 66.01, cents: 201, credit: 0 },
    ],
    env: {
      sing: {
        notes: SING_PATTERN,
        mode: "degree",
        tol: { ...DEFAULT_SING_TOL, octave: "global", driftCompCents: 30 },
        labels: "numbers",
        countIn: { beats: 4, bpm: 120 },
        reference: { tonic: SING_TONIC, chords: true },
        tolCents: 50,
      },
    },
  }),
  fx({
    id: "sing-quiet",
    kind: "mic",
    title: "Sight-singing in Quiet mode",
    prompt: "Sight-sing do mi sol, then hear it.",
    spec: { ui: "mic" },
    expected: [],
    sample: [],
    env: {
      quiet: true,
      sing: {
        notes: SING_PATTERN,
        mode: "sight",
        labels: "syllables",
        reference: { tonic: SING_TONIC, chords: true },
      },
    },
  }),
  // --- Wave 4: chords, numerals, function and cadence -------------------------------------------------
  fx({
    id: "slot-function",
    kind: "slot-choice",
    title: "Function strip",
    prompt: "C F G C, one chord per bar: tonic, predominant or dominant?",
    spec: { ui: "slot-choice", slots: 4, options: [...FUNCTION_OPTIONS] },
    expected: ["T", "PD", "D", "T"],
    sample: ["T", "D", "D", "T"],
    wrongMessage: "Bar 2 is F, IV: it leads away from home, towards V. That is predominant.",
    env: {
      harmony: { key: C_MAJOR },
      slots: { play: (i) => playNumeral(FUNCTION_LOOP[i] ?? "I", C_MAJOR) },
    },
  }),
  fx({
    id: "slot-cadence",
    kind: "slot-choice",
    title: "Cadence per phrase",
    prompt: "Phrase 1 stops on V; phrase 2 ends V–I with the tune on 1. Name each ending.",
    spec: {
      ui: "slot-choice",
      slots: 2,
      options: CADENCE_OPTIONS.filter((o) => ["PAC", "IAC", "HC"].includes(o.id)),
      labels: ["Phrase 1", "Phrase 2"],
    },
    expected: ["HC", "PAC"],
    sample: ["IAC", "PAC"],
    wrongMessage: "Phrase 1 ends on V itself: it stops on the tension, a half cadence.",
  }),
  fx({
    id: "text-chord",
    kind: "text",
    title: "Chord name: type or build",
    prompt: "E G C, with E at the bottom. Name the chord.",
    spec: { ui: "text", normalize: "chord" },
    expected: "C/E",
    sample: "Em",
    wrongMessage: "E G C stacks into C E G: a C chord. E at the bottom makes it C/E.",
  }),
  fx({
    id: "staff-chords",
    kind: "staff-input",
    title: "Staff: build chords",
    prompt: "Write C, then G with B at the bottom (G/B), each a half note.",
    spec: {
      ui: "staff-input",
      clef: "treble",
      bars: 1,
      palette: { durations: ["2"], accidentals: true, ties: false, rests: false, chords: true },
    },
    expected: STAFF_CHORDS,
    sample: "[C4,E4,G4]:2 [B3,D4,F4]:2",
    env: { harmony: { key: C_MAJOR } },
  }),
  fx({
    id: "staff-grand-chords",
    kind: "staff-input",
    title: "Grand staff: a chord in two hands",
    prompt: "C/E on the grand staff: E3 in the left hand, C E G from middle C in the right, a whole note.",
    spec: {
      ui: "staff-input",
      clef: "grand",
      bars: 1,
      palette: { durations: ["1"], accidentals: true, ties: false, rests: false, chords: true },
    },
    expected: "[E3,C4,E4,G4]:1",
    sample: "[C3,C4,E4,G4]:1",
    env: { harmony: { key: C_MAJOR, nameChords: "live" } },
  }),
  fx({
    id: "keyboard-build",
    kind: "keyboard",
    title: "Keyboard: build and hear a chord",
    prompt: "Build the triad on degree 2 of C, D at the bottom.",
    spec: { ui: "keyboard", range: ["C4", "B5"], mode: "chord" },
    expected: [62, 65, 69],
    sample: [62, 66, 69],
    env: { harmony: { key: C_MAJOR, nameChords: "live" } },
  }),
  fx({
    id: "rn-key",
    kind: "rn-palette",
    title: "Roman numerals in F, two per bar",
    prompt: "F, C/E | Dm, B♭: name each chord in F.",
    spec: { ui: "rn-palette", slots: 4, allow: ["triads", "inversions"] },
    expected: ["I", "V6", "vi", "IV"],
    sample: ["I", "V", "vi", "IV"],
    wrongMessage: "Chord 2 has E at the bottom: the 3rd of C. That is V in first inversion, V6.",
    env: { harmony: { key: F_MAJOR, slotsPerBar: 2 } },
  }),
  // --- Wave 5: form, the chord chart, the scale builder, minor everywhere, new pick kinds -----------------
  ...WAVE5_FIXTURES,
  // --- Wave 6: rhythm II, sevenths, modes, chromatic harmony, key changes, the form map -------------------
  ...WAVE6_FIXTURES,
  ...WAVE7_FIXTURES,
];

/** The staged-dictation gallery's loop: I V vi IV in C, chords and a root bass (checked in fixtures.test.ts). */
export const STAGED_CODE =
  'setcpm(90/4)\nchords: n("<[0,2,4] [4,6,8] [5,7,9] [3,5,7]>").scale("C4:major").s("piano")\nbass: n("<0 4 5 3>").scale("C2:major").s("piano")';
export const STAGED_ANSWER = {
  bass: ["1", "5", "6", "4"],
  quality: ["maj", "maj", "min", "maj"],
  rn: ["I", "V", "vi", "IV"],
};

// --- the gallery's stand-in host: shows what a host does with a GradeResult ------------------------

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Per-part marks of `value` against `expected`, as a host would derive them from its GradeResult. */
export function demoMarks(
  spec: AnswerSpec,
  value: AnswerValue,
  expected: AnswerValue,
  meter: MeterSpec = METERS["4/4"],
): PartMark[] {
  switch (spec.ui) {
    case "choice":
    case "same-different":
      return (value as string[]).map((id) => ({ part: id, ok: (expected as string[]).includes(id) }));
    case "degree-pad":
    case "quality-pad":
    case "rn-palette":
    case "slot-choice":
    case "keyboard":
    case "order":
      return (value as unknown[]).map((v, i) => ({
        part: i,
        ok:
          spec.ui === "keyboard" && spec.mode === "chord"
            ? (expected as number[]).includes(v as number)
            : same(v, (expected as unknown[])[i]),
      }));
    case "grid": {
      const rows = spec.rows;
      const one = rows.length === 1;
      const out: PartMark[] = [];
      const v = value as boolean[][];
      const e = expected as boolean[][];
      for (const [r, row] of v.entries())
        for (const [c, on] of row.entries()) {
          const want = e[r]?.[c] === true;
          if (on || want) out.push({ part: one ? String(c) : `${rows[r]}:${c}`, ok: on === want });
        }
      return out;
    }
    case "text": {
      const read = (t: string) => {
        const r = readsAs(spec.normalize as TextKind, t);
        return r.state === "ok" ? r.canonical : t.trim();
      };
      return [{ part: 0, ok: read(value as string) === read(expected as string) }];
    }
    case "mic":
      return (value as SungSummary[]).map((n, i) => ({
        part: i,
        ok: n.credit >= 1,
        note: n.cents === null ? "not heard" : centsText(n.cents),
      }));
    case "staff-input": {
      if (spec.mode === "key-signature") {
        const want = parseSignatureValue(expected as string);
        return parseSignatureValue(value as string).map((a, i) => ({ part: i, ok: a === want[i] }));
      }
      const names = (v: string) => {
        const r = engrave(v, staffContext(spec, meter));
        if (!r.ok) return [];
        // Chords are marked per chord (the notes that start together), notes per note.
        if (spec.palette.chords)
          return staffChords(staffNotes(r.score)).map((c) => c.pitches.map((x) => x.name).join("+"));
        // A note is right when its pitch, its place and its length are (a tied note is one note).
        return staffNotes(r.score).map(
          (n) =>
            `${n.pitches.map((x) => x.name).join("+")}@${R.str(n.onset)}+${R.str(noteLength(v, n.onset, meter))}`,
        );
      };
      const want = names(expected as string);
      return names(value as string).map((n, i) => ({ part: i, ok: n === want[i] }));
    }
    case "blanks":
      return Object.entries(value as Record<string, string>).map(([id, text]) => ({
        part: id,
        ok: text.trim() === (expected as Record<string, string>)[id],
      }));
    case "form": {
      if (spec.input === "map") {
        // As the grader counts it: a section is right when it starts on a bar the tune's sections start on
        // and carries the right letter by shape, among the sections that start right.
        const want = formMapSections(expected as string[], spec.bars);
        const got = formMapSections(value as string[], spec.bars);
        const aligned = got.flatMap((g) => {
          const w = want.find((x) => x.bar === g.bar);
          return w ? [{ got: g.label, want: w.label, bar: g.bar }] : [];
        });
        const gotShape = formLetters(aligned.map((a) => a.got));
        const wantShape = formLetters(aligned.map((a) => a.want));
        return got.map((g, i) => {
          const at = aligned.findIndex((a) => a.bar === g.bar);
          return { part: i, ok: at >= 0 && g.label !== "" && gotShape[at] === wantShape[at] };
        });
      }
      // Letters are compared by shape (letters by first appearance, `formLetters`); names by the section's type
      // (`chorus2` is a chorus), so a learner who swaps verse and chorus is told so.
      if (spec.vocabulary === "letters") {
        const got = formLetters(value as string[]).split("");
        const want = formLetters(expected as string[]).split("");
        return got.map((l, i) => ({ part: i, ok: l === want[i] }));
      }
      const type = (x: string | undefined) => (x ?? "").replace(/\d+$/, "");
      return (value as string[]).map((v, i) => ({
        part: i,
        ok: type(v) === type((expected as string[])[i]),
      }));
    }
    case "bar-grid":
      return (value as string[]).flatMap((v, i) =>
        (spec.given ?? []).includes(i + 1) ? [] : [{ part: i, ok: v === (expected as string[])[i] }],
      );
    case "scale-builder": {
      // A set: each picked note is right when its degree is in the scale.
      const want = new Set(valueDegrees(expected as (number | string)[], spec.tonic));
      const got = valueDegrees(value as (number | string)[], spec.tonic);
      return got.map((d, i) => ({ part: i, ok: want.has(d) }));
    }
    case "grouping":
      return groupingMarks(value as number[], expected as number[]);
    case "euclid":
      return [{ part: 0, ok: sameEuclid(value as number[], expected as number[]) }];
    case "slider":
      return [
        {
          part: 0,
          ok: Math.abs((value as number) - (expected as number)) <= 0.05 * Math.abs(spec.max - spec.min),
          note: sliderNote(spec, (value as number) > (expected as number)),
        },
      ];
    default:
      return [{ part: 0, ok: same(value, expected) }];
  }
}

/** The gallery host's word for a slider that is off, by what the slider sets. */
function sliderNote(spec: AnswerSpecOf<"slider">, over: boolean): string {
  switch (spec.format) {
    case "hz":
      return over ? "a little bright" : "a little dark";
    case "ms":
      return over ? "a little late" : "a little early";
    case "swing":
      return over ? "a little too swung" : "a little too straight";
    default:
      return over ? "a little fast" : "a little slow";
  }
}

/** How a gallery tap take is reported: the targets on the take's clock, named as they are counted. */
export function tapDemo(tap: NonNullable<AnswerEnv["tap"]>, startAt: number) {
  const beats = padGrid(tap).beatsPerBar;
  const cps = tap.bpm / 60 / beats;
  const onsets = [...(tap.targets ?? [])].sort((a, b) => a - b);
  return {
    cps,
    targets: targetSeconds(onsets, startAt, cps),
    options: {
      ...(tap.targetWord ? { word: tap.targetWord } : {}),
      ...(tap.meter ? { places: onsets.map((o) => targetPlace(o, tap.meter as MeterSpec, tap.bars)) } : {}),
    },
  };
}

export function demoCheck(f: Fixture, value: AnswerValue): AnswerFeedback {
  // Wave 7: two lanes, each graded on its own (the taps' lanes come with the take; a stored take names them).
  const lanes = f.spec.ui === "tap" ? f.env?.tap?.lanes : undefined;
  if (f.spec.ui === "tap" && f.env?.tap && lanes && lanes.length >= 2) {
    const tap = f.env.tap;
    const start = tap.startAt ?? 0;
    const cps = tapDemo(tap, start).cps;
    const [a, b] = splitLanes(value as number[], tap.voices ?? []);
    const at = (l: number) => targetSeconds(lanes[l]?.targets ?? [], start, cps);
    return lanesReport(
      [a, b],
      [at(0), at(1)],
      [lanes[0]?.label ?? "", lanes[1]?.label ?? ""],
      NEUTRAL_PROFILE,
    ).feedback;
  }
  if (f.spec.ui === "tap") {
    const tap = f.env?.tap;
    if (!tap) return tapReport(value as number[], [], NEUTRAL_PROFILE).feedback;
    const demo = tapDemo(tap, tap.startAt ?? 0);
    return tapReport(value as number[], demo.targets, NEUTRAL_PROFILE, demo.options).feedback;
  }
  const meter = f.env?.staff?.meter ?? METERS["4/4"];
  const marks = demoMarks(f.spec, value, f.expected, meter);
  const sameLength =
    (f.spec.ui !== "staff-input" && f.spec.ui !== "scale-builder" && f.spec.ui !== "form") ||
    marks.length === demoMarks(f.spec, f.expected, f.expected, meter).length;
  const ok =
    sameLength &&
    (f.spec.ui === "text"
      ? marks.every((m) => m.ok)
      : marks.length > 0 &&
        marks.every((m) => m.ok) &&
        (f.spec.ui !== "choice" || (value as string[]).length === (f.expected as string[]).length));
  if (ok) return { state: "correct", marks };
  return { state: "wrong", marks, ...(f.wrongMessage ? { message: f.wrongMessage } : {}) };
}

/** The sounding length of the note that starts at `onset` in a staff value (tied pieces together). */
function noteLength(value: string, onset: Rat, meter: MeterSpec = METERS["4/4"]): Rat {
  try {
    const ev = parseNoteList(normalizeStaffValue(value), { meter }).find((e) => R.eq(e.onset, onset));
    return ev?.dur ?? [0, 1];
  } catch {
    return [0, 1];
  }
}

export const STATES = ["idle", "pending", "correct", "wrong", "revealed"] as const;
export type GalleryState = (typeof STATES)[number];

/** The value and feedback of a fixture in one of the five states. */
export function stateOf(f: Fixture, s: GalleryState): { value: AnswerValue; feedback: AnswerFeedback } {
  switch (s) {
    case "idle":
      // A chart's given bars are printed filled: the host starts from `barGridStart`.
      return {
        value:
          f.spec.ui === "bar-grid"
            ? (barGridStart(f.spec, f.expected as string[]) as AnswerValue)
            : emptyValue(f.spec),
        feedback: { state: "idle" },
      };
    case "pending":
      return { value: f.sample, feedback: { state: "pending" } };
    case "correct": {
      const fb = demoCheck(f, f.expected);
      return {
        value: f.expected,
        feedback: { state: "correct", ...(fb.state === "correct" ? { marks: fb.marks ?? [] } : {}) },
      };
    }
    case "wrong": {
      const fb = demoCheck(f, f.sample);
      return { value: f.sample, feedback: fb.state === "wrong" ? fb : { state: "wrong", marks: [] } };
    }
    case "revealed": {
      const fb = demoCheck(f, f.sample);
      const marks = fb.state === "wrong" || fb.state === "correct" ? (fb.marks ?? []) : [];
      return { value: f.sample, feedback: { state: "revealed", correct: f.expected, marks } };
    }
  }
}
