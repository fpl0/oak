// U09.L01 Phrases Make Sections. Bars group the way beats do: four bars make a phrase, and the first bar of
// each four feels strong, like beat 1 of a bar (hypermeter). Two phrases that belong together, a question
// and its answer, make an eight-bar section. A crash on bar 1 of each phrase, `s("<cr ~ ~ ~>")`, marks the
// grouping: `< >` with four steps takes four bars to come round. What the learner has: counting four beats
// in a bar (U01.L02), `< >` one step a bar (U01.L07), the question and the answer over `band.phrase-8bar`
// (U07.L06), C2's eight bars that loop and land, chord stacks in degrees (U05.L01). Not yet: two sections
// that contrast, `arrange()` and the names verse and chorus (U09.L02), the bridge and other forms (U09.L03).
// Spec: content/specs/U09.md.
//
// How it grades: the crash step is an `events` match on the `perc` track by drum role over the eight bars
// (one-shots: onsets only). The ear step is a fixed sixteen-bar stimulus, written without `arrange()` (it
// unlocks next lesson), answered with the bar buttons. The Make compares bars 1–2 and 5–6,
// then checks for an open question and a return to C over the Band.
import { defineLesson, type HintLadder, type Matcher } from "@oak/content-kit";

const BPM = 100;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

/** Tap times in seconds from the start of the stimulus: one every `every` beats. */
const beatTimes = (n: number, every = 1, offset = 0) =>
  Array.from({ length: n }, (_, i) => Number(((i * every + offset) * (60 / BPM)).toFixed(3)));

/** The phrase's chords, I IV I V | I IV V I (the Band's harmony), stacked an octave under the tune. */
const CHORDS =
  'chords: n("<[0,2,4] [3,5,7] [0,2,4] [4,6,8] [0,2,4] [3,5,7] [4,6,8] [0,2,4]>").scale("C3:major").s("rhodes").gain(.6)';
/** A tune in degrees of C, one bracket a bar. */
const mel = (bars: readonly string[], sound = "piano") =>
  `mel: n("<${bars.join(" ")}>").scale("C4:major").s("${sound}")`;
/**
 * The question stops open on 2 over V (C E G E | F A F | E G E C | D); the answer starts the same way and
 * comes home (… | D F D B | C). Beats 1 and 3 are chord tones in every bar.
 */
const QUESTION = ["[0 2 4 2]", "[3 5 3 ~]", "[2 4 2 0]", "[1 ~ ~ ~]"] as const;
const ANSWER = ["[0 2 4 2]", "[3 5 3 ~]", "[1 3 1 -1]", "[0 ~ ~ ~]"] as const;
const TUNE = mel([...QUESTION, ...ANSWER]);
/** A crash on bar 1 of each four-bar phrase. */
const CRASH = 'perc: s("<cr ~ ~ ~>")';
const PLAIN = code(CHORDS, TUNE);
const HOOK = code(CHORDS, TUNE, CRASH);

/** S4: a kick on beat 1 of every bar, the beat the learner taps, under quiet hats. No Band: its kick plays more. */
const TAP_STIMULUS = code('kick: s("bd ~ ~ ~")', 'hats: s("hh*8").gain(.3)', CHORDS, TUNE);

/** S5: the crash on every bar; the learner marks the phrases. */
const crash = (pattern: string) => code(CHORDS, TUNE, `perc: s("${pattern}")`);
const CRASH_STARTER = crash("⟪cr⟫");
const CRASH_SOLUTION = crash("<cr ~ ~ ~>");
const CRASH_MATCH: Matcher = {
  m: "events",
  pitch: "absolute",
  rhythm: "onsets",
  durations: false,
  sound: "drum-role",
  tracks: ["perc"],
};

/**
 * S6: sixteen bars in two eight-bar sections, each two four-bar phrases, no crash. The first section is the
 * hook; the second moves to IV V I I and its tune sits higher (A C5 | B G | C5 E5 C5 | C5, then
 * A C5 | B D5 | E5 C5 G | C5), every note on beats 1 and 3 a chord tone. It starts at bar 9.
 */
