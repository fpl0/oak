// U16.L03 ♭III & Minor Plagal. ♭III is the last of the four chords a major key borrows from the minor key on
// the same home note: E♭ in C, a major chord on the lowered 3rd. It is C minor's home chord (C E♭ G) with its
// root stepped down to B♭, and I–♭III–IV is three major chords climbing, the sound of riff rock and sixties
// soul. Seen side by side, iv, ♭VI, ♭VII and ♭III are C minor's chords inside a C major song: that mixing is
// modal mixture. And iv falling to I at the end of a phrase is the plagal cadence the learner knows (U06.L07)
// with a minor IV. What the learner has: iv (U16.L01), ♭VI and ♭VII (U16.L02), the minor key's own triads,
// where all four live (U10.L04), the plagal cadence (U06.L07), the chromatic step strings `2b`, `5b`, `6b`
// (U15.L01). Not yet: borrowing in a minor key (U16.L04), borrowed chords under a known tune and found by ear
// (U16.L05). Spec: content/specs/U16.md.
//
// How it is graded (AUTHORING §17, §19.6): the Play from the page step writes `changes` by name from a lead
// sheet with the numerals in the prompt and is graded as chords, pitch classes and lowest note per onset
// (`pcset`, `bass: true`), and the tune's bar 2, left out of the starter and read off the staff with its C♮, note
// for note (`events`); numerals are an `rn-palette` with `allow: ["triads", "borrowed"]`, read by degree,
// chroma and quality (`iii` for ♭III is `harmony.rn-degree`, `IV` for iv `harmony.rn-case`); the ear step is
// four fixed endings with a three-way choice (`fam.har.cadence` has no minor plagal category). The Make's one
// required rule is `contains-rn` with `bIII`: the starter has none, a loop with the key's own E minor fails.
import {
  defineLesson,
  type HintLadder,
  type IdentifyEx,
  type KeySpec,
  type LeadSheetSpec,
} from "@oak/content-kit";

const BPM = 100;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

const C: KeySpec = { tonic: "C", mode: "major" };
const D: KeySpec = { tonic: "D", mode: "major" };
const F: KeySpec = { tonic: "F", mode: "major" };
const G: KeySpec = { tonic: "G", mode: "major" };

/** One string drives the chords and the bass (U08.L04): change the chords once and the bass follows. */
const changes = (form: string) => `const changes = "${form}"\n`;
/** Organ stabs in 3 + 3 + 2, the riff-rock and soul push. */
const CHORDS =
  'chords: chord(changes).dict("triads").anchor("e4").mode("below").voicing().struct("x ~ ~ x ~ ~ x ~").s("organ").gain(.5)';
const BASS = 'bass: chord(changes).rootNotes(2).s("ebass").lpf(700)';
const mel = (pattern: string, scale = "C4:major") => `mel: n("${pattern}").scale("${scale}").s("crunch")`;
const loop = (form: string, ...lines: string[]) => code(changes(form), CHORDS, BASS, ...lines);
/** One chord a bar, held: the graded steps read (and report) each chord once. */
const HELD = 'chords: chord(changes).dict("triads").anchor("e4").mode("below").voicing().s("organ").gain(.5)';
const held = (form: string, ...lines: string[]) => code(changes(form), HELD, BASS, ...lines);

/**
 * The opening riffs: G, the note C major and E♭ major share, opens bars 1 and 2; B (`6`) passes over the key's own
 * E minor in `HOOK_PLAIN`, while B♭ (`6b`, ♭7) passes over the borrowed E♭ in `HOOK_BORROWED`.
 */
const HOOK_PLAIN = loop("<C Em F C>", mel("<[4 ~ 4 2] [4 ~ 6 4] [5 ~ 5 3] [4 ~ ~ ~]>"));
const HOOK_BORROWED = loop("<C Eb F C>", mel("<[4 ~ 4 2] [4 ~ 6b 4] [5 ~ 5 3] [4 ~ ~ ~]>"));

