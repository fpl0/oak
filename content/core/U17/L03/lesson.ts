// U17.L03 Hearing Key Changes. You hear a key change before you can name it: home has moved. Three questions
// find it. Does the old do still sound like home at the end? In which bar did the first new note arrive? Was
// there a door (a shared chord, then the new key's V) or did the music just lift? The hook is the phrase of
// Pivot Chords bent another way: the same door, Am, then E7, and A minor is home (the relative minor, U10.L02,
// now arrived at instead of started in). What the learner has: the move through a pivot chord (U17.L01), the
// lift with no door and its two sizes (U17.L02), applied dominants found by ear (U15.L06), the minor's major V
// (U10.L06), sections with one `arrange()` per track and the key plan after it (U09.L02, U17.L02). Not yet:
// naming the new key by ear and writing a tune down through the change (U17.L04). Spec: content/specs/U17.md.
//
// How it is graded (AUTHORING §19.7): "where" is the drill `fam.har.modulation` at level 1 (`bar-buttons`: no
// key change, or the bar where the new key begins), seeded here; "how" is three fixed items, each a `choice`
// among no key change, a pivot chord and a direct lift (the ids of `KEY_CHANGE_OPTIONS`). The sung step is
// never graded and never gates; Quiet mode names the note instead. The Make's one required rule is
// `modulation` to the relative minor with `cadence` and `requireTrio`. The bridge has a moving tune and bass,
// ending with A minor's V going to Am. The starter's bridge only starts on Am and stays in C, and fails, as does a key plan
// in A minor over the starter's Am Dm G C (corrections pass: the plan alone used to pass).
import {
  type Choice,
  defineLesson,
  type HintLadder,
  type IdentifyEx,
  type KeySpec,
  type SingEx,
} from "@oak/content-kit";

const BPM = 92;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

const C_MAJOR: KeySpec = { tonic: "C", mode: "major" };
const G_MAJOR: KeySpec = { tonic: "G", mode: "major" };

/** One string drives the chords and the bass (U08.L04): change the chords once and the bass follows. */
const changes = (form: string) => `const changes = "${form}"\n`;
const CHORDS = 'chords: chord(changes).anchor("a4").voicing().s("rhodes").gain(.6)';
/** The root of every chord, low on the upright: the voicing above does not always put it lowest. */
const BASS = 'bass: chord(changes).rootNotes(2).s("upright")';
const mel = (pattern: string, scale: string) => `mel: n("${pattern}").scale("${scale}").s("piano")`;
const loop = (form: string, ...lines: string[]) => code(changes(form), CHORDS, BASS, ...lines);

/**
 * The hook: C Am F G, C Am, then E7 and Am. The tune: G E G | E C | A F A | G | G E G | E C, then the end of
 * a phrase read in A harmonic minor, 5 7 5 | 1' (E G♯ E | A). One new note, G♯ in bar 7, and A is home.
 */
const HOOK = loop(
  "<C Am F G C Am E7 Am>",
  mel(
    "<[4 ~ 2 4] [2 ~ 0 ~] [5 ~ 3 5] [4 ~ ~ ~] [4 ~ 2 4] [2 ~ 0 ~] [4 ~ 6 4] [7 ~ ~ ~]>",
    "<C5:major!6 A4:harmonic:minor!2>",
  ),
);

/** S1: the chorus of Truck-Driver, lifted from C to D at bar 5 with no door. */
const LIFT = code(
  'chords: chord("<C G Am F D A Bm G>").anchor("a4").voicing().struct("x*4").s("piano").gain(.6)',
  'bass: n("<0 4 5 3>").struct("x ~ x x").scale("<C2:major!4 D2:major!4>").s("ebass").lpf(700)',
  mel("<[4 ~ 4 5] [4 ~ 1 ~] [5 ~ 5 7] [7 ~ 5 ~]>", "<C5:major!4 D5:major!4>"),
);

