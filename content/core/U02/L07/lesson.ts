// U02.L07 Sing It Back. Match one note, echo a phrase and tune an answer by ear.
// Singing is never graded as a check: the sing steps have fallbacks, and the two graded checks are an ear
// set and a code step. Notes are names with octaves; `n()` and `.scale()` wait for U03.L02, numbers sung
// aloud are not used yet either: the learner sings on any vowel. Spec: content/specs/U02.md.
import { defineLesson, type HintLadder, type SingTolerance } from "@oak/content-kit";

const BPM = 80;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const mel = (notes: string, extra = "") => `${TEMPO}mel: note("${notes}").s("piano")${extra}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

/** The Band carries drums, bass and chords; the learner's line sits on top. */
const BAND = { band: "band.two-chord-vamp" } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;
const ROLL_KEYS = { roll: true, staff: false, keyboard: true } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;

/** The hook: a two-note call, then a bar of room for the answer. */
const HOOK = mel("<[c4 e4 ~ ~] [~ ~ ~ ~]>");
/** The phrases to echo: the hook's call, then three notes that step down to c4. */
const CALL_TWO = mel("c4 e4 ~ ~");
const CALL_THREE = mel("e4 d4 c4 ~");
// Keep two anchor notes when the instrument changes. Both endings descend.
// Copying the echo or tracing its direction misses the new pitch by a half step.
const pair = (first = "e4 d4 c4 ~", second = "e4 d4 b3 ~") => `<[${first}] [${second}]>`;
const ECHO_PAIR = `${TEMPO}mel: note("${pair()}").s("<piano triangle>").gain("<1 .45>")`;
const ECHO_STARTER = mel(pair("e4 ⟪~ ~⟫ ~", "e4 ⟪~ ~⟫ ~"));

/** Contracts §8.1: per-note folding for single notes, one best octave shift for phrases. */
const SING_TOL = (octave: SingTolerance["octave"]): SingTolerance => ({
  cents: "learner",
  octave,
  driftCompCents: 20,
  minCoverage: 0.6,
  passHitRate: 0.8,
});
const SING_HINTS = ladder(
  "Listen for the first note. Imagine it continuing when the piano stops.",
  "Hum softly if you like. If your note sounds too high, ease down. If it sounds too low, lift it a little.",
  "Play the call again. Match just the first note, pause and start again on that sound.",
);

/** Before U03.L02 the grader's melody feedback speaks in degrees; say it in places and letters instead. */
const LETTER_FEEDBACK = {
  "melody.octave":
    "Bar {bar}, {beatLabel}: the right letter, but {dir} than the target. Check the octave number.",
  "melody.wrong-degree":
    "Bar {bar}, beat {beatLabel}. Keep the note before it. Is your next note too high or too low? Try a neighbouring key.",
  "melody.missing-note": "Bar {bar}, {beatLabel}: a note is missing here.",
  "melody.extra-note": "Bar {bar}, {beatLabel}: one note too many here.",
} as const;

const MAKE_STARTER = mel("<[c4 ~ ~ ~] [~ ~ ~ ~]>");

/** Keep the tuning cue free of syllables until U03.L08. */
const DRIFT_FEEDBACK = {
  "sing.drift":
    "Across the call, you were typically {cents}¢ {dir}. For a closer match, hum the first note with the call.",
} as const;

export default defineLesson({
  id: "U02.L07",
  version: 12,
  title: "Sing It Back",
  objective:
    "I can echo a short call and find the notes of its answer by ear, even when the instrument changes.",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: [],
  practises: ["V01", "E02"],
  terms: [],
  canDo: ["cd.sing.echo"],
  wrapAt: "S3",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Call and room",
      minutes: 0.5,
      ui: { panels: ROLL, rollLabels: "note", band: false },
      example: { id: "hook", code: HOOK, bars: 2 },
      exercise: {
        kind: "listen",
        id: "call-and-room",
        version: 1,
        role: "practice",
        prompt: "Listen to the piano in bar 1. Echo the two notes in bar 2, humming or imagining them.",
        skills: [{ skill: "V01", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Hold the first note in your head. During the silent bar, echo both notes in the same order and rhythm. Does your second note land higher or lower?",
        items: [{ code: HOOK, caption: "Bar 1 is the call. Bar 2 is room for you.", bars: 2 }],
      },
    },
    {
      id: "S2",
      kind: "sing",
      title: "Match one note",
      minutes: 1.5,
      ui: { panels: NONE, band: false },
      exercise: {
        kind: "sing",
        id: "match-one-note",
        version: 2,
        role: "practice",
        prompt:
          'Listen to one piano note. When it stops, sing the same note back on any vowel, such as "ah", and hold it steady.',
        skills: [{ skill: "V01", w: 1 }],
        hints: SING_HINTS,
        // Quiet mode or no microphone: the same notes as a listening choice (contracts §8.5).
        fallback: "identify",
        mode: "pitch",
        stimulus: { src: "generator", family: "fam.pit.match", level: 2 },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        target: { from: "stimulus" },
        tol: SING_TOL("per-note"),
        showTrace: "after",
        srs: [{ family: "fam.pit.match", mode: "review-if-due" }],
        tests: [],
      },
    },
    {
      id: "S3",
      kind: "ear",
      earTrials: 6,
      title: "Up or down?",
      minutes: 1,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "up-or-down",
        version: 1,
        role: "check",
        prompt:
          "Listen to two notes, one after the other. Pick whether the second note goes up, goes down, or stays on the same note.",
        skills: [{ skill: "E02", w: 1 }],
        hints: [
          { text: "Sing the first note, then slide your voice to the second. Which way did it move?" },
          {
            text: "Neighbouring notes can pass for the same one. Hum both: did your voice have to move at all?",
          },
          { text: "Hear it again more slowly, and hum along.", replay: { rate: 0.75 } },
          "auto",
        ],
        stimulus: { src: "generator", family: "fam.pit.compare", level: 2 },
        cue: { context: "none", countInBars: 0, click: false, replays: 2 },
        answer: {
          ui: "choice",
          options: [
            { id: "higher", label: "Up" },
            { id: "lower", label: "Down" },
            { id: "same", label: "Same note" },
          ],
        },
        correct: {},
        srs: [{ family: "fam.pit.compare", mode: "review-if-due" }],
        tests: [],
      },
    },
    {
      id: "S4",
      kind: "sing",
      title: "Echo the call",
      minutes: 1.5,
      ui: { panels: NONE, band: false },
      exercise: {
        kind: "all",
        id: "echo-the-call",
        version: 2,
        role: "practice",
        prompt:
          "Listen to two calls on the piano, one at a time. After each call, sing it straight back in the gap that follows, on any vowel.",
        skills: [
          { skill: "V01", w: 0.5 },
          { skill: "E02", w: 0.5 },
        ],
        hints: SING_HINTS,
        fallback: "identify",
        tests: [],
        parts: [
          {
            kind: "sing",
            id: "echo-two",
            version: 2,
            role: "practice",
            prompt: "Give the two notes back in the gap. Where does your voice move from the first note?",
            skills: [
              { skill: "V01", w: 0.5 },
              { skill: "E02", w: 0.5 },
            ],
            hints: SING_HINTS,
            fallback: "identify",
            mode: "echo",
            stimulus: { src: "code", code: CALL_TWO, bars: 1, showCode: false },
            cue: { context: "none", countInBars: 0, click: false, replays: -1 },
            target: { from: "stimulus", track: "mel" },
            tol: SING_TOL("global"),
            showTrace: "after",
            feedbackText: DRIFT_FEEDBACK,
            tests: [],
          },
          {
            kind: "sing",
            id: "echo-three",
            version: 2,
            role: "practice",
            prompt: "Echo the three notes in order. Keep the last sound in mind for the next step.",
            skills: [
              { skill: "V01", w: 0.5 },
              { skill: "E02", w: 0.5 },
            ],
            hints: SING_HINTS,
            fallback: "identify",
            mode: "echo",
            stimulus: { src: "code", code: CALL_THREE, bars: 1, showCode: false },
            cue: { context: "none", countInBars: 0, click: false, replays: -1 },
            target: { from: "stimulus", track: "mel" },
            tol: SING_TOL("global"),
            showTrace: "after",
            feedbackText: DRIFT_FEEDBACK,
            tests: [],
          },
        ],
      },
    },
    {
      id: "S5",
      kind: "modify",
      title: "Find the answering note",
      minutes: 2.25,
      graded: true,
      ui: { panels: ROLL_KEYS, rollLabels: "note" },
      exercise: {
        kind: "code-modify",
        id: "write-the-echo",
        version: 2,
        role: "check",
        prompt:
          "Try the three-note call from memory in bar 1. Hear the target, then write the synth’s answer in bar 2. Fill the two gaps after each `e4`. Leave beat 4 silent both times. You can play both bars on piano.",
        skills: [
          { skill: "E02", w: 0.5 },
          { skill: "P02", w: 0.5 },
        ],
        code: { starter: ECHO_STARTER },
        reference: { solutions: [ECHO_PAIR], bars: 2 },
        // Keep both pauses. Shorter notes and other pitched instruments are welcome.
        matcher: {
          m: "all",
          of: [
            { m: "events", pitch: "absolute", rhythm: "onsets", durations: false },
            {
              m: "rubric",
              rules: [
                {
                  id: "rest-at-the-end",
                  label: "A rest after each phrase",
                  required: true,
                  skills: [],
                  rule: "custom",
                  fn: "silent-beat",
                  params: { tracks: ["mel"], at: [[3, 4]] },
                },
                ...[1, 2].map((bar) => ({
                  id: `heard-${bar}`,
                  label:
                    bar === 1
                      ? "Play the call on a pitched instrument"
                      : "Play the answer on a pitched instrument",
                  required: true,
                  skills: [],
                  rule: "tracks" as const,
                  min: 1,
                  roles: ["melody" as const],
                  section: { bars: [bar, bar] as [number, number] },
                })),
              ],
            },
          ],
        },
        // Give one correction by ear before the target appears on the roll.
        target: { audible: true, showRoll: false, revealRollAfter: 2 },
        feedbackText: LETTER_FEEDBACK,
        hints: ladder(
          "Hold the last piano note in mind. Does the synth finish above it, below it or in the same place?",
          "The first two notes match. Keep those notes and try both endings on the piano. Move just the last key until you hear the same gap as the target.",
          "Both start `e4 d4`. The piano finishes on `c4`. Try the nearest white key on either side of C for the synth. The octave number changes at C.",
        ),
        srs: [{ family: "fam.pit.compare", mode: "evidence-only" }],
        tests: [
          { name: "reference", response: { code: ECHO_PAIR }, expect: "pass" },
          { name: "both on piano", response: { code: mel(pair()) }, expect: "pass" },
          {
            name: "same shape but the synth copies the first ending",
            response: { code: mel("e4 d4 c4 ~") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "one white key too low",
            response: { code: mel(pair(undefined, "e4 d4 a3 ~")) },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "the synth replaced with a kick playing the right MIDI data",
            response: { code: ECHO_PAIR.replace("triangle", "bd") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "first ending held through the rest",
            response: { code: mel(pair("e4 d4 c4@2")) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "last note held with `_`",
            response: { code: mel(pair(undefined, "e4 d4 b3 _")) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "short notes, the rest still at the end",
            response: { code: mel(pair("e4 d4 [c4 ~] ~")) },
            expect: "pass",
          },
          {
            name: "on a triangle wave",
            response: { code: `${mel(pair())}.gain(.5)`.replace('"piano"', '"triangle"') },
            expect: "pass",
          },
          {
            name: "unchanged",
            response: { code: mel("<[e4 ~ ~ ~] [e4 ~ ~ ~]>") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "an octave up",
            response: { code: mel(pair(undefined, "e4 d4 b4 ~")) },
            expect: "fail",
            feedback: ["melody.octave"],
          },
          {
            name: "second note went up",
            response: { code: mel(pair("e4 f4 c4 ~")) },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "lost a note",
            response: { code: mel(pair(undefined, "e4 d4 ~ ~")) },
            expect: "fail",
            feedback: ["melody.missing-note"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "make",
      title: "A call you can sing",
      minutes: 2.5,
      ui: { panels: ROLL_KEYS, rollLabels: "note", band: BAND },
      exercise: {
        kind: "code-make",
        id: "a-call-you-can-sing",
        version: 4,
        role: "practice",
        prompt:
          "Give the first bar on `mel:` at least two different pitches. Stay within your saved range, or C3 to C5 until you measure one. Leave bar 2 empty. Sing the call there or replay it in your head.",
        skills: [
          { skill: "V01", w: 0.5 },
          { skill: "P02", w: 0.5 },
        ],
        code: { starter: MAKE_STARTER },
        bars: [2, 4],
        saveAs: "sketch",
        rubric: [
          {
            id: "fits-your-voice",
            label: "Two different pitches in the call and a whole bar of space for the echo",
            required: true,
            skills: ["V01", "P02"],
            rule: "custom",
            fn: "first-riff",
            params: { part: "echo" },
          },
          {
            id: "few-notes",
            label: "Lowest to highest note at most 7 half steps apart, so you can echo it",
            required: false,
            skills: ["E02"],
            rule: "range",
            track: "@melody",
            maxSpan: 7,
          },
        ],
        hints: ladder(
          "Hum or imagine the starting note. Which neighbour would you like to hear next? Replace a rest in the first bar.",
          "If a note feels high, try a lower neighbour. To move down a whole octave, change `c4` to `c3`.",
          "Keep the call in the first bar and the gap in the second: `<[… ~] [~ ~ ~ ~]>`.",
        ),
        tests: [
          {
            name: "the starter as it came",
            response: { code: MAKE_STARTER },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "minimal",
            response: { code: mel("<[e4 g4 ~ ~] [~ ~ ~ ~]>") },
            expect: "pass",
          },
          {
            name: "beyond the brief",
            response: {
              code: `${TEMPO}mel: note("<[c4 e4 g4 ~] [~ ~ ~ ~] [g4 e4 d4 ~] [~ ~ ~ ~]>").s("piano")\nvox: note("<[~ ~ ~ ~] [c4 e4 g4 ~] [~ ~ ~ ~] [g4 e4 d4 ~]>").s("triangle").gain(.4)`,
            },
            expect: "pass",
          },
          {
            name: "too high to sing",
            response: { code: mel("<[e5 g5 c6 ~] [~ ~ ~ ~]>") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the first bar is silent",
            response: { code: mel("<~ [c4 d4]>") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "no bar for the echo",
            response: { code: mel("c4 d4 e4 ~") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "one note only",
            response: { code: mel("<[c4 ~ ~ ~] ~>") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "a second call fills the gap",
            response: { code: mel("<[c4 d4] ~ [e4 f4] [f4 e4]>") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "a single tilde leaves an entire bar",
            response: { code: mel("<[g4 e4 ~ ~] ~>") },
            expect: "pass",
          },
        ],
      },
    },
  ],
});
