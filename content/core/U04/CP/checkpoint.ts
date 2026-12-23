// U04.CP Interval checkpoint (contracts §7.6; AUTHORING §10). The generated items come from the interval
// spelling family (I02, I03; its augmented and diminished level opens at U05.L03, so items stay at levels
// 1–3 here) and the in-key interval ear family (E06, level-setting). These authored items cover what no
// family measures: naming three intervals with their quality, the tritone among them (I02, I03); a second
// voice a 3rd above a riff, played together with `,` (I01, I02: built in the key, so each 3rd gets its own
// quality); hearing a pull let go, in C and in F (I05, I03). Then the checkpoint Make: a riff in two voices
// over the Band with notes played together (I01). Spec: content/specs/U04.md, "U04.CP Interval checkpoint".
//
// Review finding F-01 (the foundation review): I05 was credited by `,` alone, in thirds-together and in the
// Make, and neither asked for a judgement of consonance. hear-the-pull asks for it: two phrases of pairs in one
// key, one of them stays at rest and the other has the move U04.L03 teaches, the tritone closing in to a 3rd;
// which phrase, and which pair pulls. Then the same in F major, its tritone E–B♭. It took the place of
// count-the-distance (degree 2 up to 6, I01): a checkpoint has three authored items at most, and the Make now
// counts for I01, so I01 still has two items. The server credits an item to its first skill
// (server/src/services/gates.ts, course.ts), so I05 is first on hear-the-pull and nowhere else.
//
// Checked after U05.L01 (its place in the default order): `.transpose("3M")` and `,` are the learner's;
// augmented and diminished as words wait for U05.L03, except the tritone, which U04.L03 named.
import { type CheckpointDef, defineCheckpoint, type Exercise, type KeySpec } from "@oak/content-kit";

const BPM = 96;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
/** A line in degrees over C major. */
const line = (label: string, pattern: string, extra = "") =>
  `${label}: n("${pattern}").scale("C4:major").s("piano")${extra}`;
const deg = (pattern: string, extra = "") => `${TEMPO}${line("mel", pattern, extra)}`;

/** Three pairs, one to a bar: C–E (a major 3rd), D–A (a perfect 5th), F–B (the tritone). */
const PAIRS = `${TEMPO}mel: note("<[c4 e4] [d4 a4] [f4 b4]>").s("piano")`;

/** The riff: 1 2 3 1 | 4 3 2, rest. A 3rd above, in the key: 3 4 5 3 | 6 5 4. */
const RIFF = "<[0 1 2 0] [3 2 1 ~]>";
const THIRDS = "<[[0,2] [1,3] [2,4] [0,2]] [[3,5] [2,4] [1,3] ~]>";

/**
 * The Make starter: two voices a 3rd apart, written as two lines that play at the same time. Over the
 * vamp (C, then F) neither voice sits a half step above a chord note.
 */
const MAKE_MEL = "<[0 2 4 2] [3 5 4 ~]>";
const MAKE_VOX = "<[2 4 6 4] [5 7 6 ~]>";
const TWO_LINES = `${TEMPO}${line("mel", MAKE_MEL)}\n${line("vox", MAKE_VOX, ".gain(.7)")}`;

// --- hear-the-pull -----------------------------------------------------------------------------------------

type Identify = Extract<Exercise, { kind: "identify" }>;
type Fact = Extract<Exercise, { kind: "fact" }>;
const C_MAJOR: KeySpec = { tonic: "C", mode: "major" };
const F_MAJOR: KeySpec = { tonic: "F", mode: "major" };
/** Pairs of notes, both at once, one pair a beat, on the piano. */
const pairs = (pattern: string) => `${TEMPO}keys: note("${pattern}").s("piano")`;
/**
 * Two phrases of four pairs in C: C–G (P5), D–F (m3), then B–D (m3) or B–F (the tritone), then C–E (M3). The
 * tritone closes in to the 3rd, B up to C and F down to E, as in U04.L03; B–D to C–E is 3rds all the way.
 */