// S2 and S5. Every comparison uses a four-voice Rhodes, one root per bar and the same
// attack pattern in the tune. A change of register or the number of notes in a voicing
// must not signal the answer before the learner has a chance to hear the cadence.
const VOICINGS = {
  C: "e3,g3,c4,g4",
  Am: "e3,a3,c4,e4",
  F: "f3,c4,f4,a4",
  G: "d3,g3,b3,g4",
  Dm: "f3,d4,f4,a4",
  D7: "d3,a3,c4,f#4",
  E7: "e3,b3,d4,g#4",
  G7: "f3,b3,d4,g4",
  Db: "db3,ab3,db4,f4",
  Bbm: "f3,bb3,db4,f4",
  Ab7: "gb3,c4,eb4,ab4",
} as const;
const verse = (harmony: (keyof typeof VOICINGS)[], tune: string) =>
  code(
    `chords: note("<${harmony.map((name) => `[${VOICINGS[name]}]`).join(" ")}>").s("rhodes").gain(.65)`,
    `bass: chord("<${harmony.join(" ")}>").rootNotes(2).s("upright")`,
    `mel: note("<${tune}>").s("piano")`,
  );
const OPENING = "[e5 ~ g5 e5] [c5 ~ e5 ~] [f5 ~ a5 f5]";
const VERSE_FOUR = `${OPENING} [g5 ~ ~ ~]`;
const FIRST_SIX = `${VERSE_FOUR} [e5 ~ g5 e5] [c5 ~ e5 ~]`;
const FOUR_BARS = verse(["C", "Am", "F", "G"], VERSE_FOUR);
const PIVOT_TO_G = verse(
  ["C", "Am", "F", "G", "C", "Am", "D7", "G"],
  `${FIRST_SIX} [d5 ~ f#5 d5] [g5 ~ ~ ~]`,
);
const HOME_IN_C = verse(["C", "Am", "F", "G", "C", "Am", "G7", "C"], `${FIRST_SIX} [b4 ~ d5 b4] [c5 ~ ~ ~]`);

// S5. Each phrase closes with a dominant seventh and its tonic. Track what came before them.
const VISIT = verse(
  ["C", "Am", "F", "G", "D7", "G", "G7", "C"],
  `${VERSE_FOUR} [f#5 ~ a5 f#5] [g5 ~ b5 ~] [b5 ~ d6 b5] [c6 ~ ~ ~]`,
);
const INTO_MINOR = verse(
  ["C", "Am", "F", "Dm", "E7", "Am", "E7", "Am"],
  `${OPENING} [d5 ~ ~ ~] [g#5 ~ b5 g#5] [a5 ~ c6 ~] [g#5 ~ b5 g#5] [a5 ~ ~ ~]`,
);
const HALF_LIFT = verse(
  ["C", "Am", "F", "G", "Db", "Bbm", "Ab7", "Db"],
  `${VERSE_FOUR} [f5 ~ ab5 f5] [db5 ~ f5 ~] [c5 ~ eb5 c5] [db5 ~ ~ ~]`,
);

/** "How did it get there?": the three answers, with the ids of `KEY_CHANGE_OPTIONS`. */
const HOW: Choice[] = [
  { id: "none", label: "No key change" },
  { id: "pivot", label: "Through a pivot chord" },
  { id: "direct", label: "Direct: it lifts with no door" },
];

const howHints = (): HintLadder => [
  {
    text: "Compare the first and last bass notes. Which note could you keep singing after the last chord stops?",
  },
  {
    text: "If home moved, check bar 4. Did the band use a chord that fits both keys, or jump straight into new notes in bar 5?",
  },
  {
    text: "Slow it down. Does the second half repeat a cadence in minor, move the opening up a half step or wind its way back to C?",
    replay: { rate: 0.75 },
  },
  "auto",
];
/**
 * A wrong answer gets the three questions again, never the answer (contracts §5.3: rung 0 says where and what to
 * listen for). The hint ladder narrows them, and the reveal gives the answer.
 */
const HOW_AGAIN =
  "Compare the first and last bass notes. If home moved, listen to the join between bars 4 and 5. Does a shared chord lead you in, or does the opening return higher?";
