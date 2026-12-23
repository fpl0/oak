// Peak first: write the complete palette before deciding where its parts sit out.
// The Make starts with bass and chords, unlike U09.L07's everything-everywhere starter.
// `carved` accepts deleted notes in place; minDiffer counts versions of the peak: a part left out, or every part kept
// with a quarter of the notes gone (Oak's call, X14). A bar moved to another place is new material and fails.
// The arc is a suggestion: starting with the peak must still pass the required rule.
import { defineLesson, type HintLadder, type RubricRule, type TestCase } from "@oak/content-kit";

const code = (...lines: string[]) => `setcpm(90/4)\n\n${lines.join("\n")}`;
const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];
const PARTS = ["perc", "bass", "chords", "mel", "vox"] as const;
type Part = (typeof PARTS)[number];
type Section = "Intro" | "Verse" | "Chorus" | "Outro";
type Parts = Record<Part, string>;
type Changes = Partial<Record<Section, Partial<Parts>>>;
const ORDER: Section[] = ["Intro", "Verse", "Chorus", "Outro"];
const CHORD_DEGREES = "<[0,2,4] [-2,0,2] [-5,-3,-1] [-1,1,3]>";
const FULL: Parts = {
  perc: 's("sh*8")',
  bass: 'note("<a1 f1 c2 g1>")',
  chords: `n("${CHORD_DEGREES}")`,
  mel: 'n("<[4 ~ 2 0] [2 ~ 0 ~] [4 2 4 ~] [1 ~ 6 ~]>")',
  vox: 'n("<[~ ~ 0 2] [~ 0 2 ~] [2 ~ ~ 4] [~ 1 ~ -1]>")',
};
const SOUND: Parts = {
  perc: ".gain(.35)",
  bass: '.s("ebass").lpf(700)',
  chords: '.scale("A3:minor").s("piano").gain(.5)',
  mel: '.scale("A4:minor").s("square").lpf(2000).gain(.5)',
  vox: '.scale("A3:minor").s("strings").gain(.4)',
};
// Chorus definitions come first so every other section visibly derives from the peak.
const song = (changes: Changes = {}, peak = FULL, order = ORDER) =>
  code(
    ...PARTS.map((part) => `const ${part}Chorus = ${changes.Chorus?.[part] ?? peak[part]}`),
    ...(["Intro", "Verse", "Outro"] as const).flatMap((section) =>
      PARTS.map((part) => `const ${part}${section} = ${changes[section]?.[part] ?? `${part}Chorus`}`),
    ),
    "",
    ...PARTS.map(
      (part) =>
        `${part}: arrange(${order.map((section) => `[4, ${part}${section}]`).join(", ")})${SOUND[part]}`,
    ),
  );
