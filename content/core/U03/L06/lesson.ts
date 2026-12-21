// U03.L06 Sharp Keys. Each major key needs the same sharps every time; musicians write them once, at the
// start of every line of the staff, in the fixed order F C G D A E B. What the learner has from U03.L01–L05:
// W W H W W W H, spelling G and D major in note names, degrees as `n`, a key as one word in `.scale()`.
// Not yet: flats in a key (U03.L07), the circle of fifths (U03.L07), syllables (U03.L08). Spec:
// content/specs/U03.md.
//
// Wave 3 shapes (AUTHORING §16): a key signature written in order (`mode: "key-signature"`,
// `order: "sequence"`) and U03's "Play from the page" step: a G-major tune on the staff only, its F♯ given
// by the key signature and cancelled for one bar by a natural, answered in note names (in `n` over
// `.scale()` the sharp would come from the scale, and a natural could not be written without chromatic steps).
import { defineLesson, type HintLadder } from "@oak/content-kit";

const BPM = 88;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
/** A line written in degrees over a major scale (G major unless said otherwise). */
const deg = (pattern: string, key = "G4:major", extra = "") =>
  `${TEMPO}mel: n("${pattern}").scale("${key}").s("piano")${extra}`;
/** A line in note names. */
const mel = (notes: string, extra = "") => `${TEMPO}mel: note("${notes}").s("piano")${extra}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

/** The hook: 1 3 5 7, then 1' 7-5 6, rest, in G. Over the vamp's G and C chords nothing clashes. */
const HOOK = deg("<[0 2 4 6] [7 [6 4] 5 ~]>");
/** G major from home to home: one black key, F♯ (degree 7). */
const G_SCALE = deg("0 .. 7");
/** D major from home to home, for the order of sharps: F♯ and C♯. */
const D_SCALE = deg("0 .. 7", "D4:major");
/**
 * S5, the page, in G: D5 F♯5 F♮5 E5-F5 | E5 F♯5 G5 held. Bar 1's first F is sharp from the key signature
 * alone; the ♮ on the next cancels it, and the F after it in the same bar, same octave, stays natural with no
 * sign of its own. Bar 2's F is sharp again: the engraver prints a courtesy ♯ there (packages/notation abc.ts,
 * the first note of a letter and octave after a bar that altered it), which the prose calls a reminder.
 */
const PAGE = "<[d5 f#5 f5 [e5 f5]] [e5 f#5 g5@2]>";
/** The page's rhythm with every note left as home, `g4`: the starter's placeholders. */
const PAGE_BLANK = "<[g4 g4 g4 [g4 g4]] [g4 g4 g4@2]>";
/**
 * The Make's starter: G major in note names with one F left natural, on beat 4 of bar 1 (over the G chord,
 * so in the pop Band's triad the wrong note is wrong for the key without a half-step rub; the jazz-soul G6
 * has an E under it, and there the F sounds plainly sour, which is what the learner is asked to hear).
 */
const MAKE_START = mel("<[d5 b4 a4 f4] [g4 a4 b4 g4]>");

/** The Band plays in the lesson's key, G major. */
const BAND = { band: "band.two-chord-vamp" } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL_STAFF = { roll: true, staff: "treble", keyboard: false } as const;
const ROLL_KEYS = { roll: true, staff: false, keyboard: true } as const;
const STAFF_ONLY = { roll: false, staff: "treble", keyboard: false } as const;

export default defineLesson({
  id: "U03.L06",
  version: 8,
  title: "Sharp Keys",
  objective:
    "I can write the sharps of G, D and A major as a key signature, in order, and read a tune in G from the staff.",
  key: { tonic: "G", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: ["S04", "N03"],
  practises: [],
  terms: [
    { id: "term.key-signature", step: "S4" },
    { id: "term.natural", step: "S5" },
  ],
  canDo: ["cd.read.keysig"],
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "A line in G",
      minutes: 0.5,
      ui: { panels: ROLL_STAFF, rollLabels: "degree", staffLabels: "degree", band: BAND },
      example: { id: "hook", code: HOOK, bars: 2 },
      exercise: {
        kind: "listen",
        id: "a-line-in-g",
        version: 1,
        role: "practice",
        prompt:
          "Find the sharp at the very start of the staff, on the top line. Then listen for the note that sits on that line in bar 1: where does it want to go next?",
        skills: [{ skill: "S04", w: 1 }],
        hints: null,
        tests: [],
        items: [{ code: HOOK, caption: "A line in G. Keep an eye on the top line of the staff.", bars: 2 }],
      },
    },
    {
      id: "S2",
      kind: "investigate",
      title: "Count the sharps",
      minutes: 1,
      ui: { panels: ROLL_KEYS, rollLabels: "degree" },
      example: { id: "g-major", code: G_SCALE, bars: 1 },
      exercise: {
        kind: "run-investigate",
        id: "count-the-sharps",
        version: 1,
        role: "practice",
        prompt:
          "Run G major and watch the keyboard for the one note on a black key. Then spell D major in your head from D (whole, whole, half, whole, whole, whole, half) and count its sharps. Answer both questions below.",
        skills: [{ skill: "S04", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Not yet. Watch the keyboard: only one note of G major lands on a black key. For D major, spell it from D with the pattern and count the letters that need a sharp.",
        },
        hints: ladder(
          "Watch the keyboard as G major plays: exactly one note lands on a black key. Which one?",
          "From D: whole step to E, whole step to the next letter, then a half step. Which letters need a sharp to make the steps fit?",
          "D major begins D, E, F♯, G, A. Keep going to D and count every sharp.",
        ),
        code: { starter: G_SCALE },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "Pick the note of G major that is a black key.",
            options: [
              { id: "f-sharp", label: "F♯, degree 7" },
              { id: "c-sharp", label: "C♯, degree 4" },
              { id: "b-flat", label: "B♭, degree 3" },
            ],
            correct: ["f-sharp"],
          },
          { q: "number", prompt: "Type how many sharps D major has.", correct: 2 },
        ],
        tests: [
          { name: "both right", response: { answer: { choice: ["f-sharp"], number: 2 } }, expect: "pass" },
          {
            name: "C sharp in G",
            response: { answer: { choice: ["c-sharp"], number: 2 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
          {
            name: "D major with one sharp",
            response: { answer: { choice: ["f-sharp"], number: 1 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S3",
      kind: "concept",
      title: "The order of sharps",
      minutes: 0.75,
      ui: { panels: ROLL_STAFF, rollLabels: "degree", staffLabels: "degree" },
      example: { id: "d-major", code: D_SCALE, bars: 1, key: { tonic: "D", mode: "major" } },
    },
    {
      id: "S4",
      kind: "notate",
      title: "Write D major's sharps",
      minutes: 1,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "staff-write",
        id: "d-major-sharps",
        version: 1,
        role: "check",
        key: { tonic: "D", mode: "major" },
        prompt:
          "Write D major's sharps at the start of the staff, from the left, in the order musicians always use: F C G D A E B. Write only the sharps D major needs.",
        skills: [
          { skill: "N03", w: 0.6 },
          { skill: "S04", w: 0.4 },
        ],
        feedbackText: {
          "keysig.wrong":
            "Not yet: you wrote {got}. Spell D major from D with whole, whole, half: which two letters need a sharp?",
          // The catalog's count and type texts print the whole signature; on a first try the hints do that.
          "keysig.count":
            "You wrote {count}. Spell D major from D, whole, whole, half, whole, whole, whole, half: how many letters need a sharp?",
          "keysig.type": "D major is a sharp key: its signature has sharps only.",
        },
        hints: ladder(
          "Write only D major's sharps, in order. How many sharps does D major have, and which letters are they?",
          "Sharps are always written in the order F C G D A E B, as many as the key needs, from the left.",
          "The first sharp of every sharp key is F♯, on the top line. D major needs one more.",
        ),
        answer: {
          ui: "staff-input",
          mode: "key-signature",
          clef: "treble",
          bars: 1,
          palette: { durations: [], accidentals: true, ties: false, rests: false },
        },
        expect: { e: "key-signature", key: { tonic: "D", mode: "major" }, order: "sequence" },
        tests: [
          { name: "F# then C#", response: { answer: { text: ["F#", "C#"] } }, expect: "pass" },
          {
            name: "C# first",
            response: { answer: { text: ["C#", "F#"] } },
            expect: "fail",
            feedback: ["keysig.order"],
          },
          {
            name: "only F#",
            response: { answer: { text: ["F#"] } },
            expect: "fail",
            feedback: ["keysig.count"],
          },
          {
            name: "A major's three",
            response: { answer: { text: ["F#", "C#", "G#"] } },
            expect: "fail",
            feedback: ["keysig.count"],
          },
          {
            name: "G sharp for C sharp",
            response: { answer: { text: ["F#", "G#"] } },
            expect: "fail",
            feedback: ["keysig.wrong"],
          },
        ],
      },
    },
    {
      id: "S5",
      kind: "modify",
      title: "Play from the page",
      minutes: 1.5,
      graded: true,
      ui: { panels: STAFF_ONLY, staffLabels: "none" },
      example: { id: "the-page", code: mel(PAGE), bars: 2 },
      exercise: {
        kind: "code-modify",
        id: "page-in-g",
        version: 2,
        role: "check",
        prompt:
          "Read the two bars on the staff and write them in note names, with their octaves, in place of the `g4`s. Mind the key signature and every sign beside a note: a sign holds for that letter and octave until the bar line. Keep the brackets and the `@2`.",
        skills: [
          { skill: "N03", w: 0.7 },
          { skill: "S04", w: 0.3 },
        ],
        code: { starter: `${TEMPO}mel: note("⟪${PAGE_BLANK}⟫").s("piano")` },
        reference: { solutions: [mel(PAGE)], bars: 2 },
        matcher: { m: "events", pitch: "absolute", rhythm: "onsets", durations: false },
        target: { audible: true },
        // The F of each place is the whole point: the catalog's degree words say nothing about signs.
        feedbackText: {
          "melody.wrong-degree":
            "Bar {bar}, {beatLabel}: not the note on the page. Find its line or space, then its sign: every F is F♯ by the key signature, a sign beside a note changes that letter until the bar line, and each new bar starts from the key signature again.",
          "melody.octave":
            "Bar {bar}, {beatLabel}: the right letter, but {dir} than the page. Count from the second line, `g4`: the top line is `f5`.",
          // A held note written as two (the half note in bar 2 played twice) reads "extra note 3" in the catalog.
          "melody.extra-note":
            "Bar {bar}, {beatLabel}: one note too many. The last note on the page is held for two beats: write it once, with `@2`.",
          "melody.missing-note":
            "Bar {bar}, {beatLabel}: a note is missing. The page has five notes in bar 1, the last two sharing beat 4, and three in bar 2, the last one held.",
        },
        hints: ladder(
          "Name each note from its line or space, then decide its sign. Which Fs does the key signature make sharp, and where does a sign beside a note stop counting?",
          "Every F is F♯ by the key signature, unless a sign beside an F earlier in the same bar says otherwise. A ♮ makes that F plain, `f5` in code, and every F after it at that height, up to the bar line.",
          "Bar 1 starts on the fourth line, `d5`, then the top line with no sign of its own: F♯ by the key signature, `f#5`. Bar 2 starts again from the key signature.",
        ),
        srs: [{ family: "fam.not.read", mode: "review-if-due" }],
        tests: [
          { name: "reference", response: { code: mel(PAGE) }, expect: "pass" },
          {
            name: "the same notes, a little softer",
            response: { code: mel(PAGE, ".gain(.8)") },
            expect: "pass",
          },
          { name: "the same notes, darker", response: { code: mel(PAGE, ".lpf(2000)") }, expect: "pass" },
          {
            name: "the same notes on a triangle wave",
            response: { code: `${TEMPO}mel: note("${PAGE}").s("triangle")` },
            expect: "pass",
          },
          {
            name: "unchanged",
            response: { code: `${TEMPO}mel: note("${PAGE_BLANK}").s("piano")` },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "the natural ignored: every F sharp",
            response: { code: mel("<[d5 f#5 f#5 [e5 f#5]] [e5 f#5 g5@2]>") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "the natural carried past the bar line",
            response: { code: mel("<[d5 f#5 f5 [e5 f5]] [e5 f5 g5@2]>") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "the natural on its own note only: the next F in bar 1 sharp again",
            response: { code: mel("<[d5 f#5 f5 [e5 f#5]] [e5 f#5 g5@2]>") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "the key signature ignored: every F plain",
            response: { code: mel("<[d5 f5 f5 [e5 f5]] [e5 f5 g5@2]>") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "read an octave low",
            response: { code: mel("<[d4 f#4 f4 [e4 f4]] [e4 f#4 g4@2]>") },
            expect: "fail",
            feedback: ["melody.octave"],
          },
          {
            name: "the held note played twice",
            response: { code: mel("<[d5 f#5 f5 [e5 f5]] [e5 f#5 g5 g5]>") },
            expect: "fail",
            feedback: ["melody.extra-note"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "quiz",
      title: "Sharps in A",
      minutes: 0.75,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "fact",
        id: "sharps-in-a",
        version: 1,
        role: "check",
        key: { tonic: "A", mode: "major" },
        prompt: "Type how many sharps A major has, as a number.",
        skills: [{ skill: "S04", w: 1 }],
        feedbackText: {
          "id.wrong":
            "Not {got}. G has one sharp and D two; each new sharp key adds the next sharp in the order.",
        },
        hints: ladder(
          "Count from the keys you know: how many sharps do G major and D major have?",
          "Sharp keys add one sharp at a time, in the order F C G D A E B: G has F♯, D adds C♯.",
          "D major has F♯ and C♯. A major keeps both and adds the next one in the order.",
        ),
        // A number, not free text: as text only the exact string "3#" passed, and "3", "3♯" or "3 sharps"
        // (all right) were marked wrong.
        answer: { ui: "number" },
        correct: { number: 3 },
        spelling: "strict",
        order: "sequence",
        srs: [
          { deck: "deck.key.signature", cards: ["fact.keysig.G-major", "fact.keysig.D-major"], mode: "seed" },
        ],
        tests: [
          { name: "3", response: { answer: { number: 3 } }, expect: "pass" },
          {
            name: "D major's count",
            response: { answer: { number: 2 } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
          {
            name: "one too many",
            response: { answer: { number: 4 } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
        ],
      },
    },
    {
      id: "S7",
      kind: "make",
      title: "Every F sharp",
      minutes: 2.5,
      ui: { panels: ROLL_STAFF, rollLabels: "degree", staffLabels: "degree", band: BAND },
      exercise: {
        kind: "code-make",
        id: "every-f-sharp",
        version: 2,
        role: "practice",
        prompt:
          "In your song’s eight bars in G, give the missing F its sharp. Write the `mel` line in note names. Move between F♯ (`f#`) and at least one other note of G major. Try changing where F♯ falls in the rhythm.",
        skills: [
          { skill: "S04", w: 0.6 },
          { skill: "N03", w: 0.4 },
        ],
        code: { starter: MAKE_START },
        bars: [1, 4],
        saveAs: "sketch",
        rubric: [
          {
            id: "in-g",
            label: "The `mel` line moves within G major and includes F♯ written as `f#`",
            required: true,
            skills: ["S04", "N03"],
            rule: "custom",
            fn: "scale-line",
            params: { track: "mel", key: "G major", signature: "F#", withinBars: 8 },
          },
          {
            id: "ends-home",
            label: "The line's last note is a `g`, home",
            required: false,
            skills: ["S02"],
            rule: "ends-on-degree",
            track: "mel",
            degrees: ["1"],
          },
        ],
        hints: ladder(
          "Every note must be in G major. Which letter carries the sharp in G major's key signature?",
          "Every F in G major is F♯: in code, `f#4` or `f#5`. Look for an F without its sharp.",
          "Look at the last note of bar 1: keep its letter and octave, and give it the key's sharp.",
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: MAKE_START },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "minimal", response: { code: mel("<[d5 b4 a4 f#4] [g4 a4 b4 g4]>") }, expect: "pass" },
          {
            name: "deleting the note that needs the key signature",
            response: { code: mel("d5 b4 a4 g4") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the same sound written with the wrong letter",
            response: { code: mel("gb4 g4") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the signature note doubled at the octave",
            response: { code: mel("f#4 f#5") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "beyond the brief: a run up to home, a held ending",
            response: {
              code: mel("<[g4 b4 d5 [e5 f#5]] [g5 d5 b4 ~] [a4 b4 e5 d5] [b4 a4 g4@2]>"),
            },
            expect: "pass",
          },
          {
            name: "the F sharp fixed, an F natural added in bar 2",
            response: { code: mel("<[d5 b4 a4 f#4] [g4 a4 f4 g4]>") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
