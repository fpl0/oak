// U17.CP Chromatic checkpoint (contracts §7.6; AUTHORING §10), the last checkpoint of the core. It covers U15, U16
// and U17 (U15 and U16 have no checkpoint of their own). Passed or soft-passed, it opens C7 and J5 (gate
// `J.reharmonization`). The generated items come from `fam.har.chromatic` at the learner's level (which bar holds
// the chord from outside the key, applied or borrowed): it measures H12 and, as level-setting, E12b. Chromatic
// degrees in context (E12a, `fam.deg.fet-chromatic`) and hearing a key change (E13, `fam.har.modulation`) are
// level-setting re-tests that never block. H13 and H14 have no drill family, so the authored items measure them,
// each in a key the lessons did not drill it in:
// - name-the-colours: eight bars in G read from their chord names, numbered: a secondary dominant with its
//   target, and three chords borrowed from G minor (H12, H13);
// - lift-the-last-chorus: a song in G in three sections whose last chorus is lifted a whole step, to A: two key
//   plans after `arrange()` and four new chord names (H14);
// - two-names-one-chord: the pivot of a move from F to C, named in both keys (H14).
// The Make is a song of the learner's own in sections over the Band's drums: a last chorus that lifts a whole
// step is the one required rule (H14); a colour chord chosen on purpose, applied or borrowed, and the same tune a
// step higher are suggestions.
// Spec: content/specs/U17.md, "U17.CP Chromatic checkpoint".
//
// Every authored item and the required rule are implemented shapes: `rn-palette` with `secondary` and `borrowed`,
// `slotKeys` (rn-palette.slot-keys), `events` in absolute pitch, `key-change` on the last section (+2, four bars or
// more: the last chorus is a whole step above the chorus before it, on every line; corrections pass: `in-key` on
// the last section alone passed a song in A, or on one chord, from the first bar). The suggestions use
// `contains-rn` with `kind` and `key-change` with `sameMelody` (verified: the lift alone ticks neither colour
// line, and chord names left in G do not count as the same tune a step higher). A colour chord is never needed to
// pass, and a song with one but no lift does not.
//
// No sung item is gated (contracts §7.6, §8): a learner in Quiet mode passes the same checkpoint. Checked at its
// place in the default order (session 177, after U17.L04 and GYM.16): every U15–U17 tool and word is the learner's.
import { type CheckpointDef, defineCheckpoint, type KeySpec, type Matcher } from "@oak/content-kit";

const BPM = 112;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const G_MAJOR: KeySpec = { tonic: "G", mode: "major" };
const F_MAJOR: KeySpec = { tonic: "F", mode: "major" };

// --- name-the-colours ---------------------------------------------------------------------------------------

/**
 * I V7/ii ii iv | I ♭VI ♭VII I in G: E7 leans into Am (its G♯ is the leading note of A); Cm, E♭ and F come from
 * G minor (B♭, E♭ and F are G minor's own notes).
 */
const COLOURS = code(
  'const changes = "<G E7 Am Cm G Eb F G>"\n',
  'bass: chord(changes).rootNotes(2).s("upright")',
  'chords: chord(changes).voicing().s("rhodes")',
);
const COLOURS_RN = ["I", "V7/ii", "ii", "iv", "I", "bVI", "bVII", "I"];

/** Known wrong for the Make: twelve bars on one chord and one note that never change key (corrections pass). */
const NO_LIFT_SONG = (chordName: string, note: string) =>
  code(
    `const chordsVerse = chord("${chordName}").voicing()`,
    "const chordsChorus = chordsVerse",
    `const bassVerse = note("${note}2")`,
    "const bassChorus = bassVerse",
    `const melVerse = note("${note}4")`,
    "const melChorus = melVerse",
    "",
    'chords: arrange([4, chordsVerse], [4, chordsChorus], [4, chordsChorus]).s("piano")',
    'bass: arrange([4, bassVerse], [4, bassChorus], [4, bassChorus]).s("ebass").lpf(700)',
    'mel: arrange([4, melVerse], [4, melChorus], [4, melChorus]).s("piano")',
  );

// --- lift-the-last-chorus -----------------------------------------------------------------------------------

