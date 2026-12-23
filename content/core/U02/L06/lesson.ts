// U02.L06 Tones & Timbres. The same notes on different sounds: the piano and the four synth waves
// (sine, triangle, square, sawtooth), which unlock here. Notes are names with octaves; `n()` and
// `.scale()` wait for U03.L02. Synth waves are loud, so every wave line carries a gain of .4 to .6.
// Spec: content/specs/U02.md.
import { defineLesson, type HintLadder } from "@oak/content-kit";

const BPM = 96;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
/** One labelled line: notes, a sound, then a gain (waves need one; the piano gets the same for balance). */
const line = (label: string, notes: string, sound: string, gain = ".5", extra = "") =>
  `${label}: note("${notes}")${extra}.s("${sound}").gain(${gain})`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

/** The Band carries drums, bass and chords; the learner's lines sit on top. */
const BAND = { band: "band.two-chord-vamp" } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;

const RIFF = "c4 e4 g4 e4";
/** The hook: one riff handed from the piano to three synth waves, one bar each. */
const HOOK = code(line("mel", RIFF, "<piano square sawtooth sine>"));

// All three answers occur on each synth across the sets. Its colour never identifies the ending.
const ending = (partId: string, a: string, b: string, synth: string) => ({
  partId,
  code: code(line("mel", `<[${a}] [${b}]>`, `<piano ${synth}>`)),
});
const ENDING_HINTS = ladder(
  "Count four notes on each sound. Sing only the fourth note each time.",
  "Hold the last piano note until you hear the last synth note. A buzz can make a low note seem high.",
  "Sing both endings on the same vowel. If your voice stays still, both sounds end on the same note.",
);

/** Before U03.L02 the grader's melody feedback speaks in degrees; say it in places and letters instead. */
const LETTER_FEEDBACK = {
  "melody.octave":
    "Bar {bar}, {beatLabel}: the right letter, but {dir} than the target. Check the octave number of each note.",
  "melody.wrong-degree": "Bar {bar}, {beatLabel}: a different note from the one asked for.",
  "melody.missing-note": "Bar {bar}, {beatLabel}: a note is missing here.",
  "melody.extra-note": "Bar {bar}, {beatLabel}: one note too many here.",
} as const;

/** S4: four short lines, each on one sound. Different notes each time, so only the sound gives it away. */
const TRIALS = [
  { id: "trial-1", notes: "c4 e4 g4 e4", sound: "square" },
  { id: "trial-2", notes: "g4 e4 d4 c4", sound: "piano" },
  { id: "trial-3", notes: "e4 g4 c5 g4", sound: "sawtooth" },
  { id: "trial-4", notes: "c5 g4 e4 c4", sound: "sine" },
] as const;
const SOUND_OPTIONS = [
  { id: "piano", label: "Piano" },
  { id: "sine", label: "Sine" },
  { id: "square", label: "Square" },
  { id: "sawtooth", label: "Sawtooth" },
];
const TRIAL_HINTS = ladder(
  "Does the note start with a strike and fade away, or does it hold steady like an organ?",
  "Of the steady ones: the sine is smooth like a whistle, the square is hollow, the sawtooth is the buzziest.",
  "Only the piano fades while it holds. If it does not fade, decide between smooth, hollow and buzzy.",
);

const MAKE_STARTER = code(line("mel", "<[c4 e4 g4 e4] [f4 a4 g4 e4]>", "piano"));

const retake = (notes: string, sound: string) => code(line("mel", notes, sound));