/** S2: C minor, then E♭ major. */
const CM_THEN_EB = code('chords: note("<[c4,eb4,g4] [bb3,eb4,g4]>").s("organ")');
/** S3: home, ♭III, IV and iv, one held chord a bar. */
const FOUR_CHORDS = held("<C Eb F Fm>");

/**
 * S4, Play from the page: four bars in D major whose tune is the hook's shape (5 ♭7 5 over ♭III, ♭6 over iv).
 * In D, ♭III is F, IV is G and iv is G minor: three white-key roots. Engraved: A A F♯ | A C♮ A | B B G | B♭ B♭ G.
 * The starter leaves bar 2 of the tune out (a rest bar): A, a rest, C♮, A is read off the staff, the natural
 * sign against the key signature's C♯ with it.
 */
const TUNE_BAR_2 = "[4 ~ 6b 4]";
const tune = (bar2: string) => mel(`<[4 ~ 4 2] ${bar2} [5 ~ 5 3] [5b ~ 5b 3]>`, "D4:major");
const PAGE_TUNE = tune(TUNE_BAR_2);
const page = (form: string, bar2 = TUNE_BAR_2) => held(form, tune(bar2));
const PAGE_STARTER = page("<⟪D D D D⟫>", "⟪~⟫");
const PAGE_SOLUTION = page("<D F G Gm>");
/** The lead sheet: the tune and only bar 1's symbol (the starter already holds it); the rest would give it away. */
const LEAD_SHEET: LeadSheetSpec = {
  melody: "mel",
  chords: { chart: [{ bar: 1, beat: 1, symbol: "D" }] },
  title: "Four bars in D",
};

/** S5: the four chords again, in G major, read as numerals. */
const NUMBER_IT = held("<G Bb C Cm>");

/** S6: an ending heard and not seen: a bar of home, the chord before it, home again. */
const ENDING_OPTIONS = [
  { id: "authentic", label: "V to I, authentic" },
  { id: "plagal", label: "IV to I, major plagal" },
  { id: "minor-plagal", label: "iv to I, minor plagal" },
];
type Ending = "authentic" | "plagal" | "minor-plagal";
/**
 * A wrong answer gets a listening direction, never the answer (contracts §5.3: rung 0 says where and what to listen
 * for). The hint ladder then says what each close does, and the reveal gives the answer.
 */
const LISTEN_AGAIN =
  "Follow the highest organ note into the last chord. Does it rise into home or fall into the fifth? If it falls, how far?";
const endingHints = (): HintLadder =>
  ladder(
    "Sing the highest note of each chord, one note per bar.",
    "In these endings, V rises from the leading note to home. Both kinds of IV descend to the fifth.",
    "On top, la falls a whole step to sol from IV. From iv, the lowered la falls only a half step.",
  );
const OTHER: Record<Ending, Ending> = {
  authentic: "plagal",
  plagal: "minor-plagal",
  "minor-plagal": "plagal",
};
// Exact three-part voicings keep the cadence in the top voice and the bass on roots.
const ending = (
  id: string,
  prompt: string,
  key: KeySpec,
  form: string,
  home: string,
  approach: string,
  answer: Ending,
): IdentifyEx => ({
  kind: "identify",
  id,
  version: 3,
  role: "check",
  key,
  prompt,
  skills: [
    { skill: "H13", w: 0.6 },
    { skill: "H03", w: 0.4 },
  ],
  hints: endingHints(),
  stimulus: {
    src: "code",
    code: close(form, home, approach),
    bars: 3,
    showCode: false,
  },
  cue: { context: "none", countInBars: 0, click: false, replays: -1 },
  answer: { ui: "choice", options: ENDING_OPTIONS },
  correct: { choice: [answer] },
  feedbackText: { "id.wrong": LISTEN_AGAIN },
  tests: [
    { name: answer, response: { answer: { choice: [answer] } }, expect: "pass" },
    {
      name: `heard as ${OTHER[answer]}`,
      response: { answer: { choice: [OTHER[answer]] } },
      expect: "fail",
      feedback: ["id.wrong"],
    },
  ],
});

