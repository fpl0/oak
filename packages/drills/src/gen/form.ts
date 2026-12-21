// Form families: `fam.frm.sections` (AABA or verse–chorus? phrases of 4 or 8 bars? subtle contrast) and
// `fam.frm.blues` (which chord now? where does IV arrive? quick change? jazz blues?). Exercises §4.4.
import type { KeySpec } from "@oak/content-kit";
import { buildPiece, type TrackSpec } from "../build.ts";
import { CHORD_TONES, type RnChord, spellMidi, stepToMidi } from "../kernel.ts";
import { above, rn, spellVoiced, voiceProgression } from "../music.ts";
import { atom, chordOf, line, type Node, rest, seq } from "../pat.ts";
import {
  cueOf,
  type GenCtx,
  type Generator,
  jitter,
  pickKey,
  pickKit,
  pickSound,
  pickTempo,
  trialOf,
} from "./common.ts";
import { pickOctave } from "./keyed.ts";

/** Bars of one arrangement, each bar a chord, a melody bar (or null) and a drum density. */
interface Bar {
  chord: RnChord;
  mel: (number | null)[] | null;
  drums: "none" | "light" | "full";
  melOctave?: number;
}

/** Builds a piece from bars: chords, bass on beats 1 and 3, melody in the key's own scale, drums. */
function arrange(ctx: GenCtx, key: KeySpec, bars: readonly Bar[], opts: { melOctave?: number } = {}) {
  const voiced = voiceProgression(
    bars.map((b) => b.chord),
    key,
  );
  const octave = opts.melOctave ?? 4;
  const chordItems: Node[] = [];
  const bassItems: Node[] = [];
  const melItems: Node[] = [];
  const kickItems: Node[] = [];
  const hatItems: Node[] = [];
  bars.forEach((b, i) => {
    const v = voiced[i] as (typeof voiced)[number];
    chordItems.push(seq([chordOf(spellVoiced(v, key).slice(1))]));
    const bass = above(v.rootPc, 36);
    const root = spellMidi(bass, key).code;
    // At the passing ♯IV°7 in a jazz blues the fifth is diminished.
    const chord = CHORD_TONES[v.quality];
    const fifth = spellMidi(bass + (chord.semis[chord.degrees.indexOf(5)] ?? 7), key).code;
    bassItems.push(line([root, null, fifth, null]));
    melItems.push(
      b.mel === null
        ? seq([rest])
        : line(
            b.mel.map((s) =>
              s === null ? null : spellMidi(stepToMidi(s, key, b.melOctave ?? octave), key).code,
            ),
          ),
    );
    kickItems.push(b.drums === "none" ? seq([rest]) : line(["bd", "sd", "bd", "sd"]));
    hatItems.push(b.drums === "full" ? seq([atom("hh", 8)]) : seq([rest]));
  });
  const bank = pickKit(ctx);
  const kit = bank ? { bank } : {};
  const alt = (items: Node[]): Node => ({ t: "alt", items });
  const tracks: TrackSpec[] = [
    { label: "chords", src: "note", pat: alt(chordItems), s: pickSound(ctx), gain: jitter(ctx, 0.45) },
    {
      label: "bass",
      src: "note",
      pat: alt(bassItems),
      s: ctx.rng.pick(["ebass", "upright"]),
      gain: jitter(ctx, 0.75),
    },
    {
      label: "mel",
      src: "note",
      pat: alt(melItems),
      s: ctx.rng.pick(["piano", "vibes", "cleangtr"]),
      gain: jitter(ctx, 0.7),
    },
    { label: "drums", src: "s", pat: alt(kickItems), gain: jitter(ctx, 0.6), ...kit },
  ];
  if (hatItems.some((h) => !(h.t === "seq" && h.items[0]?.t === "rest")))
    tracks.push({ label: "hats", src: "s", pat: alt(hatItems), gain: jitter(ctx, 0.3), ...kit });
  return buildPiece({ bpm: pickTempo(ctx), bars: bars.length, tracks });
}

// --- fam.frm.sections ---------------------------------------------------------------------------

/**
 * A 4-bar section: the A (verse) material and the B (bridge or chorus) material, contrasting in harmony and
 * contour. A strong B also has full drums and its melody a 3rd higher; whether it is strong never depends on the form.
 */
