// U00.L01 Hello, Loop. The first screen after "Start sound": the onboarding loop builds up one line at a
// time, the learner mutes lines to hear what each one does, changes one number in the melody, meets the
// tutor and saves Sketch 001. All of it runs on the onboarding loop, a preview context (contracts §3.1
// rule 5a): chord, voicing, n, scale, ebass and rhodes are heard here long before they unlock, and the
// learner only ever edits an `n` value. No tool is named in the prose. Spec: content/specs/U00.md.
import { defineLesson, type HintLadder } from "@oak/content-kit";

import {
  LOOP_BPM as BPM,
  bassLine,
  cellsOf,
  chordLine,
  DRUMS,
  ONBOARDING_LOOP as LOOP,
  loopOf,
  mel,
} from "../../../lib/first-loop.ts";

const BASS = bassLine();
const CHORDS = chordLine();
/** The same loop with its last melody number marked as the one editable region. */
const LOOP_ONE_NUMBER = loopOf(DRUMS, BASS, CHORDS, mel("⟪4⟫"));
/** The Make: the whole melody pattern is the learner's. */
const LOOP_MELODY_OPEN = loopOf(DRUMS, BASS, CHORDS, mel("4", `⟪${cellsOf()}⟫`));

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

const ROLL = { roll: true, staff: false, keyboard: false } as const;

