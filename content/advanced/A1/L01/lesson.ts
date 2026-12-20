// A1.L01 Waves & Harmonics (the side-lesson exemplar; spec: content/specs/A1.md). Every pitched note is a
// stack of sine waves at 1, 2, 3, 4 … times its frequency: the harmonic series. A wave's colour is which of
// those harmonics it has and how loud each is: a sine has only the first, a square and a triangle only the odd
// ones, a sawtooth all of them. `.scope()` (unlocked here) opens Oak's scope panel and draws the shape;
// `.partials([…])` (unlocked here) sets the level of each harmonic of a sawtooth, square or triangle.
//
// A side lesson (contracts §2.6): it opens once U03.L02 is done and may be taken at any point after, so it uses
// only what U03.L02 guarantees (note names, `n` with `.scale()`, the four waves of U02.L06, labels, `.gain()`),
// plus `.scope()` and `.partials()`. No `ebass`, no `.lpf()` (C1.S1 and U03.L03 are not guaranteed before it),
// no `,` inside mini-notation (U04.L03), no chords by name, no singing on syllables.
//
// It starts from a loop like the learner's own (C1's shape: kick, snare, hats, a note-name bass and a two-bar
// riff) with every pitched part on a sine, and ends with that loop voiced on waves whose harmonics the learner
// chose. The Band plays the chords only (the learner's code has the drums, bass and riff). The Make also shows Oak's
// wavetables (`snd.wt`, unlocked here): the riff on four single cycles while the scope draws each one.
//
// Unit song (content/unit-songs/A1.ts, "Turn the dial"): the Make's loop takes the first verse of the A1 song (kick,
// snare, hats, bass and riff, under Oak's chords); it opens with the authored starter.
//
// How it is graded: S5 checks the `.partials()` list with `arg-matches` (four harmonics switched on) while an
// `events` match keeps the riff's notes. S6 names a wave by ear. The Make checks both audible pitched lines
// and requires at least one of them to use a list with two or more sounding harmonics (`control-set`).
// S3 and S4 open the scope panel from the step (`initialPanels: ["scope"]`, feature `panel.wave5`) and S4–S5 draw
// the harmonics probe beside the riff (`ui.probe: { kind: "harmonics", track: "mel" }`, feature `step.probe`);
// the learner's own `.scope()` opens the same panel anywhere else.
import { defineLesson, type HintLadder } from "@oak/content-kit";

const BPM = 100;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

/** The learner's kind of loop (C1's shape): three drum lines, a bass in note names, a riff in degrees. */
const DRUMS = ['kick: s("bd ~ bd ~")', 'snare: s("~ sd ~ sd")', 'hats: s("hh*8").gain(.5)'];
/** C | F under the Band's I | IV: root, root, the chord's 5th (G1 below C2, C2 above F1). */
const BASS_NOTES = "<[c2 ~ c2 g1] [f1 ~ f1 c2]>";
/** G G E G – E C – | A A F A – F C –: every note on a beat is in the Band's chord (C, then F). */
const RIFF = "<[4 4 2 4 ~ 2 0 ~] [5 5 3 5 ~ 3 0 ~]>";
/** The bass and the riff with their sound: `tail` is everything after the notes (`.s("sine")`). */
const bass = (tail: string) => `bass: note("${BASS_NOTES}")${tail}`;
const riff = (tail: string) => `mel: n("${RIFF}").scale("C4:major")${tail}`;

/** Every pitched part on a sine: the thin version, the Make's starter. */
const THIN = code(...DRUMS, bass('.s("sine")'), riff('.s("sine")'));
/** Keep the riff at .8 for all three comparisons. The Make starts with plain sines. */
const SINES = code(...DRUMS, bass('.s("sine")'), riff('.s("sine").gain(.8)'));
const SAW_BASS = code(
  ...DRUMS,
  bass('.s("sawtooth").partials([1, 1, 1, 1, 1, 1])'),
  riff('.s("sine").gain(.8)'),
);
/** The same notes on waves with harmonics, each shaped with `.partials()`. */
const FULL = code(
  ...DRUMS,
  bass('.s("sawtooth").partials([1, 1, 1, 1, 1, 1])'),
  riff('.s("square").partials([1, 1, 1, 1, 1]).gain(.8)'),
);

