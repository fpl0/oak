// U14 Modes: the unit spec (rendered to content/specs/U14.md by `bun scripts/content/spec.ts`). Six lessons,
// the checkpoint U14.CP and the capstone C6 "Modal Vamp". A mode is taught as a colour: a scale the learner
// knows with ONE note changed, heard before it is named. Every hook was evaluated with headless Strudel and is
// linted in its lesson by content/validate/specs.test.ts; every rule a lesson Make requires was graded in its
// modal key with the real grader. U14.L01 is the exemplar, written and passing (content/core/U14/L01).
import type { UnitSpec } from "./types.ts";

const G_MAJOR = { tonic: "G", mode: "major" } as const;
const G_MIX = { tonic: "G", mode: "mixolydian" } as const;
const D_MINOR = { tonic: "D", mode: "minor" } as const;
const D_DORIAN = { tonic: "D", mode: "dorian" } as const;
const F_MAJOR = { tonic: "F", mode: "major" } as const;
const E_MINOR = { tonic: "E", mode: "minor" } as const;
const T = (bpm: number) => `setcpm(${bpm}/4)\n\n`;

/** What every U14 lesson's code may lean on from U01–U13. */
const BASE = [
  "tb.setcpm",
  "tb.label",
  "tb.mini.seq",
  "tb.mini.rest",
  "tb.mini.sub",
  "tb.mini.alt",
  "tb.mini.elongate",
  "tb.mini.replicate",
  "tb.mini.repeat",
  "tb.mini.stack",
  "tb.n",
  "tb.n.range",
  "tb.scale",
  "tb.scale.patterned",
  "tb.s.pitched",
  "snd.piano",
  "snd.ebass",
  "tb.lpf",
  "tb.feature.degree-labels",
] as const;
/** Chords by name, one string for chords and bass (U05.L08, U08.L04), numerals in the chord band (U06.L02). */
const CHORDS = [
  "tb.const",
  "tb.chord",
  "tb.anchor",
  "tb.voicing",
  "tb.rootNotes",
  "tb.struct",
  "tb.gain",
  "chord.triad",
  "tb.feature.chord-symbols",
  "tb.feature.rn",
] as const;
const SEVENTHS = ["chord.dom7", "chord.seventh"] as const;

/** One string drives the chords and the bass. */
const band = (form: string, chords: string, bass: string, ...lines: string[]) =>
  [`const changes = "${form}"`, "", chords, bass, ...lines].join("\n");

/** U14.L01: the riff (G G F G . B D . | F . D B G . F G in Mixolydian) and a bass that walks 5, 7 up to home. */
const RIFF = "<[0 0 -1 0 ~ 2 4 ~] [6 ~ 4 2 0 ~ -1 0]>";
/** U14.L02: one bar on each chord of G F C G, every strong note a chord note. */
const ROCK_RIFF =
  "<[g3 ~ b3 d4 ~ d4 b3 ~] [a3 ~ a4 a3 ~ a3 a4 ~] [c4 ~ e4 g4 ~ e4 c4 ~] [d4 b3 g3 ~ ~ ~ ~ ~]>";
/** Old Joe Clark, the first four bars of the A part: sol la te la | sol fa mi | sol la te la | sol. */
const OLD_JOE = "<[4 5 6 5] [4 3 2@2] [4 5 6 5] [4@2 ~@2]>";
/** U14.L03: A . B A . F D . | B . A F . E F . in Dorian (B♭ for B in minor). */
const DORIAN_TUNE = "<[4 ~ 5 4 ~ 2 0 ~] [5 ~ 4 2 ~ 1 2 ~]>";
/** Drunken Sailor, the verse, eight bars in D Dorian; bar 6 climbs sol la te do through the raised 6. */
const SAILOR =
  "<[4 [4 4] 4 [4 4]] [4 0 2 4] [3 [3 3] 3 [3 3]] [3 -1 1 3] [4 [4 4] 4 [4 4]] [4 5 6 7] [6 4 3 1] [0@2 0@2]>";
/** U14.L04: F . A B | D . B . in Lydian (B♭ for B in major). */
const LYDIAN_TUNE = "<[0 ~ 2 3] [5 ~ 3 ~]>";
/** U14.L05: E . F E . G F E | F . A F . E . . in Phrygian (F♯ for F in minor). */
const PHRYGIAN_RIFF = "<[0 ~ 1 0 ~ 2 1 0] [1 ~ 3 1 ~ 0 ~ ~]>";