/** U17.L02's tunes: the verse low and close (B B A | G | C C B | A in G), the chorus a 5th higher. */
const VERSE_TUNE = "<[2 ~ 2 1] [0 ~ ~ ~] [3 ~ 3 2] [1 ~ ~ ~]>";
const CHORUS_TUNE = "<[4 ~ 4 5] [4 ~ 1 ~] [5 ~ 5 7] [7 ~ 5 ~]>";
/** One `arrange()` per track: verse, chorus, chorus, four bars each (12 bars). */
const vcc = (role: string, last = `${role}Chorus`) =>
  `arrange([4, ${role}Verse], [4, ${role}Chorus], [4, ${last}])`;
/** Verse G Em C D, chorus G D Em C (I vi IV V, I V vi IV); `chordsChorus2` is the last chorus. */
const song = (lifted: string, bassScale: string, melScale: string) =>
  `${TEMPO}${[
    'const chordsVerse = chord("<G Em C D>").dict("triads").anchor("e4").mode("below").voicing().struct("x ~ x ~")',
    'const chordsChorus = chord("<G D Em C>").dict("triads").anchor("e4").mode("below").voicing().struct("x*4")',
    `const chordsChorus2 = chord("<${lifted}>").dict("triads").anchor("e4").mode("below").voicing().struct("x*4")`,
    'const bassVerse = n("<0 5 3 4>").struct("x ~ ~ x")',
    'const bassChorus = n("<0 4 5 3>").struct("x ~ x x")',
    `const melVerse = n("${VERSE_TUNE}")`,
    `const melChorus = n("${CHORUS_TUNE}")`,
  ].join("\n")}\n\n${[
    `chords: ${vcc("chords", "chordsChorus2")}.s("piano")`,
    `bass: ${vcc("bass")}.scale("${bassScale}").s("ebass").lpf(700)`,
    `mel: ${vcc("mel")}.scale("${melScale}").s("piano")`,
  ].join("\n")}`;
const LIFT_STARTER = song("⟪G D Em C⟫", "⟪G1:major⟫", "⟪G4:major⟫");
const LIFTED = song("A E F#m D", "<G1:major!8 A1:major!4>", "<G4:major!8 A4:major!4>");
/** A lifted line is its notes, where they sound (contracts §6.8): compared in absolute pitch on every track. */
const NOTES: Matcher = { m: "events", pitch: "absolute", rhythm: "onsets", durations: false };

// --- two-names-one-chord ------------------------------------------------------------------------------------

/** F to C through Dm: vi in F, ii in C, then G7 and C confirm the new key. */
const PIVOT = code(
  'const changes = "<F Dm G7 C>"\n',
  'bass: chord(changes).rootNotes(2).s("upright")',
  'chords: chord(changes).voicing().s("rhodes")',
);

// --- the Make -----------------------------------------------------------------------------------------------

/** Distinct song in F major (lifting to G): verse F B♭ Gm C, chorus F Dm B♭ C (I vi IV V). */
const MAKE_VERSE_TUNE = "<[0 ~ 2 4] [3 ~ 5 ~] [3 ~ 1 3] [4 ~ 1 ~]>";
const MAKE_CHORUS_TUNE = "<[7 ~ 5 4] [5 ~ 7 ~] [5 ~ 3 5] [6 ~ 4 ~]>";
const makeSong = (lifted: string, bassScale: string, melScale: string, tune = MAKE_CHORUS_TUNE) =>
  `${TEMPO}${[
    'const chordsVerse = chord("<F Bb Gm C>").anchor("g4").voicing().struct("x ~ x ~")',
    'const chordsChorus = chord("<F Dm Bb C>").anchor("g4").voicing().struct("x*4")',
    `const chordsChorus2 = chord("<${lifted}>").anchor("g4").voicing().struct("x*4")`,
    'const bassVerse = n("<0 3 1 4>").struct("x ~ ~ x")',
    'const bassChorus = n("<0 5 3 4>").struct("x ~ x x")',
    `const melVerse = n("${MAKE_VERSE_TUNE}")`,
    `const melChorus = n("${tune}")`,
  ].join("\n")}\n\n${[
    `chords: ${vcc("chords", "chordsChorus2")}.s("piano")`,
    `bass: ${vcc("bass")}.scale("${bassScale}").s("ebass").lpf(700)`,
    `mel: ${vcc("mel")}.scale("${melScale}").s("piano")`,
  ].join("\n")}`;