function sectionA(turn: boolean): Bar[] {
  return [
    { chord: rn("1", "maj"), mel: turn ? [4, 2, 0, 2] : [0, 2, 4, 2], drums: "light" },
    { chord: rn("5", "maj"), mel: [1, null, 4, null], drums: "light" },
    { chord: rn("6", "min"), mel: turn ? [5, 4, 2, 0] : [0, 2, 5, 4], drums: "light" },
    { chord: rn("4", "maj"), mel: [3, null, null, null], drums: "light" },
  ];
}
function sectionB(turn: boolean): Bar[] {
  return [
    { chord: rn("4", "maj"), mel: turn ? [7, 7, 5, 3] : [5, 5, 7, 5], drums: "light" },
    { chord: rn("1", "maj"), mel: [4, null, 2, null], drums: "light" },
    { chord: rn("4", "maj"), mel: turn ? [3, 5, 7, 5] : [5, 7, 5, 7], drums: "light" },
    { chord: rn("5", "maj"), mel: [6, null, null, null], drums: "light" },
  ];
}
/** Chorus material in the exact 0..5 step range of `sectionA` so `"same"` stays in the same register. */
function sectionBLift(turn: boolean): Bar[] {
  return [
    { chord: rn("4", "maj"), mel: turn ? [5, 3, 0, 3] : [0, 3, 5, 3], drums: "light" },
    { chord: rn("1", "maj"), mel: [4, null, 2, null], drums: "light" },
    { chord: rn("4", "maj"), mel: turn ? [3, 5, 3, 0] : [5, 3, 0, 3], drums: "light" },
    { chord: rn("5", "maj"), mel: [1, null, null, null], drums: "light" },
  ];
}
/** The B section of a subtle form: the same contour and texture as A, only the harmony moves. */
function sectionSubtle(a: Bar[]): Bar[] {
  return a.map((b, i) => ({
    ...b,
    chord: [rn("6", "min"), rn("3", "min"), rn("4", "maj"), rn("2", "min")][i] as RnChord,
  }));
}
/** Eight bars: two 4-bar phrases (a half cadence, then a full one) or one 8-bar phrase (one cadence). */
function phrases(eight: boolean): Bar[] {
  if (!eight)
    return [
      { chord: rn("1", "maj"), mel: [2, 2, 4, 2], drums: "light" },
      { chord: rn("4", "maj"), mel: [3, 5, 3, 1], drums: "light" },
      { chord: rn("1", "maj"), mel: [2, 0, 2, 4], drums: "light" },
      { chord: rn("5", "maj"), mel: [1, null, null, null], drums: "light" },
      { chord: rn("1", "maj"), mel: [2, 2, 4, 2], drums: "light" },
      { chord: rn("4", "maj"), mel: [3, 5, 3, 1], drums: "light" },
      { chord: rn("5", "maj"), mel: [1, 6, 4, 1], drums: "light" },
      { chord: rn("1", "maj"), mel: [0, null, null, null], drums: "light" },
    ];
  return [
    { chord: rn("1", "maj"), mel: [2, 2, 4, 2], drums: "light" },
    { chord: rn("4", "maj"), mel: [3, 5, 3, 1], drums: "light" },
    { chord: rn("6", "min"), mel: [2, 0, 2, 4], drums: "light" },
    { chord: rn("2", "min"), mel: [5, 3, 1, 3], drums: "light" },
    { chord: rn("5", "maj"), mel: [4, 6, 4, 2], drums: "light" },
    { chord: rn("1", "maj"), mel: [2, 4, 7, 4], drums: "light" },
    { chord: rn("4", "maj"), mel: [5, 3, 2, 1], drums: "light" },
    { chord: rn("1", "maj"), mel: [0, null, null, null], drums: "light" },
  ];
}

const FORMS = ["AABA", "verse-chorus"] as const;
const SUBTLE_FORMS = ["AABA", "ABAB", "AAAA"] as const;
const FORM_LABELS: Readonly<Record<string, string>> = {
  AABA: "AABA (verse, verse, bridge, verse)",
  "verse-chorus": "Verse–chorus (ABAB)",
  ABAB: "ABAB",
  AAAA: "AAAA (one idea, four times)",
  "phrase-4": "Phrases of 4 bars",
  "phrase-8": "One 8-bar phrase",
};

const LIFT_OPTIONS = ["register", "density", "same"] as const;
const LIFT_LABELS: Readonly<Record<(typeof LIFT_OPTIONS)[number], string>> = {
  register: "Higher register (octave lift)",
  density: "Busier drums (hi-hats enter)",
  same: "Same register and groove (no lift)",
};