const howPart = (id: string, prompt: string, stimulus: string, answer: string): IdentifyEx => ({
  kind: "identify",
  id,
  version: 4,
  role: "check",
  prompt,
  skills: [
    { skill: "E13", w: 0.7 },
    { skill: "H14", w: 0.3 },
  ],
  hints: howHints(),
  stimulus: { src: "code", code: stimulus, bars: 8, showCode: false },
  cue: { context: "none", countInBars: 1, click: false, replays: -1 },
  answer: { ui: "choice", options: HOW },
  correct: { choice: [answer] },
  // The catalog's `id.wrong` names the option ids and the answer ("That was pivot, not none").
  feedbackText: { "id.wrong": HOW_AGAIN },
  tests: [
    { name: answer, response: { answer: { choice: [answer] } }, expect: "pass" },
    ...HOW.filter((o) => o.id !== answer).map((o) => ({
      name: o.id,
      response: { answer: { choice: [o.id] } },
      expect: "fail" as const,
      feedback: ["id.wrong" as const],
    })),
  ],
});

/** S3: do, sung before the phrase in C and after it in G. Numbers stay on screen; nothing is graded. */
const TOL = {
  cents: "learner",
  octave: "global",
  driftCompCents: 30,
  minCoverage: 0.4,
  passHitRate: 0.8,
} as const;
const singDo = (
  id: string,
  prompt: string,
  key: KeySpec,
  stimulus: string,
  bars: number,
  hints: HintLadder,
): SingEx => ({
  kind: "sing",
  id,
  version: 1,
  role: "practice",
  prompt,
  skills: [
    { skill: "E13", w: 0.6 },
    { skill: "V03", w: 0.4 },
  ],
  hints,
  key,
  // Quiet mode or no microphone: name the note instead (contracts §8.5); singing never gates.
  fallback: "identify",
  mode: "degree",
  stimulus: { src: "code", code: stimulus, bars, showCode: false },
  cue: { context: "none", countInBars: 0, click: false, replays: -1 },
  target: { from: "degrees", degrees: ["1"], rhythm: "x _ _ _" },
  labels: "syllables",
  tol: TOL,
  showTrace: "live",
  tests: [],
});

/**
 * The Make: a verse in C and a four-bar bridge that starts on Am and never leaves C (Am Dm G C, the tune in C:
 * G E G | A F A | G B G | C). Moved to A minor (Am Dm E7 Am, the key plan after `arrange()`), the same numbers
 * become E C E | F D F | E G♯ E | A.
 */
interface SongParts {
  bridge?: string;
  plan?: string;
  melBridge?: string;
  verse?: string;
  sections?: string;
}
const song = (o: SongParts = {}) => {
  const bridge = o.bridge ?? "<Am Dm G C>";
  const verse = o.verse ?? "<C Am F G>";
  const sections = o.sections ?? "[4, {r}Verse], [4, {r}Bridge]";
  const arranged = (role: string) => `arrange(${sections.replaceAll("{r}", role)})`;
  return code(
    `const chordsVerse = chord("${verse}").anchor("a4").voicing()`,
    `const chordsBridge = chord("${bridge}").anchor("a4").voicing()`,
    `const bassVerse = chord("${verse}").rootNotes(2)`,
    `const bassBridge = chord("${bridge}").rootNotes(2)`,
    'const melVerse = n("<[4 ~ 2 4] [2 ~ 0 ~] [5 ~ 3 5] [4 ~ ~ ~]>")',
    `const melBridge = n("${o.melBridge ?? "<[4 ~ 2 4] [5 ~ 3 5] [4 ~ 6 4] [7 ~ ~ ~]>"}")`,
    "",
    `chords: ${arranged("chords")}.s("rhodes").gain(.6)`,
    `bass: ${arranged("bass")}.s("upright")`,
    `mel: ${arranged("mel")}.scale("${o.plan ?? "C5:major"}").s("piano")`,
  );
};
const MAKE_STARTER = song();
const MAKE_MINIMAL = song({ bridge: "<Am Dm E7 Am>", plan: "<C5:major!4 A4:harmonic:minor!4>" });

/** Drums from the Band; chords, bass and tune are the learner's, so the rules read them (AUTHORING §8 rule 5). */
const DRUMS = { band: "band.axis-4bar", tracks: ["drums"] } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;