/** S2–S3: one c3 on each wave in turn, a bar each. */
const FOUR_WAVES = 'mel: note("c3").s("<sine triangle square sawtooth>").gain(.5)';
/** S4: a sawtooth a2, then the first six notes of its harmonic series on a sine (110, 220 … 660 Hz). */
const INSIDE = 'mel: note("<a2 [a2 a3 e4 a4 c#5 e5]>").s("<sawtooth sine>").gain(.5).scope()';

/** S5: the riff over the drums on a sawtooth with only its first harmonic: it sounds like a sine. */
const BUILD_STARTER = code(...DRUMS, riff('.s("sawtooth").partials([1,⟪ 0, 0, 0⟫])'));
const built = (list: string) => code(...DRUMS, riff(`.s("sawtooth").partials([${list}])`));
const BUILD_SOLUTION = built("1, 1, 1, 1");

/**
 * S7: the riff on four of Oak's wavetables in turn, a bar each, the scope drawing each one's single cycle (`snd.wt`,
 * unlocked here: a wave is one repeating cycle, and a wavetable is a cycle cut from another sound).
 */
const TABLES = code(riff('.s("<wt_organ wt_epiano wt_chip wt_voice>").scope()'));

/** S6: the bass line on a square, heard without the code. */
const BASS_ON = (wave: string) => code(...DRUMS, bass(`.s("${wave}").gain(.5)`));

const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;
const CHORDS = { band: "band.two-chord-vamp", tracks: ["chords"], feel: "straight" } as const;