const QA_OPTIONS = ["question", "answer"] as const;
const QA_LABELS: Readonly<Record<(typeof QA_OPTIONS)[number], string>> = {
  question: "Question (pauses away from home on V)",
  answer: "Answer (lands home on I)",
};
const CALL_OPTIONS = ["call-response", "together", "solo"] as const;
const CALL_LABELS: Readonly<Record<(typeof CALL_OPTIONS)[number], string>> = {
  "call-response": "Call and response (piano plays bars 1–2, Rhodes answers bars 3–4)",
  together: "Together throughout (both voices play every bar)",
  solo: "One voice alone (piano plays all four bars)",
};
const PICKUP_OPTIONS = ["pickup", "downbeat", "afterbeat"] as const;
const PICKUP_LABELS: Readonly<Record<(typeof PICKUP_OPTIONS)[number], string>> = {
  pickup: "Pickup before the downbeat (beat 4 of bar 1)",
  downbeat: "Right on the downbeat (beat 1 of bar 2)",
  afterbeat: "After the downbeat (beat 2 of bar 2)",
};

export const formSections: Generator = {
  name: "form-sections",
  generate(ctx) {
    const key = pickKey(ctx, "major");
    const cat = ctx.category;
    if (cat === "question-answer") {
      const kind = ctx.rng.pick(QA_OPTIONS);
      const turn = ctx.rng.next() < 0.5;
      const melOctave = pickOctave(ctx.rng, key, 57, 67);
      const bars: Bar[] =
        kind === "question"
          ? [
              { chord: rn("1", "maj"), mel: turn ? [0, 2, 4, 2] : [2, 2, 4, 2], drums: "light" },
              { chord: rn("4", "maj"), mel: [3, 5, 3, 1], drums: "light" },
              { chord: rn("1", "maj"), mel: [2, 0, 2, 4], drums: "light" },
              { chord: rn("5", "maj"), mel: [1, null, null, null], drums: "light" },
            ]
          : [
              { chord: rn("1", "maj"), mel: turn ? [0, 2, 4, 2] : [2, 2, 4, 2], drums: "light" },
              { chord: rn("4", "maj"), mel: [3, 5, 3, 1], drums: "light" },
              { chord: rn("5", "maj"), mel: [1, 4, 2, 1], drums: "light" },
              { chord: rn("1", "maj"), mel: [0, null, null, null], drums: "light" },
            ];
      const piece = arrange(ctx, key, bars, { melOctave });
      return trialOf(piece, { choice: [kind] }, cueOf(ctx), {
        mode: "choice",
        key,
        options: [...QA_OPTIONS],
        optionLabels: QA_LABELS,
        ending: kind,
        prompt:
          "Listen to the four-bar phrase. Does it end like a question (pausing away from home) or an answer (landing home)?",
      });
    }
    if (cat === "call-response") {
      const kind = ctx.rng.pick(CALL_OPTIONS);
      const melOctave = pickOctave(ctx.rng, key, 57, 67);
      const chords = [rn("1", "maj"), rn("4", "maj"), rn("5", "maj"), rn("1", "maj")];
      const voiced = voiceProgression(chords, key);
      const callBars: (number | null)[][] = [
        [0, 2, 4, 2],
        [3, 5, 3, null],
      ];
      const replyBars: (number | null)[][] = [
        [4, 2, 1, 2],
        [0, null, null, null],
      ];
      const toNode = (m: (number | null)[] | null) =>
        m === null
          ? seq([rest])
          : line(m.map((s) => (s === null ? null : spellMidi(stepToMidi(s, key, melOctave), key).code)));
      const melBars = kind === "call-response" ? [...callBars, null, null] : [...callBars, ...replyBars];
      const voxBars =
        kind === "call-response"
          ? [null, null, ...replyBars]
          : kind === "together"
            ? [...callBars, ...replyBars]
            : [null, null, null, null];
      const alt = (items: Node[]): Node => ({ t: "alt", items });
      const bank = pickKit(ctx);
      const kit = bank ? { bank } : {};
      const tracks: TrackSpec[] = [
        {
          label: "chords",
          src: "note",
          pat: alt(voiced.map((v) => seq([chordOf(spellVoiced(v, key).slice(1))]))),
          s: pickSound(ctx),
          gain: jitter(ctx, 0.42),
        },
        {
          label: "bass",
          src: "note",
          pat: alt(voiced.map((v) => line([spellMidi(above(v.rootPc, 36), key).code, null, null, null]))),
          s: "ebass",
          gain: jitter(ctx, 0.7),
        },
        { label: "mel", src: "note", pat: alt(melBars.map(toNode)), s: "piano", gain: jitter(ctx, 0.72) },
        {
          label: "drums",
          src: "s",
          pat: alt(chords.map(() => line(["bd", "sd", "bd", "sd"]))),
          gain: jitter(ctx, 0.55),
          ...kit,
        },
      ];
      if (kind !== "solo")
        tracks.push({
          label: "vox",
          src: "note",
          pat: alt(voxBars.map(toNode)),
          s: "rhodes",
          gain: jitter(ctx, 0.72),
        });
      const piece = buildPiece({ bpm: pickTempo(ctx), bars: 4, tracks });
      return trialOf(piece, { choice: [kind] }, cueOf(ctx), {
        mode: "choice",
        key,
        options: [...CALL_OPTIONS],
        optionLabels: CALL_LABELS,
        interaction: kind,
        prompt: "Listen to the piano and the Rhodes over the four bars. How do the voices share the phrase?",
      });
    }
    if (cat === "pickup") {
      const kind = ctx.rng.pick(PICKUP_OPTIONS);
      const melOctave = pickOctave(ctx.rng, key, 57, 67);
      const chords = [rn("1", "maj"), rn("4", "maj"), rn("1", "maj")];
      const voiced = voiceProgression(chords, key);
      const toNode = (m: (number | null)[] | null) =>
        m === null
          ? seq([rest])
          : line(m.map((s) => (s === null ? null : spellMidi(stepToMidi(s, key, melOctave), key).code)));
      const melBars: ((number | null)[] | null)[] =
        kind === "pickup"
          ? [
              [null, null, null, 4],
              [0, 2, 4, 2],
              [3, 2, 1, 0],
            ]
          : kind === "downbeat"
            ? [null, [0, 2, 4, 2], [3, 2, 1, 0]]
            : [null, [null, 0, 2, 4], [3, 2, 1, 0]];
      const alt = (items: Node[]): Node => ({ t: "alt", items });
      const bank = pickKit(ctx);
      const kit = bank ? { bank } : {};
      const piece = buildPiece({
        bpm: pickTempo(ctx),
        bars: 3,
        tracks: [
          {
            label: "chords",
            src: "note",
            pat: alt([
              seq([rest]),
              seq([chordOf(spellVoiced(voiced[0] as (typeof voiced)[number], key).slice(1))]),
              seq([chordOf(spellVoiced(voiced[1] as (typeof voiced)[number], key).slice(1))]),
            ]),
            s: pickSound(ctx),
            gain: jitter(ctx, 0.45),
          },
          {
            label: "bass",
            src: "note",
            pat: alt([
              seq([rest]),
              line([
                spellMidi(above((voiced[0] as (typeof voiced)[number]).rootPc, 36), key).code,
                null,
                null,
                null,
              ]),
              line([
                spellMidi(above((voiced[1] as (typeof voiced)[number]).rootPc, 36), key).code,
                null,
                null,
                null,
              ]),
            ]),
            s: "ebass",
            gain: jitter(ctx, 0.72),
          },
          { label: "mel", src: "note", pat: alt(melBars.map(toNode)), s: "piano", gain: jitter(ctx, 0.75) },
          {
            label: "drums",
            src: "s",
            pat: alt([
              line(["bd", "sd", "bd", "sd"]),
              line(["bd", "sd", "bd", "sd"]),
              line(["bd", "sd", "bd", "sd"]),
            ]),
            gain: jitter(ctx, 0.6),
            ...kit,
          },
        ],
      });
      return trialOf(piece, { choice: [kind] }, cueOf(ctx), {
        mode: "choice",
        key,
        options: [...PICKUP_OPTIONS],
        optionLabels: PICKUP_LABELS,
        entry: kind,
        prompt: "The drums count in bar 1 and the band enters on bar 2. When does the melody start?",
      });
    }
    if (cat === "lift") {
      const kind = ctx.rng.pick(LIFT_OPTIONS);
      const turn = ctx.rng.next() < 0.5;
      const verseOctave = pickOctave(ctx.rng, key, 53, 63);
      const verse = sectionA(turn);
      const chorus = sectionBLift(turn).map((b) => ({
        ...b,
        drums: kind === "density" ? ("full" as const) : ("light" as const),
        ...(kind === "register" ? { melOctave: verseOctave + 1 } : {}),
      }));
      const piece = arrange(ctx, key, [...verse, ...chorus], { melOctave: verseOctave });
      const options = [...LIFT_OPTIONS];
      return trialOf(piece, { choice: [kind] }, cueOf(ctx), {
        mode: "choice",
        key,
        options,
        optionLabels: LIFT_LABELS,
        lift: kind,
        prompt: "Listen to the verse (bars 1–4) and the chorus (bars 5–8). How does the chorus lift?",
      });
    }
    if (cat === "phrase-4" || cat === "phrase-8") {
      const piece = arrange(ctx, key, phrases(cat === "phrase-8"));
      const options = ["phrase-4", "phrase-8"];
      return trialOf(piece, { choice: [cat] }, cueOf(ctx), {
        mode: "choice",
        key,
        options,
        optionLabels: Object.fromEntries(options.map((o) => [o, FORM_LABELS[o] as string])),
        prompt: "Where do the phrases end: every 4 bars, or only after 8?",
      });
    }
    const subtle = cat === "subtle";
    const form = subtle ? ctx.rng.pick(SUBTLE_FORMS) : cat;
    const options = subtle ? [...SUBTLE_FORMS] : [...FORMS];
    const letters = form === "verse-chorus" ? "ABAB" : form;
    const A = sectionA(ctx.rng.next() < 0.5);
    // B's arrangement is drawn apart from the answer so only section order distinguishes forms.
    const B = subtle ? sectionSubtle(A) : sectionB(ctx.rng.next() < 0.5);
    const bars = [...letters].flatMap((s) => (s === "A" ? A : B));
    if (!subtle) {
      // The final return keeps the hook but ends on home. Either form can have
      // the same drum part, including a lift halfway through the performance.
      bars[bars.length - 1] = { chord: rn("1", "maj"), mel: [7, null, null, null], drums: "light" };
      const hatsFrom = ctx.rng.pick([0, 8, 16]);
      for (let i = hatsFrom; i < bars.length; i++) bars[i] = { ...(bars[i] as Bar), drums: "full" };
    }
    const piece = arrange(ctx, key, bars);
    return trialOf(piece, { choice: [form] }, cueOf(ctx), {
      mode: "choice",
      key,
      options,
      optionLabels: Object.fromEntries(options.map((o) => [o, FORM_LABELS[o] as string])),
      sectionBars: 4,
      prompt: subtle
        ? "The melody repeats. Give each four-bar chord pattern a letter. Use the same letter when its chords return."
        : "Give each four-bar idea a letter. Keep its letter when the opening returns with a new ending.",
    });
  },
};

