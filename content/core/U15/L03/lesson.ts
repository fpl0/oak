// U15.L03 Visiting Other Chords. Any major or minor chord of the key can have its own V7 in front of it: E7
// visits A minor (V7/vi), A7 visits D minor (V7/ii), C7 visits F (V7/IV). Each brings one note from outside
// the key, the one that leans into its target (si G♯ into A, di C♯ into D, te B♭ down to A, the 3rd of F), and
// each is named by where it goes. What the learner has: the V7 of V and its name, secondary dominant
// (U15.L02); fi, si, di and te sung and written in code (U15.L01); "C7 leans into F" heard before it had a name
// (U12.L02); one `const` driving chords and bass (U08.L04); a lead sheet read into code (U07.L09). Not yet: the
// leading-tone chord of a chord and the word tonicization (U15.L04), dominants aimed at dominants (U15.L05),
// finding them in a drill (`fam.har.chromatic`, U15.L06). V/iii is left out on purpose. Spec:
// content/specs/U15.md.
//
// How it is graded (AUTHORING §17, §19.6): a chord built on the keyboard is its pitch classes and its lowest
// note (`kb.*`); the Play from the page step writes `changes` by name and is graded as chords, pitch classes and
// lowest note per onset (`pcset`, `bass: true`), so `Bm7` for `B7` misses on a note, and the tune's bars 2 and
// 3, left out of the starter and read off the staff with their D♯, note for note (`events`); "which chord is it aimed
// at" is three fixed `choice` items (the drill opens in U15.L06). The Make checks that a visiting chord lands
// on its own target and that its outside note is heard in the tune at the same time.
import { defineLesson, type HintLadder, type IdentifyEx, type LeadSheetSpec } from "@oak/content-kit";

const BPM = 88;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

/** One string drives the chords and the bass (U08.L04): change the chords once and the bass follows. */
const changes = (form: string) => `const changes = "${form}"\n`;
const CHORDS = 'chords: chord(changes).anchor("a4").voicing().s("rhodes").gain(.6)';
/** The root of every chord, low on the upright: the voicing above does not always put it lowest. */
const BASS = 'bass: chord(changes).rootNotes(2).s("upright")';
const mel = (pattern: string, scale = "C5:major") => `mel: n("${pattern}").scale("${scale}").s("piano")`;
const loop = (form: string, ...lines: string[]) => code(changes(form), CHORDS, BASS, ...lines);

/**
 * The ballad turn's tune. In the hook it takes the note each visitor brings and resolves it: si to la (bars
 * 2-3), te down through the C7 (bar 4), di up to re (bars 6-7). Evaluated: G E | G♯ B G♯ | A E C | B♭ G E |
 * A F | C♯ E G | D F D | D B. The plain version has G, B and C where the hook bends.
 */
const ballad = (si: string, te: string, di: string) =>
  mel(`<[4 ~ 2 ~] [${si} ~ 6 ${si}] [5 ~ 2 0] [${te} ~ 4 2] [5 ~ 3 ~] [${di} ~ 2 4] [1 ~ 3 1] [1 ~ -1 ~]>`);
const PLAIN_TUNE = ballad("4", "6", "0");
const BENT_TUNE = ballad("4#", "6b", "0#");
const IN_KEY = "<C Em Am C F Am Dm G7>";
const VISITED = "<C E7 Am C7 F A7 Dm G7>";
const HOOK = loop(VISITED, BENT_TUNE);
const HOOK_IN_KEY = loop(IN_KEY, PLAIN_TUNE);

/** S2: C, E7, and its arrival on Am, revealed after the learner predicts where E7 lands. */
const PREDICT = loop("<C E7 Am Am>");

/**
 * S5, Play from the page: a tune in G major whose outside notes are each the last note of their bar and step
 * straight into the next bar (D♯ to E, F♮ to E, G♯ to A), so the staff spells them by the half step they
 * resolve through. Engraved: D B | F♯ D♯ | E B | D F♮ | E C | D G♯ | A C A | A F♯. The page shows the tune only;
 * the prompt gives the numerals I V7/vi vi V7/IV IV V7/ii ii V7. The starter leaves bars 2 and 3 of the tune out
 * (two rest bars): F♯ D♯ | E B, the visitor's own note (si, B7's 3rd) and where it goes, is read off the staff.
 */
