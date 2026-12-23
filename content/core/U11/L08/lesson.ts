// U11.L08 Riffs & Response. A blues line is a call and its answer: a two-bar riff, then two bars that answer it,
// three times over the twelve bars. The riff stays the same as the chords change under it; the answer can
// change. What the learner has: the twelve bars as one `const` (U11.L05), the shuffle (U11.L07), the blues
// scale and `crunch` (U11.L03), the minor pentatonic riff (U11.L02), call and response and the motif (U07.L02,
// U07.L07), `organ` (U05.L08). Nothing new in rhythm or harmony. Spec: content/specs/U11.md.
//
// S4 checks one reply in C blues. S5 is an original vocal-style line with an organ fill.
// The Make checks the call and all three answers in the first 12 bars with riff-replies.
// The first reply is supplied. The repeating guitar idea and two new replies are the learner's.
//
// Band: none (`band: false`), as in U11.L07: the code carries its own swung `hats:` and `drums:` lines, and
// the drum track of `band.axis-4bar` would play straight hats against them.
import { type Degree, defineLesson, type HintLadder } from "@oak/content-kit";

const BPM = 108;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

const SWING = ".swingBy(1/3, 4)";
/** The standard twelve bars (U11.L05). */
const FORM = "<C7!4 F7!2 C7!2 G7 F7 C7 G7>";
const CHANGES = `const changes = "${FORM}"\n`;
const HATS = `hats: s("hh*8")${SWING}.gain(.5)`;
const DRUMS = 'drums: s("bd ~ sd ~")';
const BASS = 'bass: chord(changes).rootNotes(2).struct("x x x x").s("ebass").lpf(600)';
const CHORDS = 'chords: chord(changes).anchor("a4").voicing().s("piano").gain(.6)';
/** The call: C · E♭ F · G F · | G♭ F C ·, in bars 1–2 of every four (eighths, so the swing is heard). */
const CALL = "[0 ~ 1 2 ~ 4 2 ~] [3 2 0 ~]";
const call = (pattern: string) => `mel: n("${pattern}").scale("C5:blues")${SWING}.s("crunch")`;
const answer = (pattern: string) => `vox: n("${pattern}").scale("C5:blues")${SWING}.s("organ")`;
/** The rhythm section under every step: changes, hats, drums, bass, chords (STYLE §1 order). */
const piece = (...lines: string[]) => code(CHANGES, HATS, DRUMS, BASS, CHORDS, ...lines);

const CALLS = call(`<${CALL} ~ ~>`);
/** Three answers, one per line: each ends at home on C but the third, which climbs F G into the turnaround. */
const ANSWER_1 = "[~ 4 5 4 ~ 2 ~ ~] [1 ~ 0 ~]";
const ANSWER_2 = "[~ 5 ~ 4 3 4 ~ ~] [2 1 0 ~]";
const ANSWER_3 = "[~ 4 2 1 ~ 0 ~ ~] [~ ~ 2 4]";
const ANSWERS = answer(`<~ ~ ${ANSWER_1} ~ ~ ${ANSWER_2} ~ ~ ${ANSWER_3}>`);
const HOOK = piece(CALLS, ANSWERS);
const CALLS_ONLY = piece(CALLS);

/** S2: the call and one answer, four bars. */
const ONE_ANSWER = answer(`<~ ~ ${ANSWER_1}>`);
const PREDICT = piece(CALLS, ONE_ANSWER);

/** S4: the organ's bars 3–4 are the learner's; the answer repeats in every line. */
const answerIn = (bars34: string) => piece(CALLS, answer(`<~ ~ ${bars34}>`));
const ANSWER_STARTER = piece(CALLS, answer("<~ ~ ⟪~ ~⟫>"));
const ANSWER_SOLUTION = answerIn(ANSWER_1);

/**
 * S5: Oak's four-bar blues line in the shape of a sung blues line. The tune (piano) runs from bar 1 to the
 * first half of bar 3 and stops; the fill (organ) answers from beat 3 of bar 3 to the end of bar 4.
 */