// --- fam.frm.blues ------------------------------------------------------------------------------

type BluesForm = "standard" | "quick-change" | "jazz-blues";
const BLUES: Readonly<Record<BluesForm, RnChord[]>> = {
  standard: ["1", "1", "1", "1", "4", "4", "1", "1", "5", "4", "1", "5"].map((d) => rn(d as "1", "7")),
  "quick-change": ["1", "4", "1", "1", "4", "4", "1", "1", "5", "4", "1", "5"].map((d) => rn(d as "1", "7")),
  "jazz-blues": [
    rn("1", "7"),
    rn("4", "7"),
    rn("1", "7"),
    rn("1", "7"),
    rn("4", "7"),
    rn("#4", "dim7"),
    rn("1", "7"),
    rn("6", "7"),
    rn("2", "m7"),
    rn("5", "7"),
    rn("1", "7"),
    rn("5", "7"),
  ],
};
/** The numeral the "which chord" question expects for a bar of the standard form. */
const numeralOf = (c: RnChord): string => (c.degree === "1" ? "I" : c.degree === "4" ? "IV" : "V");

/** Eight-bar jazz form excerpts contrasted at level 5 (`rhythm-changes`, J4.L03). */
type RhythmForm = "rhythm-a" | "rhythm-bridge" | "blues-8";
const RHYTHM_FORMS: Readonly<Record<RhythmForm, RnChord[]>> = {
  "rhythm-a": [
    rn("1", "maj7"),
    rn("6", "m7"),
    rn("2", "m7"),
    rn("5", "7"),
    rn("1", "7"),
    rn("4", "maj7"),
    rn("4", "m7"),
    rn("1", "maj7"),
  ],
  "rhythm-bridge": [
    { degree: "5", quality: "7", of: "6" },
    { degree: "5", quality: "7", of: "6" },
    { degree: "5", quality: "7", of: "2" },
    { degree: "5", quality: "7", of: "2" },
    { degree: "5", quality: "7", of: "5" },
    { degree: "5", quality: "7", of: "5" },
    rn("5", "7"),
    rn("5", "7"),
  ],
  "blues-8": BLUES["jazz-blues"].slice(0, 8),
};
const RHYTHM_FORM_LABELS: Readonly<Record<RhythmForm, string>> = {
  "rhythm-a": "Rhythm changes A (I–vi–ii–V to IV)",
  "rhythm-bridge": "Rhythm changes bridge (III7–VI7–II7–V7)",
  "blues-8": "Jazz blues (I7–IV7–♯IV°7)",
};