const C_REST = "[c4,g4] [d4,f4] [b3,d4] [c4,e4]";
const C_PULL = "[c4,g4] [d4,f4] [b3,f4] [c4,e4]";
/** The same up a 4th, in F: F–C, G–B♭, then E–G or E–B♭ (the tritone, degrees 7 and 4), then F–A. */
const F_REST = "[f4,c5] [g4,bb4] [e4,g4] [f4,a4]";
const F_PULL = "[f4,c5] [g4,bb4] [e4,bb4] [f4,a4]";
const PHRASE_WRONG =
  "Not that one: that phrase blends all the way. Play both again and listen for a pair that rubs, as if it must move on, and lets go into the pair after it.";
const PAIR_WRONG =
  "Not that pair: it blends. The pair that pulls in a major key is six half steps apart, degrees 4 and 7.";
/** Which phrase has the move: the two phrases in turn, then each on its own card. */
const whichPhrase = (
  id: string,
  key: KeySpec,
  name: string,
  first: string,
  second: string,
  right: 1 | 2,
): Identify => ({
  kind: "identify",
  id,
  version: 2,
  role: "checkpoint",
  key,
  prompt: `${name}: phrase 1 plays, then phrase 2. Pick the phrase in which a pair that pulls lets go into a pair at rest.`,
  skills: [{ skill: "I05", w: 1 }],
  hints: null,
  stimulus: { src: "code", code: pairs(`<[${first}] [${second}]>`), bars: 2, showCode: false },
  cue: { context: "tonic-chord", countInBars: 0, click: false, replays: -1 },
  answer: {
    ui: "choice",
    layout: "audio-cards",
    options: [
      { id: "phrase-1", label: "Phrase 1", audio: pairs(first), audioBars: 1 },
      { id: "phrase-2", label: "Phrase 2", audio: pairs(second), audioBars: 1 },
    ],
  },
  correct: { choice: [`phrase-${right}`] },
  feedbackText: { "id.wrong": PHRASE_WRONG },
  tests: [
    { name: `phrase ${right}`, response: { answer: { choice: [`phrase-${right}`] } }, expect: "pass" },
    {
      name: `phrase ${3 - right}: 3rds, a 5th, nothing that pulls`,
      response: { answer: { choice: [`phrase-${3 - right}`] } },
      expect: "fail",
      feedback: ["id.wrong"],
    },
  ],
});
/** Which pair pulls: the pairs of both phrases, by name. */
const whichPair = (
  id: string,
  key: KeySpec,
  name: string,
  options: { id: string; label: string }[],
  right: string,
  tests: Fact["tests"],
): Fact => ({
  kind: "fact",
  id,
  version: 1,
  role: "checkpoint",
  key,
  prompt: `In that ${name} phrase, which pair pulls?`,
  skills: [
    { skill: "I05", w: 0.6 },
    { skill: "I03", w: 0.4 },
  ],
  hints: null,
  answer: { ui: "choice", options },
  correct: { choice: [right] },
  feedbackText: { "id.wrong": PAIR_WRONG },
  spelling: "strict",
  order: "set",
  tests,
});