export default defineLesson({
  id: "U17.L03",
  version: 9,
  title: "Hearing Key Changes",
  objective:
    "I can hear whether a song has changed key, find the bar where the new key begins, and tell a move through a pivot chord from a lift.",
  key: C_MAJOR,
  meter: "4/4",
  bpm: BPM,
  introduces: ["E13"],
  practises: [],
  terms: [],
  canDo: ["cd.hear.key-change"],
  // Pop and indie take piano and electric bass for the Rhodes and the upright; the notes never change.
  flavours: {
    "flavour.pop": { sounds: { "snd.rhodes": "snd.piano", "snd.upright": "snd.ebass" } },
    "flavour.indie": { sounds: { "snd.rhodes": "snd.piano", "snd.upright": "snd.ebass" } },
  },
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Where is home now",
      minutes: 1,
      ui: { panels: ROLL, rollLabels: "note", band: DRUMS },
      example: { id: "hook", code: HOOK, bars: 8 },
      exercise: {
        kind: "listen",
        id: "where-is-home-now",
        version: 1,
        role: "practice",
        prompt:
          "Listen to both pieces. As each starts, hum its first bass note, C, the home note, and keep it in your ear. When the piece ends, hum C again. Listen for whether C still sounds like home, or like a stranger.",
        skills: [{ skill: "E13", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Hum the opening home note, then the last. Decide whether you need one scale or a pattern of scales to write each piece.",
        items: [
          {
            code: LIFT,
            caption: "Last lesson's chorus. Keep humming C past bar 4.",
            bars: 8,
          },
          {
            code: HOOK,
            caption: "A verse in C that takes a turn in bar 7.",
            bars: 8,
          },
        ],
      },
    },
    {
      id: "S2",
      kind: "compare",
      title: "Home or away",
      minutes: 0.75,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "home-or-away",
        version: 2,
        role: "practice",
        prompt:
          "The cards match for six bars. Hum C over the last chord of each. Which ending changes the home note?",
        skills: [{ skill: "E13", w: 1 }],
        hints: ladder(
          "After each card ends, sing C, the first chord's root. On one card it settles the music; on the other it pulls against it.",
          "Compare the last bass note with the first. On one card they match.",
          "Listen to bar 7 of each card: one brings in F♯, the other stays on the key's own chords.",
        ),
        stimulus: { src: "code", code: FOUR_BARS, bars: 4, showCode: false },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: {
          ui: "choice",
          layout: "audio-cards",
          options: [
            { id: "first", label: "Card 1", audio: PIVOT_TO_G, audioBars: 8 },
            { id: "second", label: "Card 2", audio: HOME_IN_C, audioBars: 8 },
          ],
        },
        correct: { choice: ["first"] },
        // The catalog's `id.wrong` names the option ids ("That was second, not first").
        feedbackText: {
          "id.wrong":
            "Not that one. Hum C from the opening and carry it to the final chord of each card: in one it settles back home, while in the other home has shifted away.",
        },
        tests: [
          { name: "card 1", response: { answer: { choice: ["first"] } }, expect: "pass" },
          {
            name: "card 2: the one that comes home",
            response: { answer: { choice: ["second"] } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
        ],
      },
    },
    {
      id: "S3",
      kind: "sing",
      title: "Sing home, twice",
      minutes: 1,
      ui: { panels: NONE },
      exercise: {
        kind: "all",
        id: "sing-home-twice",
        version: 1,
        role: "practice",
        prompt:
          "Sing do twice, one held note each time, in your own range. First: listen to the opening of the verse in C, then sing do. Second: listen to the whole verse, which moves home, then sing the new do where it ends.",
        skills: [
          { skill: "E13", w: 0.6 },
          { skill: "V03", w: 0.4 },
        ],
        hints: [
          { text: "Do is the note the music would end on if it stopped right now." },
          {
            text: "The first do is C. The second is the root of the last chord you hear, a 5th above the first.",
          },
          { text: "Hear it again, slower, and hum along before you sing.", replay: { rate: 0.75 } },
          "auto",
        ],
        fallback: "identify",
        tests: [],
        parts: [
          singDo(
            "do-in-c",
            "Listen to the opening of the verse, in C. Then sing do, 1, held, in your own range.",
            C_MAJOR,
            FOUR_BARS,
            4,
            [
              { text: "Hum the first note of the bass and keep it: that is do." },
              { text: "Do is C here, the root of the first chord." },
              { text: "Hear it again, slower, and hum along before you sing.", replay: { rate: 0.75 } },
              "auto",
            ],
          ),
          singDo(
            "do-in-g",
            "Listen to the whole verse, through its door into G. Then sing the new do, held: G is home now, so G is 1.",
            G_MAJOR,
            PIVOT_TO_G,
            8,
            [
              { text: "Hum the last note of the bass and keep it: that is the new do." },
              { text: "The new do is G, a 5th above the old one." },
              { text: "Hear it again, slower, and hum along before you sing.", replay: { rate: 0.75 } },
              "auto",
            ],
          ),
        ],
      },
    },
    {
      id: "S4",
      kind: "ear",
      earTrials: 4,
      title: "Did it change key",
      minutes: 1.5,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "did-it-change-key",
        version: 1,
        role: "check",
        prompt:
          "For each eight-bar piece, decide whether the key changes. If it does, mark the bar where the new key begins. If it does not, mark no key change. Some pieces lift by a half or a whole step; some stay home.",
        skills: [{ skill: "E13", w: 1 }],
        hints: [
          { text: "Hum the first bass note. At the end, is it still home?" },
          {
            text: "If home has moved, the new key begins at the first bar that sounds higher than the phrase before it.",
          },
          {
            text: "Hear it again, slower, and hum the bass bar by bar: the lift is the bar where your hum has to jump.",
            replay: { rate: 0.75 },
          },
          "auto",
        ],
        // Level 1: a direct lift by a half or a whole step after three to five bars, or no key change.
        stimulus: { src: "generator", family: "fam.har.modulation", level: 1 },
        cue: { context: "none", countInBars: 1, click: false, replays: -1 },
        answer: { ui: "bar-buttons", bars: 8 },
        correct: {},
        srs: [{ family: "fam.har.modulation", mode: "seed" }],
        tests: [],
      },
    },
    {
      id: "S5",
      kind: "quiz",
      title: "How did it get there",
      minutes: 1.5,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "all",
        id: "how-did-it-get-there",
        version: 2,
        role: "check",
        prompt:
          "Hum the home note as each piece begins. Check it against the last chord. If home has changed, listen again where bar 4 meets bar 5. Is there a pivot chord or a direct change?",
        skills: [
          { skill: "E13", w: 0.7 },
          { skill: "H14", w: 0.3 },
        ],
        hints: howHints(),
        tests: [],
        srs: [{ family: "fam.har.chromatic", mode: "review-if-due" }],
        parts: [
          howPart("how-1", "Piece 1.", VISIT, "none"),
          howPart("how-2", "Piece 2.", INTO_MINOR, "pivot"),
          howPart("how-3", "Piece 3.", HALF_LIFT, "direct"),
        ],
      },
    },
    {
      id: "S6",
      kind: "make",
      title: "A bridge somewhere else",
      minutes: 2.75,
      ui: { panels: ROLL, rollLabels: "note", band: DRUMS, initialPanels: ["chords", "form"] },
      exercise: {
        kind: "code-make",
        id: "a-bridge-somewhere-else",
        version: 2,
        role: "practice",
        key: C_MAJOR,
        prompt:
          "Move bars 5–8 to A minor. End `chordsBridge` and `bassBridge` with E or E7 to Am. Give `mel`'s `.scale()` four bars of C major and four of A minor: `A4:harmonic:minor` keeps bar 7's `6` (G♯) consonant with E/E7; with natural `A4:minor`, also change bar 7's `6` so G♮ will not clash with G♯.",
        skills: [{ skill: "H14", w: 1 }],
        code: { starter: MAKE_STARTER },
        bars: [8, 16],
        saveAs: "sketch",
        rubric: [
          {
            id: "bridge-in-a-minor",
            label: "The tune moves in A minor and the bridge ends on E or E7 going to Am, with bass below",
            required: true,
            // Writing the move practises H14; hearing your own bridge arrive somewhere else is this lesson's E13.
            skills: ["E13", "H14"],
            rule: "modulation",
            to: "relative",
            cadence: true,
            requireTrio: true,
          },
          {
            // Read in the key in force: in the starter's bridge G→C is a V going home, so a numeral rule would be
            // met before the learner starts. A dominant seventh in the bridge is not.
            id: "a-v7-in-the-bridge",
            label: "The bridge has a dominant seventh chord, such as E7",
            required: false,
            skills: ["H14"],
            rule: "chord-qualities",
            track: "chords",
            contains: ["7"],
            depth: "seventh",
            section: { section: "bridge" },
          },
          {
            id: "a-different-place",
            label:
              "The bridge differs from the verse in at least two ways: notes, chords, register, how busy or how loud",
            required: false,
            skills: ["F03"],
            rule: "contrast",
            a: { section: "verse" },
            b: { section: "bridge" },
            axes: ["pitch", "harmony", "register", "density", "energy"],
            minAxes: 2,
          },
        ],
        feedbackText: { "rubric.unmet": "{label} · {detail}" },
        hints: ladder(
          "The bridge needs the chord that pulls hardest into Am, the way G7 pulls into C. Which chord is that in A minor?",
          "A minor's V is built a 5th above A, and in harmonic minor it is major, with G♯. Put it in `chordsBridge` and `bassBridge` before an Am. The tune's `.scale()` needs a key plan: four bars of C major, then four of A minor.",
          'The bridge chords can go Am, Dm, E7, Am. For the tune, start `.scale("<C5:major!4` and finish it with A harmonic minor in the octave below.',
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: MAKE_STARTER },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "minimal: E7 in the bridge and a key plan",
            response: { code: MAKE_MINIMAL },
            expect: "pass",
          },
          {
            name: "the third of E7 in the bass leading up to A, with a melody in note names",
            response: {
              code: MAKE_MINIMAL.replace(
                /^bass:.*/m,
                'bass: note("<c2 a2 f2 g2 a2 d2 gs2 a2>").s("upright")',
              ).replace(/^mel:.*/m, 'mel: note("<g5 e5 a5 g5 e5 f5 [e5 ~ gs5 e5] a5>").s("piano")'),
            },
            expect: "pass",
          },
          ...["mel", "bass", "chords"].map((track) => ({
            name: `the ${track} line is missing from the change`,
            response: { code: MAKE_MINIMAL.replace(new RegExp(`^${track}:.*`, "m"), "") },
            expect: "fail" as const,
            feedback: ["rubric.unmet" as const],
          })),
          {
            name: "E7 reaches Am but the bridge leaves it again",
            response: { code: song({ bridge: "<E7 Am Dm G>", plan: "<C5:major!4 A4:harmonic:minor!4>" }) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "C major bass left under the new cadence",
            response: {
              code: MAKE_MINIMAL.replace(
                'bassBridge = chord("<Am Dm E7 Am>")',
                'bassBridge = chord("<Am Dm G C>")',
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "beyond the brief: verse twice, a new bridge tune in natural minor over E, strings",
            response: {
              code: song({
                sections: "[4, {r}Verse], [4, {r}Verse], [4, {r}Bridge]",
                bridge: "<Am F E Am>",
                melBridge: "<[2 ~ 0 2] [2 ~ 0 ~] [4 ~ 1 4] [0 ~ ~ ~]>",
                plan: "<C5:major!8 A4:minor!4>",
              }).replace('.s("rhodes").gain(.6)', '.s("strings").gain(.6)'),
            },
            expect: "pass",
          },
          {
            name: "E7 in the bridge, the tune left in C",
            response: { code: song({ bridge: "<Am Dm E7 Am>" }) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the tune's key plan in A minor, the bridge chords still Am Dm G C",
            response: { code: song({ plan: "<C5:major!4 A4:minor!4>" }) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the key plan in A harmonic minor, the bridge chords still Am Dm G C",
            response: { code: song({ plan: "<C5:major!4 A4:harmonic:minor!4>" }) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "E, not E7, before Am, and the bridge tune in natural minor",
            response: { code: song({ bridge: "<Am Dm E Am>", plan: "<C5:major!4 A4:minor!4>" }) },
            expect: "pass",
          },
          {
            name: "a lift to D instead",
            response: {
              code: song({
                bridge: "<D Bm G A>",
                plan: "<C5:major!4 D5:major!4>",
                melBridge: "<[4 ~ 2 4] [0 ~ ~ ~] [3 ~ 5 3] [4 ~ ~ ~]>",
              }),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