const SECOND = [
  "[5 ~ 7 5]",
  "[6 ~ 4 ~]",
  "[7 ~ 9 7]",
  "[7 ~ ~ ~]",
  "[5 ~ 7 5]",
  "[6 ~ 8 ~]",
  "[9 ~ 7 4]",
  "[7 ~ ~ ~]",
];
const SONG = code(
  'kick: s("bd ~ bd ~")',
  'snare: s("~ sd ~ sd")',
  'hats: s("hh*8").gain(.4)',
  'bass: n("<0 3 0 4 0 3 4 0 3 4 0 0 3 4 0 0>").scale("C2:major").s("ebass").lpf(600)',
  'chords: n("[0,2,4]").add(n("<0 3 0 4 0 3 4 0 3 4 0 0 3 4 0 0>")).scale("C3:major").s("piano").gain(.6)',
  mel([...QUESTION, ...ANSWER, ...SECOND]),
);

/** Two lead-ins over I and V. Both two-bar openings and the two endings belong to the learner. */
const MAKE_Q = ["[4 ~ 2 4]", "[5 ~ 3 5]", "[4 ~ 2 ~]", "[1 ~ ~ ~]"] as const;
const MAKE_STARTER = code(
  mel(["~", "~", MAKE_Q[2], "~", "~", "~", "[4 ~ 1 ~]", "~"]),
  'perc: s("<cr ~ ~ ~ ~ ~ ~ ~>").gain(.5)',
);
/** Wrong: the question written out twice. It asks again instead of coming home. */
const MAKE_TWICE = code(mel([...MAKE_Q, ...MAKE_Q]));
/** The answer starts like the question (bars 5–6) and lands home: G D over V, then C. */
const MAKE_MINIMAL = code(mel([...MAKE_Q, MAKE_Q[0], MAKE_Q[1], "[4 ~ 1 ~]", "[0 ~ ~ ~]"]));
/** Beyond the brief: a new question and its answer (the hook's), and the crash on each phrase. */
const MAKE_BEYOND = code(CRASH, mel([...QUESTION, ...ANSWER]));
/** Wrong: the second phrase has nothing in common with the first. */
const MAKE_UNRELATED = code(mel([...MAKE_Q, "[4 ~ 4 ~]", "[5 ~ ~ 5]", "[4 ~ 1 ~]", "[0 ~ ~ ~]"]));

/** The Band's eight-bar phrase, I IV I V | I IV V I. */
const BAND = { band: "band.phrase-8bar", feel: "straight" } as const;
/** The chords are in the code: the Band adds drums and its bass on the same roots. */
const BAND_DRUMS_BASS = { band: "band.phrase-8bar", tracks: ["drums", "bass"] } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;