const TUNE_BARS_2_3 = "[6 ~ 4# ~] [5 ~ 2 ~]";
const tune = (bars23: string) =>
  mel(`<[4 ~ 2 ~] ${bars23} [4 ~ 6b ~] [5 ~ 3 ~] [4 ~ 0# ~] [1 ~ 3 1] [1 ~ -1 ~]>`, "G4:major");
const PAGE_TUNE = tune(TUNE_BARS_2_3);
const page = (form: string, bars23 = TUNE_BARS_2_3) => loop(form, tune(bars23));
const PAGE_STARTER = page("<⟪G G G G G G G G⟫>", "⟪~ ~⟫");
const PAGE_SOLUTION = page("<G B7 Em G7 C E7 Am D7>");
/**
 * The lead sheet: the tune, and only the first bar's symbol (the starter already holds it); the other seven would
 * give the answer away, so the page shows numerals for them in the prompt.
 */
const LEAD_SHEET: LeadSheetSpec = {
  melody: "mel",
  chords: { chart: [{ bar: 1, beat: 1, symbol: "G" }] },
  title: "Eight bars in G",
};

/** S6: a loop heard without its code; bar 2 holds a visitor aimed at bar 3. */
const heard = (form: string) =>
  code(
    changes(form),
    'chords: chord(changes).anchor("a4").voicing().struct("x ~ x ~").s("rhodes").gain(.6)',
    'bass: chord(changes).rootNotes(2).struct("x ~ ~ x").s("upright")',
  );

/** The Make: the ballad turn on the key's own chords, with the plain tune. Three doors to open. */
const MAKE_STARTER = loop(IN_KEY, PLAIN_TUNE);
const CHORD_ONLY = loop("<C E7 Am C F Am Dm G7>", PLAIN_TUNE);
const MAKE_TUNED = loop("<C E7 Am C F Am Dm G7>", ballad("4#", "6", "0"));

/** Drums from the Band; chords and bass are the learner's, so the rules read them (AUTHORING §8 rule 5). */
const DRUMS = { band: "band.axis-4bar", tracks: ["drums"] } as const;
const DRUMS_STRAIGHT = { band: "band.axis-4bar", tracks: ["drums"], feel: "straight" } as const;
const C_MAJOR = { tonic: "C", mode: "major" } as const;
const G_MAJOR = { tonic: "G", mode: "major" } as const;
const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;
const KEYS = { roll: false, staff: false, keyboard: true } as const;
const LEAD = { roll: false, staff: "lead", keyboard: false } as const;

const TARGETS = [
  { id: "vi", label: "A minor, vi" },
  { id: "ii", label: "D minor, ii" },
  { id: "iv", label: "F, IV" },
] as const;
type Target = (typeof TARGETS)[number]["id"];

/**
 * A wrong answer gets a listening direction, never the answer (contracts §5.3: rung 0 says where and what to listen
 * for). The hint ladder then names each target's note, and the reveal gives the answer.
 */
const LISTEN_AGAIN =
  "Not that one. Listen to bar 3, where the visitor lands: is that chord major or minor? Then find the note in bar 2 that is not in C major and let it move a half step, up into the next chord's root or down onto its 3rd.";

const earPart = (n: number, form: string, target: Target, other: Target): IdentifyEx => ({
  kind: "identify",
  id: `aimed-at-${target}`,
  version: 1,
  role: "check",
  key: C_MAJOR,
  prompt: `Loop ${n}, in C major. Bar 2 is a visitor. Which chord is it aimed at?`,
  skills: [
    { skill: "H12", w: 0.6 },
    { skill: "E12a", w: 0.4 },
  ],
  hints: [
    { text: "Listen to bar 3: the visitor lands there. Is that chord minor or major?" },
    {
      text: "Find the note in bar 2 that is not in C major and let it move. Si climbs into A, di climbs into D, te falls onto the A of an F chord.",
    },
    {
      text: "Hear it again, slower, and hum the bass: in bar 3 it lands a 5th below where it was in bar 2.",
      replay: { rate: 0.75 },
    },
    "auto",
  ],
  stimulus: { src: "code", code: heard(form), bars: 4, showCode: false },
  cue: { context: "none", countInBars: 1, click: false, replays: -1 },
  answer: { ui: "choice", options: [...TARGETS] },
  correct: { choice: [target] },
  feedbackText: { "id.wrong": LISTEN_AGAIN },
  tests: [
    { name: target, response: { answer: { choice: [target] } }, expect: "pass" },
    {
      name: `heard as ${other}`,
      response: { answer: { choice: [other] } },
      expect: "fail",
      feedback: ["id.wrong"],
    },
  ],
});