export const checkpoint: CheckpointDef = defineCheckpoint({
  id: "U04.CP",
  title: "Interval checkpoint",
  covers: ["U04"],
  gated: ["I01", "I02", "I03", "I05"],
  levelSetting: ["E06"],
  version: 3,
  authored: [
    {
      kind: "fact",
      id: "name-the-quality",
      version: 1,
      role: "checkpoint",
      prompt:
        "The staff shows three pairs of notes, one pair to a bar. Name them in order. Use the same names as in `.transpose()`, like `3m`, `6M` or `4P`. You can also write `m3`, `M6` or `P4`. Write the tritone as `TT`.",
      skills: [
        { skill: "I02", w: 0.6 },
        { skill: "I03", w: 0.4 },
      ],
      hints: null,
      stimulus: { src: "code", code: PAIRS, bars: 3, showCode: false, showStaff: true },
      answer: { ui: "text", normalize: "interval" },
      correct: { text: ["M3", "P5", "TT"] },
      // F–B is a 4th by its letters (F G A B) and still not a perfect one: the half steps (6, not 5) are what
      // make it the tritone. The grader calls that a quality miss; a wrong count is a number miss.
      feedbackText: {
        "id.interval-quality":
          "Right number, a {generic}, but {got} is the wrong quality. Count the half steps between the two notes on the staff.",
        "id.interval-number":
          "Not {got}. Count the letter names from the lower note to the upper note, both ends included, then count the half steps between them.",
        // The catalog line ends "Listen to both", but these pairs are read on the staff; an unknown quality
        // ("M5") or a bare number lands here.
        "id.wrong":
          "Not {got}. Name it by its number, counting the letters with both ends included, and by its quality: M, m or P (or `TT` for the tritone).",
      },
      spelling: "strict",
      order: "sequence",
      tests: [
        { name: "M3 P5 TT", response: { answer: { text: ["M3", "P5", "TT"] } }, expect: "pass" },
        {
          name: "as .transpose() writes them, the tritone as a 4th",
          response: { answer: { text: ["3M", "5P", "4A"] } },
          expect: "pass",
        },
        {
          // F up to B is spelled A4 (four letters, F G A B); d5 is the tritone spelled as a 5th (F up to C♭).
          // The prompt asks for `TT`, and the grader holds the spelling to the notes on the staff.
          name: "the tritone named d5: F–B is spelled as a 4th",
          response: { answer: { text: ["major 3rd", "perfect 5th", "d5"] } },
          expect: "fail",
          feedback: ["id.interval-number"],
        },
        {
          name: "C–E called minor",
          response: { answer: { text: ["m3", "P5", "TT"] } },
          expect: "fail",
          feedback: ["id.interval-quality"],
        },
        {
          name: "F–B called a perfect 4th",
          response: { answer: { text: ["M3", "P5", "P4"] } },
          expect: "fail",
          feedback: ["id.interval-quality"],
        },
        {
          name: "a 5th called major",
          response: { answer: { text: ["M3", "M5", "TT"] } },
          expect: "fail",
          feedback: ["id.wrong"],
        },
        {
          name: "D–A counted without one end",
          response: { answer: { text: ["M3", "P4", "TT"] } },
          expect: "fail",
          feedback: ["id.interval-number"],
        },
      ],
    },
    {
      kind: "code-modify",
      id: "thirds-together",
      version: 2,
      role: "checkpoint",
      prompt:
        "Give every note of this riff a second note a 3rd above it, in the key. Start the notes together with a comma. You can stack each pair in brackets, so `n` 0 becomes `[0,2]`, or put a comma between the two whole phrases. Keep the note lengths and the rest.",
      // Building a 3rd in the key (I01), each one major or minor as the key gives it (I02). The `,` is the code
      // that plays them together, not a judgement of consonance: I05 is hear-the-pull's (review finding F-01).
      skills: [
        { skill: "I01", w: 0.7 },
        { skill: "I02", w: 0.3 },
      ],
      hints: null,
      code: { starter: deg(`⟪${RIFF}⟫`) },
      reference: { solutions: [deg(THIRDS)], bars: 2 },
      // The pitch classes of each pair, and the size of the pair: the two notes 3 or 4 half steps apart, read from the
      // lower one. Together they say "a 3rd above the riff's note": with the riff's note and its 3rd as the only pitch
      // classes, 3 or 4 half steps apart can only put the 3rd on top (E3 under C4 is a 6th below; E5 over C4 a 10th).
      // The order inside the brackets is free: `[2,0]` sounds the same as `[0,2]`.
      matcher: {
        m: "all",
        of: [
          {
            m: "events",
            pitch: "octave-free",
            rhythm: "onsets+durations",
            durations: true,
            soundingVoices: "anyTrack",
          },
          {
            m: "rubric",
            rules: [
              {
                id: "a-third-above",
                label: "Each pair is a 3rd, 3 or 4 half steps",
                required: true,
                skills: ["I01"],
                rule: "custom",
                fn: "stack-intervals",
                params: { semitones: [3, 4], miniPair: "every" },
              },
            ],
          },
        ],
      },
      constraints: [{ c: "must-use", tool: "tb.mini.stack", feedback: "code.must-use" }],
      // The catalog names the tool by its card ("stack"); say what to type.
      feedbackText: {
        "code.must-use":
          "Put a comma between the two notes in each pair or between the two phrases in one pattern.",
        "melody.wrong-degree":
          "Bar {bar}, beat {beatLabel} has degree {got}. Check both notes of the pair. Keep the riff and count up two steps in the key.",
        "rubric.unmet":
          "{label}: {detail}. Keep the riff's note where it is and put the second note the next-but-one step up, in the same octave: `n` 0 becomes `[0,2]`.",
      },
      target: { audible: true, showRoll: true },
      tests: [
        { name: "reference", response: { code: deg(THIRDS) }, expect: "pass" },
        {
          name: "the two voices stacked with one comma",
          response: { code: deg("<[0 1 2 0] [3 2 1 ~]>, <[2 3 4 2] [5 4 3 ~]>") },
          expect: "pass",
        },
        {
          name: "each pair written top down",
          response: { code: deg("<[[2,0] [3,1] [4,2] [2,0]] [[5,3] [4,2] [3,1] ~]>") },
          expect: "pass",
        },
        {
          name: "in note names, with spaces after the commas",
          response: {
            code: `${TEMPO}mel: note("<[[c4, e4] [d4, f4] [e4, g4] [c4, e4]] [[f4, a4] [e4, g4] [d4, f4] ~]>").s("piano")`,
          },
          expect: "pass",
        },
        {
          // Review finding (theory-c A1): the same letters an octave apart are a 10th, a compound interval the
          // course names in U12; the brief asks for a 3rd.
          name: "the upper voice an octave higher, a 10th",
          response: { code: deg("<[[0,9] [1,10] [2,11] [0,9]] [[3,12] [2,11] [1,10] ~]>") },
          expect: "fail",
          feedback: ["rubric.unmet"],
        },
        {
          // Review finding (theory-c A1): E3 under C4 has the right letters but is a 6th below, not a 3rd above.
          name: "the second note a 6th below",
          response: { code: deg("<[[0,-5] [1,-4] [2,-3] [0,-5]] [[3,-2] [2,-3] [1,-4] ~]>") },
          expect: "fail",
          feedback: ["rubric.unmet"],
        },
        {
          name: "unchanged",
          response: { code: deg(RIFF) },
          expect: "fail",
          feedback: ["code.unchanged"],
        },
        {
          name: "a 2nd above instead of a 3rd",
          response: { code: deg("<[[0,1] [1,2] [2,3] [0,1]] [[3,4] [2,3] [1,2] ~]>") },
          expect: "fail",
          feedback: ["melody.wrong-degree"],
        },
        {
          name: "a second line a 3rd above, not played together with a comma",
          response: { code: `${TEMPO}${line("mel", RIFF)}\n${line("vox", "<[2 3 4 2] [5 4 3 ~]>")}` },
          expect: "fail",
          feedback: ["code.must-use"],
        },
      ],
    },
    {
      kind: "all",
      id: "hear-the-pull",
      version: 1,
      role: "checkpoint",
      prompt:
        "Two phrases in C major, then two in F major, each four pairs of notes played at once. In each key one phrase blends all the way; in the other a pair pulls, then lets go into a pair at rest. Pick that phrase, then name the pair that pulls.",
      // I05 first: the server credits the item to its first skill. Naming the pair that pulls is the tritone
      // again (I03), in a second key.
      skills: [
        { skill: "I05", w: 0.8 },
        { skill: "I03", w: 0.2 },
      ],
      hints: null,
      tests: [],
      parts: [
        whichPhrase("pull-in-c", C_MAJOR, "C major", C_REST, C_PULL, 2),
        whichPair(
          "pair-in-c",
          C_MAJOR,
          "C major",
          [
            { id: "c-g", label: "C and G" },
            { id: "d-f", label: "D and F" },
            { id: "b-d", label: "B and D" },
            { id: "b-f", label: "B and F" },
            { id: "c-e", label: "C and E" },
          ],
          "b-f",
          [
            { name: "B and F, the tritone", response: { answer: { choice: ["b-f"] } }, expect: "pass" },
            {
              name: "B and D: the other phrase's pair, a 3rd",
              response: { answer: { choice: ["b-d"] } },
              expect: "fail",
              feedback: ["id.wrong"],
            },
            {
              name: "C and E: the pair it lets go into",
              response: { answer: { choice: ["c-e"] } },
              expect: "fail",
              feedback: ["id.wrong"],
            },
            {
              name: "C and G: the open 5th",
              response: { answer: { choice: ["c-g"] } },
              expect: "fail",
              feedback: ["id.wrong"],
            },
          ],
        ),
        whichPhrase("pull-in-f", F_MAJOR, "F major", F_PULL, F_REST, 1),
        whichPair(
          "pair-in-f",
          F_MAJOR,
          "F major",
          [
            { id: "f-c", label: "F and C" },
            { id: "g-bb", label: "G and B♭" },
            { id: "e-g", label: "E and G" },
            { id: "e-bb", label: "E and B♭" },
            { id: "f-a", label: "F and A" },
          ],
          "e-bb",
          [
            {
              name: "E and B♭, the tritone of F",
              response: { answer: { choice: ["e-bb"] } },
              expect: "pass",
            },
            {
              name: "E and G: the other phrase's pair, a 3rd",
              response: { answer: { choice: ["e-g"] } },
              expect: "fail",
              feedback: ["id.wrong"],
            },
            {
              name: "F and A: the pair it lets go into",
              response: { answer: { choice: ["f-a"] } },
              expect: "fail",
              feedback: ["id.wrong"],
            },
            {
              name: "G and B♭: a 3rd with the flat in it",
              response: { answer: { choice: ["g-bb"] } },
              expect: "fail",
              feedback: ["id.wrong"],
            },
          ],
        ),
      ],
    },
  ],
  recipe: {
    items: [12, 16],
    perSkillMin: 2,
    families: {
      I02: ["fam.int.spell"],
      I03: ["fam.int.spell"],
      E06: ["fam.int.in-key"],
    },
  },
  make: {
    kind: "code-make",
    id: "checkpoint-duet",
    version: 3,
    role: "checkpoint",
    title: "Two voices",
    prompt:
      "Play this line and imagine a second voice. Add yours in the same pattern. Use a comma to start two different pitches together at least once. Try letting a 2nd open into a 3rd. Keep the change only if it suits your line.",
    // Two voices at a distance, written by the learner: I01. Its one required rule is that notes play together
    // with `,`, which says nothing of consonance, so it no longer counts for I05 (review finding F-01).
    skills: [{ skill: "I01", w: 1 }],
    hints: null,
    key: { tonic: "C", mode: "major" },
    bpm: BPM,
    code: { starter: deg(MAKE_MEL) },
    bars: [2, 4],
    saveAs: "sketch",
    feedbackText: { "rubric.unmet": "{detail}" },
    rubric: [
      {
        id: "together",
        label: "Two different pitches start together with a comma in one pattern",
        required: true,
        skills: ["I01"],
        rule: "custom",
        fn: "stack-intervals",
        params: { miniPair: "some" },
      },
      {
        id: "named-distance",
        label: "`.transpose()` used with an interval name in quotes",
        required: false,
        skills: ["I02"],
        rule: "uses",
        tool: "tb.transpose.interval",
      },
      {
        id: "five-notes",
        label: "At least five different pitches on the line with the pair",
        required: false,
        skills: ["I01"],
        rule: "custom",
        fn: "stack-intervals",
        params: { miniPair: "some", minDistinct: 5 },
      },
    ],
    tests: [
      {
        name: "two lines, nothing played together with `,`",
        response: { code: TWO_LINES },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "minimal: the two lines stacked with one comma",
        response: { code: deg(`${MAKE_MEL}, ${MAKE_VOX}`) },
        expect: "pass",
      },
      {
        name: "beyond the brief: 3rds, then 6ths, and a bass line moved down with a named distance",
        response: {
          code: `${TEMPO}${line("mel", "<[[0,2] [2,4] [4,6] [2,4]] [[3,8] [2,7] [0,2] ~]>")}\nbass: note("<c3 f3>").transpose("-8P").s("ebass").lpf(800)`,
        },
        expect: "pass",
      },
      {
        name: "starter, one voice only",
        response: { code: deg(MAKE_MEL) },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
    ],
  },
});
export default checkpoint;