/** Give just the first F. Both choruses need a tune from the player, even after the key plan changes. */
const SEED = "<7 ~ ~ ~>";
const MAKE_STARTER = makeSong("F Dm Bb C", "F1:major", "F4:major", SEED);
const MAKE_LIFTED = makeSong("G Em C D", "<F1:major!8 G1:major!4>", "<F4:major!8 G4:major!4>");
/**
 * Beyond the brief: D7 (V7/ii) leads the verse into Gm; B♭ turns to B♭m (iv, borrowed from F minor) in bar 3
 * of the chorus; the last chorus lifts a whole step to G major on every line, with strings for the lift.
 */
const MAKE_RICH = `${TEMPO}${[
  'const chordsVerse = chord("<F D7 Gm C>").anchor("g4").voicing().struct("x ~ x ~")',
  'const chordsChorus = chord("<F Dm [Bb Bbm] C>").anchor("g4").voicing().struct("x*4")',
  'const chordsChorus2 = chord("<G Em C D>").anchor("g4").voicing().struct("x*4")',
  'const bassVerse = n("<0 5 1 4>").struct("x ~ ~ x")',
  'const bassChorus = n("<0 5 3 4>").struct("x ~ x x")',
  'const melVerse = n("<[0 ~ 2 4] [5 ~ 2 ~] [3 ~ 1 3] [4 ~ 1 ~]>")',
  'const melChorus = n("<[7 ~ 5 4] [5 ~ 7 ~] [5 ~ 3 3] [6 ~ 4 ~]>")',
  'const padChorus = n("<[4,7] [5,7] [3,5] [4,6]>")',
].join("\n")}\n\n${[
  `chords: ${vcc("chords", "chordsChorus2")}.s("rhodes")`,
  `bass: ${vcc("bass")}.scale("<F1:major!8 G1:major!4>").s("ebass").lpf(700)`,
  `mel: ${vcc("mel")}.scale("<F4:major!8 G4:major!4>").s("piano")`,
  'pad: arrange([4, silence], [4, silence], [4, padChorus]).scale("<F3:major!8 G3:major!4>").s("strings").gain(.4)',
].join("\n")}`;