export const U14: UnitSpec = {
  unit: "U14",
  title: "Modes",
  summary:
    'Six lessons, a checkpoint and a capstone on four colours the learner has heard all their life and never had a name for. A mode is taught here one way only: take a scale the learner already knows, change ONE note, and listen. G major with its 7th lowered is G Mixolydian, the sound of a rock riff (U14.L01, the exemplar); that lowered 7th brings a chord of its own, ♭VII, and the loop I–♭VII–IV, with Old Joe Clark as the old tune that sings it (U14.L02). D minor with its 6th raised is D Dorian, the two-chord groove i–IV of funk and soul and the tune of Drunken Sailor (U14.L03). F major with its 4th raised is F Lydian, the floating I–II of film music and dream pop (U14.L04). E minor with its 2nd lowered is E Phrygian, the i–♭II of flamenco and heavy riffs (U14.L05). The lab puts all six colours on one home note, brightest to darkest, each one note from the next, trains the ear to name them, and ends in a vamp of the learner\'s own (U14.L06). The learner never "starts the major scale on another note": that the four modes of this unit can all be played on the white keys is noticed once, in the lab, after the colours are in the ear. In the default order U14.L01 is session 145, before U13.CP (147); U14.L02–L04 are 148–150, GYM.15, then U14.L05–L06 (152–153), U15.L01 (154) and U14.CP (155), which opens C6 (sessions 157–158, after CF-T.S1) and the chord-scale lesson J2.L04 of the jazz track.',
  conventions: [
    'The one rule of the unit: a mode is a scale the learner knows with one note changed, and the sound comes first. Every lesson opens with the same music twice, on the known scale and then on the mode, so the change is heard before anything is said. No lesson, hint or feedback text derives a mode by "starting the major scale on another note", and none says "the second mode of C major". The fact that G Mixolydian, D Dorian, F Lydian and E Phrygian use the notes of C major is an observation of U14.L06 S4 ("the same seven notes, another home"), made after four lessons of colour and never used as a recipe.',
    "The four colours (content-kit `MODE_CHARACTERISTIC`, `MODE_DEGREES`; `bun run theory scale G_mixolydian`): Mixolydian is major with ♭7 (te; `n` 6), its chord ♭VII, its loop I–♭VII–IV, taught in G (F♯ becomes F). Dorian is natural minor with its 6th raised, written 6 or ♮6 (la; `n` 5), its chord a major IV, its loop i–IV, taught in D (B♭ becomes B). Lydian is major with ♯4 (`n` 3), its chord a major II, its loop I–II over a held home bass, taught in F (B♭ becomes B). Phrygian is natural minor with ♭2 (`n` 1), its chord ♭II, its loop i–♭II, taught in E (F♯ becomes F). Each parent key has exactly one accidental and the mode cancels it, so the learner never fights a key signature while listening for one note. Ear steps, the checkpoint and C6 use other home notes, so a colour is never learned as one key.",
    'In code the mode is one word: `.scale("G4:mixolydian")`, `"D4:dorian"`, `"F4:lydian"`, `"E4:phrygian"` (STYLE §3). The numbers do not change: `n` 6 is degree 7 on both scales, and the scale word decides which 7 that is. Each name unlocks with its lesson (`scale.mixolydian` U14.L01, `scale.dorian` U14.L03, `scale.lydian` U14.L04, `scale.phrygian` U14.L05); an earlier use is `code.locked-scale`, a misspelling (`myxolydian`) is `code.uncatalogued` and plays nothing: U14.L01 S5 pins both. Chromatic step strings (`n("6b")`) are `code.locked-tool` until U15.L01: in this unit a learner who wants ♭7 changes the scale word. Locrian is not taught in the core (`scale.locrian` unlocks at J2.L04).',
    'Keys and content check 13: the lesson\'s `key` is the scale the lesson STARTS from, so the starter of a "change the scale word" step may sit on it (U14.L01 G major, U14.L03 D minor, U14.L04 F major, U14.L05 E minor); every step that is on the mode declares it on its exercise (`key: { tonic: "G", mode: "mixolydian" }`), which is also the key its degrees, numerals and rules are read in. U14.L02 (G Mixolydian) and U14.L06 (D Dorian) start in the mode. A before-and-after example is ONE code string with a patterned scale, `.scale("<G3:major!2 G3:mixolydian!2>")`: listen items carry no key of their own, and check 13 reads only a literal `.scale("…")`.',
    "Numerals in a mode (`bun run theory diatonic G_mixolydian`; graded by degree, chroma and quality, never by string). The major-side modes are written against major, accidentals shown: G Mixolydian I ii iii° IV v vi ♭VII; F Lydian I II iii ♯iv° V vi vii. The minor-side modes are written as U10 writes minor (against the minor scale): D Dorian i ii III IV v vi° VII, where the new thing is the upper-case IV; E Phrygian i ♭II III iv v° VI vii. Probed with the real grader: `VII` for `♭VII` in Mixolydian and `II` for `♭II` in Phrygian are `harmony.rn-degree`; `iv` for `IV` in Dorian and `ii` for `II` in Lydian are `harmony.rn-case`; `♭VII` and `bVII` are one answer. The chord band prints the same numerals (a major chord on degree 2 of a Lydian key reads II, never V/V).",
    "The lesson Makes teach each colour through its notes and chords. The lab combines the two in `modal-vamp`, keeping D fixed and checking the riff, the home chord and the colour on distinct strong beats. C6 uses `mode` with a free tonic and accepts a vamp over a bass pedal.",
    'The sound of each colour is the sound of its records, and the hook of every lesson is a loop in that sound: Mixolydian on the `crunch` guitar with `organ` chords and a pumping `ebass` (rock); Dorian on the `rhodes` with a `fingerbass` (funk, soul) and as a sea shanty; Lydian on a `pad` over one held bass note with a delayed piano (film, dream pop); Phrygian on the `acgtr` in a three-three-two strum (flamenco), with `crunch` and `.distort()` offered for the heavy version. Makes take the drums of `band.axis-4bar` (`tracks: ["drums"]`) and keep every pitched part in the learner\'s code, where the rules read it (AUTHORING §8 rule 5).',
    "Singing (contracts §8.3): te and la are syllables the learner has sung since U10 (do-based minor), so Mixolydian and Dorian are sung: U14.L03 sings sol la te do, the climb of Drunken Sailor's sixth bar, and U14.L06 sings do, the home note of two loops. The syllables of ♯4 and ♭2 (fi, ra) are chromatic syllables and arrive with U15.L01, so U14.L04 and U14.L05 have no sung step; their degree pads and labels show ♯4 and ♭2 as degrees of the mode, which check 14 allows (`chromatic.before-u15`: a mode's own degrees are not chromatic in that mode). Every sung step declares `fallback: \"identify\"` and never gates.",
    'Words that wait: "secondary dominant" and "five of five" (U15.L02: Lydian\'s II is "the major chord on degree 2" and is never explained as a dominant), "borrowed chord" and "modal mixture" (U16: the ♭VII here belongs to the mode, it is not borrowed), "chromatic" (U15.L01), "Ionian", "Aeolian", "Locrian" and "chord-scale" (J2.L04), "parent scale" and "relative mode" (never; U14.L06 says "the same seven notes as D major, with another home"), "avoid note" (never; say "the note that would turn it back into major"). "Vamp", "riff" and "pedal" are words the learner has (U08, U11, U06.L11). New terms: mode, Mixolydian and characteristic tone (U14.L01), Dorian (U14.L03), Lydian (U14.L04), Phrygian (U14.L05); U14.L02 and U14.L06 introduce none.',
    "Repertoire (contracts §2.8). Old Joe Clark (trad; A Mixolydian in content/repertoire) and Drunken Sailor (trad; D Dorian) are pinned in this spec as they are commonly sung, in plain values, so the lesson authors and author:repertoire work from the same notes; both entries are `verified: false` with the source still to be chosen, and the answer key of content/repertoire wins if the verified print differs. Scarborough Fair is named by contracts §2.3 for U14.L03 but is not used in a lesson step: it is in 3/4 with a dotted figure in every phrase, and the familiar Dorian tune may not be the one F. Kidson printed in 1891 (see the notes of U14.L03). It stays ladder L5 material until author:repertoire has verified an answer key.",
    "Ear training (contracts §7.3; packages/drills catalog). `fam.key.mode` grows three levels in this unit: level 3 Dorian against minor and level 4 Mixolydian against major (both from U14.L03), level 5 all six colours (U14.L05). U14.L01, L02 and L04 therefore use fixed items on other home notes, and U14.L05 and L06 play the generator at level 5. `fam.deg.tonic` level 5 (find home in a Mixolydian or Dorian loop) is the drill behind the lab's observation; `fam.key.scale-spell` level 5 and `fam.deg.index` level 4 spell the modes and map their degrees to `n`; `fam.har.cadence` level 4 adds ♭VII–I from U14.L02; `fam.har.schema` level 5 adds the Mixolydian loop and the Dorian vamp from U14.L06. Three concept families add written practice. `fam.key.modal-note` starts with Mixolydian and adds Dorian. `fam.key.modal-colour` starts with Lydian and adds Phrygian. `fam.har.modal-chord` asks for the chord that brings out each mode in a four-bar loop.",
    'Scaffolds (AUTHORING §6): roll labels are the learner\'s choice from U11; a step where the colour note must be read sets `rollLabels: "note"` (which note moved) or `"degree"` (which degree it is). A staff that compares a mode with the scale it came from keeps that scale\'s signature, so the colour note is the one accidental on the page (U14.L01 S3: G major\'s signature and a natural sign on F; the lesson host passes `modalSignatureKey(key, "parallel")`, wave6.md §3.3). A tune in a mode is printed as folk collections print it, in the mode\'s own signature (Drunken Sailor: no sharps or flats, home on D). The unit\'s Play from the page step is U14.L03 S5: the lead sheet of Drunken Sailor, its last three bars written in code.',
    'Feedback the grader emits on U14 steps (pin what `bun run content:check <id> --verbose` prints): `melody.wrong-degree` (a line left on the old scale: "your bass plays 7 (ti); the target has b7 (te)"), `code.locked-scale`, `code.uncatalogued`, `code.locked-tool`, `code.edit-outside`, `code.unchanged`, `harmony.pcset` (a chord with a note from outside the mode), `harmony.rn-degree` and `harmony.rn-case`, `id.scale-extra` and `id.scale-missing` (the scale builder), `id.wrong` (a colour by ear), `investigate.wrong`, `melody.missing-note` / `melody.extra-note`, `rubric.unmet` (overridden with the neutral "{label}: not yet."). The grader prints degrees in ASCII (`b7`): an override that shows `{got}` and `{exp}` adds the syllables (`{gotSyl}`, `{expSyl}`).',
  ],
  lessons: [
    {
      id: "U14.L01",
      author: "spec-U14",
      idea: "Change one note of a scale I know and its colour changes. G major with its 7th lowered a half step, F♯ to F, is G Mixolydian: looser, the sound of a rock riff. Scales like these are modes, and the one note that sets a mode apart is its characteristic tone. In code it is one word in `.scale()`; the numbers stay.",
      hook: {
        hear: "One guitar riff over a walking bass and the Band's drums, twice: two bars on G major, bright and reaching up for home, then the same numbers with one note a half step lower. The second time it is a rock riff. Both colours play within the first ten seconds, before either has a name.",
        code: `${T(104)}gtr: n("${RIFF}").scale("<G3:major!2 G3:mixolydian!2>").s("crunch")\nbass: n("0!6 4 6").scale("<G1:major!2 G1:mixolydian!2>").s("ebass").lpf(600)`,
      },
      key: G_MAJOR,
      meter: "4/4",
      bpm: 104,
      canDo: ["cd.hear.mode-colour"],
      uses: [...BASE, "scale.major", "scale.mixolydian", "snd.crunch", "tb.distort"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          what: "Two items over the Band's drums: the hook (two bars on G major, two on G Mixolydian, one patterned `.scale()`), then the Mixolydian riff on its own. The captions say what is heard (bright and reaching; looser) and name nothing.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: '`n("0 1 2 3 4 5 6 7")` on `.scale("<G4:major G4:mixolydian>")`: how many of the eight notes will be different in bar 2? (`choose`: one / three, as between major and minor / all eight)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          what: "Run the two bars with note names on the roll and the staff in G major's signature (bar 2's F carries a natural sign, the one accidental on the page): which degree is different (choice: degree 7, F♯ became F); how many half steps from that note up to the top G (number: 2).",
          term: ["term.mode", "term.mixolydian"],
        },
        {
          kind: "quiz",
          exercise: "fact",
          answer: ["scale-builder"],
          minutes: 1,
          graded: true,
          what: 'Build G Mixolydian on the degree pad (`scale-builder`, `input: "degrees"`, palette 1 2 3 4 5 6 ♭7 7; `correct` 1 2 3 4 5 6 ♭7, a set). The pad is empty today; it opens holding G major (`from: "major"`) once the answers engineer lists `scale-builder.from`.',
          term: "term.characteristic-tone",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: "The riff and the bass on G major, each with its scale word marked: change one word in each line (`major` to `mixolydian`). `events`, absolute pitch, onsets, on `gtr` and `bass`; `edit-only-regions`; the target is audible and its roll appears after a failed try.",
        },
        {
          kind: "ear",
          exercise: "all",
          parts: ["identify", "identify", "identify", "identify"],
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Four two-bar phrases on other home notes, each over its held bass note: major or Mixolydian? (D Mixolydian, A major, C major, E Mixolydian; a `choice` of the two `MODE_OPTIONS`; each part declares its key.) Fixed items: `fam.key.mode` deals Mixolydian from U14.L03.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "A Mixolydian riff of the learner's own: the starter is on the scale already but never plays its 7th.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "Keep G in the bass and write a moving riff on `gtr:`. Use at least two note names, including F, the ♭7. Try `n` 6 above the fifth or -1 just below G. Let both parts sound in each half of the verse.",
        required: {
          rule: "custom",
          label: "F in a moving riff over a bass that brings out G",
          why: "`colour-phrase` listens for F in the guitar line and G in the bass. The riff can use any register or rhythm, and other bass notes can step away from the pedal.",
        },
        suggestions: ["Keep every note in G Mixolydian.", "Try ending the guitar riff on G."],
        band: "band.axis-4bar",
        tracks: ["drums"],
        flavours:
          "Drums from the Band in the flavour's kit; the riff stays on `crunch` and the bass on `ebass` in every flavour (the sound is the lesson's subject).",
      },
      srs: [
        { family: "fam.key.modal-note", mode: "seed", level: 1 },
        { family: "fam.key.scale-spell", mode: "review-if-due", level: 5 },
        { family: "fam.deg.index", mode: "review-if-due", level: 4 },
      ],
      mistakes: [
        "modify: only the riff's word changed, so the bass still walks through F♯: `melody.wrong-degree` on the bass; `minor` for `mixolydian` (B♭ as well as F): `melody.wrong-degree`; `myxolydian`: `code.uncatalogued` (and nothing plays); `dorian`: `code.locked-scale`; a number changed too: `code.edit-outside`; the unchanged starter: `code.unchanged`",
        "scale builder: G major (7 for ♭7): `id.scale-extra` and `id.scale-missing`; both sevenths ticked: `id.scale-extra`; six degrees: `id.scale-missing`",
        "investigate: degree 3 chosen (the note minor changes), or 1 half step (F♯ to G, in bar 1): `investigate.wrong`",
        "ear: the other colour: `id.wrong`, with an override that says where the 7th sits",
        "Make: the starter; new numbers that still avoid the 7th; the riff moved to G major: `rubric.unmet`",
      ],
      connects: {
        back: "U03 built the major scale and U10 the minor, whose ♭7 the learner sings as te; U11.L03's blues scale and U11.L04's dominant seventh both carry a ♭7 over a major chord. Here that same note sits inside a major scale, as one changed degree.",
        forward:
          "U14.L02 finds the chord the ♭7 brings, ♭VII, and the loop I–♭VII–IV. U14.L03 makes the same move on minor: one note changed, a new colour.",
      },
      epr: {
        enjoyment:
          "A two- to eight-bar rock riff on an overdriven guitar over a pumping bass and drums, leaning on the ♭7: the first thing the learner has written that sounds like the classic-rock records on their shelf, and it took one changed note.",
        pace: "One idea: one note changes and the colour changes, on one scale. The chord that note makes and the three-chord loop are tomorrow; the other three modes each get their own day. The scale builder seeds practice spelling the changed note.",
        return:
          "The Coda says: you can turn major into Mixolydian with one word and hear the ♭7 that does it. Next: that note gets a chord of its own, and with it the three-chord loop of rock.",
      },
      notes: [
        "The exemplar: content/core/U14/L01 passes every content-CI check with the real grader (7 steps, 3 graded, 8.5 expert minutes).",
        'Evaluated: the hook\'s guitar plays G3 G3 F♯3 G3 . B3 D4 . | F♯4 . D4 B3 G3 . F♯3 G3 on G major and the same with F3 and F4 on G Mixolydian; the bass plays G1 six times, then D2 and F♯2 (F2 in Mixolydian). `n("0 1 2 3 4 5 6 7")` plays G A B C D E F♯ G, then G A B C D E F G.',
        "Engraved: in `K:G` bar 2 of the investigate example writes `=f` (a natural sign); in `K:Gmix` bar 1 would write `^f` instead. The step has no key of its own, so the staff uses the lesson's G major.",
        "The lesson's `key` is G major, the scale it starts from; S1, S4, S5 and S7 declare G Mixolydian and each ear part its own key (conventions, check 13).",
        "`fam.key.scale-spell` level 5 and `fam.deg.index` level 4 open at this lesson (contracts §7.3), but the catalog deals the Mixolydian spelling category from U14.L02 and the `modes` category of `fam.deg.index` picks among Dorian, Phrygian, Lydian, Mixolydian and Locrian from U14.L01: reported to the drills engineer (each mode from its own lesson; Locrian not in the core).",
      ],
    },
    {
      id: "U14.L02",
      author: "U14a",
      idea: "The ♭7 gives Mixolydian a chord that major does not have: a plain major chord a whole step below home, written ♭VII. With home and IV it makes I–♭VII–IV, the three-chord loop of rock, and the same note is the top of an old fiddle tune, Old Joe Clark.",
      hook: {
        hear: "Two four-bar loops share one guitar riff. The organ and bass change D to F in bar 2. A in the riff belongs to both chords.",
        code: `${T(112)}${band("<G F C G>", 'chords: chord(changes).anchor("g4").voicing().s("organ")', 'bass: chord(changes).rootNotes(2).struct("x*8").s("ebass").lpf(600)', `gtr: note("${ROCK_RIFF}").s("crunch")`)}`,
      },
      key: G_MIX,
      meter: "4/4",
      bpm: 112,
      canDo: ["cd.compose.mixolydian"],
      uses: [
        ...BASE,
        ...CHORDS,
        "scale.mixolydian",
        "snd.crunch",
        "snd.organ",
        "snd.acgtr",
        "tb.add",
        "tb.distort",
      ],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          panels: ["chords"],
          what: "Compare `<G D C G>` and `<G F C G>` with the same guitar, organ and bass rhythm. Find the changed bar by ear.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: '`n("[6,8,10]")` on `.scale("<G3:major G3:mixolydian>")`: the stack on degree 7. On G major it is F♯ A C, the diminished triad. What is it on G Mixolydian? (`choose`: F A C, a major chord / still diminished / a minor chord)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          panels: ["chords"],
          what: 'The loop as stacks, `n("<0 6 3 0>").add(n("[0,2,4]")).scale("G3:mixolydian")`, with the chord band open: which numeral does the band write under the F chord (choice: ♭VII); how many half steps is its root below home (number: 2).',
        },
        {
          kind: "quiz",
          exercise: "fact",
          answer: ["rn-palette"],
          minutes: 1,
          graded: true,
          panels: ["chords"],
          what: 'The hook\'s chords shown by name, `<G F C G>`: write the numerals in G Mixolydian (`rn-palette`, `slots: 4`, `allow: ["triads"]`; `I ♭VII IV I`).',
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: "In a new key, A Mixolydian (the exercise's key): `\"<A ⟪E⟫ D A>\"` under a riff on `A3:mixolydian` whose G rubs against the E chord's G♯. Swap that chord for the major chord a whole step below home (`<A G D A>`). `pcset` per onset with the bass, `edit-only-regions`; the target is audible.",
        },
        {
          kind: "dictate",
          exercise: "dictation",
          answer: ["code"],
          minutes: 1.75,
          graded: true,
          wave3: ["by-ear"],
          what: 'Old Joe Clark, the first four bars, by ear over a strummed A chord (the exercise is in A Mixolydian): write the `mel:` line in `n` over `.scale("A3:mixolydian")` (`byEar`: A/B at the bar, rates 1, 0.75, 0.5; `accepts: "any-octave"`; `melody` matcher, `octave-free`). Given: the key, home, the first note (sol, `n` 4) and that bars 3 and 4 begin like bar 1.',
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "The organ and bass play first. Choose where ♭VII falls and write a guitar riff from an empty line.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "Play G major and F major, ♭VII, in your verse. Put a riff of your own on `gtr` with at least two note names. Keep the organ, bass and guitar playing in both halves. Try touching F in the riff as the F chord arrives.",
        required: {
          rule: "custom",
          label: "G and F major sound in the verse with bass and a moving riff",
          why: "`colour-phrase` listens to the harmony itself. Both G and F are needed so ♭VII is heard against its home. The order and extra chord are free.",
        },
        suggestions: [
          'IV in the loop too (`contains-rn`, `rn: ["IV"]`)',
          'the riff plays te (`degree-set`, `track: "gtr"`, `contains: ["b7"]`)',
          'the bass on each chord\'s root (`bass-line`, `roots: { on: "change", minRatio: 0.75 }`)',
        ],
        band: "band.axis-4bar",
        tracks: ["drums"],
        flavours:
          "Drums from the Band in the flavour's kit; indie may take the chords on `acgtr`, jazz-soul on `rhodes`; the riff stays on `crunch`.",
      },
      srs: [
        { family: "fam.har.modal-chord", mode: "seed", level: 1 },
        { family: "fam.deg.tonic", mode: "review-if-due", level: 5 },
        { family: "fam.har.cadence", mode: "review-if-due", level: 4 },
      ],
      repertoire: [
        {
          song: "song.old-joe-clark",
          fragment: "the first four bars of the A part, from the first full bar",
          degrees: OLD_JOE,
          key: "A3:mixolydian",
          letters: "<[e5 f#5 g5 f#5] [e5 d5 c#5@2] [e5 f#5 g5 f#5] [e5@2 ~@2]>",
          sourceKey: "A4:mixolydian",
          bars: 4,
          setting:
            "as commonly sung and fiddled, in quarter notes: sol la te la | sol fa mi (held) | sol la te la | sol (held). Taught an octave below fiddle pitch. Unverified: the source is still to be chosen.",
        },
      ],
      mistakes: [
        "numerals: `VII` or `vii°` for `♭VII` (the degree 7 of major): `harmony.rn-degree`; `V` for `♭VII`: `harmony.rn-degree`; the loop counted from C (`V IV I V`): `harmony.rn-degree` on every chord",
        "modify: `Gm` (B♭ is not in A Mixolydian) or `G#o` (the chord major puts on degree 7): `harmony.pcset`; the unchanged starter: `code.unchanged`; another bar edited: `code.edit-outside`",
        "by ear: `n` 7 for te (degree numbers written as `n`): `melody.wrong-degree`; G♯ cannot be written on this scale, so the usual slip is the top note one step short (`[4 5 5 5]`): `melody.wrong-degree`; bar 2's held note written as two: `melody.extra-note`",
        "investigate: `VII` chosen, or 1 half step: `investigate.wrong`",
        "Make: the starter, and `<G D C G>`: `rubric.unmet`",
      ],
      connects: {
        back: "U06.L01 stacked a triad on every degree of major and found the diminished one on 7; U06.L07 wrote the three-chord loop I–IV–V. U14.L01 lowered the 7th. Stack on that lowered 7th and the awkward chord becomes a plain major one.",
        forward:
          "U14.L03 does the same on the minor side: one raised note turns iv into IV. U16.L02 will bring ♭VII into major keys as a visitor, and the ear will know its sound from here.",
      },
      epr: {
        enjoyment:
          "A four-bar rock loop, G, F, C and home, on organ, a pumping bass and a crunch riff over the drums, with the F placed by the learner: three chords they could shout a chorus over, and a fiddle tune they took down by ear in the same colour.",
        pace: "One idea: the chord on the ♭7. Its numeral is checked once and its sound is built once in a second key. That the three chords are also C major's is left to the find-home drill and to the lab; the dominant chord v of the mode is not mentioned at all.",
        return:
          "The Coda says: you can write I–♭VII–IV and you took down Old Joe Clark's opening by ear. Next: the minor side, where one raised note makes Dorian.",
      },
      notes: [
        'Evaluated: `<G F C G>` voices G3 D4 G4 B4 | F3 C4 F4 A4 C5 | E3 C4 E4 G4 C5 | G3 D4 G4 B4 (C has E lowest, so the bass line on `.rootNotes(2)` carries the roots G2 F2 C2 G2 in eighths); the riff plays G3 . B3 D4 . D4 B3 . | F4 . C4 A3 . C4 F3 . | C4 . E4 G4 . E4 C4 . | D4 B3 G3. `n("[6,8,10]")` plays F♯4 A4 C5 on G major and F4 A4 C5 on G Mixolydian; the stacks `<0 6 3 0>` play G B D | F A C | C E G | G B D.',
        "Old Joe Clark on `A3:mixolydian` plays E4 F♯4 G4 F♯4 | E4 D4 C♯4 (half) | E4 F♯4 G4 F♯4 | E4 (half), and engraves as a lead sheet in `K:Amix` with no warnings. Only the opening is pinned: versions differ in the second half of the strain and in the chorus. What every version shares is that te is the top of the tune and that the strain ends te to do from below; the by-ear step uses the four pinned bars only.",
        "content/repertoire has no `song.ts` for `song.old-joe-clark` yet (the registry entry is A Mixolydian, source to be chosen by the verifier). author:repertoire writes it with these four bars as its opening; if a verified print differs, the answer key wins and this step follows it. The lesson is not held for it: the step's reference is the lesson's own code.",
        "The modify and by-ear steps are in A Mixolydian on purpose (A major with G for G♯): the colour in a second key before the lesson ends. Each declares its key (check 13).",
        "`fam.har.cadence` level 4 (♭VII–I against the plagal cadence) and the Mixolydian loop of `fam.deg.tonic` level 5 open at this lesson; the lesson links both and plays neither.",
        "The `rn-palette` must offer ♭VII when the exercise's key is Mixolydian and `allow` is `[\"triads\"]`: the grader reads it (probed), and the answers engineer is asked to build the palette from the mode's own chords (`modalChords`).",
      ],
    },
    {
      id: "U14.L03",
      author: "U14a",
      idea: "Dorian is minor with one note raised, the 6th: D minor has B♭, D Dorian has B. That one note turns the minor iv chord into a major IV, and i–IV, two chords back and forth, is the groove of funk and soul. It is an old colour too: the tune of Drunken Sailor climbs through it.",
      hook: {
        hear: "A two-chord groove on the Rhodes over a finger bass, with a piano line on top, twice: two bars in D minor, heavy and closed, then the same two bars with one note raised and the second chord turned major. The second time it lifts: minor, but with air in it.",
        code: `${T(100)}${band("<Dm7 Gm7 Dm7 G7>", 'chords: chord(changes).anchor("g4").voicing().struct("~ x ~ x ~ ~ x ~").s("rhodes")', 'bass: chord(changes).rootNotes(2).struct("x ~ ~ x ~ ~ x ~").s("fingerbass").lpf(800)', `mel: n("${DORIAN_TUNE}").scale("<D4:minor!2 D4:dorian!2>").s("piano")`)}`,
      },
      key: D_MINOR,
      meter: "4/4",
      bpm: 100,
      canDo: ["cd.compose.dorian"],
      uses: [
        ...BASE,
        ...CHORDS,
        ...SEVENTHS,
        "scale.minor",
        "scale.dorian",
        "snd.rhodes",
        "snd.fingerbass",
        "snd.acgtr",
      ],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          panels: ["chords"],
          what: "Two items over the Band's drums: the hook (two bars of D minor with Gm7, two of D Dorian with G7, one patterned `.scale()`), then the Dorian groove alone, `<Dm7 G7>`.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: '`n("0 1 2 3 4 5 6 7")` on `.scale("<D4:minor D4:dorian>")`: which note moves in bar 2, and which way? (`choose`: the 6th, up a half step / the 3rd, up a half step / the 7th, down a half step)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          panels: ["chords"],
          what: 'The stack on degree 4, `n("[3,5,7]")` on `.scale("<D3:minor D3:dorian>")`, with the chord band: which chord is bar 2 (choice: G major, G B D); how many half steps from degree 5 (A) up to the 6th in bar 2 (number: 2; in minor it was 1).',
          term: "term.dorian",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: 'The groove in D minor: `"<Dm7 ⟪Gm7⟫>"` and a tune on `D4:⟪minor⟫`. Make it Dorian: the scale word, and the second chord (`G7`: the key\'s own seventh on IV). `all` of `pcset` per onset with the bass on `chords` and `events` (absolute) on `mel`; `edit-only-regions`; the target is audible.',
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.5,
          graded: true,
          what: "Play from the page: Drunken Sailor as a lead sheet in D Dorian (no sharps or flats in the signature, home on D; staff only, no roll), eight bars with the chords Dm Dm C C Dm Dm C Dm above. The code holds bars 1 to 5; write bars 6, 7 and 8 in `n` (`[4 5 6 7] [6 4 3 1] [0@2 0@2]`). `events`, absolute pitch, onsets and durations, on `mel`.",
        },
        {
          kind: "sing",
          exercise: "sing",
          answer: ["mic"],
          minutes: 1.25,
          what: 'Sing the climb of bar 6, sol la te do, over a held D (`mode: "degree"`, key D Dorian, `degrees: ["5", "6", "b7", "1"]`, `octaves: [0, 0, 0, 1]`, syllables). Oak then plays the minor version, sol le te do, for the ear to compare; it is not sung. `fallback: "identify"`: Quiet mode picks the four degrees on the pad.',
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "A Dorian groove of the learner's own over i and IV.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "Give the chorus a Dorian groove. Let Dm or Dm7 sound as home and bring in G or G7, the major IV. Keep chords, bass and a moving `mel:` line in both halves. Try B in the tune or push a chord ahead of the beat.",
        required: {
          rule: "custom",
          label: "A D minor home chord and a major IV sound with bass and a moving tune",
          why: "`colour-phrase` listens for the minor and major thirds that distinguish i and IV. Pushed chord attacks, seventh chords and inversions work.",
        },
        suggestions: [
          'the line plays the raised 6 (`degree-set`, `track: "mel"`, `contains: ["6"]`)',
          'the bass on each chord\'s root (`bass-line`, `roots: { on: "change", minRatio: 0.75 }`)',
          'off-beat accents in the bass (`syncopation`, `track: "bass"`, `min: 2`)',
        ],
        band: "band.axis-4bar",
        tracks: ["drums"],
        flavours:
          "Drums from the Band in the flavour's kit (funk and jazz-soul suit it best); the starter is already on `rhodes` and `fingerbass`.",
      },
      srs: [
        { family: "fam.key.mode", mode: "review-if-due", level: 3 },
        { family: "fam.deg.tonic", mode: "review-if-due", level: 5 },
        { family: "fam.key.scale-spell", mode: "review-if-due", level: 5 },
      ],
      singOn: "syllables",
      repertoire: [
        {
          song: "song.drunken-sailor",
          fragment: "the verse, eight bars, from the first bar",
          degrees: SAILOR,
          key: "D4:dorian",
          letters:
            "<[a4 [a4 a4] a4 [a4 a4]] [a4 d4 f4 a4] [g4 [g4 g4] g4 [g4 g4]] [g4 c4 e4 g4] [a4 [a4 a4] a4 [a4 a4]] [a4 b4 c5 d5] [c5 a4 g4 e4] [d4@2 d4@2]>",
          sourceKey: "D4:dorian",
          bars: 8,
          setting:
            "as commonly sung, with the values of the usual 2/4 print doubled into 4/4 (quarters and eighths, two half notes to end): no dot, no tie, no pickup. Unverified: the source is still to be chosen.",
        },
      ],
      mistakes: [
        "modify: only the scale word changed (the chord still has B♭ against the tune's B): `harmony.pcset`; only the chord changed: `melody.wrong-degree` on the tune; `G^7` for `G7` (F♯ is not in D Dorian): `harmony.pcset`; the unchanged starter: `code.unchanged`",
        "from the page: degree numbers written as `n` (`[5 6 7 8]` for sol la te do): `melody.wrong-degree`; the two half notes of bar 8 written as one long note: `melody.missing-note`; the unchanged starter: `code.unchanged`",
        "investigate: G minor chosen, or 1 half step: `investigate.wrong`",
        "Make: the starter, and `<Dm7 Gm7>`: `rubric.unmet`",
      ],
      connects: {
        back: "U10.L08 raised the 6th and the 7th of minor together on the way up (melodic minor); Dorian raises the 6th alone and keeps te. U14.L01 changed one note of major; this is the same move on minor. U12.L04's seventh chords give the groove its Dm7 and G7.",
        forward:
          "U14.L04 goes back to major and raises its 4th. C6 offers a Dorian vamp as one of its two colours, and its release opens the Studio template built on this groove. U16.L04 meets the same major IV as a visitor in a minor key.",
      },
      epr: {
        enjoyment:
          "A two-chord funk groove, Dm7 to G7, on Rhodes and finger bass with the learner's own line and a pushed chord: it loops for as long as they like and never needs to resolve, which is exactly why this sound fills so many records.",
        pace: "One idea: the raised 6th of minor and the major IV it makes. The modify step changes one word and one chord; the shanty is read, not analysed; its own chords (i and VII) are shown and left alone. Dorian against minor by ear is seeded for tomorrow's warm-up, not drilled here.",
        return:
          "The Coda says: you can turn minor into Dorian and write a groove over i and IV, and you read Drunken Sailor from the page. Next: back to major, where one raised note makes it float.",
      },
      notes: [
        'Evaluated: the hook\'s tune plays A4 . B♭4 A4 . F4 D4 . | B♭4 . A4 F4 . E4 F4 . on D minor and the same with B4 on D Dorian; `Dm7` voices F3 C4 D4 F4 C5 and `G7` G3 D4 F4 G4 B4; the bass plays the roots D2 and G2 in a three-three-two rhythm. `n("[3,5,7]")` plays G3 B♭3 D4 on D minor and G3 B3 D4 on D Dorian.',
        "Drunken Sailor on `D4:dorian` plays A A A A A A | A D F A | G G G G G G | G C E G | A A A A A A | A B C D | C A G E | D D, and engraves as a lead sheet in `K:Ddor` (no sharps or flats) with no warnings. Its one B is in bar 6, on beat 2: the climb sol la te do. Oak's harmony is i i VII VII i i VII i: the tune's own chords are i and VII, so the lesson shows them on the lead sheet and keeps i–IV for the groove.",
        "content/repertoire has no `song.ts` for `song.drunken-sailor` yet. author:repertoire writes it from these eight bars; a candidate source the author has not seen is R. R. Terry, The Shanty Book, Part I (London: J. Curwen & Sons, 1921). The lesson is not held for it: both steps take their reference from the lesson's own code.",
        "Scarborough Fair is not used. It is in 3/4 and each phrase has a dotted quarter and an eighth, and the tune everyone knows may not be the one in F. Kidson's Traditional Tunes (1891), the registry's candidate source: the familiar Dorian melody is usually traced to a singer recorded in the 1940s and printed in 1960. author:repertoire verifies before any lesson or ladder item uses it; until then `song.scarborough-fair` keeps `usedIn: [\"U14.L03\"]` as a claim nobody acts on, and the repertoire author may clear it.",
        "The lesson's `key` is D minor, the scale it starts from; S1 and S4 to S7 declare D Dorian (check 13). The sung target's 6 is the mode's own degree, so `chromatic.before-u15` passes only with that key declared.",
        "`fam.key.mode` levels 3 (Dorian against minor) and 4 (Mixolydian against major) open at this lesson; `fam.key.mode` unlocks at U10.L01, so the link is `review-if-due`, and the engine plays the new level's first set in the next warm-up.",
      ],
    },
    {
      id: "U14.L04",
      author: "U14b",
      idea: "Lydian is major with its 4th raised: F major has B♭, F Lydian has B. The raised 4th leans up into 5 and never weighs the music down, so it floats. It turns the chord on degree 2 major: I–II over one held bass note is the Lydian shimmer.",
      hook: {
        hear: "A slow pad over one held bass note, with a piano line that echoes, twice: two bars in F major, warm and settled, then the same with one note raised and the second chord turned major. The second time the music lifts off the ground and stays there.",
        code: `${T(84)}${band("<F Gm F G>", 'pad: chord(changes).anchor("a4").voicing().s("pad").gain(.6)', 'bass: note("f2").s("ebass").lpf(600)', `mel: n("${LYDIAN_TUNE}").scale("<F4:major!2 F4:lydian!2>").s("piano").delay(.3)`)}`,
      },
      key: F_MAJOR,
      meter: "4/4",
      bpm: 84,
      canDo: ["cd.compose.lydian"],
      uses: [
        ...BASE,
        ...CHORDS,
        "scale.major",
        "scale.lydian",
        "scale.mixolydian",
        "snd.pad",
        "tb.note",
        "tb.note.names",
        "tb.delay",
      ],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          panels: ["chords"],
          what: "Two items: the hook (two bars of F major with Gm, two of F Lydian with G, the bass holding F throughout), then four bars of F Lydian alone with a longer line (F . A B | D . B . | E . C B | G).",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: '`n("0 1 2 3 4 5 6 7")` on `.scale("<F4:major F4:lydian>")`: which note moves in bar 2, and which way? (`choose`: the 4th, up a half step / the 7th, down a half step / the 3rd, down a half step)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          panels: ["chords"],
          what: 'The stack on degree 2, `n("[1,3,5]")` on `.scale("<F3:major F3:lydian>")`, with the chord band: which chord is bar 2 (choice: G major, G B D); how many half steps from the raised 4th (B) up to degree 5 (number: 1).',
          term: "term.lydian",
        },
        {
          kind: "quiz",
          exercise: "fact",
          answer: ["scale-builder"],
          features: ["scale-builder.from"],
          minutes: 1,
          graded: true,
          what: 'The scale builder opens holding F major (`from: "major"`, palette 1 2 3 4 ♯4 5 6 7): untick one degree and tick another to make F Lydian (`correct` 1 2 3 ♯4 5 6 7). PLANNED feature; until it is listed the same pad opens empty, as in U14.L01 S4.',
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: 'The pad piece in F major: `"<F ⟪Gm⟫>"` and a line on `F4:⟪major⟫`. Make it Lydian: the scale word and the second chord (`G`). `all` of `pcset` per onset on `pad` (no bass check: the bass holds F) and `events` (absolute) on `mel`; `edit-only-regions`; the target is audible.',
        },
        {
          kind: "ear",
          exercise: "all",
          parts: ["identify", "identify", "identify", "identify"],
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Four two-bar phrases in C Lydian, A major, G Lydian and D Mixolydian. Match the rhythm, contour and degree pattern across all four. Listen for the intervals from 4 to 5 and from 7 to 1.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "A floating Lydian piece: a pad, one held bass note and a slow line of the learner's own.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "Write an opening in F Lydian with a pad on F major and F in the bass. Let `mel:` move between notes. Put B, the raised 4th, on a beat or hold it for a beat. Keep all three parts in both halves. Try moving the pad to G and back.",
        required: {
          rule: "custom",
          label: "A moving tune brings out B on a beat or a long note over a vamp rooted on F",
          why: "`colour-phrase` checks the accented or held B in the melody, an F major pad chord and the bass’s F. The G chord is a colour to try.",
        },
        suggestions: [
          'the major chord on degree 2 (`contains-rn`, `rn: ["II"]`: `F Gm` fails with "ii (Gm) is minor: II is G major, with B")',
          "every note from F Lydian (`in-key`, `minRatio: 1`: a B♭ breaks it)",
        ],
        band: "band.axis-4bar",
        tracks: ["drums"],
        flavours:
          "Drums from the Band in the flavour's kit, which the learner may mute for a piece without drums; the pad stays on `pad` (jazz-soul may take `rhodes`).",
      },
      srs: [
        { family: "fam.key.modal-colour", mode: "seed", level: 1 },
        { family: "fam.key.mode", mode: "review-if-due", level: 4 },
        { family: "fam.key.scale-spell", mode: "review-if-due", level: 5 },
      ],
      mistakes: [
        "scale builder: 4 left ticked beside ♯4: `id.scale-extra`; ♭7 thinking carried over from Mixolydian (7 unticked): `id.scale-missing`",
        "modify: only the scale word (the pad's Gm still has B♭): `harmony.pcset`; only the chord: `melody.wrong-degree` on the line; `G7` for `G`: `harmony.pcset` (its F is a note of the mode, but the target is the triad: the override says so); the equivalent passing answer is the same chords in brackets, `<[F] [G]>`; the unchanged starter: `code.unchanged`",
        "ear: Mixolydian for Lydian (both are major with one note changed): `id.wrong`, with an override that says which side of the scale the changed note is on",
        "investigate: G minor chosen, or 2 half steps: `investigate.wrong`",
        "Make: the starter, and the same line on `F4:major`: `rubric.unmet`",
      ],
      connects: {
        back: "U14.L01 lowered the 7th of major; this raises its 4th: the other one-note change a major scale allows. U06.L11's pedal is the held bass note under moving chords.",
        forward:
          "U14.L05 makes the last move, on minor. U15.L02 meets the same major chord on degree 2 doing a different job, pulling to V; here it only floats above home and goes nowhere.",
      },
      epr: {
        enjoyment:
          "A slow, wide piece: a pad drifting between F and G over one held bass note, an echoing piano line that hangs on the raised 4th. It sounds like the opening of a film, and it is the calmest thing on the learner's sketch shelf.",
        pace: "One idea: the raised 4th of major, heard as lift. The II chord is met as a sound and a numeral, not explained. The scale builder seeds Lydian and Phrygian practice. The ear step has four fixed items. The syllable for ♯4 waits for U15.L01.",
        return:
          "The Coda says: you can turn major into Lydian and make it float with ♯4 over I and II. Next: the darkest of the four, one lowered note in minor.",
      },
      notes: [
        'Evaluated: the hook\'s line plays F4 . A4 B♭4 | D5 . B♭4 . on F major and the same with B4 on F Lydian; `F` voices F3 C4 F4 A4 C5, `Gm` and `G` sit on G3 with B♭ or B on top; the bass holds F2 under both chords, so bar 4 sounds G over F. `n("[1,3,5]")` plays G3 B♭3 D4 on F major and G3 B3 D4 on F Lydian.',
        "The second listen item's line, `<[0 ~ 2 3] [5 ~ 3 ~] [6 ~ 4 3] [1 ~ ~ ~]>` on `F4:lydian`, plays F4 . A4 B4 | D5 . B4 . | E5 . C5 B4 | G4.",
        "The modify step compares the pad's pitch classes without the bass (`bass: false`): the lowest note of the whole texture is the held F, not the chord's root.",
        "The lesson's `key` is F major, the scale it starts from; every step on the mode declares F Lydian (check 13). The scale builder's ♯4 is the mode's own degree (`chromatic.before-u15` does not apply to a scale builder's palette, and would pass with the key declared).",
        "The label `pad` has the chords role (STYLE §2): `contains-rn` and the chord band read it.",
      ],
    },
    {
      id: "U14.L05",
      author: "U14b",
      idea: "Phrygian is minor with its 2nd lowered: E minor has F♯, E Phrygian has F, a half step above home. That one note darkens everything and presses down on home, and it gives a major chord a half step above the home chord: i–♭II, the sound of flamenco guitar and of heavy riffs.",
      hook: {
        hear: "An acoustic guitar strums three-three-two under a second guitar's riff, twice: two bars in E minor, then the same riff with one note lowered and the chord a half step above home under it. The second time it turns dark and Spanish.",
        code: `${T(96)}${band("<Em Em Em F>", 'chords: chord(changes).anchor("g4").voicing().struct("x ~ ~ x ~ ~ x ~").s("acgtr").gain(.6)', 'bass: chord(changes).rootNotes(2).s("ebass").lpf(600)', `gtr: n("${PHRYGIAN_RIFF}").scale("<E4:minor!2 E4:phrygian!2>").s("acgtr")`)}`,
      },
      key: E_MINOR,
      meter: "4/4",
      bpm: 96,
      canDo: ["cd.compose.phrygian"],
      uses: [...BASE, ...CHORDS, "scale.minor", "scale.phrygian", "snd.acgtr", "snd.crunch", "tb.distort"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          panels: ["chords"],
          what: "Two items over the Band's drums: the hook (two bars of E minor over Em, two of E Phrygian over Em and F), then the Phrygian loop alone, `<Em F>`.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: '`n("0 1 2 3 4 5 6 7")` on `.scale("<E4:minor E4:phrygian>")`: which note moves in bar 2, and which way? (`choose`: the 2nd, down a half step / the 6th, up a half step / the 7th, down a half step)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          panels: ["chords"],
          what: 'The stack on degree 2, `n("[1,3,5]")` on `.scale("<E3:minor E3:phrygian>")`, with the chord band: bar 1 is F♯ A C, the diminished triad; which chord is bar 2 (choice: F major, F A C); how many half steps from home up to the 2nd in bar 2 (number: 1).',
          term: "term.phrygian",
        },
        {
          kind: "quiz",
          exercise: "fact",
          answer: ["rn-palette"],
          minutes: 1,
          graded: true,
          panels: ["chords"],
          what: 'The loop shown by name, `<Em F Em F>`: write the numerals in E Phrygian (`rn-palette`, `slots: 4`, `allow: ["triads"]`; `i ♭II i ♭II`).',
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: 'The riff in E minor over one chord: `"<Em ⟪Em⟫>"` and `gtr` on `E4:⟪minor⟫`. Make it Phrygian: the scale word, and in bar 2 the major chord a half step above home (`F`). `all` of `pcset` per onset with the bass on `chords` and `events` (absolute) on `gtr`; `edit-only-regions`; the target is audible.',
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "`fam.key.mode` at level 5, five trials from the generator: all six colours (major, Mixolydian, Lydian, minor, Dorian, Phrygian), which this lesson completes. The prompt gives the order to listen in: home, then a major or minor 3rd, then the one note.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "A Phrygian riff of the learner's own over i and ♭II.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "Write the bridge over E minor. Make F, the lowered 2nd, and E neighbours in the `gtr:` riff. Let one move to the other by a half step, up or down. Keep the chords, bass and riff in both halves. Try an F chord or change the guitar sound.",
        required: {
          rule: "custom",
          label: "A half step between F and E in the riff, with E minor and a bass line",
          why: "`colour-phrase` accepts E–F or F–E in any octave, including across the loop. The half step must be heard on the guitar. The F chord stays optional.",
        },
        suggestions: [
          'the ♭II chord in the loop (`contains-rn`, `rn: ["bII"]`)',
          'the riff ends on 1 (`ends-on-degree`, `degrees: ["1"]`)',
          'the bass on each chord\'s root (`bass-line`, `roots: { on: "change", minRatio: 0.75 }`)',
        ],
        band: "band.axis-4bar",
        tracks: ["drums"],
        flavours:
          "Drums from the Band in the flavour's kit; the guitars stay `acgtr` in the starter and the learner chooses.",
      },
      srs: [
        { family: "fam.key.mode", mode: "review-if-due", level: 5 },
        { family: "fam.key.scale-spell", mode: "review-if-due", level: 5 },
      ],
      mistakes: [
        "numerals: `II` or `ii°` for `♭II` (the degree 2 of minor, F♯): `harmony.rn-degree`; `♭ii` in lower case: `harmony.rn-case`",
        "modify: `F#` for `F` (A♯ and C♯ are not in the mode) or `Fm` (A♭): `harmony.pcset`; only the chord changed, so the riff still plays F♯ over F: `melody.wrong-degree`; the unchanged starter: `code.unchanged`",
        "ear: Dorian or natural minor for Phrygian: `id.wrong` (the generator's own feedback)",
        "investigate: F♯ minor chosen, or 2 half steps: `investigate.wrong`",
        "Make: the starter, and the same riff on `E4:minor`: `rubric.unmet`",
      ],
      connects: {
        back: "U10.L07's Andalusian cadence fell i–VII–VI–V and ended a half step above nothing; here the half step sits right on top of home. U14.L03 raised a note of minor; this lowers one. With it the four colours are complete: two on the major side, two on the minor.",
        forward:
          "U14.L06 puts all six colours on one home note and trains the ear to tell them apart. U16.L03 names the same chord, a major chord a half step above home, when it visits a minor key.",
      },
      epr: {
        enjoyment:
          "A dark two-chord riff with the learner's choice of guitar: a flamenco strum on Em and F with a line that keeps falling onto home, or the same notes distorted into something a metal band would play. Either way it has more attitude than anything they have written.",
        pace: "One idea: the lowered 2nd of minor. Same four moves as the last two lessons (hear, find the note, find its chord, change one word), so the pattern itself is now familiar and the minutes go to the sound. The ear step is the family's own level 5; no sung step, because the syllable for ♭2 belongs to U15.L01.",
        return:
          "The Coda says: you can make a Phrygian sound with ♭2 over i and ♭II, and you now own four colours beyond major and minor. Next: the lab, where you learn to name any of the six by ear and write a vamp in the one you like best.",
      },
      notes: [
        'Evaluated: the hook\'s riff plays E4 . F♯4 E4 . G4 F♯4 E4 | F♯4 . A4 F♯4 . E4 on E minor and the same with F4 on E Phrygian; `Em` voices E3 B3 E4 G4 B4 and `F` F3 C4 F4 A4 C5, strummed on beats 1, 2-and and 4; the bass plays E2 and F2. `n("[1,3,5]")` plays F♯3 A3 C4 on E minor and F3 A3 C4 on E Phrygian.',
        "In bar 2 of the Phrygian half the riff's A and F are notes of the F chord and its last note, E, falls back to home a beat before the chord does: the half step from ♭2 to 1 is the lesson's sound, so no prose calls that E wrong over F.",
        "The lesson's `key` is E minor, the scale it starts from; every step on the mode declares E Phrygian (check 13).",
        "`fam.key.mode` level 5 opens at this lesson (contracts §7.3) and its Lydian and Phrygian categories are open by now; the ear step is the generator's, so it has no tests in the lesson.",
        "A `crunch` riff an octave lower (`E3:phrygian`) is the heavy version; with `.distort()` keep the strummed chords quiet or drop them to roots and fifths written as notes, since a distorted full triad turns to mud (STYLE §11).",
      ],
    },
    {
      id: "U14.L06",
      author: "U14c",
      idea: "Six colours, each one note from the next, brightest to darkest: Lydian, major, Mixolydian, Dorian, minor, Phrygian. To name one by ear I find home, hear whether the 3rd is major or minor, then listen for the one note. A vamp shows a mode by staying on home and leaning on that note.",
      hook: {
        hear: "One guitar line over a repeated D in the bass, six times, and each time one note drops a half step: Lydian, major, Mixolydian, Dorian, minor, Phrygian. The same line walks from the brightest colour to the darkest in six bars.",
        code: `${T(96)}gtr: n("0 2 4 3 1 5 6 7").scale("<D4:lydian D4:major D4:mixolydian D4:dorian D4:minor D4:phrygian>").s("cleangtr")\nbass: note("d2*4").s("ebass").lpf(600)`,
      },
      key: D_DORIAN,
      meter: "4/4",
      bpm: 96,
      canDo: ["cd.hear.modes"],
      uses: [
        ...BASE,
        ...CHORDS,
        ...SEVENTHS,
        "scale.major",
        "scale.minor",
        "scale.mixolydian",
        "scale.dorian",
        "scale.lydian",
        "scale.phrygian",
        "snd.cleangtr",
        "snd.rhodes",
        "snd.fingerbass",
        "tb.note",
        "tb.note.names",
        "tb.pan",
        "tb.jux",
        "tb.rev",
      ],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          what: "The hook, six bars: one line on six scales with the same home, one patterned `.scale()`. The caption names the six in order and says only: each bar, one note is a half step lower than before.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: "Bar 3 is D Mixolydian and bar 4 D Dorian. Which note drops between them? (`choose`: the 3rd, F♯ to F / the 6th, B to B♭ / the 2nd, E to E♭)",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          what: "The six bars with note names on the roll: how many notes differ between any bar and the next (number: 1); which two colours sit on either side of natural minor (choice: Dorian, one step brighter, and Phrygian, one step darker).",
        },
        {
          kind: "sing",
          exercise: "all",
          parts: ["sing", "sing"],
          answer: ["mic"],
          minutes: 1,
          what: 'Find home in `<A G D A>` (A Mixolydian) and `<Em A D Em>` (E Dorian). The same seven notes of D major settle on a different tonic. The learner sings do after each loop (`mode: "degree"`, `degrees: ["1"]`). The loop is the only cue until a take. Quiet mode offers a local keyboard check (`fallback: "identify"`).',
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.5,
          graded: true,
          what: "`fam.key.mode` at level 5, six trials from the generator: name the colour. The hints walk the three questions in order: where is home; is the 3rd above it major or minor; which one note is not the plain scale's.",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice"],
          minutes: 0.75,
          what: "Width for the vamp, two new tools: the Make's starter with `.pan(.3)` on the chords and `.jux(rev)` on the riff. Run it on headphones: on which side is the riff played backwards (choice: the right; `.jux(fn)` plays the line as written on the left and the changed copy on the right).",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          features: ["mode.any-of"],
          minutes: 2.75,
          panels: ["chords"],
          what: "The learner's modal vamp, in the colour they choose: a rehearsal for C6.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "Write a moving `gtr:` riff and `chords:` in one mode. Try Dm–G7 with B for Dorian, Dm–E♭ for Phrygian, D–C for Mixolydian, D–E with G♯ for Lydian. Play the colour twice on beat 1 or 3. Start at least four of eight bars on the home chord, D or Dm.",
        required: {
          rule: "custom",
          label:
            "A riff that changes notes, D chords in at least four bars, and the colour note on two strong beats",
          why: "`modal-vamp` reads a sounding riff and chords against a fixed D. It checks all pitched parts in one of the four modes. The colour can come from any part, once per strong beat. Home starts at least four of eight bars. Letter names, inversions and one-chord vamps can all work.",
        },
        suggestions: ["Play the bass root at most chord changes."],
        band: "band.axis-4bar",
        tracks: ["drums"],
        flavours:
          "Drums from the Band in the flavour's kit; the starter is on `rhodes`, `fingerbass` and `cleangtr`, and the learner swaps sounds with the colour (crunch for Mixolydian, pad for Lydian, acgtr for Phrygian).",
      },
      srs: [
        { family: "fam.key.mode", mode: "review-if-due", level: 5 },
        { family: "fam.har.schema", mode: "review-if-due", level: 5 },
        { family: "fam.deg.tonic", mode: "review-if-due", level: 5 },
      ],
      singOn: "syllables",
      mistakes: [
        "ear: the neighbour on the ladder (Dorian for minor, Mixolydian for major): `id.wrong` (the generator's own feedback names the one note)",
        "investigate (the ladder): 2 notes, or Dorian and Mixolydian chosen: `investigate.wrong`; (width): the left side: `investigate.wrong`",
        "Make: the starter (no colour note): `rubric.unmet`; a vamp that leaves home (`<G7 C G7 C>` with a D Dorian riff: the D chord in 0% of bars): `rubric.unmet`; a Dorian vamp whose riff also plays B♭: `rubric.unmet` (notes outside D Dorian)",
        "`.pan()` written after `.jux(rev)` on the same line: both copies land in one place and the width is gone (no error: say it in the step's pass text)",
      ],
      connects: {
        back: "U14.L01 to L05 each changed one note of major or of minor. The hook lines the results up on one home note. U10.L01's major-or-minor question is the second of the three the ear now asks.",
        forward:
          "U14.CP checks the four colours and their chords; C6 is a full modal vamp of sixteen bars, released to the album. In the jazz track, J2.L04 gives each chord of a progression its own mode.",
      },
      epr: {
        enjoyment:
          "A four- to eight-bar vamp in the colour the learner chose, wide in the headphones, with a riff that leans on the one note that makes it what it is. It is the seed of their next album track, and they picked its mood themselves.",
        pace: "One idea: the six colours as one ladder, each a single note from the next, and how to tell them apart. The only graded step is the ear's. `.pan()` and `.jux()` are two tools met in under a minute on the vamp itself, not a topic (the mix is A2's). The white-key observation is one sentence after a sung step.",
        return:
          "The Coda says: you can name Mixolydian, Dorian, Lydian and Phrygian by ear and write a vamp in any of them. Next: the modes checkpoint, and after it C6, where your vamp becomes a track.",
      },
      notes: [
        "Evaluated: the hook plays D F♯ A G♯ E B C♯ D on Lydian, then G for G♯ (major), C for C♯ (Mixolydian), F for F♯ (Dorian), B♭ for B (minor) and E♭ for E (Phrygian): one note a bar, and the line touches all seven degrees so every change is heard.",
        'The Make\'s starter, evaluated and linted at this lesson: `const changes = "<Dm7 Dm7>"`, `chords: chord(changes).voicing().struct("~ x ~ x ~ ~ x ~").s("rhodes").pan(.3)`, `bass: chord(changes).rootNotes(2).struct("x ~ ~ x ~ ~ x ~").s("fingerbass").lpf(800)`, `gtr: n("<[0 ~ 2 3 ~ 4 6 ~] [7 ~ 6 4 ~ 3 2 0]>").scale("D3:dorian").s("cleangtr").jux(rev)`: the riff plays D F G A C only (1 ♭3 4 5 ♭7), which Dorian, minor and Phrygian share.',
        "The `mode` rule counts every pitched note, a chord's notes included (wave6.md §3.2): G7's B on beat 1 is a Dorian colour note on a strong beat. That is accepted here (the colour chord shows the mode), and it is why the starter has only Dm7. The rule also needs a chord track: a riff over a bass pedal alone reads as \"the D chord is in 0% of bars\" (reported to the grader engineer).",
        "The Make and its `mode.any-of` feature are PLANNED: the lesson fails content check 2 until the grader lists the rule and the two fields. There is no implemented stand-in, because the choice of mode is the point; the author writes the Make as specified and says so.",
        "`tb.pan` and `tb.jux` unlock here (contracts §3.2; `tb.pan`'s other site is A2.L05). `jux` before this lesson is `code.locked-tool`.",
        "The sung step's two loops both lint at this lesson by chord name (no scale literal), and each part declares its key so do is A, then E. `fam.deg.tonic` level 5 is the same question as a drill, answered by choice.",
        "`fam.har.schema` level 5 (the Mixolydian loop and the Dorian vamp by ear) opens at this lesson; the lesson links it and plays it in the next warm-ups.",
      ],
    },
  ],
  checkpoint: {
    id: "U14.CP",
    author: "CP",
    authored: [
      {
        id: "two-colours-from-one-word",
        kind: "code-modify",
        skills: ["S12"],
        what: "A phrase in E on two labelled lines, `mel` on `E4:major` and `vox` on `E3:minor` (AUTHORING §13), each line touching its 6th and 7th: put `mel` in E Mixolydian and `vox` in E Dorian by changing one word in each (`all` of two `events` matchers, absolute pitch, one per track; `edit-only-regions`). The realistic mistakes: the two words swapped (`melody.wrong-degree` on both lines), `lydian` for `mixolydian` (A♯, `melody.wrong-degree`), the unchanged starter. The exercise is in E Mixolydian with the starter on the checkpoint's own key, E major.",
      },
      {
        id: "raise-one-lower-one",
        kind: "fact",
        skills: ["S13"],
        what: 'Two scales on the degree pad, one after the other (`all` of two `fact` parts with `scale-builder`, `input: "degrees"`): B♭ Lydian from B♭ major (`from: "major"`; 1 2 3 ♯4 5 6 7) and A Phrygian from A minor (`from: "minor"`; 1 ♭2 ♭3 4 5 ♭6 ♭7). Graded as sets of degrees; 4 left beside ♯4 or 2 beside ♭2 is `id.scale-extra`. `from` is the PLANNED feature `scale-builder.from`: until it is listed, both pads open empty, as U14.L01 S4 does.',
      },
      {
        id: "number-the-modal-loops",
        kind: "fact",
        skills: ["H11"],
        what: 'Two loops shown as chord symbols, each in its own key (`all` of two `fact` parts with `rn-palette`, `allow: ["triads"]`): A G D A in A Mixolydian (`I ♭VII IV I`) and Em A Em A in E Dorian (`i IV i IV`). Graded by degree, chroma and quality: `VII` for `♭VII` is `harmony.rn-degree`, `iv` for `IV` is `harmony.rn-case`, and the first loop counted from D (`V IV I V`) is `harmony.rn-degree` on every chord.',
      },
    ],
    recipe: {
      items: [12, 14],
      families: {
        S12: ["fam.key.modal-note"],
        S13: ["fam.key.modal-colour"],
        H11: ["fam.har.modal-chord"],
        E10: ["fam.key.mode", "fam.deg.fet-minor"],
      },
      why: "The generated items ask for the note that changes in a pair of phrases (S12 or S13), or the three notes of a modal chord (H11). Each question names the keys and can be answered in Quiet mode. E10 remains a separate level-setting check by ear.",
    },
    make: {
      brief:
        "A rock loop of your own in D Mixolydian over the drums, four to eight bars: home, the major chord a whole step below it and IV, in your order, with a riff that plays te.",
      required:
        'H11: `contains-rn` `rn: ["bVII"]`, `min: 1`, read in D Mixolydian (implemented) as the one required rule; suggestions: `degree-set` `contains: ["b7"]` on the riff (S12), `contains-rn` `["IV"]`, the bass on the roots. The starter is `"<D D G D>"` with a riff that avoids the 7th.',
    },
    notes: [
      "U14.CP follows U14.L06 and U15.L01 in the default order (session 155), so it always falls on a later day than the lab. Passing or soft-passing it opens C6 (contracts §2.4) and J2.L04 of the jazz track (§4.3); U15.L03 onward, U16 and U17 need it (§7.6 rule 2).",
      "Gated: S12 S13 H11; level-setting: E10, a re-test (content/checkpoints.ts `CHECKPOINT_RETESTS`).",
      "Keys differ from the lessons on purpose (E, B♭, A, D): the checkpoint asks for each colour on a home note the learner has not drilled it on. Every item names its mode and its home; nothing asks the learner to work out a mode from a major scale.",
      "No sung item, and nothing that needs the syllables fi or ra (U15.L01): a learner in Quiet mode passes the same checkpoint.",
      'author:CP registers the Make\'s Band in `CHECKPOINT_MAKE_BANDS`: `{ band: "band.axis-4bar", tracks: ["drums"] }` (the chords are the learner\'s, in D Mixolydian). The Make uses implemented rules only; of the authored items only `raise-one-lower-one` touches a planned feature, and it has its fallback.',
      'The `rn-palette` items need the palette to offer ♭VII in a Mixolydian key and an upper-case IV in a Dorian key under `allow: ["triads"]` (requested of the answers engineer; the grader already reads both).',
    ],
  },
  capstones: [
    {
      id: "C6",
      author: "capstones",
      intent:
        "Write a Mixolydian or Dorian vamp of at least sixteen bars on any tonic. In session one, find the colour note and play it on two distinct strong beats. Play the home chord in at least 40% of bars, or try a riff over a bass pedal. In session two, add a melody, work the groove and arrange the whole piece. Try 80–130 BPM.",
      opens:
        'When U14.CP is passed or soft-passed (contracts §2.4). In the default order CF-T.S1 takes the gym slot first (session 156), then Today offers C6.S1 as the New block; a learner who puts it off keeps going into U15 (a capstone never gates a lesson). In progress, no transcription slot interrupts it: CF-T.S2 waits until C6.S2 is done (§2.5). While closed, the capstone card says "Opens after the modes checkpoint".',
      band: "None: a capstone is the learner's whole song, so the starter carries its own `drums:` line and the learner writes chords, bass, riff and tune. The flavour sets the starter's kit and sounds (contracts §5.10 rule 8: pop `organ` and `crunch`, indie `acgtr` and `cleangtr` with room, jazz-soul `rhodes` and `upright`, funk `rhodes`, `fingerbass` and `cleangtr`) and never changes the rubric (§6.6).",
      sessions: [
        {
          id: "C6.S1",
          goal: "Mixolydian or Dorian vamp and characteristic tone.",
          opens:
            'The brief and its starter (content/capstones.ts): tempo 100, a G Mixolydian vamp, `chord("<G F>")`, a line on `G4:mixolydian` with one bar marked, and a `drums:` line. The brief says in one line how to make the same vamp Dorian instead (the scale word `dorian`, the chords `<Gm7 C7>`) and that the home note is the learner\'s to move.',
          hear: "The vamp looping under the marked line; A/B against the last saved draft.",
          see: 'The capstone workspace: the Workbench (code, roll with degree labels, the chord band with numerals in the piece\'s own mode: I ♭VII, or i IV), the mode read from the code beside the checklist (`modeView`, wave6.md §3.2: which modes the notes fit, how often the colour note falls on a strong beat, the share of bars on the home chord, any note outside the mode), and the C6 checklist: the `mode` line live, shown as its three parts, and "At least 16 bars" greyed with "next session". Session bar: "Session 1 of 2: The vamp".',
          work: [
            "Choose the colour and the home note: Mixolydian (rock, folk) or Dorian (funk, soul), the scale word and the tonic in every `.scale()`; a tempo between 80 and 130.",
            "Try two to four chords with home in about half the bars. Try I–♭VII–IV in Mixolydian or i–IV in Dorian. For a thinner texture, play the riff against a bass pedal.",
            "A bass that states home on beat 1 and touches the colour note on its way round.",
            "A first hook of two to four bars that lands on the colour note on beat 1 or 3, at least twice in the piece.",
            "Listen for the one note to leave out: the leading tone in Mixolydian, ♭6 in Dorian. The scale word keeps a line on `n` clear of it; a chord written by name can still bring it in (D in G Mixolydian, Gm in D Dorian).",
          ],
          checks: [
            '`capstones.check` runs the whole rubric on each save; this session\'s line is `mode` (`tonic: "declared"`, `mode: "mixolydian"`, `anyOf: ["mixolydian", "dorian"]`, `requireCharacteristic: true`, `requireHome: true`). `bars` ≥ 16 is shown and not expected yet.',
            "Nothing blocks saving; the draft is the session's Make (contracts §9.1). The session is done when a draft is saved (`capstones.saveDraft`, then `capstones.completeSession`).",
          ],
          ends: 'Draft saved and bound to C6.S1; the Coda says "Next time: a melody, the groove, and sixteen bars" and shows which parts of the mode line are met. No review, no release.',
        },
        {
          id: "C6.S2",
          goal: "Melody, groove, release.",
          opens:
            "The C6.S1 draft. If it is still one loop, the workspace offers it in sections (U09.L02): for each labelled track a `…Vamp` const holding what the learner wrote and an empty `…Tune` const, with one `arrange([4, …Vamp], [8, …Tune], [4, …Vamp])` per track (contracts §6.3, STYLE §10), so sixteen bars are a matter of filling the middle.",
          hear: "The piece in order, sixteen bars or more; A/B between the draft and the last version; the release recording plays the final version once in full.",
          see: 'The same workspace with the form map showing the sections (click one to loop it), the range lens, both checklist lines live, and the "Review" and "Release" actions at the end. Session bar: "Session 2 of 2: Melody, groove, release".',
          work: [
            "A melody over the vamp: four to eight bars in call and answer (U11.L08), resting on 1, 3 or 5 of the home chord and landing on the colour note where the ear will catch it.",
            "The groove, with U13's tools: a chord or a bass note pushed an eighth early (`.early(1/8)`), ghost notes on the hats or the snare (`.velocity()`), a bass that locks to the kick.",
            "Arrange to sixteen bars or more with one `arrange()` per labelled track: the vamp alone, the tune, a break or a variation, the vamp again. Home stays in at least 40% of the bars across the whole piece.",
            "Optional: width with `.pan()` and `.jux(rev)` (U14.L06); a second sound for the answer phrases.",
            "Check, read the review, release.",
          ],
          checks: [
            "C6 checks two distinct strong beats with the colour note, no leading tone in Mixolydian or ♭6 in Dorian, and at least 40% of the bars at home. In a chordless vamp, a held or repeated tonic in the bass counts. Write at least 16 bars using sections or one full loop.",
            'Release is allowed once every required line is met and the latest passing check graded the code being released (an edited draft says "Check again before you release"); the tutor review (contracts §10.6, two revisions from C5 on) is offered before release and never affects pass or fail.',
          ],
          ends: 'Review offered (`review: true`), then release (`release: true`): album track C6 v1 with a recording, a tree-ring cover, deterministic liner notes and the learner\'s own line. Milestone ms.17 "You can now write in a mode." shows, and the Studio template "Dorian funk vamp" unlocks (`tb.template.dorian-funk-vamp`). Revising later makes v2.',
        },
      ],
      linerNotes: [
        'Deterministic (`linerNotes` of @oak/grader, at release): the mode and home note read from the code ("D Dorian"), tempo, meter, bars and duration; the colour note and where it lands ("the raised 6, B, on beat 1 of bars 2, 6, 10 and 14"); the vamp as numerals ("i7–IV7, home in 10 of 16 bars"); the form from `sectionsFromAst`; the groove devices found by `rhythmView` ("the Rhodes pushes into bar 2; ghost notes on the hats"); melody range; instruments and the flavour; tools used.',
        "The learner's line: one sentence they type at release (`album.patchVersion` `linerNotesMd`).",
        "The tutor's listening note only with consent (`includeReviewNote`, default `Settings.linerNotesInAlbum`).",
      ],
      tests: [
        "The starter fails on `bars` (a two-bar loop); pin what it says for `mode`: its F chord already puts the ♭7 on beat 1 of every second bar.",
        "Per shipped flavour, one passing piece of sixteen bars or more in sections (contracts §6.6): pop, G Mixolydian at 112, `<G F C G>` on `organ` with a `crunch` riff on te; indie, D Mixolydian at 96, `<D C>` on `acgtr` with a `cleangtr` tune and room; jazz-soul, D Dorian at 92, `<Dm7 G7>` on `rhodes` and `upright` with a piano tune on the raised 6; funk, E Dorian at 104, `<Em7 A7>` with a syncopated `fingerbass`, ghosted hats and a pushed chord.",
        'Fails, each on one part of the `mode` rule or on `bars` (the plain rule was probed for this spec): a Mixolydian piece with a D chord or an F♯ in the tune ("note(s) outside G mixolydian"); a Dorian piece over `<Dm7 Gm7>` or with a tune on `D4:minor` (♭6); `<G C>` with a tune whose ♭7s are all on weak beats ("its colour tone is on a strong beat 0×"); `<G F C F>` (the G chord in 25% of bars); a passing eight-bar piece (`bars`).',
        "Choice and tonic (the unbuilt fields): the same passing piece moved to A Mixolydian and to B Dorian passes; a Lydian or Phrygian vamp fails with a message that names the two modes the brief offers; a piece in plain G major or D minor fails on the note the mode leaves out.",
        "Sections: one passing piece written as one `arrange()` per labelled track, and the same piece failing only because two tracks disagree about the sections (`form.inconsistent-arrange`, contracts §6.3 item 8).",
      ],
      notes: [
        "The learner chooses the tonic. A Mixolydian colour can come from any sounding part. For example, in G Mixolydian the F chord itself supplies the F.",
        "An F at the same instant in the tune and the chord counts as one beat. The lens highlights both notes.",
        "The tonic comes from the scale in the code. Without a named scale, the first chord supplies home, then the brief or the notes if needed.",
        "A riff over a held or repeating bass note can establish home without a chords line. A solo melody without bass or chords still needs that foundation.",
        '`bars` counts the piece as written, so a two-bar vamp looped by the transport is two bars: the brief says so in plain words ("write out sixteen bars or more: sections and `arrange()` make that quick").',
        "The brief's `bpm` is [80, 130] and its can-do `cd.compose.modal-vamp`; milestone ms.17 and `tb.template.dorian-funk-vamp` hang on the release. After editing content/capstones.ts, run `bun scripts/content/spec.ts`: this document renders C6's rubric from it.",
        "Dev seeds (wave6.md §6): `U14.CP due`, `C6 open` (CF-T.S1 done; today C6.S1) and `C6 released` (a Mixolydian vamp of sixteen bars; today U15.L02). The capstone engineer's specs start from them.",
      ],
    },
  ],
};
