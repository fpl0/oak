// U00.L02. Setup already happened in Hello, Loop. In the next session the
// learner holds one pitch across a silence, recognises it in a new phrase,
// and chooses between low and high returns to C for Sketch 002.
import { defineLesson, type HintLadder } from "@oak/content-kit";

import { LOOP_BPM as BPM, bassLine, chordLine, DRUMS, loopOf, mel } from "../../../lib/first-loop.ts";

/**
 * Sketch 002's band lands home in bar 4 (C under the last melody note, not the loop's G): over G, the home
 * note C4 would be an unresolved sus4 a half step above the Rhodes' B. Checked with headless Strudel.
 */
const HOME_BASS = bassLine("c2");
const HOME_CHORDS = chordLine("C");
const homeLoop = (melody: string) => loopOf(DRUMS, HOME_BASS, HOME_CHORDS, melody);
const withLast = (n: string) => homeLoop(mel(n));
/** The note to sing: the loop's home note (C4) on the piano, over the loop's first chord. */
const HOME_NOTE = loopOf(
  'chords: chord("C").voicing().s("rhodes").gain(.4)',
  'mel: n("0").scale("C4:major").s("piano")',
);

const piano = (notes: string) => loopOf(`mel: n("${notes}").scale("C4:major").s("piano")`);
const ECHO = piano("0 ~ ~ 0");
const HIGH_LOW = piano("<[0 2 4 7] [7 4 2 0]>");
const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;