export const checkpoint: CheckpointDef = defineCheckpoint({
  id: "U17.CP",
  title: "Chromatic checkpoint",
  covers: ["U15", "U16", "U17"],
  gated: ["H12", "H13", "H14"],
  levelSetting: ["E12a", "E12b", "E13"],
  version: 3,
  authored: [
    {
      kind: "fact",
      id: "name-the-colours",
      version: 1,
      role: "checkpoint",
      key: G_MAJOR,
      prompt:
        "Write the numeral of each of the eight chords, one a bar, in G major: G, E7, Am, Cm, G, E♭, F, G. Name a chord from outside the key either as the V7 of the chord it leads to, or as a chord borrowed from G minor.",
      skills: [
        { skill: "H12", w: 0.4 },
        { skill: "H13", w: 0.6 },
      ],
      hints: null,
      stimulus: { src: "code", code: COLOURS, bars: 8, showCode: true },
      answer: { ui: "rn-palette", slots: 8, allow: ["triads", "sevenths", "secondary", "borrowed"] },
      correct: { rn: COLOURS_RN },
      spelling: "enharmonic",
      order: "sequence",
      // The catalog describes a miss on an applied chord as if the chord were the key's own (U15.L02's note); this
      // says what an outside chord's numeral is made of, and still fits a miss on the key's own chords.
      feedbackText: {
        "harmony.rn-degree":
          "Chord {slot}: {got} does not fit {expChord} here. Check the root against G major first. A chord with a note the key does not own is either the V7 of the chord it leads to, or a chord of G minor.",
        "harmony.rn-case":
          "Chord {slot}: {got} is close, but check upper or lower case: a chord borrowed from minor can be minor where the key's own is major.",
      },
      tests: [
        { name: "the numerals", response: { answer: { rn: COLOURS_RN } }, expect: "pass" },
        {
          name: "VI7 for V7/ii: E7 named as if it were the key's own chord",
          response: { answer: { rn: ["I", "VI7", "ii", "iv", "I", "bVI", "bVII", "I"] } },
          expect: "fail",
          feedback: ["harmony.rn-degree"],
        },
        {
          name: "VI for ♭VI: E♭ is a half step lower than the key's E",
          response: { answer: { rn: ["I", "V7/ii", "ii", "iv", "I", "VI", "bVII", "I"] } },
          expect: "fail",
          feedback: ["harmony.rn-degree"],
        },
        {
          name: "IV for iv: Cm read as the key's C",
          response: { answer: { rn: ["I", "V7/ii", "ii", "IV", "I", "bVI", "bVII", "I"] } },
          expect: "fail",
          feedback: ["harmony.rn-case"],
        },
      ],
    },
    {
      kind: "code-modify",
      id: "lift-the-last-chorus",
      version: 1,
      role: "checkpoint",
      key: G_MAJOR,
      prompt:
        "Lift the last chorus, bars 9 to 12, a whole step from G to A. Bass and tune: change each `.scale()` to a key plan counted in bars of the whole song, G major for 8 bars, then A major for 4. Chords: move every name in `chordsChorus2` up a whole step.",
      skills: [{ skill: "H14", w: 1 }],
      hints: null,
      code: { starter: LIFT_STARTER },
      reference: { solutions: [LIFTED], bars: 12 },
      matcher: NOTES,
      constraints: [
        { c: "edit-only-regions", feedback: "code.edit-outside" },
        {
          c: "must-not-use",
          tool: "tb.transpose",
          why: "after `.scale()` it moves the notes but leaves the key behind. Write the key plan in `.scale()`.",
          feedback: "code.must-not-use",
        },
      ],
      target: { audible: true, showRoll: false, revealRollAfter: 1 },
      // Without the key plan in the grader, a wrong note of the lifted bars would be worded in degrees of G.
      feedbackText: {
        "melody.wrong-degree":
          "Bar {bar}, {beatLabel}: not the target's note. Bars 1–8 are in G major, bars 9–12 the same numbers in A major. Check the two keys, their octave and the counts after `!` (eight and four).",
      },
      tests: [
        { name: "reference", response: { code: LIFTED }, expect: "pass" },
        {
          name: "verse and first chorus counted apart",
          response: {
            code: song(
              "A E F#m D",
              "<G1:major!4 G1:major!4 A1:major!4>",
              "<G4:major!4 G4:major!4 A4:major!4>",
            ),
          },
          expect: "pass",
        },
        {
          name: "unchanged",
          response: { code: song("G D Em C", "G1:major", "G4:major") },
          expect: "fail",
          feedback: ["code.unchanged"],
        },
        {
          name: "the plans counted like one section: four and four",
          response: { code: song("A E F#m D", "<G1:major!4 A1:major!4>", "<G4:major!4 A4:major!4>") },
          expect: "fail",
          feedback: ["melody.wrong-degree"],
        },
        {
          name: "bass and tune lifted, the chord names left in G",
          response: { code: song("G D Em C", "<G1:major!8 A1:major!4>", "<G4:major!8 A4:major!4>") },
          expect: "fail",
          feedback: ["melody.wrong-degree"],
        },
        {
          name: "a half step: A♭ for A",
          response: { code: song("Ab Eb Fm Db", "<G1:major!8 Ab1:major!4>", "<G4:major!8 Ab4:major!4>") },
          expect: "fail",
          feedback: ["melody.wrong-degree"],
        },
      ],
    },
    {
      kind: "fact",
      id: "two-names-one-chord",
      version: 1,
      role: "checkpoint",
      key: { tonic: "F", mode: "major" },
      prompt:
        "Dm is the pivot chord of F, Dm, G7, C, a move from F major to C major. Write its numeral twice: in the first slot its numeral in F major, in the second its numeral in C major.",
      skills: [{ skill: "H14", w: 1 }],
      hints: null,
      stimulus: { src: "code", code: PIVOT, bars: 4, showCode: true },
      answer: {
        ui: "rn-palette",
        slots: 2,
        allow: ["triads"],
        labels: ["In F major", "In C major"],
        slotKeys: [
          { tonic: "F", mode: "major" },
          { tonic: "C", mode: "major" },
        ],
      },
      correct: { rn: ["vi", "ii"] },
      spelling: "enharmonic",
      order: "sequence",
      tests: [
        { name: "vi, then ii", response: { answer: { rn: ["vi", "ii"] } }, expect: "pass" },
        {
          name: "the two keys swapped",
          response: { answer: { rn: ["ii", "vi"] } },
          expect: "fail",
          feedback: ["harmony.rn-degree"],
        },
        {
          name: "VI and II: D minor read as major",
          response: { answer: { rn: ["VI", "II"] } },
          expect: "fail",
          feedback: ["harmony.rn-case"],
        },
      ],
    },
  ],
  recipe: {
    items: [12, 16],
    perSkillMin: 2,
    families: {
      H12: ["fam.har.chromatic"],
      H13: ["fam.har.rn"],
      E12a: ["fam.deg.fet-chromatic"],
      E12b: ["fam.har.chromatic"],
      E13: ["fam.har.modulation"],
    },
  },
  make: {
    kind: "code-make",
    id: "checkpoint-last-chorus",
    version: 4,
    role: "checkpoint",
    title: "The last chorus lifts",
    prompt:
      "Sing a four-bar hook in F. Write it in `melChorus`, keeping or replacing the first note. Let the tune move through both halves of each chorus. Lift the last chorus to G in bars 9–12. Listen for the change in tune, bass and chords. Try an applied or borrowed chord in the verse.",
    skills: [{ skill: "H14", w: 1 }],
    hints: null,
    key: F_MAJOR,
    bpm: BPM,
    code: { starter: MAKE_STARTER },
    bars: [12, 24],
    saveAs: "sketch",
    rubric: [
      {
        id: "last-chorus-in-g",
        label:
          "The last chorus is a whole step above the chorus before it, in G, on chords, bass and tune, for 4 bars or more",
        required: true,
        skills: ["H14"],
        rule: "key-change",
        at: "last",
        semitones: [2],
        minBarsAfter: 4,
        requireTrio: true,
      },
      {
        id: "applied",
        label: "A secondary dominant that moves to the chord it leans into",
        required: false,
        skills: ["H12"],
        rule: "contains-rn",
        rn: [],
        kind: ["secondary-dominant"],
        mustResolve: true,
        min: 1,
      },
      {
        id: "borrowed",
        label: "A chord borrowed from F minor, such as B♭m or D♭",
        required: false,
        skills: ["H13"],
        rule: "contains-rn",
        rn: [],
        kind: ["borrowed"],
        min: 1,
      },
      {
        id: "same-tune-higher",
        label:
          "The last chorus plays the same tune as the chorus before it, a whole step higher, for 4 bars or more",
        required: false,
        skills: ["H14"],
        rule: "key-change",
        at: "last",
        semitones: [2],
        minBarsAfter: 4,
        sameMelody: true,
      },
    ],
    feedbackText: { "rubric.unmet": "{label} · {detail}" },
    tests: [
      {
        name: "the starter: everything in F",
        response: { code: MAKE_STARTER },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "a key plan alone leaves the chorus with only one note",
        response: { code: makeSong("G Em C D", "<F1:major!8 G1:major!4>", "<F4:major!8 G4:major!4>", SEED) },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "a spare chorus in long notes",
        response: {
          code: makeSong("G Em C D", "<F1:major!8 G1:major!4>", "<F4:major!8 G4:major!4>", "<7 5 3 6>"),
        },
        expect: "pass",
      },
      {
        name: "minimal: the last chorus lifted on every line",
        response: { code: MAKE_LIFTED },
        expect: "pass",
      },
      ...["mel", "bass", "chords"].map((track) => ({
        name: `the ${track} line disappears`,
        response: { code: MAKE_LIFTED.replace(new RegExp(`^${track}:.*`, "m"), "") },
        expect: "fail" as const,
        feedback: ["rubric.unmet" as const],
      })),
      {
        name: "beyond the brief: D7 into Gm, a borrowed B♭m, strings for the lift",
        response: { code: MAKE_RICH },
        expect: "pass",
      },
      {
        name: "bass and tune lifted, the chord names left in F",
        response: { code: makeSong("F Dm Bb C", "<F1:major!8 G1:major!4>", "<F4:major!8 G4:major!4>") },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "the whole song in G: the last chorus is in G, but nothing lifts",
        response: { code: NO_LIFT_SONG("G", "g") },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "one C chord throughout: in both keys at once, and nothing lifts",
        response: { code: NO_LIFT_SONG("C", "c") },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
      {
        name: "the lift with the tune an octave higher",
        response: { code: makeSong("G Em C D", "<F1:major!8 G1:major!4>", "<F5:major!8 G5:major!4>") },
        expect: "pass",
      },
      {
        name: "a colour chord, and no lift",
        response: {
          code: makeSong("F Dm Bb C", "F1:major", "F4:major").replace("<F Bb Gm C>", "<F Bbm Gm C>"),
        },
        expect: "fail",
        feedback: ["rubric.unmet"],
      },
    ],
  },
});
export default checkpoint;