export default defineLesson({
  id: "U15.L03",
  version: 8,
  title: "Visiting Other Chords",
  objective:
    "I can aim a secondary dominant at vi, ii or IV (V7/vi, V7/ii, V7/IV), hear where it lands, and name it.",
  key: C_MAJOR,
  meter: "4/4",
  bpm: BPM,
  introduces: [],
  practises: ["H12"],
  terms: [],
  canDo: ["cd.write.applied-chords"],
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Three small arrivals",
      minutes: 1,
      ui: { panels: ROLL, rollLabels: "degree", band: DRUMS },
      example: { id: "hook", code: HOOK, bars: 8 },
      exercise: {
        kind: "listen",
        id: "three-small-arrivals",
        version: 2,
        role: "practice",
        prompt:
          "Hear the same bass under two versions of an eight-bar ballad. Follow the chords into bars 3, 5 and 7. Can you hear something pointing to each arrival?",
        skills: [{ skill: "H12", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Sing the new note that leads into bar 3. Check what changed in the chord symbol before it. What would you write to get that sound?",
        items: [
          { code: HOOK_IN_KEY, caption: "C, Em, Am, C, F, Am, Dm, G7: the key's own chords.", bars: 8 },
          {
            code: HOOK,
            caption: "Bars 2, 4 and 6 change. Follow each one into the bar after it.",
            bars: 8,
          },
        ],
      },
    },
    {
      id: "S2",
      kind: "predict",
      title: "Where E7 lands",
      minutes: 0.5,
      ui: { panels: NONE },
      exercise: {
        kind: "predict",
        id: "where-e7-lands",
        version: 2,
        role: "practice",
        prompt:
          "E7 contains E, G♯, B and D. If G♯ rises a half step to the next root, which chord of C major will arrive?",
        skills: [{ skill: "H12", w: 1 }],
        hints: null,
        tests: [],
        code: PREDICT,
        showCode: false,
        bars: 4,
        mode: "choose",
        choices: [
          { id: "a-minor", label: "A minor, vi" },
          { id: "f", label: "F, IV" },
          { id: "c", label: "C, I" },
        ],
        correct: ["a-minor"],
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "What each visitor brings",
      minutes: 1,
      ui: { panels: ROLL, rollLabels: "note", initialPanels: ["chords"] },
      example: { id: "hook-chords", code: HOOK, bars: 8 },
      exercise: {
        kind: "run-investigate",
        id: "what-each-visitor-brings",
        version: 1,
        role: "practice",
        prompt:
          "Run the turn and read the notes on the roll. Answer two questions. First, which note from outside the key does A7, in bar 6, bring? Second, how many of the eight bars hold a chord C major does not own? The chord band writes each of those with a slash.",
        skills: [{ skill: "H12", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Not quite. Check the note names of bar 6 on the roll for the one note outside C major, then count how many bars the chord band marks with a slash.",
        },
        hints: ladder(
          "The first answer is one note of A7, the second a count of bars. A7 leans into D minor: which of its notes sits a half step below D?",
          "Read bar 6 on the roll from the bottom. Three of A7's notes are white keys. For the count, look for the slashes on the chord band.",
          "A7's outside note is the leading tone of D. The band writes three numerals with a slash; G7 in bar 8 is plain V7.",
        ),
        code: { starter: HOOK },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "Which note from outside the key does A7 bring?",
            options: [
              { id: "c-sharp", label: "C♯, sung as di" },
              { id: "b-flat", label: "B♭, sung as te" },
              { id: "g-sharp", label: "G♯, sung as si" },
            ],
            correct: ["c-sharp"],
          },
          {
            q: "number",
            prompt: "How many of the eight bars hold a chord that is not the key's own?",
            correct: 3,
          },
        ],
        tests: [
          { name: "both right", response: { answer: { choice: ["c-sharp"], number: 3 } }, expect: "pass" },
          {
            name: "B♭ for A7's outside note: that is C7's",
            response: { answer: { choice: ["b-flat"], number: 3 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
          {
            name: "4 counted: G7 is the key's own",
            response: { answer: { choice: ["c-sharp"], number: 4 } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "quiz",
      title: "Aim at A minor",
      minutes: 1,
      graded: true,
      ui: { panels: KEYS },
      exercise: {
        kind: "keyboard",
        id: "aim-at-a-minor",
        version: 1,
        role: "check",
        key: C_MAJOR,
        prompt:
          "Build V7/vi of C major on the keyboard: the dominant seventh that leans into A minor. Play its four notes with the root lowest.",
        skills: [{ skill: "H12", w: 1 }],
        hints: ladder(
          "Find the root first. A dominant seventh sits a 5th above the chord it leans into. What is a 5th above A?",
          "A 5th above A is E. E minor is the key's own chord there; the visitor is a major triad on E with a ♭7 on top.",
          "Start from E, G, B, D, the key's own seventh on E. One of those notes has to rise a half step to become A's leading tone.",
        ),
        answer: { ui: "keyboard", range: ["c3", "c5"], mode: "chord" },
        expect: { pcs: [4, 8, 11, 2], bassPc: 4 },
        pitchMode: "octave-free",
        // G for G♯ is Em7, the key's own chord on 3. The catalog names the missing note and the wrong lowest note
        // with the grader's spelling (A♭ for G♯), so these say what the visitor needs without naming it.
        feedbackText: {
          "kb.extra-note":
            "{got} doesn't belong. That is the key's own note; the visitor needs A's leading tone.",
          "kb.missing-note":
            "A note is missing. V7/vi has four: a major triad on the dominant of A minor with a ♭7 on top.",
          "kb.bass": "The lowest note should be the root: build the chord up from it.",
        },
        srs: [{ family: "fam.har.rn", mode: "review-if-due" }],
        tests: [
          { name: "E G♯ B D", response: { answer: { midi: [52, 56, 59, 62] } }, expect: "pass" },
          { name: "spread: E B D G♯", response: { answer: { midi: [52, 59, 62, 68] } }, expect: "pass" },
          {
            name: "G for G♯: Em7, the key's own chord on 3",
            response: { answer: { midi: [52, 55, 59, 62] } },
            expect: "fail",
            feedback: ["kb.extra-note", "kb.missing-note"],
          },
          {
            name: "E G♯ B: the triad, no 7th",
            response: { answer: { midi: [52, 56, 59] } },
            expect: "fail",
            feedback: ["kb.missing-note"],
          },
          {
            name: "G♯ at the bottom",
            response: { answer: { midi: [56, 59, 62, 64] } },
            expect: "fail",
            feedback: ["kb.bass"],
          },
        ],
      },
    },
    {
      id: "S5",
      kind: "modify",
      title: "Play from the page",
      minutes: 1.75,
      graded: true,
      // U15's "Play from the page" (AUTHORING §4): the tune is shown only as a lead sheet, with no chord
      // symbols; the numerals are in the prompt and the key signature says the key. Bars 2 and 3 of the tune are
      // not in the starter: they are read off the staff, D♯ included, and the tune is graded with the chords.
      ui: { panels: LEAD, leadSheet: LEAD_SHEET, band: DRUMS },
      example: { id: "the-page", code: code(PAGE_TUNE), bars: 8 },
      exercise: {
        kind: "code-modify",
        id: "play-from-the-page",
        version: 2,
        role: "check",
        key: G_MAJOR,
        prompt:
          "Write the eight chords by name in `changes`, one a bar: their numerals are I, V7/vi, vi, V7/IV, IV, V7/ii, ii, V7, and bar 1 is G. Then read bars 2 and 3 of the tune off the staff, accidental included, and write them in `mel` in place of the two `~`. Done when chords and tune match the page.",
        skills: [
          { skill: "H12", w: 0.8 },
          { skill: "N07", w: 0.2 },
        ],
        code: { starter: PAGE_STARTER },
        reference: { solutions: [PAGE_SOLUTION], bars: 8 },
        // A chord is its notes: the pitch classes at each onset and the lowest one (contracts §6.7); `durations`:
        // and it lasts as the target's does, so a chord cut to a click is not the page's. The tune is its notes and
        // their lengths, so bars 2 and 3 read off the staff count note for note, the sharp with them.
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
            "Bar {bar}: your chord has {got}, which does not match the page. A visitor is a dominant seventh, a major triad with a ♭7, built a 5th above the root of the chord it leads to.",
          "melody.wrong-degree":
            "Bar {bar}, {beatLabel}: the page has another note here. Find its line or space and count from G, `0`. A sharp in front of a note raises it a half step, and the note in `mel` must be raised with it.",
          "melody.missing-note":
            "Bar {bar}, {beatLabel}: the page has a note starting here. Read it off the staff and write it in `mel`.",
          "melody.extra-note":
            "Bar {bar}, {beatLabel}: no note starts here on the page. Check where the staff has its rests.",
        },
        srs: [{ family: "fam.har.rn", mode: "review-if-due" }],
        hints: ladder(
          "Two jobs: the chords from the numerals, and bars 2 and 3 of the tune from the staff. Each visitor is named by where it goes, so find the targets first: in G major, which chords are vi, IV and ii?",
          "vi is Em, IV is C, ii is Am, and V7 is D7. A V7 aimed at a chord is the dominant seventh built a 5th above that chord's root. In the tune, bar 2's second note carries a sharp the key does not have.",
          "Bars 1 to 3 are `G B7 Em`: B is a 5th above E. Bars 4 to 8 follow the same rule. In bar 2 of the tune, the sharp note is a half step under E, the note bar 3 opens on.",
        ),
        tests: [
          { name: "reference", response: { code: PAGE_SOLUTION }, expect: "pass" },
          {
            name: "each bar in brackets",
            response: { code: page("<[G] [B7] [Em] [G7] [C] [E7] [Am] [D7]>") },
            expect: "pass",
          },
          {
            name: "each tune bar in two halves",
            response: { code: page("<G B7 Em G7 C E7 Am D7>", "[[6 ~] [4# ~]] [[5 ~] [2 ~]]") },
            expect: "pass",
          },
          {
            name: "D♯ written as the step under E: 5b",
            response: { code: page("<[G] [B7] [Em] [G7] [C] [E7] [Am] [D7]>", "[6 ~ 5b ~] [5 ~ 2 ~]") },
            expect: "pass",
          },
          {
            name: "unchanged: G in every bar, no bars 2 and 3",
            response: { code: page("<G G G G G G G G>", "~ ~") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "the chords right, bars 2 and 3 of the tune left out",
            response: { code: page("<G B7 Em G7 C E7 Am D7>", "~ ~") },
            expect: "fail",
            feedback: ["melody.missing-note"],
          },
          {
            name: "the sharp ignored: D for D♯",
            response: { code: page("<G B7 Em G7 C E7 Am D7>", "[6 ~ 4 ~] [5 ~ 2 ~]") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "bars 2 and 3 read a step high: G E | F♯ C",
            response: { code: page("<G B7 Em G7 C E7 Am D7>", "[7 ~ 5 ~] [6 ~ 3 ~]") },
            expect: "fail",
            feedback: ["melody.wrong-degree"],
          },
          {
            name: "Bm7 for B7: the key's own iii7, D for D♯",
            response: { code: page("<G Bm7 Em G7 C E7 Am D7>") },
            expect: "fail",
            feedback: ["harmony.pcset"],
          },
          {
            name: "Gmaj7 for G7: the key's own Imaj7, F♯ for F",
            response: { code: page("<G B7 Em G^7 C E7 Am D7>") },
            expect: "fail",
            feedback: ["harmony.pcset"],
          },
          {
            name: "A7 for E7: the V7 of V, a 5th above the wrong chord",
            response: { code: page("<G B7 Em G7 C A7 Am D7>") },
            expect: "fail",
            feedback: ["harmony.pcset"],
          },
          {
            name: "B7 cut to a click: the right chord, 1% of the bar",
            response: { code: page("<G [B7@0.01 ~@0.99] Em G7 C E7 Am D7>") },
            expect: "fail",
            feedback: ["rhythm.duration"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "ear",
      title: "Aimed at which chord",
      minutes: 1.25,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "all",
        id: "aimed-at-which-chord",
        version: 1,
        role: "check",
        prompt:
          "Name where the visitor goes in three four-bar loops in C major, heard and not seen. In each loop bar 2 is the visitor. Pick the chord it is aimed at: A minor, D minor or F.",
        skills: [
          { skill: "H12", w: 0.6 },
          { skill: "E12a", w: 0.4 },
        ],
        hints: ladder(
          "Listen to bar 3: the visitor lands there. Is that chord minor or major?",
          "Find the note in bar 2 that is not in C major and let it move. Si climbs into A, di climbs into D, te falls onto the A of an F chord.",
          "Two of the targets are minor. If bar 3 is major, it is F. If it is minor, sing its bass against home: A is la, D is re.",
        ),
        srs: [{ family: "fam.deg.fet-chromatic", mode: "review-if-due" }],
        tests: [],
        parts: [
          earPart(1, "<C E7 Am G7>", "vi", "ii"),
          earPart(2, "<C A7 Dm G7>", "ii", "vi"),
          earPart(3, "<C C7 F G7>", "iv", "ii"),
        ],
      },
    },
    {
      id: "S7",
      kind: "make",
      title: "Three doors",
      minutes: 2.75,
      ui: { panels: ROLL, rollLabels: "degree", band: DRUMS_STRAIGHT, initialPanels: ["chords"] },
      exercise: {
        kind: "code-make",
        id: "three-doors",
        version: 2,
        role: "practice",
        prompt:
          "Choose one arrival in your chorus. Lead into Am, F or Dm with its own dominant seventh. Play the change and sing the outside note. Give that note to `mel` over the new chord, keeping the tune moving. A plain major chord works too if it brings the outside note.",
        skills: [{ skill: "H12", w: 1 }],
        code: { starter: MAKE_STARTER },
        bars: [4, 8],
        saveAs: "sketch",
        rubric: [
          {
            id: "a-visitor-that-lands",
            label: "A visitor lands on Am, F or Dm with its own outside note in the moving tune",
            required: true,
            skills: ["H12"],
            rule: "custom",
            fn: "approach-phrase",
            params: { goal: "visitor" },
          },
          {
            id: "tune-takes-the-note",
            label: "The outside note moves a half step to a note of the next chord",
            required: false,
            skills: ["E12a"],
            rule: "custom",
            fn: "approach-phrase",
            params: { goal: "visitor", land: true },
          },
          {
            id: "bass-on-roots",
            label: "The bass plays each chord's root on at least 3 of every 4 chord changes",
            required: false,
            skills: ["B01"],
            rule: "bass-line",
            track: "bass",
            harmony: "chords",
            roots: { on: "change", minRatio: 0.75 },
          },
        ],
        feedbackText: { "rubric.unmet": "{label}. {detail}." },
        hints: ladder(
          "A visitor replaces the chord right before its target. Find the chords that sit right before A minor, F and D minor. Which bars are they in?",
          "Em comes before Am, C before F, Am before Dm. To aim one at the chord after it, keep its root and make it a dominant seventh.",
          "Bar 2 can become `E7`, and it lands on Am in bar 3. Then the tune's G in that bar rubs: in `n`, si is `4#`.",
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: MAKE_STARTER },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "G♯ over E7, landing on A", response: { code: MAKE_TUNED }, expect: "pass" },
          {
            name: "E7 with the unchanged piano",
            response: { code: CHORD_ONLY },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "C7 only, with B♭ on the piano",
            response: { code: loop("<C Em Am C7 F Am Dm G7>", ballad("4", "6b", "0")) },
            expect: "pass",
          },
          {
            name: "G♯ in a different bar cannot carry E7",
            response: { code: CHORD_ONLY.replace("[4 ~ 2 ~]", "[4# ~ 2 ~]") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          { name: "all three doors, the tune bent with them", response: { code: HOOK }, expect: "pass" },
          {
            name: "beyond the brief: two visitors in half bars, a new tune, the organ",
            response: {
              code: code(
                changes("<C [Em E7] Am [C C7] F A7 Dm G7>"),
                'chords: chord(changes).anchor("a4").voicing().struct("x ~ x x ~ x ~ ~").s("organ").gain(.6)',
                BASS,
                mel("<[2 ~ 4 2] [4 ~ 6 4#] [5 ~ 4 2] [0 ~ 6b ~] [5 ~ 3 2] [0# ~ 2 4] [3 ~ 1 3] [1 ~ -1 ~]>"),
              ),
            },
            expect: "pass",
          },
          {
            name: "E7 that lands on A major: the right root, not vi",
            response: { code: loop("<C E7 A C F Am Dm G7>", PLAIN_TUNE) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "C7 that lands on F minor: the right root, not IV",
            response: { code: loop("<C Em Am C7 Fm Am Dm G7>", PLAIN_TUNE) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "A7 into Dm only, the tune on di: the C♯ counts, however the theory spells it",
            response: { code: loop("<C Em Am C F A7 Dm G7>", ballad("4", "6", "0#")) },
            expect: "pass",
          },
          {
            name: "E7 that does not land on A minor: it goes to F",
            response: { code: loop("<C E7 F C F Am Dm G7>", PLAIN_TUNE) },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