export default defineLesson({
  id: "U00.L02",
  version: 9,
  title: "Find the Home Note",
  objective: "I can hear a note in my head while the piano rests and bring my tune back to that note.",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: ["V01"],
  practises: ["D01"],
  terms: [],
  canDo: ["cd.sing.first-note"],
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Keep one note going",
      minutes: 0.75,
      ui: { panels: NONE, band: false },
      example: { id: "loop", code: ECHO, bars: 1, preview: true },
      exercise: {
        kind: "listen",
        id: "hold-home",
        version: 1,
        role: "practice",
        prompt: "Play the piano. Keep its note going in your head until the piano comes back.",
        skills: [{ skill: "D01", w: 1 }],
        hints: null,
        tests: [],
        items: [{ code: ECHO, caption: "Two sounds with a space between them.", bars: 1 }],
      },
    },
    {
      id: "S2",
      kind: "compare",
      title: "Which ending comes back?",
      minutes: 1,
      ui: { panels: NONE, band: false },
      exercise: {
        kind: "identify",
        id: "home-again",
        version: 1,
        role: "practice",
        prompt: "Which group of four ends on the same note it started on?",
        skills: [{ skill: "D01", w: 1 }],
        hints: ladder(
          "Hum the very first sound. Both groups start on it.",
          "Keep that hum steady through the two climbing notes. Listen for a match when the piano comes down.",
          "In one group the piano stops just above your hum. The other group comes all the way back.",
        ),
        stimulus: { src: "code", code: piano("<[0 2 4 1] [0 2 4 0]>"), bars: 2, showCode: false },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: {
          ui: "choice",
          options: [
            { id: "first", label: "The first group" },
            { id: "second", label: "The second group" },
            { id: "both", label: "Both groups" },
          ],
        },
        correct: { choice: ["second"] },
        feedbackText: {
          "id.wrong":
            "Listen to the join. Does the last sound of the first group stay still as the next group starts, or step down?",
        },
        tests: [
          { name: "returns to C", response: { answer: { choice: ["second"] } }, expect: "pass" },
          { name: "stops on D", response: { answer: { choice: ["first"] } }, expect: "fail" },
        ],
      },
    },
    {
      id: "S3",
      kind: "listen",
      title: "Two places to land",
      minutes: 1,
      ui: { panels: ROLL, band: false },
      example: { id: "two-cs", code: HIGH_LOW, bars: 2, preview: true },
      exercise: {
        kind: "listen",
        id: "high-low",
        version: 1,
        role: "practice",
        prompt:
          "Follow the piano with your hand. Lift it as the line climbs. Hold still when a note repeats.",
        skills: [{ skill: "D01", w: 1 }],
        hints: null,
        tests: [],
        items: [{ code: HIGH_LOW, caption: "Climb to the high C, then return to the low C.", bars: 2 }],
      },
    },
    {
      id: "S4",
      kind: "compare",
      title: "A new line",
      minutes: 1,
      ui: { panels: NONE, band: false },
      exercise: {
        kind: "identify",
        id: "choose-height",
        version: 1,
        role: "practice",
        prompt: "Where does the last note land compared with the first?",
        skills: [{ skill: "D01", w: 1 }],
        hints: ladder(
          "Sing just the first and last sounds. Leave the other notes to the piano.",
          "Follow the tune with your hand. Did you end above or below where you began?",
          "The final jump reaches a C. Compare its height with the low C where the line starts.",
        ),
        stimulus: { src: "code", code: piano("0 4 2 7"), bars: 1, showCode: false },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: {
          ui: "choice",
          options: [
            { id: "down", label: "Lower" },
            { id: "same", label: "At the same height" },
            { id: "up", label: "Higher" },
          ],
        },
        correct: { choice: ["up"] },
        feedbackText: { "id.wrong": "Both ends are C. Which one would you reach for with a higher voice?" },
        tests: [
          { name: "high C", response: { answer: { choice: ["up"] } }, expect: "pass" },
          { name: "same name only", response: { answer: { choice: ["same"] } }, expect: "fail" },
        ],
      },
    },
    {
      id: "S5",
      kind: "sing",
      title: "Echo one note",
      minutes: 1.25,
      ui: { panels: NONE, band: false },
      exercise: {
        kind: "sing",
        id: "first-note",
        // 2: the lenient ±100¢ first sing (contracts §8.1 item 8) replaced the learner's ±70¢.
        // 3: Quiet mode hears the same first C in a new pair and compares pitches.
        version: 3,
        role: "practice",
        prompt:
          "Listen to the piano note that plays over soft keys. Then sing or hum that note back on any vowel, as one steady sound. Singing it in a lower or higher voice than the piano is fine. Done when you hold the piano's note.",
        skills: [{ skill: "V01", w: 1 }],
        hints: [
          {
            text: "Match the piano's one note and hold it. Hum it quietly first, with your mouth closed: does it feel like the same note?",
          },
          {
            text: "Hold one steady sound. If the trace sits above the lane, ease down; below it, lift a little.",
          },
          { text: "Hear it once more, slower, and hum along while it plays.", replay: { rate: 0.75 } },
          "auto",
        ],
        fallback: "identify",
        mode: "pitch",
        // The loop's home note, C, over the loop's own home chord (contracts §8.1 item 8: "the tonic plays
        // first"). Not the fam.pit.match generator, which picks any note in the learner's range: the Make
        // that follows asks for exactly this note. The family is still seeded for tomorrow's warm-up.
        stimulus: { src: "code", code: HOME_NOTE, bars: 1, showCode: false },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        target: { from: "stimulus", track: "mel" },
        // Contracts §8.1 item 8: the one exception to the tolerance ladder. Any sustained pitch within ±100¢
        // of the home note after octave folding passes (`lenient`); `cents` stays 'learner' for the record.
        tol: {
          cents: "learner",
          lenient: true,
          octave: "per-note",
          driftCompCents: 0,
          minCoverage: 0.4,
          passHitRate: 1,
        },
        showTrace: "live",
        srs: [{ family: "fam.pit.match", mode: "seed" }],
        tests: [],
      },
    },
    {
      id: "S6",
      kind: "make",
      title: "Sketch 002",
      minutes: 2,
      // The onboarding loop is already a full band; a Band layer would double every part.
      ui: { panels: ROLL, band: false },
      exercise: {
        kind: "code-make",
        id: "sketch-002",
        version: 3,
        // The default title of the saved sketch, as the step heading promises (the lesson title otherwise).
        title: "Sketch 002",
        role: "practice",
        prompt:
          "Change the highlighted number in the `mel` line so the tune's last note is C, the home note. The band already ends on its home chord. Save the loop when it ends on home.",
        skills: [
          { skill: "V01", w: 0.5 },
          { skill: "D01", w: 0.5 },
        ],
        code: { starter: homeLoop(mel("⟪4⟫")) },
        bars: [4, 4],
        saveAs: "sketch",
        rubric: [
          {
            id: "ends-home",
            label: "The last note of the `mel` line is the home note",
            required: true,
            skills: ["V01"],
            rule: "ends-on-degree",
            degrees: ["1"],
            track: "mel",
            over: "I",
            homeNoteWords: true,
            section: { bars: [4, 4] },
          },
        ],
        feedbackText: {
          "rubric.unmet":
            "Keep the band playing. Find the last group in `mel` and bring the piano back to C there.",
          "harmony.ends-over": "Bring back the soft keys. Listen for them under the last piano note.",
          "melody.ends-on": "Hum the C you heard. Does your last note match it or a higher C?",
        },
        hints: ladder(
          "Remember the first piano note you held in mind, C. Does your last note match it, or do you still want to move?",
          "In this scale the numbers start at zero. A 1 plays D, one step above home. Listen for a C earlier in the tune and try its number.",
          "The second group starts on C. Find the first number after its `[`. Try that note or the C above it.",
        ),
        tests: [
          {
            name: "the starter ends away from home",
            response: { code: withLast("4") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "a lone C without the band", response: { code: piano("0") }, expect: "fail" },
          {
            name: "C comes early and the last group falls silent",
            response: { code: homeLoop(mel("4", "[4 ~ 2 4] [5 ~ 4 2] [2 1 0 ~] [~ ~ ~ ~]")) },
            expect: "fail",
          },
          { name: "minimal: home", response: { code: withLast("0") }, expect: "pass" },
          { name: "home, one higher up", response: { code: withLast("7") }, expect: "pass" },
          {
            name: "beyond the brief: a new tune that lands home",
            response: {
              code: homeLoop(mel("4", "[4 ~ 2 4] [5 ~ 4 2] [3 ~ 2 1] [2 1 0 ~]")),
            },
            expect: "pass",
          },
          {
            name: "ends next to home",
            response: { code: withLast("1") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