export default defineLesson({
  id: "U02.L06",
  version: 9,
  title: "Tones & Timbres",
  objective:
    "I can play the same line on different instruments and synth waves, and double it on a second sound.",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: [],
  practises: ["D01", "E02"],
  terms: [{ id: "term.waveform", step: "S3" }],
  canDo: ["cd.code.timbre"],
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "One riff, four sounds",
      minutes: 0.5,
      ui: { panels: ROLL, rollLabels: "note", band: BAND },
      example: { id: "hook", code: HOOK, bars: 4 },
      exercise: {
        kind: "listen",
        id: "one-riff-four-sounds",
        version: 2,
        role: "practice",
        prompt:
          "Listen to the riff on four sounds, one per bar. Which one is hardest to pick out over the band? Try the second loop on its own. Can you hear the start of each note more clearly?",
        skills: [{ skill: "D01", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Recall the sound of one bar. Imitate it with your voice or imagine it. Listen again for how it starts and how it fades.",
        items: [
          { code: HOOK, caption: "A new sound every bar. Which ones fade, and which hold steady?", bars: 4 },
          { code: HOOK, caption: "The four sounds again, with the band out.", bars: 4, withoutBand: true },
        ],
      },
    },
    {
      id: "S2",
      kind: "ear",
      title: "Follow the last note",
      minutes: 1.5,
      ui: { panels: NONE },
      exercise: {
        kind: "all",
        id: "same-tune",
        version: 2,
        role: "practice",
        prompt: "Hear each line on a piano and then a synth. Compare the last notes.",
        skills: [
          { skill: "D01", w: 0.5 },
          { skill: "E02", w: 0.5 },
        ],
        hints: ENDING_HINTS,
        tests: [],
        listeningRetakes: [
          {
            id: "turn",
            clips: [
              ending("higher", "e4 d4 c4 e4", "e4 d4 c4 f4", "square"),
              ending("same", "a4 g4 e4 g4", "a4 g4 e4 g4", "sawtooth"),
              ending("lower", "g4 f4 e4 d4", "f4 eb4 d4 c4", "sine"),
            ],
          },
          {
            id: "return",
            clips: [
              ending("lower", "c4 g4 f4 e4", "c4 g4 f4 d4", "square"),
              ending("higher", "d4 e4 g4 d4", "e4 f#4 a4 e4", "sawtooth"),
              ending("same", "f4 a4 c5 a4", "f4 a4 c5 a4", "sine"),
            ],
          },
        ],
        parts: [
          ending("same", RIFF, RIFF, "square"),
          ending("lower", "d4 f4 a4 f4", "d4 f4 a4 e4", "sawtooth"),
          ending("higher", "c4 e4 g4 c4", "d4 f#4 a4 d4", "sine"),
        ].map(({ partId, code }) => ({
          kind: "identify" as const,
          id: partId,
          version: 1,
          role: "practice" as const,
          prompt: "Where does the synth finish compared with the piano?",
          skills: [
            { skill: "D01", w: 0.5 },
            { skill: "E02", w: 0.5 },
          ],
          hints: ENDING_HINTS,
          stimulus: { src: "code" as const, code, bars: 2, showCode: false },
          cue: { context: "none" as const, countInBars: 0 as const, click: false, replays: -1 },
          answer: {
            ui: "choice" as const,
            options: [
              { id: "higher", label: "Higher" },
              { id: "same", label: "On the same note" },
              { id: "lower", label: "Lower" },
            ],
          },
          correct: { choice: [partId] },
          feedbackText: {
            "id.wrong":
              "Hum the last piano note through the second bar. To meet the last synth note, must your voice rise, fall or stay still?",
          },
          tests: [
            {
              name: "matching the ending",
              response: { answer: { choice: [partId] } },
              expect: "pass" as const,
            },
            {
              name: "another ending",
              response: { answer: { choice: [partId === "same" ? "higher" : "same"] } },
              expect: "fail" as const,
            },
          ],
        })),
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "Try the synths",
      minutes: 1,
      ui: { panels: ROLL, rollLabels: "note" },
      exercise: {
        kind: "run-investigate",
        id: "try-the-synths",
        version: 2,
        role: "practice",
        prompt:
          'Replace `"piano"` with `"sine"`, then `"square"`, `"sawtooth"` and `"triangle"`, and listen after each change. Then answer the question below.',
        skills: [{ skill: "D01", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Hold the first pitch in your head as you switch sounds. Check whether the roll moves or your count changes.",
        },
        hints: ladder(
          "Follow the first note as you change sounds. What happens to its place on the roll?",
          "Tap four equal beats. Does a different sound change when each note starts?",
          "Compare the smooth sine and the hollow square. Which part of the code sets the notes they play?",
        ),
        code: { starter: code(line("mel", RIFF, "piano")) },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "What stays the same when you change only the name inside `.s(…)`?",
            options: [
              { id: "sine-first", label: "Both the pitches and when each note starts" },
              { id: "saw-first", label: "Only the pitches" },
              { id: "square-first", label: "Only when the notes start" },
            ],
            correct: ["sine-first"],
          },
        ],
        tests: [
          {
            name: "the notes and starts stay put",
            response: { answer: { choice: ["sine-first"] } },
            expect: "pass",
          },
          { name: "the rhythm changed", response: { answer: { choice: ["saw-first"] } }, expect: "fail" },
        ],
      },
    },
    {
      id: "S4",
      kind: "ear",
      title: "Name the sound",
      minutes: 1.25,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "all",
        id: "name-the-sound",
        listeningRetakes: [
          {
            id: "fall",
            clips: [
              { partId: "trial-4", code: retake("g4 f4 d4 c4", "sine") },
              { partId: "trial-3", code: retake("a4 g4 e4 d4", "sawtooth") },
              { partId: "trial-2", code: retake("f4 e4 c4 g3", "piano") },
              { partId: "trial-1", code: retake("b4 a4 f4 e4", "square") },
            ],
          },
          {
            id: "lift",
            clips: [
              { partId: "trial-2", code: retake("c4 d4 g4 e4", "piano") },
              { partId: "trial-4", code: retake("f4 g4 c5 a4", "sine") },
              { partId: "trial-1", code: retake("e4 f4 b4 g4", "square") },
              { partId: "trial-3", code: retake("d4 e4 a4 f4", "sawtooth") },
            ],
          },
        ],
        version: 1,
        role: "check",
        prompt:
          "Listen to four short lines, each on one sound, and name the sound of each: piano, sine, square or sawtooth.",
        skills: [{ skill: "D01", w: 1 }],
        hints: TRIAL_HINTS,
        tests: [],
        parts: TRIALS.map((t) => ({
          kind: "identify" as const,
          id: t.id,
          version: 1,
          role: "check" as const,
          prompt: "Pick the sound this line plays on.",
          skills: [{ skill: "D01", w: 1 }],
          hints: TRIAL_HINTS,
          stimulus: {
            src: "code" as const,
            code: code(line("mel", t.notes, t.sound)),
            bars: 1,
            showCode: false,
          },
          cue: { context: "none" as const, countInBars: 0 as const, click: false, replays: -1 },
          answer: { ui: "choice" as const, options: SOUND_OPTIONS },
          correct: { choice: [t.sound] },
          feedbackText: {
            "id.wrong":
              "Not that one. Does the note fade like a struck string, or hold steady? If it holds: smooth, hollow or buzzy?",
          },
          tests: [
            { name: t.sound, response: { answer: { choice: [t.sound] } }, expect: "pass" as const },
            {
              name: "another sound",
              response: { answer: { choice: [t.sound === "piano" ? "sine" : "piano"] } },
              expect: "fail" as const,
            },
          ],
        })),
      },
    },
    {
      id: "S5",
      kind: "modify",
      title: "Double it up",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL, rollLabels: "note" },
      exercise: {
        kind: "code-modify",
        id: "double-it-up",
        version: 1,
        role: "check",
        prompt:
          "Add a second line labelled `vox` that plays the same four notes **one octave higher** on a synth wave: `sine`, `triangle`, `square` or `sawtooth`. Keep the piano line as it is. Start with `.gain(.4)`. Turn the synth down if it covers the piano.",
        skills: [{ skill: "D01", w: 1 }],
        code: { starter: code(line("mel", RIFF, "piano"), "⟪⟫") },
        reference: {
          solutions: [code(line("mel", RIFF, "piano"), line("vox", "c5 e5 g5 e5", "triangle", ".4"))],
          bars: 1,
        },
        // The notes, and the sound the brief asks for: an octave double on the piano is right notes, wrong colour.
        matcher: {
          m: "all",
          of: [
            { m: "events", pitch: "absolute", rhythm: "onsets", durations: false },
            {
              m: "rubric",
              rules: [
                {
                  id: "synth",
                  label: "The octave line on a synth wave",
                  required: true,
                  skills: [],
                  rule: "sounds",
                  track: "vox",
                  anyOf: ["snd.wave.sine", "snd.wave.triangle", "snd.wave.square", "snd.wave.sawtooth"],
                },
              ],
            },
          ],
        },
        constraints: [{ c: "labels", min: 2, feedback: "code.labels" }],
        target: { audible: true, showRoll: true },
        feedbackText: LETTER_FEEDBACK,
        hints: ladder(
          "A second part needs a line of its own, starting with the label `vox:`. Which notes does it play, and on which sound?",
          "A new line with its own label plays alongside the first. The octave is the number after each letter.",
          'The new line starts `vox: note("c5 …`. Finish the notes, then pick a synth with `.s(…)`.',
        ),
        tests: [
          {
            name: "reference",
            response: {
              code: code(line("mel", RIFF, "piano"), line("vox", "c5 e5 g5 e5", "triangle", ".4")),
            },
            expect: "pass",
          },
          {
            name: "moved with transpose, on a square",
            response: {
              code: code(line("mel", RIFF, "piano"), line("vox", RIFF, "square", ".4", ".transpose(12)")),
            },
            expect: "pass",
          },
          {
            name: "unchanged",
            response: { code: code(line("mel", RIFF, "piano"), "") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "second line at the same height",
            response: { code: code(line("mel", RIFF, "piano"), line("vox", RIFF, "sine", ".4")) },
            expect: "fail",
            feedback: ["melody.octave"],
          },
          {
            name: "the octave line on the piano too",
            response: { code: code(line("mel", RIFF, "piano"), line("vox", "c5 e5 g5 e5", "piano", ".4")) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "on a sawtooth, a little louder",
            response: {
              code: code(line("mel", RIFF, "piano"), line("vox", "c5 e5 g5 e5", "sawtooth", ".5")),
            },
            expect: "pass",
          },
          {
            name: "on a sine, as MIDI numbers",
            response: { code: code(line("mel", RIFF, "piano"), line("vox", "72 76 79 76", "sine", ".4")) },
            expect: "pass",
          },
          {
            name: "one line only, moved up",
            response: { code: code(line("mel", "c5 e5 g5 e5", "sine", ".4")) },
            expect: "fail",
            feedback: ["code.labels"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "make",
      title: "One line, two colours",
      minutes: 2.75,
      ui: { panels: ROLL, rollLabels: "note", band: BAND },
      exercise: {
        kind: "code-make",
        id: "one-line-two-colours",
        version: 2,
        role: "practice",
        prompt:
          "Give `mel:` a partner on another sound. In every bar where `mel:` plays, double each note at the same time and height, or one or two octaves away. Try a soft `vox:` line on `sine`. Listen for both sounds together.",
        skills: [{ skill: "D01", w: 1 }],
        code: { starter: MAKE_STARTER },
        bars: [1, 4],
        saveAs: "sketch",
        rubric: [
          {
            id: "two-parts",
            label:
              "In every bar, a second line plays the same notes at the same time on another sound, at the same height or one or two octaves away",
            required: true,
            skills: ["D01"],
            // Corrections pass: the doubling itself. `tracks` counted two pitched lines, so two piano lines, or a
            // `vox` that played something else, passed. Every bar of the line has a copy on another line, at the
            // same time and in the same rhythm, at the same height or one or two octaves away, on other sounds.
            rule: "custom",
            fn: "transposed-copy",
            params: {
              fromTrack: "mel",
              together: true,
              semis: [0, 12, -12, 24, -24],
              otherSound: true,
              minRatio: 1,
            },
          },
          {
            id: "space",
            label: "At least one `~` (a rest) for space",
            required: false,
            skills: ["R06"],
            rule: "uses",
            tool: "tb.mini.rest",
          },
          {
            id: "octave-apart",
            label: "Uses `.transpose()`, for example to move the copy an octave",
            required: false,
            skills: ["P06"],
            rule: "uses",
            tool: "tb.transpose",
          },
        ],
        hints: ladder(
          "The brief needs two lines playing the same notes on two sounds, and your code has one. What must the second line copy?",
          "Copy the `mel` line, label the copy `vox`, and change its sound.",
          '`vox` with the same notes, `.s("sine")` and `.gain(.4)` is already enough. Change the notes after that if you like.',
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: MAKE_STARTER },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "minimal",
            response: {
              code: code(
                line("mel", "<[c4 e4 g4 e4] [f4 a4 g4 e4]>", "piano"),
                line("vox", "<[c4 e4 g4 e4] [f4 a4 g4 e4]>", "sine", ".4"),
              ),
            },
            expect: "pass",
          },
          {
            name: "beyond the brief",
            response: {
              code: code(
                line("mel", "<[c4 e4 g4 ~] [f4 a4 c5 a4]>", "<piano sawtooth>"),
                line("vox", "<[c4 e4 g4 ~] [f4 a4 c5 a4]>", "triangle", ".4", ".transpose(12)"),
              ),
            },
            expect: "pass",
          },
          {
            // The outside review's counterexamples: two lines on one sound; a second line that plays other notes.
            name: "the copy on the same sound",
            response: {
              code: code(
                line("mel", "<[c4 e4 g4 e4] [f4 a4 g4 e4]>", "piano"),
                line("vox", "<[c4 e4 g4 e4] [f4 a4 g4 e4]>", "piano", ".4"),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "a second line that plays something else",
            response: {
              code: code(
                line("mel", "<[c4 e4 g4 e4] [f4 a4 g4 e4]>", "piano"),
                line("vox", "c5 ~ ~ ~", "sine", ".4"),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "doubled in bar 1 only",
            response: {
              code: code(
                line("mel", "<[c4 e4 g4 e4] [f4 a4 g4 e4]>", "piano"),
                line("vox", "<[c4 e4 g4 e4] ~>", "sine", ".4"),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "an octave below on a sawtooth, a line of its own",
            response: {
              code: code(
                line("mel", "<[e4 ~ d4 c4] [d4 e4 c4 ~]>", "piano"),
                line("vox", "<[e3 ~ d3 c3] [d3 e3 c3 ~]>", "sawtooth", ".3"),
              ),
            },
            expect: "pass",
          },
          {
            name: "the double written as MIDI numbers, on a square wave",
            response: {
              code: code(
                line("mel", "<[c4 e4 g4 e4] [f4 a4 g4 e4]>", "piano"),
                line("vox", "<[60 64 67 64] [65 69 67 64]>", "square", ".3"),
              ),
            },
            expect: "pass",
          },
          {
            name: "two other lines match each other but miss the tune",
            response: {
              code: code(
                line("mel", "c4 d4", "piano"),
                line("vox", "e4 f4", "sine", ".4"),
                line("gtr", "e4 f4", "triangle", ".4"),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the octave line is written first",
            response: {
              code: code(line("vox", "c5 e5 g5 ~", "sine", ".4"), line("mel", "c4 e4 g4 ~", "piano")),
            },
            expect: "pass",
          },
        ],
      },
    },
  ],
});