const CARVING: Changes = {
  Intro: { perc: "silence" },
  Verse: { mel: "silence", vox: "silence" },
  Outro: { perc: "silence", mel: "silence", vox: "silence" },
};
const REFERENCE = song(CARVING);
const PEAK = code(...PARTS.map((part) => `${part}: ${FULL[part]}${SOUND[part]}`));
const PEAK_FIRST = song(CARVING, FULL, ["Chorus", "Intro", "Verse", "Outro"]);
const VERSE = code(...PARTS.map((part) => `${part}: ${CARVING.Verse?.[part] ?? FULL[part]}${SOUND[part]}`));
const STARTER = song();
const MODIFY_STARTER = song(
  Object.fromEntries(
    (["Intro", "Verse", "Outro"] as const).map((section) => [
      section,
      Object.fromEntries(PARTS.map((part) => [part, `⟪${part}Chorus⟫`])),
    ]),
  ),
);
const MAKE_PEAK = { ...FULL, perc: "silence", mel: "silence", vox: "silence" };
const MAKE_STARTER = song({}, MAKE_PEAK);
// Erased eighths retain their original length; sh*4 would lengthen the remaining hits.
const ERASED = song({
  Intro: { bass: "silence", perc: 's("sh ~ ~ ~ sh ~ ~ ~")' },
  Verse: { perc: 's("sh ~ sh ~ sh ~ sh ~")' },
  Outro: { perc: 's("sh ~ ~ ~ sh ~ ~ ~")' },
});
const MASKED = song({
  Intro: { perc: 'percChorus.mask("0")' },
  Verse: { mel: 'melChorus.mask("0")', vox: 'voxChorus.mask("0")' },
  Outro: { perc: 'percChorus.mask("0")', mel: 'melChorus.mask("0")', vox: 'voxChorus.mask("0")' },
});
const DIFFERENT = song({
  Intro: { mel: "silence", vox: "silence" },
  Verse: { perc: "silence" },
  Outro: { bass: "silence", perc: "silence" },
});
const SAME_REMOVAL = song(Object.fromEntries(ORDER.map((section) => [section, { perc: "silence" }])));
const NEW_VERSE_NOTE = song({ ...CARVING, Verse: { ...CARVING.Verse, bass: 'note("<a1 f1 d2 g1>")' } });
// The chorus retains the greatest density, but no longer contains the strings heard in the intro and verse.
const THINNED_CHORUS = song({
  ...CARVING,
  Chorus: { vox: "silence" },
  Intro: { perc: "silence", vox: FULL.vox },
  Verse: { mel: "silence", vox: FULL.vox },
});
const MINIMAL = song({ Intro: { bass: "silence" }, Outro: { bass: "silence" } }, MAKE_PEAK);
const RICH = song(CARVING, { ...FULL, mel: 'n("<[0 2 4 7] [2 0 2 4] [4 2 6 4] [1 3 6 3]>")' }).replace(
  '.s("square").lpf(2000)',
  '.s("triangle").lpf(2000).room(.2)',
);

// "Clearly fewer notes" is `carved`'s own threshold (CARVED_THIN, a quarter fewer: Oak's call, kept in the rule and
// never shown as a target; W5, owner item 1).
const CARVED: RubricRule = {
  id: "carved-from-peak",
  label:
    "Hear at least two versions of the peak. One leaves out a part or plays clearly fewer notes. Keep each surviving note in its place.",
  required: true,
  skills: ["D09", "F05", "F06"],
  rule: "custom",
  fn: "carved",
  params: { minDiffer: 2, soundingVersions: true },
};
const ARC: RubricRule = {
  id: "peak-between-thinner-sections",
  label: "Suggestion: the fullest section has a thinner one before and after it",
  required: false,
  skills: ["F06"],
  rule: "custom",
  fn: "arc",
  params: {},
};
const carvingHints = () =>
  ladder(
    "Compare the parts in each section with the fullest section. Where could a sound wait, so the peak has somewhere to grow?",
    "The Intro, Verse and Outro parts choose what each instrument plays there. Keep the surviving notes in their original places.",
    "Let a sound wait through an opening section, then consider a different combination for the ending. A rest inside a pattern can also leave room.",
  );
// The two musical mistakes share a code; the fidelity pins distinguish their details.
const corrections = (): TestCase[] => [
  {
    name: "only one bar of the intro, all other sections silent",
    response: { code: REFERENCE.replace(/^\w+: .+$/gm, '$&.mask("<1 0!63>")') },
    expect: "fail",
    feedback: ["rubric.unmet"],
  },
  { name: "reference", response: { code: REFERENCE }, expect: "pass" },
  { name: "masks instead of silence", response: { code: MASKED }, expect: "pass" },
  { name: "mostly erasing notes inside parts", response: { code: ERASED }, expect: "pass" },
  { name: "different sections carved", response: { code: DIFFERENT }, expect: "pass" },
  { name: "the peak comes first", response: { code: PEAK_FIRST }, expect: "pass" },
  {
    name: "silence removes the same part everywhere",
    response: { code: SAME_REMOVAL },
    expect: "fail",
    feedback: ["rubric.unmet"],
  },
  {
    name: "a new note in the verse",
    response: { code: NEW_VERSE_NOTE },
    expect: "fail",
    feedback: ["rubric.unmet"],
  },
  {
    name: "the chorus loses a part still heard in the verse",
    response: { code: THINNED_CHORUS },
    expect: "fail",
    feedback: ["rubric.unmet"],
  },
];
const ROLL = { roll: true, staff: false, keyboard: false } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;
const DRUMS = { band: "band.aeolian-4bar", tracks: ["drums"], feel: "straight" } as const;