export default defineLesson({
  id: "U00.L01",
  version: 9,
  title: "Hello, Loop",
  objective: "I can start, stop and change a loop in code, and hear what each of its lines plays.",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: ["D01"],
  practises: [],
  terms: [
    { id: "term.loop", step: "S1" },
    { id: "term.timbre", step: "S2" },
  ],
  canDo: ["cd.code.first-loop"],
  wrapAt: "S3",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "It builds",
      minutes: 0.75,
      // The onboarding loop is already a full band (drums, bass, chords, melody): no Band layer in U00.
      ui: { panels: ROLL, band: false },
      example: { id: "loop", code: LOOP, bars: 4, preview: true },
      exercise: {
        kind: "listen",
        id: "it-builds",
        version: 2,
        role: "practice",
        prompt:
          "Listen to the four parts in order: the players come in one at a time. Let each part play until the music comes back to where it started, then go on to the next.",
        skills: [{ skill: "D01", w: 1 }],
        hints: null,
        tests: [],
        items: [
          { code: loopOf(DRUMS), caption: "The drums alone.", bars: 4 },
          { code: loopOf(DRUMS, BASS), caption: "The bass joins underneath.", bars: 4 },
          { code: loopOf(DRUMS, BASS, CHORDS), caption: "Soft keys come in between.", bars: 4 },
          { code: LOOP, caption: "Last, a piano plays the tune on top.", bars: 4 },
        ],
      },
    },
    {
      id: "S2",
      kind: "investigate",
      title: "Four players",
      minutes: 0.75,
      ui: { panels: ROLL, band: false, loopBars: 4 },
      exercise: {
        kind: "run-investigate",
        id: "four-players",
        version: 2,
        role: "practice",
        prompt:
          "Mute one line at a time with the button beside it and listen to what goes missing. Leave the code as it is. Then answer the two questions below.",
        skills: [{ skill: "D01", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Not quite. Mute every line but one and listen, then do the same for the next line. Find the line that sits lowest, then count the different notes it plays. If you hear the same note several times, count it only once.",
        },
        hints: ladder(
          "You are looking for the line with the deepest notes. Mute lines one at a time: what disappears each time?",
          "Mute everything except one line, then swap. The name at the start of each line says who plays.",
          "Listen to `bass` and `mel` alone, one after the other: one sits far below the other.",
        ),
        code: { starter: LOOP },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "Which line plays the lowest notes?",
            options: [
              { id: "drums", label: "`drums`" },
              { id: "bass", label: "`bass`" },
              { id: "chords", label: "`chords`" },
              { id: "mel", label: "`mel`" },
            ],
            correct: ["bass"],
          },
          {
            q: "number",
            prompt: "Play `bass` on its own. How many different notes does it play before it starts over?",
            correct: 4,
          },
        ],
        tests: [
          { name: "both right", response: { answer: { choice: ["bass"], number: 4 } }, expect: "pass" },
          {
            name: "heard the kick as the lowest",
            response: { answer: { choice: ["drums"], number: 4 } },
            expect: "fail",
          },
          {
            name: "counted one pass of the melody",
            response: { answer: { choice: ["bass"], number: 2 } },
            expect: "fail",
          },
        ],
      },
    },
    {
      id: "S3",
      kind: "modify",
      title: "Change one number",
      minutes: 1,
      ui: { panels: ROLL, band: false },
      exercise: {
        kind: "code-modify",
        id: "change-one-number",
        version: 3,
        role: "practice",
        prompt:
          "Change the highlighted number in the `mel` line to any other number from 0 to 7. It is the tune's last note. Listen to how the end of the tune changes. Done when the new number plays.",
        skills: [{ skill: "D01", w: 1 }],
        code: { starter: LOOP_ONE_NUMBER },
        // A rest leaves all four tracks playing. Listen for a new pitch in the final slot.
        // Keep the full band in the playback and score only the piano.
        reference: {
          solutions: ["2", "0", "1", "3", "5", "6", "7"].map((n) => loopOf(DRUMS, BASS, CHORDS, mel(n))),
          bars: 4,
          tracks: ["mel"],
        },
        matcher: { m: "events", pitch: "absolute", rhythm: "onsets+durations", durations: true },
        pass: 1,
        feedbackText: {
          "melody.extra-note": "Change just the last piano note. Leave the gaps where they were.",
          "melody.missing-note": "The last piano note is missing. A `~` leaves a gap. Put a number there.",
          "melody.wrong-degree": "Choose a number from 0 to 7 other than 4. Try singing the change first.",
          "melody.octave": "That note is outside the range here. Try a number from 0 to 7 other than 4.",
        },
        constraints: [{ c: "edit-only-regions" }, { c: "max-changed-tokens", n: 1 }],
        target: { audible: true, showRoll: true },
        hints: ladder(
          "Change only the highlighted number to a different one. Which way do you want the last note to go, higher or lower?",
          "Only the highlighted number can change. It sits in the last pair of square brackets of the `mel` line.",
          "Bigger numbers play higher notes, smaller numbers lower ones. Try one far from the number there now.",
        ),
        tests: [
          { name: "reference", response: { code: loopOf(DRUMS, BASS, CHORDS, mel("2")) }, expect: "pass" },
          { name: "up high", response: { code: loopOf(DRUMS, BASS, CHORDS, mel("7")) }, expect: "pass" },
          ...["0", "1", "3", "5", "6"].map((n) => ({
            name: `another ending, ${n}`,
            response: { code: loopOf(DRUMS, BASS, CHORDS, mel(n)) },
            expect: "pass" as const,
          })),
          ...["~", "8", "04"].map((n) => ({
            name: `still four parts but no new ending in range, ${n}`,
            response: { code: loopOf(DRUMS, BASS, CHORDS, mel(n)) },
            expect: "fail" as const,
          })),
          { name: "unchanged", response: { code: LOOP }, expect: "fail", feedback: ["code.unchanged"] },
          {
            name: "changed the first number instead",
            response: {
              code: loopOf(DRUMS, BASS, CHORDS, mel("4", cellsOf().replace("[4", "[2"))),
            },
            expect: "fail",
            feedback: ["code.edit-outside"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "concept",
      title: "Meet the tutor",
      minutes: 0.75,
      ui: { panels: { roll: false, staff: false, keyboard: false }, band: false },
    },
    {
      id: "S5",
      kind: "make",
      title: "Sketch 001",
      minutes: 2.5,
      // The onboarding loop is already a full band; a Band layer would double every part.
      ui: { panels: ROLL, band: false },
      exercise: {
        kind: "code-make",
        id: "sketch-001",
        version: 4,
        hearChange: true,
        // The default title of the saved sketch, as the step heading and the prose promise.
        title: "Sketch 001",
        role: "practice",
        prompt:
          "Make a change you can hear. Try changing a number in `mel` or moving a note into a gap. Listen after each edit. Keep at least two lines playing and save the version you prefer.",
        skills: [{ skill: "D01", w: 1 }],
        code: { starter: LOOP_MELODY_OPEN },
        bars: [4, 4],
        saveAs: "sketch",
        // Saving is never blocked: the one rule only catches a loop emptied by accident.
        rubric: [
          {
            id: "still-plays",
            label: "At least two lines still play",
            required: true,
            skills: ["D01"],
            rule: "tracks",
            min: 2,
          },
        ],
        hints: ladder(
          "Change one or more numbers in the `mel` line. Pick a part of the tune to change first: the start, the middle or the end.",
          "Each pair of square brackets in the `mel` line is one stretch of the tune. Each number in it is one note.",
          "Swap two numbers inside one pair of brackets, or put a `~` where a number was to leave a gap.",
        ),
        tests: [
          {
            name: "the loop as it is",
            response: { code: LOOP },
            expect: "fail",
            feedback: ["make.unchanged"],
          },
          {
            name: "the same notes with an earlier reply",
            response: {
              code: loopOf(DRUMS, BASS, CHORDS, mel("4", cellsOf().replace("[0 ~ ~ 2]", "[0 ~ 2 ~]"))),
            },
            expect: "pass",
          },
          {
            name: "minimal: one number",
            response: { code: loopOf(DRUMS, BASS, CHORDS, mel("7")) },
            expect: "pass",
          },
          {
            name: "beyond the brief: a new tune",
            response: {
              code: loopOf(DRUMS, BASS, CHORDS, mel("4", "[7 ~ 4 5] [4 2 ~ 0] [3 ~ 5 7] [6 ~ 4 ~]")),
            },
            expect: "pass",
          },
          {
            name: "everything deleted but the tune",
            response: { code: loopOf(mel("2")) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