export default defineLesson({
  id: "U09.L01",
  version: 8,
  title: "Phrases Make Sections",
  objective: "I can hear where a section starts and count a song in four- and eight-bar phrases.",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: [],
  practises: ["F01", "M06"],
  terms: [{ id: "term.hypermeter", step: "S3" }],
  canDo: ["cd.hear.sections"],
  wrapAt: "S5",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Where it breathes",
      minutes: 0.75,
      ui: { panels: ROLL, rollLabels: "degree", band: BAND_DRUMS_BASS },
      example: { id: "hook", code: HOOK, bars: 8 },
      exercise: {
        kind: "listen",
        id: "where-it-breathes",
        version: 2,
        role: "practice",
        prompt:
          "Listen to both loops for the bar where the music takes a breath. In loop 2, notice which bars the crash falls on.",
        skills: [{ skill: "F01", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Count the bars from memory and tap where you’d put the cymbal. Hear how it marks the start of each four-bar phrase.",
        items: [
          { code: PLAIN, caption: "Eight bars: a question and its answer.", bars: 8 },
          { code: HOOK, caption: "The same eight bars with a crash cymbal added.", bars: 8 },
        ],
      },
    },
    {
      id: "S2",
      kind: "predict",
      title: "Read the crash",
      minutes: 0.5,
      ui: { panels: NONE },
      exercise: {
        kind: "predict",
        id: "read-the-crash",
        version: 1,
        role: "practice",
        prompt:
          'Predict how often the crash plays, then pick it. The crash line is `perc: s("<cr ~ ~ ~>")`, and `< >` plays one of its steps in each bar.',
        skills: [{ skill: "F01", w: 1 }],
        hints: null,
        tests: [],
        code: HOOK,
        bars: 8,
        mode: "choose",
        choices: [
          { id: "every-four", label: "Once every four bars" },
          { id: "every-bar", label: "Once in every bar" },
          { id: "four-a-bar", label: "Four times in every bar" },
        ],
        correct: ["every-four"],
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "Count the phrases",
      minutes: 1,
      ui: { panels: ROLL, rollLabels: "degree", band: BAND_DRUMS_BASS },
      example: { id: "count-the-phrases", code: HOOK, bars: 8 },
      exercise: {
        kind: "run-investigate",
        id: "count-the-phrases",
        version: 1,
        role: "practice",
        prompt:
          "Run the loop and watch the roll each time the crash hits. Answer both questions below: how the second four-bar half begins compared with the first, and how many bars play before the whole loop starts over.",
        skills: [{ skill: "F01", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Not quite. Play it again: compare bar 1 with bar 5 on the roll, then count the bars from the first crash until the whole thing repeats.",
        },
        hints: ladder(
          "The crash comes back in bar 5. Compare what the tune does there with bar 1.",
          "Read the degree labels of bar 1 and bar 5, then of bar 2 and bar 6.",
          "Bars 1–2 and 5–6 carry the same labels. Now count: two halves of four bars each.",
        ),
        code: { starter: HOOK },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "How does the second half begin?",
            options: [
              { id: "same", label: "The opening returns with a new ending" },
              { id: "new", label: "A new tune starts on the first beat" },
              { id: "end", label: "The previous ending becomes the opening" },
            ],
            correct: ["same"],
          },
          { q: "number", prompt: "How many bars before the whole thing starts over?", correct: 8 },
        ],
        tests: [
          { name: "both right", response: { answer: { choice: ["same"], number: 8 } }, expect: "pass" },
          {
            name: "heard as a new tune",
            response: { answer: { choice: ["new"], number: 8 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
          {
            name: "one phrase's length",
            response: { answer: { choice: ["same"], number: 4 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "tap",
      title: "Count in bars",
      minutes: 1.25,
      ui: { panels: NONE },
      exercise: {
        kind: "tap",
        id: "tap-the-bars",
        version: 1,
        role: "practice",
        prompt:
          "Tap once on beat 1 of every bar, with the kick, for eight bars: eight taps in all. Count the bars aloud as you tap: one, two, three, four, one, two, three, four.",
        skills: [{ skill: "F01", w: 1 }],
        hints: ladder(
          "The kick plays once a bar, on beat 1. Tap only with it.",
          "One tap a bar, on the kick. Say the bar's number as you tap: four numbers, then start again.",
          "Count four beats in your head and tap only on each 1. The tune starts over at your second 'one'.",
        ),
        mode: "along",
        stimulus: { src: "code", code: TAP_STIMULUS, bars: 8, showCode: false },
        cue: { context: "none", countInBars: 1, click: false, replays: -1 },
        bars: 8,
        target: { drum: ["kick"] },
        tol: { windowMs: "auto", tempo: "locked", forgiveOffset: true, passF1: 0.8, passTiming: 0.7 },
        feedbackText: {
          "tap.missed": "A beat 1 went by without a tap. Keep counting the bars through it.",
          "tap.extra": "A tap landed between the kicks. One tap a bar, on beat 1.",
        },
        tests: [
          { name: "on every beat 1", response: { taps: beatTimes(8, 4) }, expect: "pass" },
          { name: "on every beat", response: { taps: beatTimes(32) }, expect: "fail" },
          { name: "only on bars 1 and 5", response: { taps: beatTimes(2, 16) }, expect: "fail" },
          { name: "no taps", response: { taps: [] }, expect: "fail" },
        ],
      },
    },
    {
      id: "S5",
      kind: "modify",
      title: "Mark the phrases",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL, rollLabels: "degree", band: BAND_DRUMS_BASS },
      exercise: {
        kind: "code-modify",
        id: "mark-the-phrases",
        version: 1,
        role: "check",
        prompt:
          "The crash plays on every bar, so no bar sounds stronger than the next. Change the highlighted `cr` so the crash plays only on the first bar of each four-bar phrase. Done when it plays in bars 1 and 5 and nowhere else.",
        skills: [{ skill: "F01", w: 1 }],
        code: { starter: CRASH_STARTER },
        reference: { solutions: [CRASH_SOLUTION], bars: 8 },
        matcher: CRASH_MATCH,
        constraints: [{ c: "edit-only-regions", feedback: "code.edit-outside" }],
        target: { audible: true, showRoll: false, revealRollAfter: 1 },
        feedbackText: {
          "rhythm.missing": "Bar {bar}: no crash here, but a phrase starts on this bar.",
          "rhythm.extra": "Bar {bar}: a crash where no phrase starts. Phrases start on bars 1 and 5.",
        },
        hints: ladder(
          "Eight bars hold two four-bar phrases. Find the bar each one starts on.",
          "`< >` plays one of its steps in each bar, so a list of four steps takes four bars to come round.",
          "`<bd ~>` would play a kick in bars 1, 3, 5 and 7. Your crash needs a longer list.",
        ),
        tests: [
          { name: "reference", response: { code: CRASH_SOLUTION }, expect: "pass" },
          { name: "the rests written with @", response: { code: crash("<cr ~@3>") }, expect: "pass" },
          {
            name: "unchanged",
            response: { code: crash("cr") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "the crash on the last bar of each phrase",
            response: { code: crash("<~ ~ ~ cr>") },
            expect: "fail",
            feedback: ["rhythm.missing", "rhythm.extra"],
          },
          {
            name: "groups of three bars",
            response: { code: crash("<cr ~ ~>") },
            expect: "fail",
            feedback: ["rhythm.missing", "rhythm.extra"],
          },
          {
            name: "once every eight bars",
            response: { code: crash("<cr ~ ~ ~ ~ ~ ~ ~>") },
            expect: "fail",
            feedback: ["rhythm.missing"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "ear",
      title: "Where it moves on",
      minutes: 1.25,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "where-it-moves-on",
        version: 2,
        role: "check",
        prompt:
          "Listen for the start of a new section. At which bar does the tune move higher over a new chord pattern? Choose its first bar.",
        skills: [{ skill: "F01", w: 1 }],
        hints: [
          {
            text: "Count the bars in fours. Find the group of four that sounds new, and the bar it starts on.",
          },
          {
            text: "Phrases start on bars 1, 5, 9 and 13. In one of them the chords and the tune leave what you heard before.",
          },
          {
            text: "Hear it again, slower. Bar 5 starts like bar 1. Listen for the first phrase that starts higher.",
            replay: { rate: 0.75 },
          },
          "auto",
        ],
        stimulus: { src: "code", code: SONG, bars: 16, showCode: false },
        cue: { context: "none", countInBars: 1, click: false, replays: -1 },
        answer: { ui: "bar-buttons", bars: 16 },
        correct: { number: 9 },
        feedbackText: {
          "id.wrong":
            "Bar {got} is not it. Count the bars in fours and listen for the first bar where the chords and the tune move somewhere new.",
        },
        srs: [{ family: "fam.har.cadence", mode: "review-if-due" }],
        tests: [
          { name: "bar 9", response: { answer: { number: 9 } }, expect: "pass" },
          {
            name: "bar 5, the second phrase of the first section",
            response: { answer: { number: 5 } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
          {
            name: "bar 13, the second phrase of the second section",
            response: { answer: { number: 13 } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
        ],
      },
    },
    {
      id: "S7",
      kind: "make",
      title: "Make it a section",
      minutes: 2.75,
      ui: { panels: ROLL, rollLabels: "degree", band: BAND, loopBars: 8 },
      exercise: {
        kind: "code-make",
        id: "make-it-a-section",
        version: 3,
        role: "practice",
        prompt:
          "Write a two-bar idea in `mel`. Repeat its notes and rhythm in bars 5–6, exactly or one scale step higher or lower. End bar 4 on D, G or B and bar 8 on C. Try marking both starts with a crash.",
        skills: [
          { skill: "F01", w: 0.6 },
          { skill: "M06", w: 0.4 },
        ],
        code: { starter: MAKE_STARTER },
        bars: [8, 16],
        saveAs: "sketch",
        rubric: [
          {
            id: "starts-alike",
            label: "The opening two bars return, the question stays open and the answer lands on C",
            required: true,
            skills: ["F01", "M06"],
            rule: "custom",
            fn: "question-answer",
            params: { track: "mel", openingBars: 2 },
          },
          {
            id: "crash-on-phrases",
            label: "A crash on bars 1 and 5, where the phrases start",
            required: false,
            skills: ["F01"],
            rule: "onsets",
            track: "perc",
            drum: "crash",
            contains: [
              [0, 1],
              [4, 1],
            ],
            perBar: false,
          },
        ],
        feedbackText: { "rubric.unmet": "{label}: not yet. {detail}." },
        hints: ladder(
          "The band gives you C F C G, then C F G C. Hear how the second ending settles.",
          "Each entry inside `< >` is a bar. Replace each of the first two rests with a bracketed group of notes. Bring both groups back after bar 4.",
          "Try rising from `2` to `4` in bar 1, then a different rhythm on the F chord. For the two endings, `n` index 1 gives D and index 0 gives C.",
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: MAKE_STARTER },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "minimal: the question answered", response: { code: MAKE_MINIMAL }, expect: "pass" },
          {
            name: "the question written out twice",
            response: { code: MAKE_TWICE },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "beyond the brief: a new question, its answer, and a crash on both phrases",
            response: { code: MAKE_BEYOND },
            expect: "pass",
          },
          {
            name: "an answer with nothing in common with the question",
            response: { code: MAKE_UNRELATED },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "an answer one scale step higher",
            // The D in the question rises to E over C. Both two-bar openings leave space for the band.
            response: {
              code: code(
                mel([
                  "[4 ~ 1 4]",
                  "[3 ~ 4 3]",
                  "[4 ~ 2 ~]",
                  "[1 ~ ~ ~]",
                  "[5 ~ 2 5]",
                  "[4 ~ 5 4]",
                  "[4 ~ 1 ~]",
                  "[0 ~ ~ ~]",
                ]),
              ),
            },
            expect: "pass",
          },
          {
            name: "the opening returns but bar 8 ends on E",
            response: { code: code(mel([...MAKE_Q, MAKE_Q[0], MAKE_Q[1], "[4 ~ 1 ~]", "[2 ~ ~ ~]"])) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "one repeated pitch in the opening, with no tune to echo",
            response: {
              code: code(
                mel([
                  "[4 ~ 4 4]",
                  "[4 ~ 4 4]",
                  "[4 ~ 2 ~]",
                  "[1 ~ ~ ~]",
                  "[4 ~ 4 4]",
                  "[4 ~ 4 4]",
                  "[4 ~ 1 ~]",
                  "[0 ~ ~ ~]",
                ]),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