const LINE = code(
  HATS,
  DRUMS,
  'bass: note("c2*4").s("ebass").lpf(600)',
  'chords: chord("C7").anchor("a4").voicing().s("piano").gain(.5)',
  `mel: n("<[~ 4 4 5 4 ~ 2 ~] [1 ~ 0 ~ 1 2 ~ 1] [0@4 ~ ~ ~ ~] ~>").scale("C5:blues")${SWING}.s("piano")`,
  `vox: n("<~ ~ [~ ~ ~ ~ 4 5 6 5] [4 2 1 0 ~ ~ ~ ~]>").scale("C5:blues")${SWING}.s("organ")`,
);

/** S6: the first four notes of the call, for singing back: do me fa sol. */
const ECHO = code(HATS, `mel: n("[0 ~ 1 2 ~ 4 ~ ~]").scale("C4:blues")${SWING}.s("piano")`);
const ECHO_DEGREES: Degree[] = ["1", "b3", "4", "5"];

/** A four-bar space for the repeating call and a twelve-bar space for the changing replies. */
const MAKE_STARTER = piece(call("<~ ~ ~ ~>"), answer(`<~ ~ ${ANSWER_1} ~ ~ ~ ~ ~ ~ ~ ~>`));

const SHUFFLE = { subdivision: 8, amount: 1 / 3 } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;

