// J2 ii–V–I Everywhere: the unit spec (rendered to content/specs/J2.md by `bun scripts/content/spec.ts`).
// The second unit of the jazz track (contracts §2.6): four lessons, the checkpoint J.CP1 (over J1 and
// J2.L01–L03) and the first jazz capstone, JC1 "ii–V Ballad". Every hook was evaluated with headless Strudel and
// is linted in its lesson by content/validate/specs.test.ts; J2.L01 is the exemplar, written and passing with the
// real grader (content/advanced/J2/L01). The pre-flight decisions this spec rests on are in the Wave 7 content
// lead's result (scratchpad w7/foundation-content-lead.md, "Pre-flight settled") and in AUTHORING §20.
import type { UnitSpec } from "./types.ts";

const C = { tonic: "C", mode: "major" } as const;
const Dm = { tonic: "D", mode: "minor" } as const;
const Eb = { tonic: "Eb", mode: "major" } as const;
const G = { tonic: "G", mode: "major" } as const;
const T = (bpm: number) => `setcpm(${bpm}/4)\n\n`;

/**
 * What every J2.L01–L03 lesson may use on its earliest legal route: U13.CP passed and J1 completed, U14–U17
 * possibly unfinished (contracts §4.3, §7.6 rule 5). J1's own unlocks are in it (the jazz kit, the vibraphone,
 * sixth and sus chords, the jazz glyphs, the guide-tone dictionary, `.set()`). No mode names (U14), no chromatic
 * `n` steps (U15.L01), no `horns` / `trumpet` / `tenor`, no `.pan()` (U14.L06).
 */
const BASE = [
  "tb.setcpm",
  "tb.label",
  "tb.const",
  "tb.mini.seq",
  "tb.mini.rest",
  "tb.mini.sub",
  "tb.mini.alt",
  "tb.mini.repeat",
  "tb.mini.replicate",
  "tb.mini.elongate",
  "tb.mini.stack",
  "tb.gain",
  "tb.s",
  "tb.bank",
  "snd.drum.bd",
  "snd.drum.sd",
  "snd.drum.hh",
  "snd.drum.rd",
  "tb.swingBy",
  "tb.swing",
  "tb.n",
  "tb.scale",
  "scale.major",
  "scale.minor",
  "tb.note",
  "tb.note.names",
  "tb.note.accidentals",
  "tb.transpose",
  "tb.transpose.interval",
  "tb.s.pitched",
  "snd.piano",
  "snd.rhodes",
  "snd.upright",
  "tb.struct",
  "tb.chord",
  "tb.voicing",
  "tb.anchor",
  "tb.rootNotes",
  "chord.triad",
  "chord.dom7",
  "chord.seventh",
  "chord.seventh-dim",
  "tb.dict.lefthand",
  "tb.feature.chord-symbols",
  "tb.feature.rn",
  "tb.feature.circle",
  "snd.jazzkit",
  "snd.vibes",
  "chord.sixth-sus",
  "tb.feature.jazz-glyphs",
  "tb.dict.guidetones",
  "tb.set",
  "tb.voicing.n",
] as const;
/** J2.L02's unlock (contracts §3.2): the altered dominants and the minor-major seventh. Every later J lesson has it. */
const L02 = ["chord.alt"] as const;
/** J2.L03's unlocks: the extended chords and the dictionary that voices them. */
const L03 = ["chord.ext", "tb.dict.ireal-ext"] as const;

/** J1.L01's swing pocket: the ride pattern and the hi-hat on 2 and 4, on the jazz kit. */
const RIDE = 'drums: s("rd [rd rd] rd [rd rd]").swingBy(1/3, 4).bank("jazzkit")';
const HATS = 'hats: s("~ hh ~ hh").bank("jazzkit")';
/** A chart's comping on the Charleston and its bass on the roots, both read from `changes`. */
const COMP = (dict = "") =>
  `chords: chord(changes)${dict}.voicing().struct("x ~ ~ x ~ ~ ~ ~").swingBy(1/3, 4).s("rhodes")`;
const ROOTS = 'bass: chord(changes).rootNotes(2).s("upright")';

/** J2.L01: the trio of J1 written by hand (J1.L05's shells, J1.L03's bass, a vibes lick), moved by `tour`. */
const SHELLS =
  'chords: note("<[d3,f3,c4] [g2,f3,b3] [c3,e3,b3] [c3,e3,b3]>").transpose(tour).struct("x ~ ~ x ~ ~ ~ ~").swingBy(1/3, 4).s("rhodes").gain(.7)';
const TWO_FEEL = 'bass: note("<[d2 a1] [g1 d2] [c2 g1] [c2 e2]>").transpose(tour).s("upright")';
const LICK =
  'mel: note("<[[d4 f4] [a4 c5] [a4 f4] [d4 e4]] [[f4 d4] [b3 d4] g4 [b4 f4]] [e4 ~ [g4 b4] ~] [[c5 b4] g4 e4 ~]>").transpose(tour).swingBy(1/3, 4).s("vibes")';
const TWELVE = "<0!4 5!4 -2!4 3!4 8!4 1!4 6!4 -1!4 4!4 -3!4 2!4 7!4>";

