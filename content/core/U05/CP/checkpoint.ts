// U05.CP Triads checkpoint (contracts §7.6; AUTHORING §10). The generated items come from the chord-spelling
// family (C02, C03), the inversion family (C04, perceptual, so it only sets C04's level) and the triad-quality
// ear family (E08, level-setting). These authored items cover what no family asks: writing four triads of
// four qualities on the staff, letter by letter (C02, C03); voicing a loop by hand so the notes glide instead
// of jumping (C01, C04, C05, which no family measures); and naming a chord read off the grand staff, its
// lowest note included (N04, N05). The reading family reads the bass clef from level 3 but gives evidence
// only for N02, N03 and N07, so N04 is measured here by the authored page item alone. Then the
// checkpoint Make: a chord loop of the learner's own over the Band's drums, voiced by hand.
// Spec: content/specs/U05.md, "U05.CP Triads checkpoint".
//
// Checked after U06.L01 (the checkpoint's place in the default order), but every word stays inside U05: in
// another legal order the checkpoint comes before U06.L01, so no "diatonic", no numerals, no "cadence".
// `chord()` and `.voicing()` are open from U05.L08; the authored items and the Make (`checkpoint-glide`)
// stay with hand-voiced chords (`note()`), because the unit is about building them and `voice-leading`
// grades hand voicings.
//
// Deviations from the spec, each for a musical reason:
// - build-the-qualities is a staff item in `pitches` mode (the notes of each triad, lowest first, letter by
//   letter), not `staff-expect.chords`: chords on the staff are not implemented yet (contracts §5.1). The
//   letters are what C02 and C03 test, and `pitches` grades them strictly.
// - The motion limit is three half steps, as in the voicing gate (U05.L07), not two. Two cannot voice F to
//   G (they share no note, so one voice moves a minor 3rd, or all three climb together), and a loop that
//   climbs every time round is not the smallest motion.
import { type CheckpointDef, defineCheckpoint, type Matcher } from "@oak/content-kit";

const BPM = 80;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;
/** A hand-voiced chord line: note lists, one chord a bar. */
const chords = (pattern: string, sound = "piano", extra = "") =>
  `chords: note("${pattern}").s("${sound}")${extra}`;
/** The root bass: one note a bar. */
const bass = (pattern: string, sound = "ebass") => `bass: note("${pattern}").s("${sound}").lpf(800)`;

// --- voice-the-loop -----------------------------------------------------------------------------------

/** C Am F G, one a bar, roots C2 A1 F2 G2. */
const LOOP_ROOTS = "<c2 a1 f2 g2>";
/** Every chord in root position: each change moves all three notes, the last two by a 4th or more. */
const JUMPS = "<[c4,e4,g4] [a3,c4,e4] [f3,a3,c4] [g3,b3,d4]>";
/**
 * Voice-led: C and Am share C and E, so only G moves (up to A); Am and F share A and C, so only E moves (up
 * to F); F and G share nothing, so C steps down to B, A to G, and F skips down to D (three half steps). From
 * G back to C, B and D step up and G stays: the loop closes where it started.
 */
const GLIDE = "<[c4,e4,g4] [c4,e4,a4] [c4,f4,a4] [b3,d4,g4]>";
/** The same idea from the 5th of C on top: E G C, E A C, F A C, D G B. */
const GLIDE_HIGH = "<[e4,g4,c5] [e4,a4,c5] [f4,a4,c5] [d4,g4,b4]>";
const LOOP = (pattern: string, sound = "piano", extra = "") =>
  code(bass(LOOP_ROOTS), chords(pattern, sound, extra));
const LOOP_STARTER = `${TEMPO}${bass(LOOP_ROOTS)}\n${chords(`⟪${JUMPS}⟫`)}`;
const VOICE_MATCHER: Matcher = {
  m: "all",
  of: [
    { m: "pcset", perOnset: true, bass: false, tracks: ["chords"] },
    {
      m: "rubric",
      rules: [
        {
          id: "glide",
          label: "No note moves more than three half steps at a change",
          required: true,
          skills: ["C05"],
          rule: "voice-leading",
          track: "chords",
          maxMovePerVoice: 3,
          voices: 3,
          // The loop repeats: G leads back into C, and that change counts too (as in the voicing gate).
          loop: true,
        },
      ],
    },
  ],
};

// --- name-from-the-page -------------------------------------------------------------------------------