export default defineLesson({
  id: "U11.L08",
  version: 10,
  title: "Riffs & Response",
  objective: "I can write a blues riff that comes back in every line and answer it on another part.",
  key: { tonic: "C", mode: "blues" },
  meter: "4/4",
  bpm: BPM,
  swing: SHUFFLE,
  introduces: ["M08"],
  practises: ["M07", "M09"],
  terms: [],
  canDo: ["cd.compose.riff-response"],
  flavours: {
    "flavour.jazz-soul": {
      sounds: { "snd.piano": "snd.rhodes", "snd.ebass": "snd.upright" },
    },
  },
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Call, then answer",
      minutes: 1.25,
      ui: { panels: ROLL, rollLabels: "degree", band: false },
      example: { id: "hook", code: HOOK, bars: 12 },
      exercise: {
        kind: "listen",
        id: "call-then-answer",
        version: 2,
        role: "practice",
        prompt:
          "Hear the guitar riff first, then the organ replies. Follow the first note of each reply. Do the replies always start the same way?",
        skills: [
          { skill: "M08", w: 0.5 },
          { skill: "M07", w: 0.5 },
        ],
        hints: null,
        tests: [],
        recallCue:
          "Sing the call and invent one reply in the gap. Hear which bars the organ rests and where it answers.",
        items: [
          { code: CALLS_ONLY, caption: "The riff alone. Listen to the room it leaves.", bars: 12 },
          { code: HOOK, caption: "The same riff, with the organ.", bars: 12 },
        ],
      },
    },
    {
      id: "S2",
      kind: "predict",
      title: "When does the organ play?",
      minutes: 0.5,
      ui: { panels: NONE, band: false },
      exercise: {
        kind: "predict",
        id: "when-does-the-organ-play",
        version: 1,
        role: "practice",
        prompt:
          'The organ line is `n("<~ ~ [~ 4 5 4 ~ 2 ~ ~] [1 ~ 0 ~]>")`, and inside `< >` each entry lasts one bar. Predict when the organ plays. Pick one answer, then listen to check it.',
        skills: [{ skill: "M07", w: 1 }],
        hints: null,
        tests: [],
        code: PREDICT,
        bars: 4,
        mode: "choose",
        choices: [
          { id: "after", label: "In bars 3 and 4 of every four, after the riff" },
          { id: "with", label: "In bars 1 and 2, with the riff" },
          { id: "once", label: "Only once, in bars 3 and 4, then never again" },
        ],
        correct: ["after"],
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "The riff stays",
      minutes: 1,
      ui: { panels: ROLL, rollLabels: "degree", band: false, initialPanels: ["chords"] },
      example: { id: "riff-stays", code: HOOK, bars: 12 },
      exercise: {
        kind: "run-investigate",
        id: "the-riff-stays",
        version: 1,
        role: "practice",
        prompt:
          "Run the shuffle. Watch the guitar's notes on the roll when the chords move to IV7 in bar 5, and count its riffs. Then answer two questions: what the riff plays under IV7, and how many times it sounds in the twelve bars.",
        skills: [
          { skill: "M08", w: 0.6 },
          { skill: "F04", w: 0.4 },
        ],
        feedbackText: {
          "investigate.wrong":
            "Not quite. Stop the loop and compare bars 1–2 with bars 5–6 on the roll, note by note.",
        },
        hints: ladder(
          "Compare the guitar's notes in bars 1–2 with bars 5–6 on the roll. Does the `mel:` line know which chord is playing?",
          "The guitar's pattern has four entries, so it starts again every four bars, whatever the chords do.",
          "Twelve bars, a riff every four: count the lines of the blues.",
        ),
        code: { starter: HOOK },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "Under IV7 in bar 5, what does the riff play?",
            options: [
              { id: "same", label: "The same notes as in bar 1" },
              { id: "moved", label: "The same shape, moved up to start on F" },
              { id: "new", label: "New notes from F7" },
            ],
            correct: ["same"],
          },
          { q: "number", prompt: "How many times does the riff sound in the twelve bars?", correct: 3 },
        ],
        tests: [
          { name: "both right", response: { answer: { choice: ["same"], number: 3 } }, expect: "pass" },
          {
            name: "heard it follow the chord",
            response: { answer: { choice: ["moved"], number: 3 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
          {
            name: "counted the bars it plays in",
            response: { answer: { choice: ["same"], number: 6 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "modify",
      title: "Answer the call",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL, rollLabels: "degree", band: false },
      exercise: {
        kind: "code-modify",
        id: "answer-the-call",
        version: 1,
        role: "check",
        prompt:
          "Bars 3 and 4 of the organ line, the highlighted part, are empty. Write an answer there on the blues scale. Use at least three different notes, and make the last note home, C (degree 1).",
        skills: [
          { skill: "M07", w: 0.6 },
          { skill: "M08", w: 0.4 },
        ],
        code: { starter: ANSWER_STARTER },
        reference: { solutions: [ANSWER_SOLUTION], bars: 12 },
        matcher: {
          m: "rubric",
          rules: [
            {
              id: "ends-home",
              label: "The organ answer ends on home, C (degree 1)",
              required: true,
              skills: ["M07"],
              rule: "ends-on-degree",
              degrees: ["1"],
              track: "vox",
            },
            {
              id: "blues-scale",
              label: "Every note of the organ answer is in the C blues scale",
              required: true,
              skills: ["M08"],
              rule: "in-key",
              key: { tonic: "C", mode: "blues" },
              minRatio: 1,
              tracks: ["vox"],
            },
            {
              id: "three-notes",
              label: "The organ answer uses at least three different notes",
              required: true,
              skills: ["M08"],
              rule: "distinct-pitches",
              track: "vox",
              min: 3,
            },
          ],
        },
        constraints: [{ c: "edit-only-regions", feedback: "code.edit-outside" }],
        target: { audible: false },
        hints: ladder(
          "The riff climbs from C and drops back. What could answer it from higher up?",
          "Bar 3 and bar 4 are one entry each: `[ ]` with eight slots for eighths, `~` for a rest. In `C5:blues`, `n` 0 is C, and 4 is G.",
          "Start bar 3 on a rest so the call has room, then come down: `[~ 4 5 4 ~ 2 ~ ~]`. Bar 4 still has to reach home.",
        ),
        tests: [
          { name: "reference", response: { code: ANSWER_SOLUTION }, expect: "pass" },
          {
            name: "another answer: down the scale and home",
            response: { code: answerIn("[5 ~ 4 ~ 2 1 ~ 0] [~ ~ 0 ~]") },
            expect: "pass",
          },
          {
            name: "unchanged",
            response: { code: answerIn("~ ~") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "ends on ♭3, up in the air",
            response: { code: answerIn("[~ 4 5 4 ~ 2 ~ ~] [0 ~ 1 ~]") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "one note, repeated",
            response: { code: answerIn("[0 ~ 0 ~ 0 ~ 0 ~] [0 ~ ~ ~]") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the answer written over the call",
            response: { code: piece(CALLS, answer(`<${ANSWER_1} ~ ~>`)) },
            expect: "fail",
            feedback: ["code.edit-outside"],
          },
        ],
      },
    },
    {
      id: "S5",
      kind: "ear",
      title: "Where the answer starts",
      minutes: 1,
      graded: true,
      ui: { panels: NONE, band: false },
      exercise: {
        kind: "identify",
        id: "where-the-answer-starts",
        version: 1,
        role: "check",
        prompt:
          "Listen to one four-bar line of a blues: a tune on piano, then a fill on another instrument that answers it. Pick the bar where the answer begins.",
        skills: [
          { skill: "M07", w: 0.6 },
          { skill: "E07", w: 0.4 },
        ],
        hints: [
          { text: "Follow the tune first. Where does it stop?" },
          { text: "The tune is the piano; the answer is another instrument, higher and brighter." },
          { text: "Hear it again, slower, and count the bars out loud as it plays.", replay: { rate: 0.75 } },
          "auto",
        ],
        stimulus: { src: "code", code: LINE, bars: 4, showCode: false },
        cue: { context: "none", countInBars: 1, click: false, replays: -1 },
        answer: { ui: "bar-buttons", bars: 4 },
        correct: { number: 3 },
        feedbackText: {
          "id.wrong": "Bar {got} is not it. Find where the tune stops; the answer starts after it.",
        },
        srs: [
          { family: "fam.mel.dictation", mode: "review-if-due" },
          { family: "fam.rhy.swing", mode: "review-if-due" },
        ],
        tests: [
          { name: "bar 3", response: { answer: { number: 3 } }, expect: "pass" },
          {
            name: "bar 4: the tune's last note taken for the answer",
            response: { answer: { number: 4 } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
          {
            name: "bar 2: still the tune",
            response: { answer: { number: 2 } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "sing",
      title: "Sing the call back",
      minutes: 1.5,
      ui: { panels: NONE, band: false },
      exercise: {
        kind: "sing",
        id: "sing-the-call-back",
        version: 2,
        role: "practice",
        prompt:
          "Hear the first four notes of the riff. Sing do, me, fa, sol back with the same swing. When Oak finishes listening, try singing a reply of your own. Only the four-note echo is checked.",
        skills: [
          { skill: "V05", w: 0.6 },
          { skill: "M07", w: 0.4 },
        ],
        hints: [
          { text: "The riff starts at home and climbs: four notes, the last one the highest." },
          { text: "Me is the blue third, a little lower than mi. Fa and sol follow by step." },
          { text: "Hear it again, slower, and hum it before you sing.", replay: { rate: 0.75 } },
          "auto",
        ],
        // Quiet mode or no microphone: name the four degrees instead (contracts §8.5); singing never gates.
        fallback: "identify",
        mode: "echo",
        stimulus: { src: "code", code: ECHO, bars: 1, showCode: false },
        cue: { context: "tonic-chord", countInBars: 1, click: false, replays: -1 },
        // In 24ths of the bar the swung attacks land on 0, 6, 10 and 16.
        // Each played eighth lasts three slots, including on the offbeats.
        target: { from: "degrees", degrees: ECHO_DEGREES, rhythm: "x@3 ~@3 x@3 ~ x@3 ~@3 x@3 ~@5" },
        labels: "syllables",
        tol: { cents: "learner", octave: "global", driftCompCents: 30, minCoverage: 0.4, passHitRate: 0.8 },
        showTrace: "live",
        tests: [],
      },
    },
    {
      id: "S7",
      kind: "make",
      title: "Riff and response",
      minutes: 2.75,
      ui: { panels: ROLL, rollLabels: "degree", band: false, initialPanels: ["chords"] },
      exercise: {
        kind: "code-make",
        id: "riff-and-response",
        version: 3,
        role: "practice",
        prompt:
          "Write a two-bar guitar hook in `mel`, then leave two bars for `vox`. Keep that call and rhythm each time. The first reply is there. Add different replies in bars 7–8 and 11–12. Use two or more note names per turn and leave the other part silent.",
        skills: [
          { skill: "M08", w: 0.4 },
          { skill: "M09", w: 0.3 },
          { skill: "M07", w: 0.3 },
        ],
        code: { starter: MAKE_STARTER },
        bars: [12, 24],
        saveAs: "sketch",
        rubric: [
          {
            id: "call-comes-back",
            label: "One riff calls three times and a second part plays three different answers in the gaps",
            required: true,
            skills: ["M08", "M07", "M09"],
            rule: "custom",
            fn: "riff-replies",
            params: {},
          },
          {
            id: "blue-call",
            label: "The mel line plays the blue 3rd, ♭3 (E♭), at least once",
            required: false,
            skills: ["S11"],
            rule: "degree-set",
            track: "mel",
            contains: ["b3"],
          },
        ],
        feedbackText: { "rubric.unmet": "{label}: not yet. {detail}." },
        hints: ladder(
          "Try a short guitar shape with a rest inside it. Listen to the first reply. Which of its notes would make a good start for your second reply?",
          "In `mel`, replace the first two rests with bracketed groups. Leave the last two rests so the guitar stops when the organ enters.",
          "On `vox` keep two silent entries after each reply. Try moving the first reply up a step the second time, then changing its rhythm the third time.",
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: MAKE_STARTER },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "minimal: the call in every line", response: { code: HOOK }, expect: "pass" },
          {
            name: "beyond the brief: a minor pentatonic riff, new answers, two choruses",
            response: {
              code: code(
                `const changes = "<C7!4 F7!2 C7!2 G7 F7 C7 G7 C7!4 F7!2 C7!2 G7 F7 C7 C7>"\n`,
                HATS,
                DRUMS,
                BASS,
                CHORDS,
                'mel: n("<[4 ~ 3 2 ~ 1 0 ~] [~ 0 1 0 ~ ~ ~ ~] ~ ~>").scale("C5:minor:pentatonic").swingBy(1/3, 4).s("crunch")',
                answer(
                  "<~ ~ [~ 4 5 6 ~ 5 ~ ~] [4 ~ 0 ~] ~ ~ [~ 1 2 3 4 ~ ~ ~] [2 1 0 ~] ~ ~ [6 5 4 2 ~ 1 ~ ~] [0 ~ ~ ~]>",
                ),
              ),
            },
            expect: "pass",
          },
          {
            // The brief asks for answers that change: one answer repeated makes the chorus a 4-bar loop whose
            // one pass holds a single call and a single answer, so nothing comes back inside it.
            name: "the same answer in every line",
            response: { code: piece(CALLS, ONE_ANSWER) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the call only once, then two new figures in its place",
            response: {
              code: piece(
                call(`<${CALL} ~ ~ [5 ~ 5 4 ~ 5 4 2] [0 ~ ~ ~] ~ ~ [1 ~ 0 ~ ~ 1 0 ~] [4 ~ ~ ~] ~ ~>`),
                ANSWERS,
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the guitar calls but nobody replies",
            response: { code: CALLS_ONLY },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the riff never moves",
            response: { code: piece(call("<0 0 ~ ~>"), ANSWERS) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "a shorter call and the supplied three replies",
            response: { code: piece(call("<[4 2] [1 0] ~ ~>"), ANSWERS) },
            expect: "pass",
          },
        ],
      },
    },
  ],
});