export const J2: UnitSpec = {
  unit: "J2",
  title: "ii–V–I Everywhere",
  summary:
    "The second unit of the jazz track (contracts §2.6): the ii–V–I the learner comped in J1, taken everywhere a jazz tune takes it. Music first: the same trio moved a 4th higher every four bars walks the cycle of fourths through all twelve keys and home (J2.L01, the exemplar); in a minor key the gesture darkens, a half-diminished ii, a V with one bent note (the ♭9), a minor home (J2.L02); notes stacked above the seventh colour a chord without changing its job, and a long note a half step above a chord tone clashes (J2.L03); and each chord of the ii–V–I has a scale that fits it as a starting choice, so one line of degrees outlines every chord (J2.L04, gated on U14.CP, the one lesson of the track that can be passed over, contracts §7.6). Then J.CP1 checks J1 and J2.L01–L03, and JC1, the first jazz track on the album, is a sixteen-bar ballad over chained ii–Vs with a guide-tone melody. Twelve-key practice is spread over the unit, never a drill wall: each lesson plays its tune fragment in a few keys, each Make is in a new key, and `deck.jzz.ii-v` keeps the twelve alive one card a day.",
  conventions: [
    "Written for the learner at the gate (contracts §7.6 rule 5, AUTHORING §20.1): J2.L01–L03 may be taken with U14–U17 unfinished, so they use only what U13.CP guarantees plus J1's unlocks and their own. No mode names or `.scale(\"D4:dorian\")` before J2.L04, no chromatic `n` steps (U15.L01: an altered note is a note name, `bb4`, or a chord symbol, `A7b9`), no secondary dominants by name (U15), no `horns` / `trumpet` / `tenor`, no `.pan()`. J2.L04 opens after U14.CP and may use the modes; it never assumes U15–U17. A learner at session 185 reads the same lessons: they never call the core's ideas new.",
    "The sound of the unit is J1's trio: the jazz kit with the ride pattern on a `drums:` line and the hi-hat on 2 and 4 on `hats:`, Rhodes comping on the Charleston (`.struct(\"x ~ ~ x ~ ~ ~ ~\")`, swung), the upright bass, the vibraphone for melodies. Every loop carries a `bass:` line (`chord(changes).rootNotes(2)` or written by hand); a chord's name comes from its symbol (contracts §6.7), and from its notes only when it is written by hand.",
    "Swing: `.swingBy(1/3, 4)` on every line that swings, `swing: { subdivision: 8, amount: 1/3 }` declared on the lesson; check windows [1.6, 2.4], Make windows [1.45, 2.4] (J1 conventions). The ballad of J2.L03 and JC1 still swings its ride; a swing rule never reads a quarter-note bass.",
    "Keys, so that twelve-key practice is spread (pre-flight B1; J1 conventions): J2.L01 tours all twelve once by ear, moves the trio from F to B♭ in one graded step and names A♭'s ii–V–I in another, and its Make asks for three keys from any start; J2.L02 is in D minor (its graded step moves from D major to D minor, its ear step plays the minor cadence in several keys); J2.L03 in E♭; J2.L04 in G. J.CP1 asks for E major, G minor and A♭ (keys no lesson drilled), JC1 for at least three keys of the learner's choice. No lesson asks for twelve keys in one session; `deck.jzz.ii-v` (J1.L03; the other nine major keys from J2.L01, the minor ii–V–i from J2.L02) keeps them alive one card a day once the drills engine writes it (content/decks/planned.ts).",
    'Moving a whole trio is `.transpose()` (U02.L05) on every line, with a number pattern (`const tour = "<0!4 5!4 -2!4>"`): five half steps up is the next key round the cycle; 12 off keeps the trio in its register. It moves hand-written lines (note names, J1.L05\'s shells) as one shape. A `chord(...).voicing()` line is NOT moved this way in this unit: `.transpose()` before `.voicing()` does nothing to a symbol (evaluated: Strudel logs "transpose: not a note" and plays the untransposed chord) and after it the symbol still names the old key (§6.7 reads the symbol). Charts by name are written out key by key.',
    "Chord symbols (STYLE §5.1): code `Em7b5 A7b9 A7#9 A7alt Dm^7 Dm6 Fm9 Bb13 Eb^9 Fm11`; prose Em7♭5 (Eø7 in the jazz glyphs), A7♭9, Dm(maj7), Fm9, B♭13, E♭maj9. Evaluated in the default dictionary (`ireal`): `A7b9` → G B♭ C♯ G A (the ♭9 is B♭, the note D minor already has), `A7#9` → A C♯ G C, `A7alt` → G C♯ E♭ A C, `Dm^7` → D A C♯ F A. `lefthand` voices `A7b9` loosely (C♯ F G B♭: a ♭13 in place of the 5th), has no `Dm^7` (it spells the minor-major seventh `DmM7`) and is silent on `A7alt`: J2.L02 comps with the default dictionary. `ireal-ext` (J2.L03) voices `Fm9` → A♭ E♭ G A♭ C (rootless), `Bb13` → D A♭ D G C, `Eb^9` → E♭ D F G C (it adds the 13th to a maj9): a step that compares pitch classes compares against a reference in the same dictionary.",
    "J2.L02 introduces ONE altered dominant, the ♭9 (pre-flight B1, contracts 1.8): the V7♭9 is the minor key's own V (its ♭9 is the key's 6th, B♭ in D minor). ♯9 and alt are heard and named in J2.L03's comparison step, never required before it. `chord.alt` unlocks all five symbols at J2.L02, so the lint accepts `A7#9` there; the lesson does not ask for it.",
    'Avoid notes and chord-scales are starting choices, not laws (pre-flight B2): the rules count only STRUCTURAL notes (on a beat, or a beat long or more; `AVAILABLE_TENSIONS` in @oak/content-kit), so passing notes and a suspension that resolves are free. The prose says "clashes when it is held" and "a scale that fits, to start with", never "wrong" or "forbidden".',
    "Grading (AUTHORING §20.2, the corrections-pass standard): every required rule checks what is HEARD. A trio moved to a new key is `pcset` per onset with the bass against the reference (J2.L01 S4); a chart by name is `pcset` per onset with the bass (S5, J2.L02 S4); a minor ii–V–i is `contains-rn` with `inOrder` read in the minor key (triad cores: iiø7 is a diminished core, so a minor-seventh ii fails); a melody's colours are the planned `tensions-used` and `allowed-tensions`, which read the melody's structural notes against the chord sounding; a line on chord-scales is the planned `chord-scale-fit`. For every graded step: the reference, at least three other right answers, the unchanged starter, and at least one WRONG answer that uses the right function (a tour that moves to G; a symbol that is a seventh where the chart is a ninth; the ♭9 played off the beat for an eighth; `.scale(\"A4:minor\")` where the chord wants Dorian; the right names on a silent `.gain(0)` line).",
    'Words that wait: "cycle of fourths" is J2.L01\'s term (the circle of fifths is U03.L07\'s and may be used); "minor ii–V–i" and "altered dominant" J2.L02\'s; "extension" and "avoid note" J2.L03\'s ("tension" is plain English for the 9th, 11th or 13th over a chord and is used from J2.L03); "chord-scale" J2.L04\'s. "Walking bass" is J3.L04\'s and "rootless" J3.L01\'s: J2\'s backings play a two-feel or a supplied walk, unnamed. Mode names (Dorian, Mixolydian, Lydian) appear only in J2.L04.',
    "Bands: `band.two-five-one` with `tracks: [\"drums\"]` under every Make, since the learner's chords and bass are what the rules read (AUTHORING §8 rule 5); its drums need no key. J.CP1's Make registers the same (`CHECKPOINT_MAKE_BANDS`, author:CP). JC1 has no Band: its starter carries its own drums.",
    "Ear training, stage G (contracts §7.3): `fam.jzz.ii-v` is reviewed in J2.L01 (level 1) and plays level 2 in J2.L02 (major against minor ii–V, its level gate); `fam.jzz.extension` is seeded in J2.L03; `fam.jzz.chord-scale` in J2.L04; `fam.chd.spell` level 4 (extended chords) opens at J2.L03 and `fam.chd.quality-7th` level 5 adds the minor-major seventh at J2.L02. The Wave 7 decks `deck.jzz.ii-v`, `deck.jzz.symbols` and `deck.jzz.tensions` are dealt where content/decks/planned.ts gates them once the drills engine writes them; until then no lesson names them in `srs` (the spec test needs the deck to exist).",
    'Feedback the grader emits on J2 steps (pin what `bun run content:check <id> --verbose` prints): `harmony.pcset`, `code.unknown-chord` (`Abmaj7`, `Eø7`, `Fmin9`), `code.locked-chord` (`G7b9` before J2.L02, `Dm9` before J2.L03), `code.chord-not-in-dict` (`A7alt` or `Dm^7` under `lefthand`), `code.unchanged`, `code.edit-outside`, `rubric.unmet` ("{label}: not yet." overrides that serve every rule stay neutral), `id.wrong`, `melody.wrong-degree`, `investigate.wrong`.',
  ],
  lessons: [
    {
      id: "J2.L01",
      author: "spec-J",
      idea: "A ii–V–I in a new key is the same shape moved: every note of the trio goes up the same distance. Move it up a 4th, five half steps, and you are in the next key round the cycle of fourths (C, F, B♭, E♭ …); twelve moves visit every key and bring you home. In code the move is one number pattern, `.transpose(tour)`, on every line.",
      hook: {
        hear: "J1's trio (ride, hi-hat, shells on the Charleston, a two-feel bass) with a vibes lick over Dm7 G7 Cmaj7, then the same four bars a 4th higher, and again, round all twelve keys: within thirty seconds the learner has heard it come home in C, F, B♭, E♭ and A♭.",
        code: `${T(152)}const tour = "${TWELVE}"\n\n${RIDE}\n${HATS}\n${SHELLS}\n${TWO_FEEL}\n${LICK}`,
      },
      key: C,
      meter: "4/4",
      bpm: 152,
      canDo: ["cd.code.ii-v-any-key"],
      uses: [...BASE],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          panels: ["chords"],
          what: "Two items with the chord band open: the trio's ii–V–I in C with the lick, then the same four bars in C, F, B♭ and E♭. The captions name each home.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: "The trio in C with `.transpose(5)` on every line: where is home now? (`choose`: F, the chords Gm7 C7 Fmaj7 / G / still C)",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1.5,
          panels: ["chords", "circle"],
          what: "Run the twelve-key tour with the chord band and the circle of fifths: which key comes after B♭ (choice: E♭); how many keys before C comes back (number: 12). The prose says how `tour` is built: plus five each time, 12 off when it would climb past 8.",
          term: "term.cycle-of-fourths",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: 'The trio plays C, then F (`const tour = "<0!4 5!4>"`, the only editable region). Take it one key further, four bars more. Graded: `pcset` per onset with the bass on `chords` against C, F, B♭ (12 bars). Passes `-2!4`, `10!4`, every bar spelled out, the interval names `"<1P!4 4P!4 7m!4>"`; fails the unchanged starter, `7!4` (the right call, to G) and `-2` without `!4` (one bar of B♭).',
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: 'A chart written out by name tours C, F, B♭, E♭ and repeats E♭ where the fifth key belongs: write A♭\'s ii–V–I (B♭m7 E♭7 A♭maj7). Graded: `pcset` per onset with the bass (20 bars). Passes the sharps spelling, `Ab^7!2`, the default dictionary named (`.dict("ireal")`) with a softer `.gain(.6)`; fails the unchanged starter, `Ab7` for home, the key BEFORE E♭ (B♭), the right names on a silent `.gain(0)` line, and `Abmaj7` (`code.unknown-chord`).',
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Your tour: the trio from any starting key, a 4th higher every four bars, at least three keys, with a lick of your own.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The band plays the drums. Take your trio on tour: start in any key, and every four bars move the whole trio a 4th higher, at least three keys. Then make it yours: your own lick, a tempo you like, more keys.",
        required: {
          rule: "custom",
          label: "Your comping comes back a 4th higher, twice",
          why: '`custom` `transposed-copy` (implemented) with `track: "chords"`, `unitBars: 4`, `semis: [5, -7]`, `min: 2`: the comping comes back four bars later as the same shape five half steps higher (or seven lower, the same key), at least twice: three keys round the cycle. The starter (one key) fails; two keys fail; the right call down whole steps (C, B♭, A♭) and round the cycle the other way (C, G, D) fail; the tour on the vibes alone with the comping left in C fails. C F B♭, all twelve, and a five-key tour from E♭ at 184 BPM with another lick pass. `ii-v-chain` (planned; it would also accept a tour written by name with `.voicing()`) is not used: the exemplar passes with implemented rules only.',
        },
        suggestions: [
          "the vibes lick moves with the trio (`transposed-copy` on `mel`)",
          "a tempo for medium or up-tempo swing, 120–200 (`tempo-bpm`)",
        ],
        band: "band.two-five-one",
        tracks: ["drums"],
        flavours:
          "Drums in the flavour's kit; the learner's trio stays on `rhodes`, `upright` and `vibes` in every flavour, because the shells are the lesson's.",
      },
      srs: [{ family: "fam.jzz.ii-v", mode: "review-if-due" }],
      mistakes: [
        "modify (tour): the unchanged starter: `code.unchanged`; `7!4` (up a 5th from C, to G: the right call, the wrong key): `harmony.pcset`; `-2` without `!4` (B♭ for one bar): `harmony.pcset`; an edit outside `tour`: `code.edit-outside`",
        "modify (by name): `Ab7` for A♭maj7: `harmony.pcset`; `Cm7 F7 Bb^7` (the key before E♭): `harmony.pcset`; the right names at `.gain(0)`: `harmony.pcset`; `Abmaj7`: `code.unknown-chord`",
        "Make: the starter, two keys, whole steps down, the cycle of fifths, the tour on the vibes alone: `rubric.unmet`",
      ],
      connects: {
        back: "U02.L05 moved a riff with `.transpose()`; U03.L07 drew the circle of fifths; J1.L03 wrote the ii–V–I in C and F; J1.L05's shells are the comping, now moved as one shape.",
        forward:
          "J2.L02 takes the gesture into a minor key; JC1 chains ii–Vs through three keys of the learner's choice; `deck.jzz.ii-v` deals one key a day.",
      },
      epr: {
        enjoyment:
          "The learner's own trio touring keys like a jazz tune that keeps lifting: their shells, their lick, the whole band moved by one line of code, a loop they can leave running round all twelve.",
        pace: "One idea: same shape, a 4th higher, round the cycle. The moving is one call learned in U02; the naming is one step; the minor ii–V–i, voicing changes and chained ii–Vs into unrelated keys wait for J2.L02 and JC1.",
        return:
          "The Coda says: you can now play a ii–V–I in any key. Next: the same gesture in a minor key, darker, with one bent note in the V.",
      },
      notes: [
        "The exemplar: content/advanced/J2/L01 passes every content-CI check with the real grader (6 steps, 2 graded), with the corrections-pass test set on each graded step.",
        'Evaluated: `note("<[d3,f3,c4] [g2,f3,b3] [c3,e3,b3] [c3,e3,b3]>").transpose("<0!4 5!4 -2!4 3!4>")` plays D F C | G F B | C E B, then G B♭ F | C B♭ E | F A E, then C E♭ B♭ | F E♭ A | B♭ D A, then F A♭ E♭ | B♭ A♭ D | E♭ G D: each bar the same chord of the next key. The lick\'s notes on beats are chord tones in every key (D A A D | F B G B | E G | C G E in C), and the 7th of G7 (F) falls to the 3rd of Cmaj7 (E) across the bar line.',
        "The tour's numbers, 0 5 −2 3 8 1 6 −1 4 −3 2 7, are \"plus five, minus twelve when it would pass eight\": the bass stays between E1 (the upright's lowest string) and C3, the shells between E2 and A♭4, the lick between A♭3 and A♭5.",
        "S4's starter has one editable region (`edit-only-regions`): the tour string. S5's chart keeps chords by name, voiced by `.voicing()`, which is how a chart is read; `.transpose()` is never applied to it (conventions).",
      ],
    },
    {
      id: "J2.L02",
      author: "J2a",
      idea: "In a minor key the ii–V–I darkens: the ii is half-diminished (Em7♭5, Eø7), the V keeps its leading tone but bends its 9th down to the key's own 6th (A7♭9, with B♭ in D minor), and home is minor. The same pull, in shadow: the minor ii–V–i.",
      hook: {
        hear: "The trio in D major, then D minor. The vibes change B to B♭ over A7♭9 and F♯ to F over Dm7.",
        code: `${T(112)}const changes = "<Em7b5 A7b9 Dm7 Dm7>"\n\n${RIDE}\n${HATS}\n${COMP()}\n${ROOTS}\nmel: note("<[g4 ~ e4 d4] [bb4 ~ a4 ~] [f4 ~ ~ e4] [d4 ~ ~ ~]>").swingBy(1/3, 4).s("vibes")`,
      },
      key: Dm,
      meter: "4/4",
      bpm: 112,
      canDo: ["cd.hear.minor-ii-v-i"],
      uses: [...BASE, ...L02],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          panels: ["chords"],
          what: "The ii–V–I in D major, then the minor ii–V–i in D minor, by the trio with the same vibes rhythm. The caption names the three chords that changed.",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "choice"],
          minutes: 1,
          panels: ["chords"],
          what: "With the chord band in jazz glyphs: which chord is half-diminished (choice: Eø7, the ii); which note the ♭9 of A7♭9 is, and where D minor already has it (choice: B♭, the key's 6th). The pass text names the **minor ii–V–i**.",
          term: "term.minor-ii-v-i",
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 0.75,
          what: "Hear B–A beside B♭–A on top of A9 or A7♭9 moving to Dm7. Bass, inner parts and attacks match. Identify the smaller fall and name the altered dominant.",
          term: "term.altered-dominant",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: 'The trio plays `<Em7 A7 D^7 D^7>` in D major; make it the minor ii–V–i of D minor: `<Em7b5 A7b9 Dm7 Dm7>`. Graded: `pcset` per onset with the bass on `chords` (4 bars). Three other right answers: `Dm7!2`, `.dict("ireal")` named, the comping softer (`.gain(.5)`) (not a higher `.anchor()`: `pcset` with `bass` reads the lowest note of the chords line, and a higher anchor puts the 5th lowest); fails the unchanged starter, `Em7 A7b9 Dm7` (the ii still minor: the right family of chord, the wrong ii), `Em7b5 A7b9 D^7` (home major), `Em7b5 A7#9 Dm7` (an altered V, but not the one asked).',
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          graded: true,
          what: "Major or minor ii–V? A mini-set from `fam.jzz.ii-v` level 2 (`major-ii-V` against `minor-ii-V`, in all keys: the cadence in several keys, by ear).",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "A minor ii–V–i of your own in D minor, with a vibes line that leans on the ♭9 and resolves.",
        },
      ],
      wrapAt: 3,
      make: {
        brief:
          "Write four or eight bars in D minor for the trio: a minor ii–V–i (the half-diminished ii, the V with its bent 9th, home on D minor: Dm7, Dm6 or the darker Dm with a major 7th), comped on the ride, and a vibes line that leans on B♭ over the V before it falls home. Keep it slow or take it up.",
        required: {
          rule: "contains-rn",
          label: "A minor ii–V–i",
          why: '`contains-rn` with `rn: ["iiø7", "V7", "i7"]`, `inOrder: true`, `min: 1`, read in D minor (implemented; numerals compare on the triad core, so `Dm6` and `Dm^7` at home pass as i, `A7b9` passes as V7): the starter\'s D major ii–V–I fails (Em7 is a minor core, not a diminished one), `Em7b5 A7b9 F^7` fails, a silent chords line fails (nothing is heard), any iiø7 V7 i run passes.',
        },
        suggestions: [
          'the V carries its ♭9 (`chord-qualities` `contains: ["7b9"]`, seventh depth)',
          "the line ends on 1 over i (`ends-on-degree`)",
          "the ride swings (`swing`)",
        ],
        band: "band.two-five-one",
        tracks: ["drums"],
        flavours: "Drums in the flavour's kit; the starter is on `rhodes`, `upright` and `vibes`.",
      },
      srs: [{ family: "fam.jzz.ii-v", mode: "review-if-due", level: 2 }],
      mistakes: [
        "modify: `Em7 A7b9 Dm7`: `harmony.pcset`; `Em7b5 A7b9 D^7`: `harmony.pcset`; `Em7b5 A7#9 Dm7`: `harmony.pcset`; `Eø7`: `code.unknown-chord` (ø is display only); the unchanged starter: `code.unchanged`",
        "compare and ear: the other answer: `id.wrong`",
        'Make: the major ii–V–I, a ii–V that never reaches Dm, a silent chords line: `rubric.unmet`; `A7alt` under `.dict("lefthand")`: `code.chord-not-in-dict`',
      ],
      connects: {
        back: "U10.L06–L07 raised the 7th of minor for a major V; U12.L03 built the half-diminished seventh; J1.L03 heard the ii–V–I as one gesture; J2.L01 moved it round the keys.",
        forward:
          "J2.L03 stacks more notes on these chords (9, 11, 13) and names the ♯9 and alt colours of the V; J.CP1 asks for a minor ii–V–i in G minor.",
      },
      epr: {
        enjoyment:
          "A dark, slow minor cadence in the learner's own trio, a vibes line that leans on the bent note and falls home: the sound of a minor jazz ballad they can loop late at night.",
        pace: "One idea: the minor ii–V–i, with ONE altered colour (the ♭9) that comes from the key itself. ♯9, ♭13 and alt are named in J2.L03; the minor chord-scales wait for J2.L04 and J3.",
        return:
          "The Coda says: you can now hear and write a minor ii–V–i. Next: the notes above the seventh, the 9ths and 13ths that make jazz chords shimmer.",
      },
      notes: [
        "Evaluated in the default dictionary: `Em7b5` → E3 D4 G4 B♭4, `A7b9` → G3 B♭3 C♯4 G4 A4, `Dm7` → F3 C4 D4 F4 C5; `.rootNotes(2)` → E2 A2 D2 D2. The hook's vibes line has a chord tone on every beat (G E D over Em7♭5, B♭ A over A7♭9, F and E (the 9th) over Dm7, D).",
        "The ear step's level 2 opens here (its level gate in packages/drills `fam.jzz.ii-v`, `gates: { 2: \"J2.L02\" }`); level 1's items are J1.L03's.",
        "The minor-major seventh (`Dm^7` in the default dictionary, `DmM7` in `lefthand` and `guidetones`) is offered in the Make's brief as a colour, never required; `fam.chd.quality-7th` level 5 adds it to the ear drills from this lesson.",
        "`deck.jzz.symbols` (planned) gates its altered-dominant cards at J2.L02 for all three (♭9, ♯9, alt); this spec asks the drills engine to gate ♯9 and alt at J2.L03 instead (apiNotes).",
      ],
    },
    {
      id: "J2.L03",
      author: "J2b",
      idea: "Keep stacking thirds above a seventh chord and you reach the 9th, the 11th and the 13th (the 2nd, 4th and 6th, an octave up): extensions colour a chord without changing its job. A melody may sit on them; a long note a half step above a chord tone clashes (the 11th over a major or dominant chord, the ♭9 over a minor seventh): an avoid note, fine in passing.",
      hook: {
        hear: "A ballad in E♭: Fm9, B♭13, E♭maj9 on Rhodes in the extended dictionary, with a vibes melody whose long notes sit on the 9ths and the 13th (G over Fm9, G and C over B♭13, F over E♭maj9), every one of them a colour, none a clash.",
        code: `${T(84)}const changes = "<Fm9 Bb13 Eb^9 Eb^9>"\n\n${RIDE}\n${HATS}\nchords: chord(changes).dict("ireal-ext").voicing().s("rhodes")\n${ROOTS}\nmel: note("<[g4@3 ab4] [g4@2 c5@2] [f4@3 g4] bb4>").s("vibes")`,
      },
      key: Eb,
      meter: "4/4",
      bpm: 84,
      canDo: ["cd.write.extensions"],
      uses: [...BASE, ...L02, ...L03],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          panels: ["chords"],
          what: "Fm7 B♭7 E♭maj7, then Fm9 B♭13 E♭maj9 (`ireal-ext`), the same vibes melody over both. The caption: the same chords, the same jobs, more colour.",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          panels: ["chords"],
          what: "Run Fm9 on the roll with the chord band: which note is the 9th (choice: G); how many half steps above the root a 9th is (number: 14, a 2nd plus an octave). The pass text names the **extension** and says 11 and 13 the same way (a 4th and a 6th, an octave up).",
          term: "term.extension",
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 0.75,
          what: "Two more bent dominants into E♭: B♭7♯9 and B♭7alt, against B♭13. Which is the brighter V (choice: B♭13), named in the pass text: ♯9 and alt are altered dominants too (J2.L02's term), darker than the 13th. Heard, not asked for again.",
        },
        {
          kind: "quiz",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          graded: true,
          what: "A chord and a held melody note (`TENSION_OPTIONS`): G over Fm7 (the 9th), A♭ over E♭maj7 (a clash: a half step above G), C over B♭7 (the 9th), G over B♭7 (the 13th). Four items; the pass text names the **avoid note**.",
          term: "term.avoid-note",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: 'Give the chart its colours: `<Fm7 Bb7 Eb^7 Eb^7>` becomes `<Fm9 Bb13 Eb^9 Eb^9>` with `.dict("ireal-ext")`. Graded: `pcset` per onset with the bass against the reference in `ireal-ext`. Three other right answers: `Eb^9!2`, the comping softer (`.gain(.5)`), the sharp spelling `A#13` for `Bb13`; never a higher `.anchor()` (`pcset` with `bass` reads the chords line\'s lowest note); fails the unchanged starter, `Fm9 Bb9 Eb^9` (a 9th where the chart asks the 13th: the right idea, the wrong colour), `Fm11 Bb13 Eb^9` (one stack too far), and `.dict("ireal")` left in place (the dictionary that leaves the 13th out of `Eb^9`).',
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "A ballad melody over Fm9 B♭13 E♭maj9 whose long notes land on 9ths and 13ths at least twice, and never hold a clash.",
        },
      ],
      wrapAt: 3,
      make: {
        brief:
          "Keep the chords and bass roots for the eight-bar ballad. In each four-bar phrase move between at least two note names and land twice on a 9th or 13th. Use a beat or hold the note for at least a beat. Try passing quickly through any clash.",
        required: {
          rule: "custom",
          label: "Each four-bar phrase moves and lands on two 9ths or 13ths over the given trio changes",
          why: "`solo-on-chart` listens to the eight bars heard in the song. Two separate attacks must colour each four-bar phrase. A doubled chord tone counts once, and four hits in the first phrase cannot carry a second phrase with none.",
        },
        suggestions: ["Keep most long and on-beat notes clear of clashes."],
        band: "band.two-five-one",
        tracks: ["drums"],
        flavours: "Drums in the flavour's kit; the starter is on `rhodes`, `upright` and `vibes`.",
      },
      srs: [
        { family: "fam.jzz.extension", mode: "seed", level: 1 },
        { family: "fam.chd.spell", mode: "review-if-due", level: 4 },
      ],
      mistakes: [
        "quiz: A♭ over E♭maj7 called the 11th (true of its name, but held it clashes): `id.wrong`; G over B♭7 called the 9th: `id.wrong`",
        'modify: `Bb9` for `Bb13`: `harmony.pcset`; `Fm11` for `Fm9`: `harmony.pcset`; `.dict("ireal")` left: `harmony.pcset`; `Fmin9`: `code.unknown-chord`; the unchanged starter: `code.unchanged`',
        "Make: chord tones only; the 9th as a passing eighth: `rubric.unmet`",
      ],
      connects: {
        back: "U04.L06 named compound intervals (a 9th is a 2nd an octave up); U13 heard the 9th as a colour in the sevenths; J1.L02 read jazz symbols; J2.L02 bent the V's 9th.",
        forward:
          "J2.L04 turns each chord's notes and tensions into a scale to play on; J3 voices these chords rootless, the way a pianist plays them.",
      },
      epr: {
        enjoyment:
          "A slow E♭ ballad with chords that shimmer and a vibes tune that hangs on the 9ths and 13ths: the sound of a late-night jazz record, the learner's own.",
        pace: "One idea: the notes above the seventh, and which ones a held note may use. ♯9 and alt are heard once, not required; chord-scales are tomorrow's; rootless voicings wait for J3.",
        return:
          "The Coda says: you can now add 9ths, 11ths and 13ths to a chord and know which notes clash. Next: a scale for every chord of the ii–V–I.",
      },
      notes: [
        "Evaluated: `ireal-ext` voices `Fm9` → A♭3 E♭4 G4 A♭4 C5, `Bb13` → D3 A♭3 D4 G4 C5, `Eb^9` → E♭3 D4 F4 G4 C5, `Fm11` → F3 B♭3 E♭4 A♭4 C5, `Bb9` → A♭3 D4 F4 G4 C5 (the 13th is in it too: `Bb9` for `Bb13` fails the modify step on the 5th, F, not on the 13th); the default `ireal` voices `Eb^9` → E♭3 D4 F4 G4 B♭4. The hook's held notes: G over Fm9 (9), G over B♭13 (13), C over B♭13 (9), F over E♭maj9 (9), B♭ (5).",
        'The quiz uses `TENSION_OPTIONS` (implemented choices); the labels describe the sound ("a clash: a half step above a chord tone"), never "wrong". Over Fm7 the 11th (B♭) is available (`AVAILABLE_TENSIONS` m7: 9, 11, 13): an item that offers it must accept it.',
        "The Make's required rule `tensions-used` and its suggestion `allowed-tensions` are planned (TRACK_CUSTOM_RULES); `allowed-tensions` must be the REBUILT rule that reads the melody (pre-flight A4), not the Wave 0 one.",
        "`fam.chd.spell` level 4 (extended chords) and `fam.jzz.extension` level 1 (7 against 9 against 13) both open here.",
      ],
    },
    {
      id: "J2.L04",
      author: "J2b",
      idea: "Each chord of a ii–V–I has a scale that fits it, as a starting choice: Am7 takes A Dorian, D7 takes D Mixolydian, Gmaj7 takes G major (or Lydian, brighter). Over the ii and the V they are the same seven notes of G started on each chord's root; written as degrees on a chord-scale pattern, one line of numbers outlines every chord.",
      hook: {
        hear: 'A vibes line of eighths over Am7 D7 Gmaj7 on the trio: the same degree pattern every bar, on `.scale("<A4:dorian D4:mixolydian G4:major G4:lydian>")`, so it outlines each chord as it comes; then the same numbers on G major throughout, which outline G over every chord.',
        code: `${T(126)}const changes = "<Am7 D7 G^7 G^7>"\n\n${RIDE}\n${HATS}\n${COMP()}\n${ROOTS}\nmel: n("0 2 4 6 7 6 4 2").scale("<A4:dorian D4:mixolydian G4:major G4:lydian>").swingBy(1/3, 4).s("vibes")`,
      },
      key: G,
      meter: "4/4",
      bpm: 126,
      canDo: ["cd.write.chord-scales"],
      uses: [
        ...BASE,
        ...L02,
        ...L03,
        "tb.scale.patterned",
        "scale.dorian",
        "scale.mixolydian",
        "scale.lydian",
        "scale.locrian",
        "scale.altered",
        "scale.lydian-dominant",
        "scale.bebop",
      ],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          panels: ["chords"],
          what: "The hook's two versions: the line on chord-scales, then on G major throughout. The caption: the same numbers; in the first, every bar starts on its chord.",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          panels: ["chords"],
          what: "Run A Dorian and G major one after the other on the roll: how many notes differ (number: 0, the same seven notes from another start); what G Lydian's C♯ is over Gmaj7 (choice: the ♯11, the brighter colour). The pass text names the **chord-scale**: a scale to start from, not a law.",
          term: "term.chord-scale",
        },
        {
          kind: "quiz",
          exercise: "fact",
          answer: ["slot-choice"],
          minutes: 1,
          graded: true,
          what: "Three slots, Cm7 F7 B♭maj7 (a ii–V–I in B♭): pick each chord's scale from Dorian, Mixolydian, major, Lydian, minor (`slot-choice`). Graded per slot; Lydian accepted on the I.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: 'The vibes line runs `n("0 2 4 6 7 6 4 2")` on `.scale("G4:major")` every bar; give it a chord-scale per bar so it outlines each chord. Graded: `melody` on `mel`, octave-free, against two solutions (bar 4 major or Lydian). Other right answers: the scales an octave lower, `G4:major!2` for the last two bars; fails the unchanged starter, `A4:minor` for the ii (F natural over Am7: the right function, a scale that does not fit), `D4:major` for the V (C♯ against the chord\'s C).',
        },
        {
          kind: "see",
          minutes: 0.5,
          what: "Four more scales unlock today and wait for their chords: Locrian for the half-diminished ii (Eø7), the altered scale for A7alt, Lydian dominant for a 7♯11, the bebop scales with a passing note. Each is shown on one chord with one bar of sound; none is asked for.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "A solo line of your own over Am7 D7 Gmaj7 whose notes on the beats fit each chord's scale.",
        },
      ],
      wrapAt: 3,
      make: {
        brief:
          "Keep the chords and bass roots. Bring out G in bars 1–4, then B♭ in bars 5–8. In each half use two or more note names, including one that sets that key apart. Aim for 9 in 10 long or on-beat notes in their chord’s scale. Short notes between beats are free.",
        required: {
          rule: "custom",
          label: "The line shows both keys and at least 9 in 10 long or on-beat notes fit the changes",
          why: "`solo-on-chart` keeps both ii–V–I progressions audible. Each half moves and uses a note outside the other half’s chord scales. Dorian, Mixolydian and Ionian or Lydian are heard as pitches, regardless of spelling or code.",
        },
        suggestions: ["Try swinging eighth notes.", "Bring out a raised 11th twice."],
        band: "band.two-five-one",
        tracks: ["drums"],
        flavours: "Drums in the flavour's kit; the starter is on `rhodes`, `upright` and `vibes`.",
      },
      srs: [
        { family: "fam.jzz.chord-scale", mode: "seed", level: 1 },
        { family: "fam.key.mode", mode: "review-if-due" },
      ],
      mistakes: [
        "quiz: Mixolydian on the ii, Dorian on the V (swapped): `id.wrong` on both slots; minor (Aeolian) on Cm7: `id.wrong`",
        "modify: `A4:minor` for the ii: `melody.wrong-degree`; `D4:major` for the V: `melody.wrong-degree`; the unchanged starter: `code.unchanged`",
        "Make: a line on A minor over Am7; C♯ held on the beat over D7: `rubric.unmet`",
      ],
      connects: {
        back: "U14 heard the modes as colours of one home (Mixolydian's ♭7, Dorian's raised 6, Lydian's ♯4); J2.L03 found which notes a held note may use over each chord.",
        forward:
          "J.CP2 checks the chord-scales with J3–J5; J3.L04's walking bass and every solo after it start from these scales; the altered and Locrian scales come back with J5's reharmonized chords.",
      },
      epr: {
        enjoyment:
          "A bebop-flavoured vibes solo over the learner's own swinging ii–V–I that lands right on every chord: the first time the line sounds like a jazz player improvising.",
        pace: "One idea: one fitting scale per chord of the ii–V–I. The four other scales that unlock today are shown once and wait; the minor ii–V–i's scales and the altered scale are applied in J5.",
        return:
          "The Coda says: you can now choose a scale that fits each chord of a ii–V–I. Next: rootless voicings, the pianist's left hand (J3), or, if you skipped ahead, back to J3 where you left it.",
      },
      notes: [
        "Gated on U14.CP (contracts §4.3) and the one lesson of the track that can be passed over (§7.6 rule 5): a learner without U14.CP goes on to J.CP1 and J3, and J2.L04 is offered as soon as U14.CP is passed. Nothing in J.CP1, J3 or JC1 may need it; J.CP2 checks it.",
        'Evaluated: `n("0 2 4 6 7 6 4 2")` on A4 Dorian plays A C E G A G E C (Am7 outlined), on D4 Mixolydian D F♯ A C D C A F♯ (D7), on G4 major G B D F♯ G (Gmaj7), on G4 Lydian the same (the C♯ is n 3, not in the pattern: the investigate step plays the scale itself to hear it).',
        "`scale.locrian`, `scale.altered`, `scale.lydian-dominant` and `scale.bebop` unlock here (contracts §3.2) and are only shown (pre-flight B1); `fam.jzz.chord-scale` levels 2–4 bring them back as drills.",
        "The Make's required rule `chord-scale-fit` is planned (TRACK_CUSTOM_RULES).",
      ],
    },
  ],
  checkpoint: {
    id: "J.CP1",
    author: "CP",
    authored: [
      {
        id: "read-the-chart",
        kind: "fact",
        skills: ["J01", "C09", "J02"],
        what: 'Four symbols from a jazz chart written as code (`text`, `normalize: "chord"`, `jazz: true`, planned feature `text.jazz-chord`, one part per symbol in an `all`): E–7 → `Em7`, A♭6 → `Ab6`, D7sus → `D7sus`, G7♭9 → `G7b9`. Graded on root, quality and alteration, never as a string. The realistic mistakes: `Emaj7` for E–7 (`id.wrong`), `D7` for D7sus (the 3rd for the 4th, `id.wrong`), `G7` for G7♭9 (`id.wrong`). Fallback while `text.jazz-chord` is planned: a `choice` of four code spellings per symbol (J1.L02 notes).',
      },
      {
        id: "two-keys-by-name",
        kind: "code-modify",
        skills: ["J05", "J06"],
        what: "A chart of eight bars with two empty four-bar slots: the ii–V–I of E major (`F#m7 B7 E^7 E^7`) and the minor ii–V–i of G minor (`Am7b5 D7b9 Gm7 Gm7`). Graded: `pcset` per onset with the bass on `chords` (two `edit-only-regions`). Pins `F#m7 B7 E7` (home a dominant, `harmony.pcset`), `Am7 D7b9 Gm7` (the minor ii as a minor seventh, `harmony.pcset`), the E-major slot left in C (the right shape in the wrong key, `harmony.pcset`), the unchanged starter (`code.unchanged`).",
      },
      {
        id: "shells-by-hand",
        kind: "code-modify",
        skills: ["J08", "J07"],
        what: 'Comp a ii–V–I in A♭ with hand-written shells (`note("<[bb2,db3,ab3] […] […] […]>")`, root lowest, then the 3rd and the 7th in either order) over a given bass and drums. Graded inside a `rubric` matcher: `voicing-shape` (planned) `shape: ["shell"]`, `minRatio: 1`, `changes: ["Bbm7", "Eb7", "Ab^7", "Ab^7"]`, plus the top voice of the shells moving by a step or less at every change (`voice-leading` with `voice: "top"`, `maxMovePerVoice: 2`, `minRatio: 1`, planned feature `voice-leading.top`): the 3rds and 7ths on top make the guide-tone thread (A♭ G G over B♭m7 E♭7 A♭maj7, with D♭ D♭ C under it; J07). Pins a `chord(…).voicing()` line (fails with the shape message), the 5th in place of the 7th (`[bb2,db3,f3]`), root-3-7 shells all in the same order so the top voice leaps (Ab G Ab… written as [bb2,db3,ab3] [eb2,g2,db3] [ab2,c3,g3]: right shapes, the thread broken), the unchanged starter.',
      },
    ],
    recipe: {
      items: [16, 18],
      families: {
        J04: ["fam.jzz.ii-v"],
        J05: ["fam.jzz.ii-v"],
        J07: ["fam.jzz.guide"],
        J08: ["fam.jzz.voicing"],
        J02: ["fam.jzz.extension"],
        V06: ["fam.jzz.guide"],
      },
      why: "Eight gated skills and one level-setting skill, at least two items each (contracts §7.6: 12–18 items, 2–3 authored). `fam.jzz.ii-v` at the learner's level (levels 1–2: ii–V–I against I–IV–V, major against minor ii–V) credits J04 and J05; `fam.jzz.voicing` level 1 (shells) J08; `fam.jzz.extension` level 1 J02; `fam.jzz.guide` gives J07 its generated items and sets V06's level (its sung items are skipped in Quiet mode and never block). J01, C09 and J06 have no family that credits them: `read-the-chart` measures J01, C09 and J02 again, `two-keys-by-name` J05 and J06, `shells-by-hand` J08 and J07; the Make measures J04.",
    },
    make: {
      brief:
        "Over the band's drums, a ii–V–I trio of your own in D major, four or eight bars (D major is the one key no J1 or J2 Make has used): shells or the default voicings, a bass on the roots, a line on the vibes if you like.",
      required:
        'J04: `contains-rn` `rn: ["ii7", "V7", "Imaj7"]`, `inOrder: true`, `min: 1`, read in D major, the Make\'s declared key (a ii–V–I in another key reads as other numerals and fails with the numerals it heard: the brief names the key). Suggestions: the ride swings (`swing`), the bass on the roots (`bass-line`), a second ii–V–I into another key (`transposed-copy` on the comping, J2.L01).',
    },
    notes: [
      "J.CP1 follows J2.L03 (contracts §2.6 row J.CP1): J2.L04 and its node J03 belong to J.CP2, so this checkpoint never waits for U14.CP. It is scheduled after any one intervening session (§7.6: the track checkpoints), so it always falls on a later day than J2.L03. Passing or soft-passing it opens JC1 (§4.3); it gates nothing else (track checkpoints gate only track capstones).",
      "Gated: J01 J02 J04 J05 J06 J07 J08 C09; level-setting: V06 (content/checkpoints.ts).",
      "Keys differ from the lessons on purpose (E, G minor, A♭, and the Make in D major): the checkpoint asks for the twelve-key skill on keys no lesson drilled.",
      "Nothing needs U14: no mode names, no chord-scales; a learner who passed over J2.L04 meets the same checkpoint. No sung item is authored; `fam.jzz.guide`'s sung items are level-setting and skipped in Quiet mode, so a learner without a microphone passes the same checkpoint.",
      'author:CP registers the Make\'s Band in `CHECKPOINT_MAKE_BANDS`: `{ band: "band.two-five-one", tracks: ["drums"] }` (the chords and the bass are the learner\'s).',
      "Planned features this checkpoint waits on: `text.jazz-chord` (read-the-chart; its fallback is a choice), `voicing-shape` and `voice-leading.top` (shells-by-hand; no fallback checks the shape, so until they are built the item is graded `pcset` per onset with the bass against Oak's shells and says so in its notes).",
    ],
  },
  capstones: [
    {
      id: "JC1",
      author: "capstones-jazz-a",
      intent:
        "The first jazz track on the album, and the learner's first composed piece in the jazz track: a sixteen-bar ballad over chained ii–Vs that reach at least three keys, with a melody built on the guide tones, 56–92 BPM. Session 1 writes the changes, the comping and the bass; session 2 writes the melody, checks, and releases. Everything was taught in J1 and J2.L01–L03 (J2.L04 may be unfinished: the melody is built on guide tones, not chord-scales). It is the payoff of the unit: the twelve-key tour of J2.L01 and the guide-tone thread of J1.L04 become a slow, singable tune that moves through keys the way a standard does.",
      opens:
        'When J.CP1 is passed or soft-passed (contracts §4.3). When the core is finished first and the jazz track is taken next, that is about session 196 (J.CP1 falls after one intervening session, contracts §7.6); a learner who interleaves the tracks may reach it before U14. It gates nothing (§7.6 rule 4). While closed, the capstone card says "Opens after Jazz checkpoint 1".',
      band: "None: a capstone is the learner's whole piece, so the starter carries its own drums (the ride pattern swung soft and the hi-hat on 2 and 4 on the jazz kit, J1.L01) and the learner writes the chords, the bass and the melody. The flavour sets the starter's sounds (jazz-soul `rhodes` and `upright`; pop `piano` and `fingerbass`; indie `acgtr` with room; funk `rhodes` and `fingerbass`) and never changes the rubric (§6.6).",
      sections: [
        {
          title: "What counts as a chained ii–V",
          lead: "The `ii-v-chain` rule (planned, `TRACK_CUSTOM_RULES`) reads the chords from their symbols (or from the notes of hand-written shells) and counts the distinct keys the ii–Vs aim at.",
          items: [
            "A ii–V is a minor seventh (or m7♭5) followed by a dominant seventh whose root is a 4th above it (Dm7 → G7, Em7♭5 → A7). Its target is the key a 5th below the V (C for G7), whether or not the I arrives: a chain of ii–Vs that never lands (Em7 A7 Dm7 G7 …) aims at a key with every pair, which is how standards move.",
            "Keys are counted by tonic: a ii–V into C major and one into C minor (Dm7♭5 G7♭9) aim at one tonic, C.",
            "At least three distinct targets in the sixteen bars passes (`minKeys: 3`); every pair counts toward `minPairs` (default `minKeys`). The I chords, turnarounds and a free last bar are the learner's.",
            "Examples that pass: Em7 A7 D^7 D^7 | Dm7 G7 C^7 C^7 | Cm7 F7 Bb^7 Bb^7 | Em7b5 A7b9 Dm7 Dm7 (D, C, B♭ and D minor: whole steps down, then home); Dm7 G7 C^7 C^7 | Gm7 C7 F^7 F^7 | Cm7 F7 Bb^7 Bb^7 | Fm7 Bb7 Eb^7 Eb^7 (round the cycle, J2.L01). Fails: three ii–Vs all into C (one key); two keys over sixteen bars.",
          ],
        },
        {
          title: "What stays the learner's",
          items: [
            "The keys (any three or more, major or minor), their order, and whether a ii–V lands on its I or chains on.",
            "The tempo, 56–92; swung or straight eighths (the brief declares light swing; a straight ballad passes every rule).",
            'The voicings: shells by hand (J1.L05), `.dict("lefthand")`, `.dict("guidetones")`, extensions (`Dm9`, `G13`, J2.L03), or the default; the comping rhythm.',
            "The melody's rhythm, register and sound; what it does between the chord changes. Only its note AT each change is asked to be a 3rd or a 7th, moving by a step or less from the last.",
            "Form inside the sixteen bars (AABA in fours, two eights, one long line) and an ending.",
          ],
        },
      ],
      sessions: [
        {
          id: "JC1.S1",
          goal: "16 bars over chained ii–Vs in at least 3 keys.",
          opens:
            'The brief and its starter (content/capstones.ts): tempo 72, `const changes = "<Dm7 G7 C^7 C^7 Fm7 Bb7 Eb^7 Eb^7>"` (two keys, eight bars), `.dict("guidetones")` comping and a bass on `.rootNotes(2)`, both read from `changes`, and the drums. The brief says in one line that the ballad needs sixteen bars and a third key, and that `changes` drives every line.',
          hear: "The starter's eight bars looping, then the learner's draft; A/B against the last saved draft.",
          see: 'The capstone workspace: the Workbench (code, roll, the chord band with numerals read in each key as the keys change, the circle of fifths), and the JC1 checklist: "16 bars" and "Chained ii–Vs into at least 3 keys" live, "Melody on 3rds or 7ths at chord changes" greyed with "next session". Session bar: "Session 1 of 2: The changes".',
          work: [
            "Choose the keys: three or more, and how to get from one to the next (round the cycle as in J2.L01, down whole steps, or into a minor key with J2.L02's iiø7–V7♭9).",
            "Write sixteen bars of changes in `changes`: one chord a bar, or a ii and V sharing a bar; a ii–V that lands, or one that chains on.",
            "Voice the comping: the starter's guide tones, shells by hand, `lefthand`, or extensions; a slow comping rhythm (whole notes, the Charleston, a push on the and of 4).",
            "The bass on the roots from the same `changes` (or a two-feel by hand).",
            "Optional: a first phrase of melody, to hear where the tune wants to go.",
          ],
          checks: [
            "`capstones.check` runs the whole rubric on each save: this session's lines are `bars` (16–16, counted on the piece as written) and `custom ii-v-chain` (`minKeys: 3`, planned). `guide-tones` and `tempo-bpm` are shown and not expected yet.",
            "Nothing blocks saving; the draft is the session's Make (contracts §9.1). The session is done when a draft is saved (`capstones.saveDraft`, then `capstones.completeSession`).",
          ],
          ends: 'Draft saved and bound to JC1.S1; the Coda says "Next time: the melody, on the guide tones, and the release" and shows which keys the chain reaches.',
          epr: {
            enjoyment:
              "Sixteen bars of the learner's own changes moving through keys under a soft swinging trio: a ballad's whole harmony, written in one session.",
            pace: "One job: the changes and their voicing. The melody waits; the starter already plays eight bars, so the session adds eight more and a third key.",
            return:
              "The Coda shows the keys the chain reaches and says: next time, a melody that walks the guide tones through them, then the release.",
          },
        },
        {
          id: "JC1.S2",
          goal: "Guide-tone melody; release.",
          opens:
            'The JC1.S1 draft, with an empty `mel:` line added under a comment if the draft has none (`mel: note("<…>").s("vibes")`), and the guide-tone thread of the learner\'s own changes playable as a reference (`chord(changes).dict("guidetones").voicing()`, shown on the roll, muted by default).',
          hear: "The piece in full; the guide-tone reference on demand; A/B between the draft and the last version; the release recording plays the final version once.",
          see: 'The same workspace with the chord-tone lens (3rds and 7ths marked at each change), all four checklist lines live, and the "Review" and "Release" actions at the end. Session bar: "Session 2 of 2: Melody and release".',
          work: [
            "Find the thread: at each chord change, a 3rd or a 7th of the new chord, a step or less from the last one (J1.L04). Play it as whole notes first.",
            "Decorate it into a tune: between the changes the melody may go anywhere (a pickup, a leap, a held note on a 9th, J2.L03), as long as it lands on the thread.",
            "Set the tempo between 56 and 92; give the melody a sound (vibes, Rhodes, piano).",
            "Check, read the review, release.",
          ],
          checks: [
            'The whole rubric of contracts §6.6 JC1 (content/capstones.ts): `bars` = 16; `custom ii-v-chain` with `minKeys: 3`; `guide-tones` with `track: "@melody"`, `harmony: "@chords"`, `at: "change"`, `minRatio: 0.7`, `maxMoveSemis: 2`; `tempo-bpm` 56–92.',
            'Release is allowed once every required line is met and the latest passing check graded the code being released ("Check again before you release"); the tutor review (contracts §10.6) is offered before release and never affects pass or fail.',
          ],
          ends: 'Review offered (`review: true`), then release (`release: true`): album track JC1 v1 with a recording, a tree-ring cover, deterministic liner notes and the learner\'s own line. The can-do "I can write a ballad over ii–V–I changes in several keys." shows. Revising later makes v2.',
          epr: {
            enjoyment:
              "A slow tune of the learner's own that walks the 3rds and 7ths through three keys, over their own changes: a ballad that sounds like a standard, on the album beside the twelve core tracks.",
            pace: "One job: the melody, built on a thread the learner has written before, then the release. The changes are done; nothing new is taught.",
            return:
              "The Coda says: you can now write a ballad over ii–V–I changes in several keys. Next: rootless voicings and the walking bass (J3), on the way to the jazz blues (JC2).",
          },
        },
      ],
      linerNotes: [
        'Deterministic (`linerNotes` of @oak/grader, at release): tempo, meter, bars and duration; the keys the chain reaches in order ("D, C, B♭, then D minor"); the changes as numerals per key; the share of chord changes met by a guide tone and how far the melody moves between them ("13 of 16 changes on a 3rd or a 7th, never more than a whole step"); the voicings used (shells, `lefthand`, extensions); melody range; instruments and the flavour; tools used.',
        "The learner's line: one sentence they type at release (`album.patchVersion` `linerNotesMd`).",
        "The tutor's listening note only with consent (`includeReviewNote`, default `Settings.linerNotesInAlbum`).",
      ],
      tests: [
        "The starter fails on `bars` (eight bars) and on `ii-v-chain` (two keys: C and E♭), and on `guide-tones` (no melody): pin what each says.",
        'Per shipped flavour, one passing piece of sixteen bars at 72 BPM (contracts §6.6): jazz-soul, round the cycle C F B♭ E♭ on `rhodes` and `upright` with a vibes melody on the thread; pop, D C B♭ and D minor on `piano` and `fingerbass` with shells by hand; indie, the same changes on `acgtr` with room and a whole-note melody; funk, a straight-eighth version on `rhodes` with `.dict("lefthand")` and a `fingerbass` two-feel.',
        "Right-function wrong answers (the corrections pass): three ii–Vs all into C over sixteen bars (`ii-v-chain` fails: one key); a guide-tone melody that lands on 3rds and 7ths but leaps a 5th between two changes (`guide-tones` fails on `maxMoveSemis`); a melody on the roots at every change (`guide-tones` fails); a melody at `.gain(0)` (nothing heard: `guide-tones` fails); 15 and 17 bars (`bars`); 100 BPM (`tempo-bpm`).",
        "Other right answers: the chain written with hand shells (`note()` stacks, read from their notes); a minor ii–V–i as one of the three keys; a melody whose thread is decorated with passing eighths and a held 9th; a chain that never lands on a I.",
        'Until `ii-v-chain` is rebuilt to its content-kit definition (it exists from Wave 0 with old semantics: `WAVE7_REBUILD`), the brief\'s check answers "not built yet" on that line, and content:check JC1 lists it as pending.',
      ],
      notes: [
        "content/capstones.ts is author:capstones-jazz-a's (JC1 and JC2 entries only; re-read the file before each edit). JC1's rubric is written as contracts 1.8 settled it (`bars` 16–16, `ii-v-chain` `minKeys: 3`, `guide-tones` on `@melody` against `@chords` at the change with `minRatio: 0.7` and `maxMoveSemis: 2`, `tempo-bpm` 56–92); its two session goals are contracts §2.6 word for word, and S2 reviews and releases. Still to write: the brief's tests above; the starter's drums (the scaffold's starter has chords and bass only: add the J1.L01 ride pattern, swung soft, and the hi-hat on 2 and 4 on the jazz kit) and a starter per flavour; the line in the brief about sixteen bars and a third key; S2's guide-tone reference line.",
        "Planned: `ii-v-chain` (custom). Implemented: `bars`, `guide-tones` (with `at` and `maxMoveSemis`), `tempo-bpm`. `bun run content:check JC1` names the planned rule until it moves into `IMPLEMENTED`. After editing content/capstones.ts, run `bun scripts/content/spec.ts`: this document renders JC1's rubric from it.",
        "Twelve-key coverage lives in `fam.jzz.ii-v` and `deck.jzz.ii-v`, not here (contracts §6.6 JC1): three keys of the learner's choice are the bar.",
        'Dev seeds the capstone engineer\'s specs start from (requests to the server engineer, wave7.md): "J.CP1 passed, JC1 open" (J1, J2.L01–L03 completed, U14.CP not passed, so J2.L04 is passed over) and "JC1.S1 done" (a draft of sixteen bars of changes in three keys, no melody).',
      ],
    },
  ],
};