/**
 * The Make: a two-chord riff, C and F, that keeps to 1, 2 and 5 (C, D, G): none of them sits a half step above a
 * note of C, F, E♭, A♭, B♭ or F minor, so any chord of the minor side can go under it.
 */
const RIFF = mel("<[7 ~ ~ 4 ~ ~ 8 7] [4 ~ ~ 8 ~ ~ 7 ~]>");
const MAKE_STARTER = loop("<C F C F>", RIFF);
const MAKE_MINIMAL = loop("<C Eb F Fm>", RIFF);

/** Drums from the Band; chords and bass are the learner's, so the rules read them (AUTHORING §8 rule 5). */
const DRUMS = { band: "band.axis-4bar", tracks: ["drums"] } as const;
const DRUMS_STRAIGHT = { band: "band.axis-4bar", tracks: ["drums"], feel: "straight" } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;
const LEAD = { roll: false, staff: "lead", keyboard: false } as const;

const close = (form: string, home: string, approach: string) =>
  code(
    `chords: note("<[${home}] [${approach}] [${home}]>").s("organ")`,
    `bass: chord("${form}").rootNotes(2).s("ebass").lpf(700)`,
  );

export default defineLesson({
  id: "U16.L03",
  version: 10,
  title: "♭III & Minor Plagal",
  objective:
    "I can use ♭III beside iv, ♭VI and ♭VII, name all four as C minor's chords, and hear iv close into I.",
  key: C,
  meter: "4/4",
  bpm: BPM,
  introduces: [],
  practises: ["H13"],
  terms: [{ id: "term.modal-mixture", step: "S3" }],
  canDo: ["cd.write.borrowed-chords"],
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Three chords climbing",
      minutes: 0.75,
      ui: { panels: ROLL, rollLabels: "degree", band: DRUMS_STRAIGHT },
      example: { id: "hook", code: HOOK_BORROWED, bars: 4 },
      exercise: {
        kind: "listen",
        id: "three-chords-climbing",
        version: 3,
        role: "practice",
        prompt:
          "Compare the second bar of these four-bar riffs. Listen for the bass note that changes, then for the guitar’s answer on beat three.",
        skills: [{ skill: "H13", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Hum the bass change. Now sing the three guitar notes above it. Check how a flat on one number changes the middle note.",
        items: [
          {
            code: HOOK_PLAIN,
            caption: "Riff 1. Find the second bass note.",
            bars: 4,
          },
          {
            code: HOOK_BORROWED,
            caption: "Riff 2. Compare the same spot.",
            bars: 4,
          },
        ],
      },
    },
    {
      id: "S2",
      kind: "predict",
      title: "Step the root down",
      minutes: 0.5,
      ui: { panels: NONE },
      exercise: {
        kind: "predict",
        id: "step-the-root-down",
        version: 2,
        role: "practice",
        prompt:
          "Start on C minor. E♭ and G stay still while C drops a whole step to B♭. Which chord will that make? Choose, then sing the moving voice as you listen.",
        skills: [{ skill: "H13", w: 1 }],
        hints: null,
        tests: [],
        code: CM_THEN_EB,
        bars: 2,
        mode: "choose",
        choices: [
          { id: "eb-major", label: "E♭ major" },
          { id: "g-minor", label: "G minor" },
          { id: "bb-major", label: "B♭ major" },
        ],
        correct: ["eb-major"],
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "Whose chords",
      minutes: 1,
      ui: { panels: ROLL, rollLabels: "degree", initialPanels: ["chords"] },
      example: { id: "four-chords", code: FOUR_CHORDS, bars: 4 },
      exercise: {
        kind: "run-investigate",
        id: "whose-chords",
        version: 1,
        role: "practice",
        prompt:
          "C, E♭, F and F minor play one chord a bar. Read each chord's degrees on the roll. Then answer both questions: which chords come from C minor, and how many of E♭ major's notes belong to C major.",
        skills: [{ skill: "H13", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Not quite. A chord belongs to C minor when it holds E♭, A♭ or B♭ and nothing from C major in their place. Check each bar's degrees on the roll.",
        },
        hints: ladder(
          "Compare the two scales on C. Which notes does C minor have that C major does not?",
          "C minor lowers 3, 6 and 7: E♭, A♭ and B♭. A chord with one of them comes from the minor side.",
          "F major holds A, so it is C major's own. For E♭ major, check its three notes one by one against C major.",
        ),
        code: { starter: FOUR_CHORDS },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "Which chords of the loop come from C minor?",
            options: [
              { id: "eb-fm", label: "E♭ and F minor" },
              { id: "eb-f", label: "E♭ and F" },
              { id: "f-fm", label: "F and F minor" },
            ],
            correct: ["eb-fm"],
          },
          { q: "number", prompt: "How many of E♭ major's three notes belong to C major?", correct: 1 },
        ],
        tests: [
          { name: "both right", response: { answer: { choice: ["eb-fm"], number: 1 } }, expect: "pass" },
          {
            name: "E♭ and F: F major counted as borrowed",
            response: { answer: { choice: ["eb-f"], number: 1 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
          {
            name: "two notes counted",
            response: { answer: { choice: ["eb-fm"], number: 2 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "modify",
      title: "Play from the page",
      minutes: 1.75,
      graded: true,
      // U16's "Play from the page" (AUTHORING §4): the tune is shown only as a lead sheet with bar 1's symbol and
      // no others (they would give the answer away); the numerals are in the prompt, the key signature says the key.
      // Bar 2 of the tune is not in the starter: it is read off the staff, C♮ included, and graded with the chords.
      ui: { panels: LEAD, leadSheet: LEAD_SHEET, band: DRUMS },
      example: { id: "the-page", code: code(PAGE_TUNE), bars: 4 },
      exercise: {
        kind: "code-modify",
        id: "play-from-the-page",
        version: 2,
        role: "check",
        key: D,
        prompt:
          "The staff shows a tune in D major (F♯, C♯); its numerals are I, ♭III, IV, iv. In `changes`, replace the D in bars 2 to 4 with each numeral's chord, by name. Then read bar 2 of the tune off the staff, natural sign included, and write it in `mel` in place of the `~`.",
        skills: [
          { skill: "H13", w: 0.8 },
          { skill: "N07", w: 0.2 },
        ],
        code: { starter: PAGE_STARTER },
        reference: { solutions: [PAGE_SOLUTION], bars: 4 },
        // A chord is its notes: the pitch classes at each onset and the lowest one (contracts §6.7); `durations`:
        // and it lasts as the page's does, so a chord cut to a click is not the page's. The tune is its notes and
        // their lengths, so bar 2 read off the staff counts note for note, the natural with it.
        matcher: {
          m: "all",
          of: [
            { m: "pcset", perOnset: true, bass: true, tracks: ["chords"], durations: true },
            { m: "events", pitch: "absolute", rhythm: "onsets+durations", durations: true, tracks: ["mel"] },
          ],
        },
        constraints: [{ c: "edit-only-regions", feedback: "code.edit-outside" }],
        target: { audible: true, showRoll: false },
        feedbackText: {
          "harmony.pcset":
            "Bar {bar}: your chord has {got}, which does not match the page. Find each root's degree in D major first, then lower it where the numeral has a flat.",
          "melody.wrong-degree":
            "Bar {bar}, {beatLabel}: the page has another note here. Find its line or space and count from D, `0`. A natural sign cancels the key signature's sharp for that note: it sounds a half step under the key's own.",
          "melody.missing-note":
            "Bar {bar}, {beatLabel}: the page has a note starting here. Read it off the staff and write it in `mel`.",
          "melody.extra-note":
            "Bar {bar}, {beatLabel}: no note starts here on the page. Check where the staff has its rest.",
        },
        srs: [{ family: "fam.har.rn", mode: "review-if-due" }],
        hints: ladder(
          "Two jobs: the chords from the numerals, and bar 2 of the tune from the staff. Which letters stand on degrees 1, 3 and 4 of D major?",
          "D, F♯ and G. ♭III lowers the root on 3 a half step and puts a major chord on it; iv is the minor chord on 4. In bar 2 of the tune, the natural sign takes the key signature's sharp off one C.",
          "Bar 1 stays D and bar 3 is `G`. Bar 2's root is F♯ lowered; bar 4 is bar 3 made minor. Bar 2 of the tune opens on A, like bar 1, and its C♮ is degree 7 lowered.",
        ),
        tests: [
          { name: "reference", response: { code: PAGE_SOLUTION }, expect: "pass" },
          { name: "each bar in brackets", response: { code: page("<[D] [F] [G] [Gm]>") }, expect: "pass" },
          {
            name: "bar 2 of the tune in two halves",
            response: { code: page("<D F G Gm>", "[[4 ~] [6b 4]]") },
            expect: "pass",
          },
          {
            name: "the rest written as -",
            response: { code: page("<[D] [F] [G] [Gm]>", "[4 - 6b 4]") },
            expect: "pass",
          },
          {
            name: "unchanged: D in every bar, no bar 2",
            response: { code: page("<D D D D>", "~") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "the chords right, bar 2 of the tune left out",
            response: { code: page("<D F G Gm>", "~") },
            expect: "fail",
            feedback: ["melody.missing-note"],
          },
          {
            name: "the natural ignored: C♯ for C♮",
            response: { code: page("<D F G Gm>", "[4 ~ 6 4]") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "bar 2 read a step high: B, D, B",
            response: { code: page("<D F G Gm>", "[5 ~ 7 5]") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "F#m for F: the key's own iii",
            response: { code: page("<D F#m G Gm>") },
            expect: "fail",
            feedback: ["harmony.pcset"],
          },
          {
            name: "G in the last bar: IV for iv",
            response: { code: page("<D F G G>") },
            expect: "fail",
            feedback: ["harmony.pcset"],
          },
          {
            // `Fmaj` is how some charts print it, not how Strudel reads it: the lint names the spelling.
            name: "Fmaj written out",
            response: { code: page("<D Fmaj G Gm>") },
            expect: "fail",
            feedback: ["code.unknown-chord"],
          },
          {
            name: "F cut to a click: the right chord, 1% of the bar",
            response: { code: page("<D [F@0.01 ~@0.99] G Gm>") },
            expect: "fail",
            feedback: ["rhythm.duration"],
          },
        ],
      },
    },
    {
      id: "S5",
      kind: "quiz",
      title: "Number the riff",
      minutes: 1,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "number-the-riff",
        version: 1,
        role: "check",
        key: G,
        prompt:
          "The same four chords in G major, shown as code. Write the numeral of each of the 4 bars: a flat before it where the root is a lowered degree, upper case for a major chord, lower case for a minor one.",
        skills: [
          { skill: "H13", w: 0.6 },
          { skill: "N06", w: 0.4 },
        ],
        hints: ladder(
          "On which degree of G major does each root stand? Is any root outside the key?",
          "G is 1 and C is 4. B♭ is not in G major: it is degree 3, B, lowered a half step.",
          "Bars 1 and 3 are I and IV. Bar 2 is a major chord on the lowered 3rd; bar 4 is bar 3 made minor.",
        ),
        stimulus: { src: "code", code: NUMBER_IT, bars: 4, showCode: true },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: { ui: "rn-palette", slots: 4, allow: ["triads", "borrowed"] },
        correct: { rn: ["I", "bIII", "IV", "iv"] },
        srs: [{ family: "fam.har.rn", mode: "review-if-due" }],
        tests: [
          { name: "I ♭III IV iv", response: { answer: { rn: ["I", "bIII", "IV", "iv"] } }, expect: "pass" },
          {
            name: "the flat sign as written",
            response: { answer: { rn: ["I", "♭III", "IV", "iv"] } },
            expect: "pass",
          },
          {
            name: "iii for ♭III: the key's own chord on 3",
            response: { answer: { rn: ["I", "iii", "IV", "iv"] } },
            expect: "fail",
            feedback: ["harmony.rn-degree"],
          },
          {
            name: "III without its flat",
            response: { answer: { rn: ["I", "III", "IV", "iv"] } },
            expect: "fail",
            feedback: ["harmony.rn-degree"],
          },
          {
            name: "IV for iv",
            response: { answer: { rn: ["I", "bIII", "IV", "IV"] } },
            expect: "fail",
            feedback: ["harmony.rn-case"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "ear",
      title: "Which close",
      minutes: 1.25,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "all",
        id: "which-close",
        listeningRetakes: [
          {
            id: "return",
            clips: [
              {
                partId: "close-in-f",
                code: close("<G C G>", "g3,b3,d4", "g3,c4,e4"),
                key: { tonic: "G", mode: "major" },
                prompt: "Ending 1, in G major.",
              },
              {
                partId: "close-in-g",
                code: close("<C Fm C>", "c3,e3,g3", "c3,f3,ab3"),
                key: { tonic: "C", mode: "major" },
                prompt: "Ending 2, in C major.",
              },
              {
                partId: "close-in-d",
                code: close("<F Bbm F>", "f3,a3,c4", "f3,bb3,db4"),
                key: { tonic: "F", mode: "major" },
                prompt: "Ending 3, in F major.",
              },
              {
                partId: "close-in-c",
                code: close("<D A D>", "f#3,a3,d4", "e3,a3,c#4"),
                key: { tonic: "D", mode: "major" },
                prompt: "Ending 4, in D major.",
              },
            ],
          },
          {
            id: "change",
            clips: [
              {
                partId: "close-in-c",
                code: close("<G D G>", "b3,d4,g4", "a3,d4,f#4"),
                key: { tonic: "G", mode: "major" },
                prompt: "Ending 1, in G major.",
              },
              {
                partId: "close-in-d",
                code: close("<A Dm A>", "a3,c#4,e4", "a3,d4,f4"),
                key: { tonic: "A", mode: "major" },
                prompt: "Ending 2, in A major.",
              },
              {
                partId: "close-in-f",
                code: close("<D G D>", "d3,f#3,a3", "d3,g3,b3"),
                key: { tonic: "D", mode: "major" },
                prompt: "Ending 3, in D major.",
              },
              {
                partId: "close-in-g",
                code: close("<E Am E>", "e3,g#3,b3", "e3,a3,c4"),
                key: { tonic: "E", mode: "major" },
                prompt: "Ending 4, in E major.",
              },
            ],
          },
        ],
        version: 2,
        role: "check",
        prompt:
          "Each ending has three chords. Follow the top organ note from the middle bar into the last one. Which chord led home, V, IV or iv?",
        skills: [
          { skill: "H13", w: 0.6 },
          { skill: "H03", w: 0.4 },
        ],
        hints: endingHints(),
        tests: [],
        parts: [
          ending(
            "close-in-g",
            "Ending 1, in G major.",
            G,
            "<G Cm G>",
            "g3,b3,d4",
            "g3,c4,eb4",
            "minor-plagal",
          ),
          ending("close-in-c", "Ending 2, in C major.", C, "<C G C>", "e3,g3,c4", "d3,g3,b3", "authentic"),
          ending("close-in-f", "Ending 3, in F major.", F, "<F Bb F>", "f3,a3,c4", "f3,bb3,d4", "plagal"),
          ending(
            "close-in-d",
            "Ending 4, in D major.",
            D,
            "<D Gm D>",
            "d3,f#3,a3",
            "d3,g3,bb3",
            "minor-plagal",
          ),
        ],
      },
    },
    {
      id: "S7",
      kind: "make",
      title: "Your riff",
      minutes: 2.75,
      ui: { panels: ROLL, rollLabels: "degree", band: DRUMS_STRAIGHT, initialPanels: ["chords"] },
      exercise: {
        kind: "code-make",
        id: "your-riff",
        version: 2,
        role: "practice",
        prompt:
          "Open with a riff over four bars of chords. Include C major and E♭ major, the borrowed ♭III, within those four bars. Keep chords, bass and a moving riff in both halves. Try another chord from C minor, or let F minor lead back to C.",
        skills: [{ skill: "H13", w: 1 }],
        code: { starter: MAKE_STARTER },
        bars: [4, 8],
        saveAs: "sketch",
        rubric: [
          {
            id: "flat-three",
            label: "C major and E♭ major in the first four bars, under a moving riff with bass",
            required: true,
            skills: ["H13"],
            rule: "custom",
            fn: "colour-phrase",
            params: { home: "C", colour: "Eb", bars: 4 },
          },
          {
            id: "two-borrowed",
            label: "At least two borrowed chords in the loop",
            required: false,
            skills: ["H13"],
            rule: "contains-rn",
            rn: [],
            kind: ["borrowed"],
            min: 2,
          },
          {
            id: "riff-touches-minor",
            label: "The mel line plays ♭3 (E♭) or ♭7 (B♭) at least once",
            required: false,
            skills: ["P06"],
            rule: "degree-set",
            track: "mel",
            anyOf: ["b3", "b7"],
          },
          {
            id: "plagal-close",
            // `cadence` PC is IV or iv into I: the label says so, and the brief suggests the minor one.
            label: "The last chord is C, coming from F or F minor",
            required: false,
            skills: ["H03"],
            rule: "cadence",
            types: ["PC"],
            at: "last",
          },
        ],
        feedbackText: { "rubric.unmet": "{label}: not yet. {detail}." },
        hints: ladder(
          "The loop needs ♭III. Which of the seven chords stands on the lowered 3rd of C major?",
          "All the chords live in `changes`. Degree 3 of C major is E; lowered it is E♭, and ♭III is the major chord on it.",
          "Put that chord where a C or an F is now, for example in bar 2. Then try F minor in the last bar but one.",
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: MAKE_STARTER },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "minimal: I ♭III IV iv", response: { code: MAKE_MINIMAL }, expect: "pass" },
          { name: "♭III with ♭VII", response: { code: loop("<C Eb Bb F>", RIFF) }, expect: "pass" },
          { name: "♭III, ♭VI and ♭VII", response: { code: loop("<C Eb Ab Bb>", RIFF) }, expect: "pass" },
          {
            name: "beyond the brief: eight bars, the riff bending to ♭7 and ♭3, closing iv into I",
            response: {
              code: loop(
                "<C Eb F C Ab Bb Fm C>",
                mel(
                  "<[7 ~ ~ 4 ~ ~ 8 7] [4 ~ ~ 6b ~ ~ 4 ~] [7 ~ ~ 4 ~ ~ 8 7] [4 ~ ~ 8 ~ ~ 7 ~] [7 ~ ~ 2b ~ ~ 5b 7] [8 ~ ~ 6b ~ ~ 3 ~] [7 ~ ~ 4 ~ ~ 5b 4] [7 ~ ~ ~ ~ ~ ~ ~]>",
                ),
              ),
            },
            expect: "pass",
          },
          {
            name: "E minor, the key's own chord on 3, with the sad IV",
            response: { code: loop("<C Em F Fm>", RIFF) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the E♭ chord starts after the four-bar intro",
            response: { code: loop("<C F C F C Eb F C>", RIFF) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "open on the borrowed chord",
            response: { code: loop("<Eb F G C>", RIFF) },
            expect: "pass",
          },
        ],
      },
    },
  ],
});