/** F major over A: A2 alone on the bass staff, C4 F4 A4 above it on the treble staff. */
const F_OVER_A = code(bass("a2", "upright"), chords("[c4,f4,a4]"));

// --- the Make -----------------------------------------------------------------------------------------

/** Am F C G, roots A1 F2 C2 G2. */
const MAKE_ROOTS = "<a1 f2 c2 g2>";
/** The starter: every chord in root position, so every change jumps. */
const MAKE_JUMPS = "<[a3,c4,e4] [f3,a3,c4] [c4,e4,g4] [g3,b3,d4]>";
/** Voice-led: E steps to F, then F to E and A to G, then C to B and E to D; back to Am, every voice by a step. */
const MAKE_GLIDE = "<[a3,c4,e4] [a3,c4,f4] [g3,c4,e4] [g3,b3,d4]>";
const MAKE = (pattern: string, ...more: string[]) => code(bass(MAKE_ROOTS), chords(pattern), ...more);

export const checkpoint: CheckpointDef = defineCheckpoint({
  id: "U05.CP",
  title: "Triads checkpoint",
  covers: ["U05"],
  gated: ["C01", "C02", "C03", "C04", "C05", "N04", "N05"],
  levelSetting: ["E08"],
  version: 4,
  authored: [
    {
      kind: "staff-write",
      id: "build-the-qualities",
      version: 1,
      role: "checkpoint",
      meter: "3/4",
      prompt:
        "Write four triads on the staff, one a bar, each as its three notes from the root up: D minor, E diminished (E°), F major, C augmented (C+). Spell every note with its own letter, adding a sharp or flat where the 3rds need one.",
      skills: [
        { skill: "C02", w: 0.5 },
        { skill: "C03", w: 0.5 },
      ],
      hints: null,
      answer: {
        ui: "staff-input",
        clef: "treble",
        bars: 4,
        palette: { durations: ["4"], accidentals: true, ties: false, rests: false },
      },
      expect: {
        e: "pitches",
        spelled: ["D4", "F4", "A4", "E4", "G4", "Bb4", "F4", "A4", "C5", "C4", "E4", "G#4"],
        order: "sequence",
        withOctave: false,
      },
      feedbackText: {
        "staff.accidental":
          "{at}: {got} needs a different accidental on that same line or space. Count the half steps of each 3rd from the root: a minor 3rd has three, a major 3rd four.",
        "staff.enharmonic":
          "{at}: {got} is the right key with the wrong letter. A triad skips one letter each time — respell it on the letter a 3rd above the note before it.",
      },
      tests: [
        {
          name: "Dm, E°, F, C+",
          response: { staff: "D4:4 F4:4 A4:4 E4:4 G4:4 Bb4:4 F4:4 A4:4 C5:4 C4:4 E4:4 G#4:4" },
          expect: "pass",
        },
        {
          name: "in another octave",
          response: { staff: "D5:4 F5:4 A5:4 E4:4 G4:4 Bb4:4 F4:4 A4:4 C5:4 C5:4 E5:4 G#5:4" },
          expect: "pass",
        },
        {
          name: "E° written as E minor: B natural",
          response: { staff: "D4:4 F4:4 A4:4 E4:4 G4:4 B4:4 F4:4 A4:4 C5:4 C4:4 E4:4 G#4:4" },
          expect: "fail",
          feedback: ["staff.accidental"],
        },
        {
          name: "C+ spelled with A♭",
          response: { staff: "D4:4 F4:4 A4:4 E4:4 G4:4 Bb4:4 F4:4 A4:4 C5:4 C4:4 E4:4 Ab4:4" },
          expect: "fail",
          feedback: ["staff.enharmonic"],
        },
        {
          name: "D major instead of D minor",
          response: { staff: "D4:4 F#4:4 A4:4 E4:4 G4:4 Bb4:4 F4:4 A4:4 C5:4 C4:4 E4:4 G#4:4" },
          expect: "fail",
          feedback: ["staff.accidental"],
        },
      ],
    },
    {
      kind: "code-modify",
      id: "voice-the-loop",
      version: 2,
      role: "checkpoint",
      prompt:
        "C, Am, F and G play over their roots. Rearrange the upper three notes of each chord, keeping the same letters. At every change, including G back to C, move each voice at most three half steps. The bass keeps each chord in root position.",
      skills: [
        { skill: "C01", w: 0.3 },
        { skill: "C04", w: 0.2 },
        { skill: "C05", w: 0.5 },
      ],
      hints: null,
      code: { starter: LOOP_STARTER },
      reference: { solutions: [LOOP(GLIDE)], bars: 4 },
      matcher: VOICE_MATCHER,
      constraints: [{ c: "edit-only-regions", feedback: "code.edit-outside" }],
      feedbackText: {
        "harmony.pcset":
          "Bar {bar}: your chord has {got}, which changes one of the chord's notes. Keep each chord's three letters and change only where they sit.",
        "harmony.voice-leap":
          "Bar {bar}. Moving from {from} to {to} takes {semis} half steps. Try a nearer note like {nearest}.",
        "harmony.voice-count": "Bar {bar} has {got} upper notes. Keep three, with the bass below.",
        "rubric.unmet": "{detail}",
      },
      target: { audible: true, showRoll: false },
      tests: [
        { name: "reference", response: { code: LOOP(GLIDE) }, expect: "pass" },
        {
          name: "the same idea from E G C",
          response: { code: LOOP(GLIDE_HIGH) },
          expect: "pass",
        },
        {
          name: "unchanged",
          response: { code: LOOP(JUMPS) },
          expect: "fail",
          feedback: ["code.unchanged"],
        },
        {
          name: "four voices instead of three",
          response: { code: LOOP("<[c4,e4,g4,c5] [c4,e4,a4,c5] [c4,f4,a4,c5] [b3,d4,g4,b4]>") },
          expect: "fail",
          feedback: ["harmony.voice-count"],
        },
        {
          name: "Am and F smooth, G still in root position under F",
          response: { code: LOOP("<[c4,e4,g4] [c4,e4,a4] [c4,f4,a4] [g4,b4,d5]>") },
          expect: "fail",
          feedback: ["harmony.voice-leap"],
        },
        {
          // The theory-c A4 case here: every change inside the loop is smooth, but G (D G B) back to the first C
          // (C E G) moves its notes 2, 3 and 4 half steps down.
          name: "smooth inside, but G leaps back down to the first C",
          response: { code: LOOP("<[c4,e4,g4] [c4,e4,a4] [c4,f4,a4] [d4,g4,b4]>") },
          expect: "fail",
          feedback: ["harmony.voice-leap"],
        },
        {
          name: "from C with G at the bottom: G C E, A C E, A C F, G B D",
          response: { code: LOOP("<[g3,c4,e4] [a3,c4,e4] [a3,c4,f4] [g3,b3,d4]>") },
          expect: "pass",
        },
        {
          name: "A minor played as A major (C♯)",
          response: { code: LOOP("<[c4,e4,g4] [c#4,e4,a4] [c4,f4,a4] [b3,d4,g4]>") },
          expect: "fail",
          feedback: ["harmony.pcset"],
        },
      ],
    },
    {
      kind: "fact",
      id: "name-from-the-page",
      version: 1,
      role: "checkpoint",
      prompt:
        "A chord shows on the grand staff: one note on the bass staff, three on the treble staff. Type its chord symbol. If the lowest note is not the root, add a slash and that note.",
      skills: [
        { skill: "N04", w: 0.4 },
        { skill: "N05", w: 0.6 },
      ],
      hints: null,
      stimulus: { src: "code", code: F_OVER_A, bars: 1, showCode: false, showStaff: true },
      answer: { ui: "text", normalize: "chord" },
      correct: { text: ["F/A"] },
      // The catalog line says "Listen to both", but this item is read off the page.
      feedbackText: {
        "id.wrong":
          "Not {got}. Stack the chord's letters in 3rds to find its root and quality, then read the bass staff: its note is the lowest of all.",
      },
      spelling: "strict",
      order: "set",
      tests: [
        { name: "F/A", response: { answer: { text: ["F/A"] } }, expect: "pass" },
        { name: "the root position name: F", response: { answer: { text: ["F"] } }, expect: "fail" },
        {
          name: "the bass read on the treble staff's lines: F/C",
          response: { answer: { text: ["F/C"] } },
          expect: "fail",
        },
        { name: "named from the bass up: Am", response: { answer: { text: ["Am"] } }, expect: "fail" },
      ],
    },
  ],
  recipe: {
    items: [12, 16],
    perSkillMin: 2,
    families: {
      C01: ["fam.code.functions"],
      C02: ["fam.chd.spell"],
      C03: ["fam.chd.spell"],
      C04: ["fam.chd.inversion"],
      N04: ["fam.not.read"],
      N05: ["fam.chd.spell"],
      E08: ["fam.chd.quality-triad"],
    },
  },
  make: {
    kind: "code-make",
    id: "checkpoint-glide",
    version: 2,
    role: "checkpoint",
    title: "Chords that glide",
    prompt:
      "Voice Am F C G by hand or choose your own triads. Play one triad per bar, using at least two different chords. Move each of the three voices by at most three half steps, even back to bar 1. Start each bar’s bass on a note of that triad below the voices.",
    skills: [{ skill: "C05", w: 1 }],
    hints: null,
    key: { tonic: "C", mode: "major" },
    bpm: BPM,
    code: { starter: MAKE(MAKE_JUMPS) },
    bars: [4, 8],
    saveAs: "sketch",
    feedbackText: { "rubric.unmet": "{detail}" },
    rubric: [
      {
        id: "glide",
        label:
          "At every change, the last chord back to the first included, no note of `chords` moves more than three half steps",
        required: true,
        skills: ["C05"],
        rule: "custom",
        fn: "chord-loop",
        params: { part: "free-hand", soundingNotes: true, maxMovePerVoice: 3 },
      },
      {
        id: "an-inversion",
        label: "At least one chord in inversion, its 3rd or 5th lowest",
        required: false,
        skills: ["C04"],
        rule: "chord-inversions",
        min: 1,
      },
      {
        id: "a-tune",
        label: "A tune on its own line, such as `mel`",
        required: false,
        skills: ["M01"],
        rule: "tracks",
        min: 1,
        roles: ["melody"],
      },
    ],
    tests: [
      {
        name: "the starter: every chord in root position",
        response: { code: MAKE(MAKE_JUMPS) },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      { name: "minimal: the same four, voice-led", response: { code: MAKE(MAKE_GLIDE) }, expect: "pass" },
      {
        name: "a five-bar climb and return closes on itself",
        response: {
          code: code(
            bass("<c2 d2 e2 d2 c2>"),
            chords("<[c4,e4,g4] [d4,f#4,a4] [e4,g#4,b4] [d4,f#4,a4] [c4,e4,g4]>"),
          ),
        },
        expect: "pass",
      },
      {
        name: "their own progression in D, upper notes in a different order with passing bass notes",
        response: {
          code: code(bass("<[d2 e2] g2 a2 d2>"), chords("<[a4,d4,f#4] [b4,d4,g4] [a4,c#4,e4] [a4,d4,f#4]>")),
        },
        expect: "pass",
      },
      {
        name: "only two bars, then silence",
        response: { code: MAKE("<[a3,c4,e4] [a3,c4,f4] ~ ~>") },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "two smooth voices, no triads",
        response: { code: MAKE("<[a3,c4] [a3,c4] [g3,c4] [g3,b3]>") },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "a passing pair cannot replace a complete triad",
        response: { code: MAKE("<[a3,c4,e4] [[a3,c4,f4] [a3,c4]] [g3,c4,e4] [g3,b3,d4]>") },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "one repeated triad with its own bass note",
        response: { code: code(bass("a1"), chords("[a3,c4,e4]")) },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "bass left on D♭ under all four chords",
        response: { code: code(bass("db2"), chords(MAKE_GLIDE)) },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "no bass under the chords",
        response: { code: code(chords(MAKE_GLIDE)) },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "beyond the brief: C/E in the bass, the chords twice a bar on the Rhodes, and a tune",
        response: {
          code: code(
            bass("<a1 f2 e2 g2>"),
            chords("<[a3,c4,e4]*2 [a3,c4,f4]*2 [g3,c4,e4]*2 [g3,b3,d4]*2>", "rhodes", ".gain(.7)"),
            'mel: n("<[4 ~ 2 ~] [5 ~ 3 2] [2 ~ 0 ~] [1 ~ ~ ~]>").scale("C5:major").s("piano")',
          ),
        },
        expect: "pass",
      },
      {
        name: "C Am F G of your own, smooth inside, but G leaps back to the first C",
        response: { code: code(bass(LOOP_ROOTS), chords("<[c4,e4,g4] [c4,e4,a4] [c4,f4,a4] [d4,g4,b4]>")) },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "voice-led until the last chord, which jumps to G B D up high",
        response: { code: MAKE("<[a3,c4,e4] [a3,c4,f4] [g3,c4,e4] [g4,b4,d5]>") },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
    ],
  },
});
export default checkpoint;