export default defineLesson({
  id: "A1.L01",
  version: 7,
  title: "Waves & Harmonics",
  objective: "I can see a wave's shape, hear its harmonics, and choose them with `.partials()`.",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: ["D02"],
  practises: [],
  terms: [
    { id: "term.frequency", step: "S4" },
    { id: "term.harmonic-series", step: "S5" },
  ],
  canDo: ["cd.code.harmonics"],
  wrapAt: "S5",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Thin or full",
      minutes: 0.5,
      ui: { panels: ROLL, band: CHORDS },
      example: { id: "hook", code: FULL, bars: 2 },
      exercise: {
        kind: "listen",
        id: "thin-or-full",
        version: 2,
        role: "practice",
        prompt:
          "Follow the low line as the same two bars return. Then listen for a change in the high riff. Does a different sound help you hear either line?",
        skills: [{ skill: "D02", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Hum the bass from memory. Which pass made it easiest to find? Imitate the edge of the high riff. When did that change?",
        items: [
          { code: SINES, caption: "Sines on the bass and riff.", bars: 2 },
          { code: SAW_BASS, caption: "The bass changes to a sawtooth.", bars: 2 },
          { code: FULL, caption: "The riff changes to a square.", bars: 2 },
        ],
      },
    },
    {
      id: "S2",
      kind: "predict",
      title: "Which is brightest?",
      minutes: 0.5,
      ui: { panels: NONE },
      exercise: {
        kind: "predict",
        id: "which-is-brightest",
        version: 1,
        role: "practice",
        prompt:
          "One note, c3, plays on four waves in turn, one bar each: sine, triangle, square, sawtooth. Predict which bar will sound the brightest, and pick it.",
        skills: [{ skill: "D02", w: 1 }],
        hints: null,
        tests: [],
        code: code(FOUR_WAVES),
        bars: 4,
        mode: "choose",
        choices: [
          { id: "sine", label: "Bar 1, the sine" },
          { id: "triangle", label: "Bar 2, the triangle" },
          { id: "square", label: "Bar 3, the square" },
          { id: "sawtooth", label: "Bar 4, the sawtooth" },
        ],
        correct: ["sawtooth"],
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "See the wave",
      minutes: 1,
      ui: { panels: NONE, initialPanels: ["scope"] },
      example: { id: "see-the-wave", code: code(`${FOUR_WAVES}.scope()`), bars: 4 },
      exercise: {
        kind: "run-investigate",
        id: "see-the-wave",
        version: 1,
        role: "practice",
        prompt:
          "Watch the scope through all four bars: it draws each wave as it plays. Then answer both questions: which bar, 1 to 4, draws a round curve, and which wave climbs slowly and drops straight down.",
        skills: [{ skill: "D02", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Not quite. Watch the four bars again and compare their shapes: one draws a curve with no corners, one climbs slowly and falls straight down.",
        },
        hints: ladder(
          "Watch each bar's picture for corners. One of the four has none at all: which bar is it?",
          "The waves are named after their shapes. Which name sounds like a slope and a cliff?",
          "Bar 1, the sine, is the round one. Now find the slope and the cliff.",
        ),
        code: { starter: code(`${FOUR_WAVES}.scope()`) },
        mustPlayLoops: 1,
        questions: [
          { q: "number", prompt: "Which bar, 1 to 4, draws a smooth, round curve?", correct: 1 },
          {
            q: "choice",
            prompt: "Which one climbs slowly and drops straight down?",
            options: [
              { id: "triangle", label: "Triangle" },
              { id: "square", label: "Square" },
              { id: "sawtooth", label: "Sawtooth" },
            ],
            correct: ["sawtooth"],
          },
        ],
        tests: [
          {
            name: "both right",
            response: { answer: { number: 1, choice: ["sawtooth"] } },
            expect: "pass",
          },
          {
            name: "square for the ramp",
            response: { answer: { number: 1, choice: ["square"] } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "investigate",
      title: "Notes inside a note",
      minutes: 1,
      ui: { panels: NONE, initialPanels: ["scope"], probe: { kind: "harmonics", track: "mel" } },
      example: { id: "notes-inside", code: code(INSIDE), bars: 2 },
      exercise: {
        kind: "run-investigate",
        id: "notes-inside",
        version: 1,
        role: "practice",
        prompt:
          "Bar 1 plays a2 on a sawtooth. Bar 2 plays six notes on a sine, from that same a2 upward. A wave repeats a number of times each second: a2 repeats 110 times. Listen to both bars, then answer both questions: how often a3 repeats, and how the six notes climb.",
        skills: [{ skill: "D02", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Use the scope to compare a2 and a3. Then compare the distance on the keyboard from the first note to the second with the distance from the second to the third.",
        },
        hints: ladder(
          "a3 is a2 one octave up. Watch how many waves the scope draws when a note goes up an octave.",
          "An octave doubles the number of repeats per second. How many times does a2 repeat?",
          "From a3 to a4 is another octave. Does the note between them sit halfway in half steps or in repeats per second?",
        ),
        code: { starter: code(INSIDE) },
        mustPlayLoops: 1,
        questions: [
          {
            q: "number",
            prompt: "a2 repeats 110 times a second. How many times does a3 repeat?",
            correct: 220,
          },
          {
            q: "choice",
            prompt:
              "The third note repeats about 330 times a second and the last about 660. What changes between neighbouring notes in bar 2?",
            options: [
              { id: "add", label: "About 110 more repeats each second" },
              { id: "double", label: "Twice as many repeats each second" },
              { id: "same", label: "The same number of half steps" },
            ],
            correct: ["add"],
          },
        ],
        tests: [
          {
            name: "both right",
            response: { answer: { number: 220, choice: ["add"] } },
            expect: "pass",
          },
          {
            name: "equal intervals each time",
            response: { answer: { number: 220, choice: ["same"] } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
          {
            name: "half for an octave up",
            response: { answer: { number: 55, choice: ["add"] } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S5",
      kind: "modify",
      title: "Build a sawtooth",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL, probe: { kind: "harmonics", track: "mel" } },
      exercise: {
        kind: "code-modify",
        id: "build-a-sawtooth",
        version: 2,
        role: "check",
        prompt:
          "The riff is on a sawtooth, but its `.partials()` list keeps only the bottom note of the stack, so it sounds like a sine. Set each of the first four levels to 1 and leave any higher levels at 0. Keep the riff's notes and the sawtooth.",
        skills: [{ skill: "D02", w: 1 }],
        code: { starter: BUILD_STARTER },
        reference: { solutions: [BUILD_SOLUTION], bars: 2 },
        matcher: {
          m: "events",
          pitch: "absolute",
          rhythm: "onsets",
          durations: false,
          tracks: ["mel"],
        },
        constraints: [
          { c: "edit-only-regions", feedback: "code.edit-outside" },
          {
            c: "arg-matches",
            fn: "partials",
            argIndex: 0,
            pattern:
              "^\\[\\s*1(?:\\.0*)?(?:\\s*,\\s*1(?:\\.0*)?){3}(?:\\s*,\\s*(?:0(?:\\.0*)?|\\.0+))*\\s*,?\\s*\\]$",
            feedback: "code.arg-mismatch",
          },
        ],
        target: { audible: true, showRoll: false },
        feedbackText: {
          "melody.wrong-degree":
            "Bar {bar}: the riff's notes changed. Change only the list inside `.partials()`.",
          "code.arg-mismatch":
            "Check the levels in {got}. Each 1 keeps one harmonic at its usual strength. The sawtooth already makes the higher ones quieter.",
        },
        hints: ladder(
          "Look at the list inside `.partials()`: four of its numbers need to be on. How many of them are 1 now?",
          "The first number is the bottom note of the stack, the second the next one up, and so on. A 0 leaves that one out.",
          "The second one on is `[1, 1, 0, 0]`. Two to go.",
        ),
        tests: [
          { name: "reference", response: { code: BUILD_SOLUTION }, expect: "pass" },
          { name: "written tight", response: { code: built("1,1,1,1") }, expect: "pass" },
          {
            name: "unchanged",
            response: { code: built("1, 0, 0, 0") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "the riff's notes changed as well",
            response: {
              code: code(
                ...DRUMS,
                `mel: n("<[4 4 2 4 ~ 2 0 ~] [5 5 3 5 ~ 3 2 ~]>").scale("C4:major").s("sawtooth").partials([1, 1, 1, 1])`,
              ),
            },
            expect: "fail",
            feedback: ["code.edit-outside"],
          },
          {
            name: "harmonic 4 left off",
            response: { code: built("1, 1, 1, 0") },
            expect: "fail",
            feedback: ["code.arg-mismatch"],
          },
          {
            name: "the sawtooth's own levels written in as well",
            response: { code: built("1, .5, .33, .25") },
            expect: "fail",
            feedback: ["code.arg-mismatch"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "ear",
      title: "Name the bass wave",
      minutes: 1.25,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "odd-ones-only",
        version: 1,
        role: "check",
        prompt:
          "The bass line plays over the drums on a sine, a square or a sawtooth. Listen above each low note for what it carries, and pick the wave.",
        skills: [{ skill: "D02", w: 1 }],
        hints: [
          { text: "Listen to the bass's colour first: is it round and soft, buzzy, or something between?" },
          {
            text: "A sine has nothing above its first harmonic. A sawtooth has every harmonic and buzzes. A square, with only the odd ones, sounds hollow, like a clarinet.",
          },
          { text: "Hear it again, slower, and listen above the low note.", replay: { rate: 0.75 } },
          "auto",
        ],
        stimulus: { src: "code", code: BASS_ON("square"), bars: 2, showCode: false },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: {
          ui: "choice",
          options: [
            { id: "sine", label: "Sine: harmonic 1 only" },
            { id: "square", label: "Square: the odd harmonics" },
            { id: "sawtooth", label: "Sawtooth: every harmonic" },
          ],
        },
        correct: { choice: ["square"] },
        feedbackText: {
          "id.wrong":
            "Compare the same bass line on your wave and the target. Listen for a smooth tone, a hollow edge or a steady buzz.",
        },
        tests: [
          { name: "square", response: { answer: { choice: ["square"] } }, expect: "pass" },
          {
            name: "sawtooth",
            response: { answer: { choice: ["sawtooth"] } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
          {
            name: "sine",
            response: { answer: { choice: ["sine"] } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
        ],
      },
    },
    {
      id: "S7",
      kind: "make",
      title: "Voice your loop",
      minutes: 2.75,
      ui: { panels: ROLL, band: CHORDS },
      example: { id: "wavetables", code: TABLES, bars: 4 },
      exercise: {
        kind: "code-make",
        id: "voice-your-loop",
        version: 2,
        role: "practice",
        prompt:
          "Change both the bass and the riff from sine to a sawtooth, square, triangle or wavetable. Keep at least two harmonics audible on each line. On at least one of the two, shape a sawtooth, square or triangle with a `.partials([…])` list.",
        skills: [{ skill: "D02", w: 1 }],
        code: { starter: THIN },
        bars: [2, 8],
        saveAs: "sketch",
        rubric: [
          {
            id: "harmonics-chosen",
            label: "Give both bass and riff a wave with harmonics and shape at least one with `.partials()`",
            required: true,
            skills: ["D02"],
            // The checklist breaks this single required rule into two visible checks.
            rule: "custom",
            fn: "control-set",
            params: { control: "partials", above: 1, waveParts: true },
          },
          {
            id: "bass-and-riff",
            label: "Keep the drums under the bass and riff",
            required: false,
            skills: ["D01"],
            rule: "tracks",
            min: 3,
            roles: ["drums", "bass", "melody"],
          },
        ],
        feedbackText: { "rubric.unmet": "{detail}" },
        hints: ladder(
          "Change the wave in .s() on the bass line and on the riff. Listen to the difference after each change.",
          "A sawtooth has every harmonic. A square and a triangle use only slots 1, 3, 5 and so on. Turning up slot 2 adds nothing on either.",
          "On a sawtooth, square or triangle, try `.partials([1, 0, 1])` to hear the first and third harmonics together.",
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: THIN },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "minimal: the bass on six harmonics",
            response: {
              code: code(
                ...DRUMS,
                bass('.s("sawtooth").partials([1, 1, 1, 1, 1, 1])'),
                riff('.s("triangle")'),
              ),
            },
            expect: "pass",
          },
          {
            name: "minimal: the bass on six harmonics, but the riff is still a sine",
            response: {
              code: code(...DRUMS, bass('.s("sawtooth").partials([1, 1, 1, 1, 1, 1])'), riff('.s("sine")')),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "beyond the brief: both parts shaped", response: { code: FULL }, expect: "pass" },
          {
            name: "new waves, harmonics not chosen",
            response: { code: code(...DRUMS, bass('.s("sawtooth")'), riff('.s("square")')) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the riff on a triangle with three harmonics",
            response: {
              code: code(...DRUMS, bass('.s("sawtooth")'), riff('.s("triangle").partials([1, 0, 1, 0, 1])')),
            },
            expect: "pass",
          },
          {
            name: "the riff on a triangle with three harmonics, but the bass is still a sine",
            response: {
              code: code(...DRUMS, bass('.s("sine")'), riff('.s("triangle").partials([1, 0, 1, 0, 1])')),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the bass on two harmonics only",
            response: {
              code: code(...DRUMS, bass('.s("sawtooth").partials([1, 1])'), riff('.s("wt_organ")')),
            },
            expect: "pass",
          },
          {
            name: "the bass on two harmonics only, but the riff is still a sine",
            response: { code: code(...DRUMS, bass('.s("sawtooth").partials([1, 1])'), riff('.s("sine")')) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "right function, one harmonic: still a sine",
            response: {
              code: code(...DRUMS, bass('.s("sawtooth").partials([1, 0, 0, 0])'), riff('.s("sawtooth")')),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the harmonics chosen, then the part muted",
            response: {
              code: code(...DRUMS, bass('.s("sawtooth").partials([1, 1, 1, 1]).gain(0)'), riff('.s("sine")')),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