export default defineLesson({
  id: "A2.L08",
  version: 6,
  title: "Peak First",
  objective: "Write the fullest section first, then make every other section by taking parts away.",
  key: { tonic: "A", mode: "minor" },
  meter: "4/4",
  bpm: 90,
  introduces: [],
  practises: ["D09", "F05", "F06"],
  terms: [{ id: "term.dramatic-arc", step: "S5" }],
  canDo: ["cd.compose.peak-first"],
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Start with everything",
      // 4 + 16 bars at 90 BPM is 53 s of listening: 1.25 minutes keeps it under 85 % of the step (X14 integration).
      minutes: 1.25,
      ui: { panels: ROLL, band: DRUMS },
      exercise: {
        kind: "listen",
        id: "hear-the-peak",
        version: 2,
        role: "practice",
        prompt:
          "Hear four bars with all five parts. Then count the song in four-bar sections. Which parts wait to enter? Where do all five first play together?",
        skills: [{ skill: "D09", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Rebuild the four sections in your head. When did the shaker enter? Where did the tune disappear? Check each section against its lines in the code.",
        items: [
          { code: PEAK, caption: "The complete palette together.", bars: 4 },
          { code: REFERENCE, caption: "The same palette spread across a song.", bars: 16 },
        ],
      },
    },
    {
      id: "S2",
      kind: "predict",
      title: "Count the verse",
      minutes: 0.5,
      ui: { panels: NONE },
      exercise: {
        kind: "predict",
        id: "count-verse-parts",
        version: 1,
        role: "practice",
        prompt:
          "Predict how many labelled parts play in this verse, then enter the number. Count a line only if it sounds; this example plays without the Band.",
        skills: [{ skill: "D09", w: 1 }],
        hints: null,
        tests: [],
        code: VERSE,
        bars: 4,
        mode: "count",
        correct: 3,
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "Find the omission",
      minutes: 1,
      ui: { panels: ROLL, band: DRUMS, initialPanels: ["form"] },
      exercise: {
        kind: "run-investigate",
        id: "find-the-missing-part",
        version: 1,
        role: "practice",
        prompt:
          "Find which of your labelled parts plays in the chorus but sits out the intro. Pick its line below; the Band's drums play throughout.",
        skills: [{ skill: "D09", w: 1 }],
        code: { starter: REFERENCE },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "Which labelled part was taken out of the intro?",
            options: [
              { id: "perc", label: "perc" },
              { id: "bass", label: "bass" },
              { id: "chords", label: "chords" },
            ],
            correct: ["perc"],
          },
        ],
        hints: ladder(
          "Compare the opening with the fullest section. Which sound waits until later?",
          "Follow the Intro part for each offered line, then compare it with that line's Chorus part.",
          "A part with no notes in the intro leaves an empty row on the roll there, even while the Band plays.",
        ),
        feedbackText: {
          "investigate.wrong":
            "That part still sounds in the intro. Compare its row in bars 1–4 with bars 9–12, and look for the row that is empty only in the opening.",
        },
        tests: [
          { name: "the omitted part", response: { answer: { choice: ["perc"] } }, expect: "pass" },
          {
            name: "the bass still playing",
            response: { answer: { choice: ["bass"] } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "modify",
      title: "Carve from the peak",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL, band: DRUMS, initialPanels: ["form"] },
      exercise: {
        kind: "code-modify",
        id: "carve-the-sections",
        // 2 (W5, owner item 1): the label and the Done-when line drop "a quarter of the notes".
        version: 3,
        role: "check",
        prompt:
          "Make the intro, verse and outro from the chorus by taking parts or notes away, using silence or a mask. Leave music in at least two sections and keep the chorus full. Done when at least one section leaves out a part or plays clearly fewer notes, and none plays a note the chorus does not play at that place.",
        skills: [
          { skill: "D09", w: 0.5 },
          { skill: "F05", w: 0.5 },
        ],
        code: { starter: MODIFY_STARTER },
        reference: { solutions: [REFERENCE], bars: 16 },
        matcher: { m: "rubric", rules: [CARVED] },
        target: { audible: true, showRoll: false },
        hints: carvingHints(),
        feedbackText: {
          "rubric.unmet":
            "{label}: {detail}. Compare what plays in each section with the fullest section, listening for what remains.",
        },
        tests: [
          ...corrections(),
          {
            name: "unchanged starter",
            response: { code: STARTER },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
        ],
      },
    },
    {
      id: "S5",
      kind: "compare",
      title: "Place the peak",
      minutes: 1.75,
      ui: { panels: NONE, band: DRUMS },
      exercise: {
        kind: "identify",
        id: "hear-the-build",
        version: 1,
        role: "practice",
        prompt:
          "Listen to both 16-bar songs. Each uses the same four sections. Which saves the fullest section for later, then thins out again?",
        skills: [{ skill: "F06", w: 1 }],
        stimulus: { src: "code", code: REFERENCE, bars: 16, showCode: false },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: {
          ui: "choice",
          layout: "audio-cards",
          options: [
            { id: "build", label: "Version A", audio: REFERENCE, audioBars: 16 },
            { id: "first", label: "Version B", audio: PEAK_FIRST, audioBars: 16 },
          ],
        },
        correct: { choice: ["build"] },
        hints: ladder(
          "Follow how full each version feels from beginning to end. Where does it reach its busiest moment?",
          "Listen to the opening, then the section where every part plays. Does the opening leave somewhere to grow?",
          "Listen to what comes after the fullest moment as well as what leads into it.",
        ),
        feedbackText: {
          "id.wrong":
            "That version opens with every part. Compare the openings again and follow where the fullest moment arrives.",
        },
        tests: [
          { name: "build and fall", response: { answer: { choice: ["build"] } }, expect: "pass" },
          {
            name: "peak at the start",
            response: { answer: { choice: ["first"] } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "make",
      title: "Your fullest moment",
      minutes: 2.75,
      ui: { panels: ROLL, band: DRUMS, initialPanels: ["form"] },
      exercise: {
        kind: "code-make",
        id: "write-your-peak",
        // 2 (W5, owner item 1): the label and the Done-when line drop "a quarter of the notes".
        version: 3,
        role: "practice",
        prompt:
          "Write your own fullest section in the Chorus parts, then make the intro, verse and outro by taking parts or notes away. Leave music in at least two sections. Keep surviving notes in their places. Let one section leave out a part or play clearly fewer notes.",
        skills: [
          { skill: "D09", w: 0.5 },
          { skill: "F06", w: 0.5 },
        ],
        code: { starter: MAKE_STARTER },
        bars: [16, 16],
        saveAs: "sketch",
        rubric: [CARVED, ARC],
        hints: ladder(
          "Start with what you want the fullest moment to sound like. Which of its sounds could wait elsewhere?",
          "Write the Chorus parts before changing the Intro, Verse and Outro parts. Each later choice comes from that palette.",
          "Keep a surviving note's length and place when replacing neighbouring notes with rests. Let some sections leave out a whole sound too.",
        ),
        feedbackText: {
          "rubric.unmet":
            "{label}: {detail}. Compare what plays in each section with the fullest section, listening for what remains.",
        },
        tests: [
          ...corrections(),
          {
            name: "unchanged Make starter",
            response: { code: MAKE_STARTER },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "minimal bass and chords", response: { code: MINIMAL }, expect: "pass" },
          { name: "beyond the brief with a new tune and sound", response: { code: RICH }, expect: "pass" },
        ],
      },
    },
  ],
});