function bluesPiece(ctx: GenCtx, key: KeySpec, chords: readonly RnChord[]) {
  return arrange(
    ctx,
    key,
    chords.map((chord) => ({ chord, mel: null, drums: "full" as const })),
  );
}

export const formBlues: Generator = {
  name: "form-blues",
  generate(ctx) {
    const key = pickKey(ctx, "major");
    const cat = ctx.category;
    if (cat === "which-chord") {
      const chords = BLUES.standard;
      const byNumeral = { I: [] as number[], IV: [] as number[], V: [] as number[] };
      for (const [i, c] of chords.entries()) byNumeral[numeralOf(c) as "I"].push(i + 1);
      // Bars 9 and 10 (V then IV, the near miss of the form) on two trials in five; otherwise a numeral, then
      // one of its bars, so I, IV and V are asked alike.
      const late = ctx.rng.next() < 0.4;
      const numeral = late
        ? (numeralOf(chords[ctx.rng.pick([8, 9])] as RnChord) as "I" | "IV" | "V")
        : ctx.rng.pick(["I", "IV", "V"] as const);
      const bar = late ? (numeral === "V" ? 9 : 10) : ctx.rng.pick(byNumeral[numeral]);
      const piece = bluesPiece(ctx, key, chords);
      return trialOf(piece, { choice: [numeral] }, cueOf(ctx), {
        mode: "choice",
        key,
        options: ["I", "IV", "V"],
        barCounter: true,
        markedBar: bar,
        prompt: `Which chord plays in bar ${bar}?`,
      });
    }
    if (cat === "iv-arrival") {
      // Eight bars of the form from a tonic starting bar the learner is not told: where does IV first sound?
      const start = ctx.rng.pick([1, 3, 11]);
      const chords = Array.from({ length: 8 }, (_, i) => BLUES.standard[(start - 1 + i) % 12] as RnChord);
      const first = chords.findIndex((c) => c.degree === "4") + 1;
      const piece = bluesPiece(ctx, key, chords);
      const options = Array.from({ length: 8 }, (_, i) => String(i + 1));
      return trialOf(piece, { choice: [String(first)] }, cueOf(ctx), {
        mode: "choice",
        ui: "bar-buttons",
        key,
        bars: 8,
        startBar: start,
        options,
        optionLabels: Object.fromEntries(options.map((o) => [o, `Bar ${o}`])),
        prompt: "In which bar does the IV chord first arrive?",
      });
    }
    if (cat === "rhythm-changes") {
      const options: RhythmForm[] = ["rhythm-a", "rhythm-bridge", "blues-8"];
      const picked = ctx.rng.pick(options);
      const piece = bluesPiece(ctx, key, RHYTHM_FORMS[picked]);
      return trialOf(piece, { choice: [picked] }, cueOf(ctx), {
        mode: "choice",
        key,
        options,
        optionLabels: RHYTHM_FORM_LABELS,
        prompt: "Which jazz form excerpt is this?",
      });
    }
    // Whole-form questions: quick change or not; from level 4, a jazz blues among the forms taught so far.
    const taught = (["standard", "quick-change", "jazz-blues"] as BluesForm[]).filter(
      (f) => f === cat || ctx.openCategories.includes(f),
    );
    const form: BluesForm =
      cat === "jazz-blues" && taught.length > 1 && ctx.rng.next() < 0.5
        ? ctx.rng.pick(taught.filter((f) => f !== "jazz-blues"))
        : (cat as BluesForm);
    const options: BluesForm[] = cat === "jazz-blues" ? taught : ["quick-change", "standard"];
    const bars = cat === "jazz-blues" ? 12 : 6;
    const piece = bluesPiece(ctx, key, BLUES[form].slice(0, bars));
    return trialOf(piece, { choice: [form] }, cueOf(ctx), {
      mode: "choice",
      key,
      options,
      optionLabels: {
        standard: "Standard",
        "quick-change": "Quick change (IV in bar 2)",
        "jazz-blues": "Jazz blues",
      },
      prompt: cat === "jazz-blues" ? "Which blues is this?" : "Quick change, or the standard form?",
    });
  },
};
