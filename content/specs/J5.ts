// J5 Substitutions & Reharmonization: the unit spec (rendered to content/specs/J5.md by `bun scripts/content/spec.ts`).
// The last unit of the jazz track (contracts §2.6): five lessons (J5.L05 is enrichment, in no checkpoint), the
// checkpoint J.CP2 over J2.L04 and J3–J5.L04, and the two capstones it opens, JC3 "Rhythm-Changes Contrafact" and
// JC4 "Reharmonize a Standard". Every hook was evaluated with headless Strudel and is linted in its lesson by
// content/validate/specs.test.ts; J5.L01 is the exemplar, written and passing with the real grader
// (content/advanced/J5/L01). Every rule claim below marked "probed" was graded with the real grader on the code
// it names (scratch probes, not kept). The pre-flight decisions this spec rests on are in the content lead's result
// (scratchpad w7/foundation-content-lead.md, "Pre-flight settled": J5.L03 keeps ONE required idea) and AUTHORING §20.
import type { UnitSpec } from "./types.ts";

const C = { tonic: "C", mode: "major" } as const;
const T = (bpm: number) => `setcpm(${bpm}/4)\n\n`;
const SWING = ".swingBy(1/3, 4)";

/**
 * What every J5 lesson may use on its earliest legal route: U17.CP passed (the whole core) and J4.L04 completed (the
 * track's order), so J1–J4's tools too, except J2.L04's chord-scales (J2.L04 can be passed over, contracts §7.6
 * rule 5: `scale.locrian`, `scale.altered`, `scale.lydian-dominant`, `scale.bebop` are not guaranteed). J5 unlocks
 * no tool of its own (contracts §3.2).
 */
const BASE = [
  "tb.setcpm",
  "tb.label",
  "tb.mini.seq",
  "tb.mini.rest",
  "tb.mini.sub",
  "tb.mini.alt",
  "tb.mini.replicate",
  "tb.mini.elongate",
  "tb.gain",
  "tb.s",
  "tb.bank",
  "snd.drum.rd",
  "snd.drum.hh",
  "snd.jazzkit",
  "tb.swingBy",
  "tb.note",
  "tb.note.names",
  "tb.note.accidentals",
  "tb.s.pitched",
  "snd.rhodes",
  "snd.upright",
  "snd.vibes",
  "tb.const",
  "tb.struct",
  "tb.chord",
  "tb.voicing",
  "tb.rootNotes",
  "chord.seventh",
  "chord.dom7",
  "chord.seventh-dim",
  "tb.dict.lefthand",
  "tb.dict.guidetones",
  "tb.feature.chord-symbols",
  "tb.feature.rn",
  "tb.feature.jazz-glyphs",
] as const;

/** The trio of J1: the ride pattern and the hi-hat on 2 and 4 on the jazz kit. */
const RIDE = `drums: s("rd [rd rd] rd [rd rd]")${SWING}.bank("jazzkit")`;
const HATS = 'hats: s("~ hh ~ hh").bank("jazzkit")';
/** Rhodes comping on the Charleston in the left hand's voicings, from one chord string. */
const comp = (changes: string) =>
  `chords: chord(${changes}).dict("lefthand").voicing().struct("x ~ ~ x ~ ~ ~ ~")${SWING}.s("rhodes").gain(.6)`;
/** Ballad comping: one left-hand voicing a chord, held. */
const pad = (changes: string) => `chords: chord(${changes}).dict("lefthand").voicing().s("rhodes").gain(.6)`;

/** J5.L01: the last four bars of a ballad, with D♭7 in bar 2 (the hook; the exemplar's own constants). */
const L01_HOOK = `${T(120)}${RIDE}\n${HATS}\nbass: note("<[d2 a1] [db2 ab1] [c2 g1] [c2 e2]>").s("upright")\n${comp('"<Dm7 Db7 C^7 C^7>"')}\nmel: note("<[a4 ~ f4 d4] [f4 ~ ~ b3] [c4 e4 g4 b4] [e4 ~ ~ ~]>")${SWING}.s("vibes")`;

/**
 * J5.L02: a ballad ending through the front door (Dm7 G7) and then through the back (Fm7 B♭7). The vibes line's
 * bars 5–6 sit on the backdoor's colour notes: A♭ (the 3rd of Fm7, the 7th of B♭7) falls to G in bar 7.
 */
const L02_HOOK = `${T(76)}${RIDE}\n${HATS}\nbass: note("<[d2 a1] [g1 d2] [c2 g1] [c2 e2] [f2 c2] [bb1 f2] [c2 g1] [c2 e2]>").s("upright")\n${pad('"<Dm7 G7 C^7 C^7 Fm7 Bb7 C^7 C^7>"')}\nmel: note("<[a4 ~ f4 d4] [f4 ~ ~ b3] [c4 e4 g4 b4] [e4 ~ ~ ~] [ab4 ~ f4 c4] [ab4 ~ ~ d4] [g4 e4 c4 g3] [c4 ~ ~ ~]>")${SWING}.s("vibes")`;

/** J5.L03: C, A minor, D minor, G with a ii–V aimed at Dm7 in bar 2 (Em7 A7). */
const L03_HOOK = `${T(132)}const changes = "<C^7 [Em7 A7] Dm7 G7>"\n\n${RIDE}\n${HATS}\n${comp("changes")}\nbass: chord(changes).rootNotes(2).struct("x ~ x ~").s("upright")\nmel: note("<[g4 ~ e4 ~] [e4 ~ ~ ~] [a4 ~ f4 ~] [b4 ~ ~ ~]>")${SWING}.s("vibes")`;

/**
 * J5.L04: Aura Lee's verse (the plain-rhythm setting of X1, U16.L05) as a jazz ballad on the tenor: a passing
 * diminished chord at the end of bar 1, D♭7 for G7 in the second half of bars 3 and 7, a ii–V aimed at G7 in bar 6.
 */
const AURA = "<[-3 0 -1 0] [1 -2 1@2] [0 -1 -2 -1] 0 [-3 0 -1 0] [1 1 1@2] [0 -1 -2 -1] 0>";
const AURA_REHARM = "<[C^7@3 C#o7] D7 [G7 Db7] C^7 C^7 [Am7 D7] [G7 Db7] C^7>";
const L04_HOOK = `${T(72)}const changes = "${AURA_REHARM}"\n\n${RIDE}\n${HATS}\n${pad("changes")}\nbass: chord(changes).rootNotes(2).s("upright")\nmel: n("${AURA}").scale("C4:major").s("tenor")`;

/** J5.L05: three keys a major 3rd apart, B, G and E♭, each reached by its own V7; the tenor plays each home's 3rd. */
const L05_HOOK = `${T(160)}const changes = "<B^7 D7 G^7 Bb7 Eb^7 F#7 B^7 B^7>"\n\n${RIDE}\n${HATS}\n${comp("changes")}\nbass: chord(changes).rootNotes(2).struct("x ~ x ~").s("upright")\nmel: note("<d#4 ~ b3 ~ g4 ~ d#4 ~>")${SWING}.s("tenor")`;

export const J5: UnitSpec = {
  unit: "J5",
  title: "Substitutions & Reharmonization",
  summary:
    "The last unit of the jazz track (contracts §2.6), where the changes the learner can already play start to sound like the records: the same melody over richer, moving harmony. Four devices, each first heard on a record-like trio and then swapped in by the learner into a progression they already know: the tritone substitution, D♭7 for G7, so the bass slides down by half steps (J5.L01, the exemplar); the backdoor, Fm7 B♭7 into C, home from a whole step below (J5.L02); the secondary ii–V, a ii–V aimed at any chord of the tune (J5.L03, with the passing diminished chord heard once beside it); and all of them put to work under a tune whose melody does not move, Aura Lee's verse as a jazz ballad (J5.L04, the passing diminished chord's own lesson). Coltrane changes close the unit as enrichment, in no checkpoint (J5.L05). J5 opens when U17.CP is passed and J4.L04 is done: right after U17.CP at the earliest (for a learner who took J1–J4 alongside the core), session 208 in the default order (the core, then the jazz track; J.CP2 is 213, JC4.S3 219). J.CP2 checks J2.L04 and J3–J5.L04 and opens JC3, a new head of the learner's own on rhythm changes, and JC4, a 1930 standard reharmonized with three devices and its melody untouched: the two pieces the jazz track was for.",
  conventions: [
    "Written for the learner at the gate (contracts §7.6 rule 5, AUTHORING §20.1): J5 opens after U17.CP AND J4.L04, so the whole core (secondary dominants, borrowed chords, key changes, chromatic `n` steps, the tenor and the horns) and J1–J4 are behind the learner, except J2.L04's chord-scales (it can be passed over): never ask for `locrian`, `altered`, `lydian:dominant` or `bebop` in J5. J5 unlocks no tool: every device is a chord symbol the learner can already write.",
    'One device a lesson, heard before it is named (AUTHORING §3 rule 1). Each lesson opens with the device on a record-like example (a jazz trio\'s last line, a ballad on the tenor), names it in the pass text of the step where the learner first writes it, and ends with a Make in which the learner swaps it into a progression they already know: the ii–V–I (J1.L03), the I–VI–ii–V turnaround (J4.L01), a two-five chain, Aura Lee\'s verse (U16.L05). The devices\' words wait for their lessons: "tritone substitution" is J5.L01\'s, "backdoor" J5.L02\'s, "secondary ii–V" J5.L03\'s, "passing diminished chord" J5.L04\'s (J5.L03 hears it and does not name it), "Coltrane changes" J5.L05\'s. "Reharmonization" is U16.L05\'s term and may be used throughout.',
    "What each device is, as the grader detects it (`detectDevices`, packages/grader/src/analyze/piece.ts; content-kit `JAZZ_DEVICES`), and as every prose sentence must say it. Tritone sub: a dominant seventh whose root is a half step ABOVE the chord it moves to (D♭7 → C; G♭7 → F); it shares the 3rd and 7th of the V7 it replaces (G7 and D♭7 both voice F4 B4 in `guidetones`, evaluated). Backdoor: the minor iv7, then ♭VII7, then I (Fm7 B♭7 Cmaj7 in C; theory `schema.backdoor`). Secondary ii–V: a minor seventh (or m7♭5) followed by a dominant seventh a 4th above it, aimed at a chord other than home (Em7 A7 → Dm7 in C; Bm7♭5 E7 → Am7 for a minor target). Diminished passing: a diminished seventh a half step above one chord and a half step below the next, so the bass climbs by half steps (C, C♯°7, Dm7). Taught in these directions only: the descending passing diminished (Em7 E♭°7 Dm7) and the common-tone diminished (C°7 over C) are not detected and never asked for (probed: both fail `device-count`).",
    'Code (STYLE §5.1): symbols by name in `chord()`, `C^7 C7 Cm7 Cm7b5 Co7`, a flat root with `b` (`Db7`, `Gb7`, `Bbm7`), a sharp with `#` (`C#o7`, `F#7`). Enharmonic spellings sound the same and pass a `pcset` check (`F#7` for `Gb7`, `Cb7` for `B7`, `Dbo7` for `C#o7`, probed): prose spells a tritone sub from the flat side (D♭7, G♭7) and shows the sharp spelling once where it is easier to read. Two chords in one bar are a bracket (`[G7 Db7]`); a passing chord on the last beat is `[C^7@3 C#o7]` (tb.mini.elongate, U01.L05). `.dict("lefthand")` voices every seventh, the dominants and `Co7` included, but `C6`, `F6`, `Cm9`, `Eb9` and `C7alt` are SILENT in it (evaluated; contracts §6.7 item 6): J5 code keeps to the five sevenths under `lefthand`, and every loop carries a `bass:` line.',
    'The sound of the unit: J1\'s trio (the ride pattern and the hi-hat on 2 and 4 on the jazz kit, an upright, Rhodes comping on the Charleston with `.dict("lefthand")`) with the vibes (L01, L03) or the tenor (L04, L05; `snd.tenor`, U16.L05) on top; ballads at 72–76 BPM (L02, L04), medium swing at 120–144 (L01, L03, L05). Swing: `.swingBy(1/3, 4)` on every line with off-beats, declared on the lesson (`swing: { subdivision: 8, amount: 1/3 }`).',
    "Keys rotate (the jazz track's rule, pre-flight B1): J5.L01 hears in C, writes in F, answers in E♭ and makes in B♭; J5.L02 hears in C, writes in G and makes in F; J5.L03 hears in C, writes in B♭ and makes in G; J5.L04 is in C (Aura Lee's teaching key since X1); J5.L05 hears the cycle from B and writes it from C. No step asks for more than three flats or two sharps in a symbol it has not shown.",
    "Grading (AUTHORING §20.2, the corrections-pass standard; probed with the real grader): a substitution written in a graded modify step is `pcset` per onset with the bass on the `chords` track (the bass must play the new root, which one `const changes` string driving both lines does by itself); a device in a Make is `device-count` with that one device (implemented), or `reharmonize` with `devices` (planned feature `reharmonize.devices`) where the tune must stay; a line through new changes is `guide-tones` with `changes` given (implemented), so rewriting the chords cannot make a wrong tune right. `device-count` reads the chords that SOUND: a chords line at `.gain(0)` or more than 24 dB under the loudest part has no chords (decision 71). For every graded step the spec names a wrong answer that uses the right device wrongly (the right root as a major seventh, the substitute in the wrong bar, the device of another key carried over) besides the reference, three other right answers and the unchanged starter.",
    "Early grading probes. The J5.L01 Make now checks the sounded chords independently of the bass. Preserve these other examples for regression testing. (2) `backdoor` does not ask the ♭VII to be a dominant: Fm7 B♭maj7 C and the triads Fm B♭ C both pass (J5.L02); (3) `secondary ii–V` does not ask the target to arrive: Em7 A7 followed by Cmaj7 passes (J5.L03); (4) `contains-rn` compares on the triad core, so `bVII7` matches B♭maj7 and a Coltrane cycle of major sevenths passes a run written with dominants; (5) `reharmonize` without `devices` reads one chord a bar, the downbeat's: Aura Lee with three devices placed mid-bar counts one new bar (probed).",
    "Ear training, stage G (contracts §7.3): `fam.jzz.subs` is seeded in J5.L01 at level 1 (ii–V7–I or ii–♭II7–I) and reviewed in J5.L02 at level 2 (the backdoor joins: three ways home); level 3 (which bar of an eight-bar I–vi–ii–V holds the substitute) opens with it and is the warm-ups'. J5.L03–L05 open no family. `deck.jzz.subs` (contracts §7.3 1.8; content/decks/planned.ts: its cards open at J5.L01, the backdoor at J5.L02, secondary ii–Vs at J5.L03, passing diminished chords at J5.L04) is seeded by the drills engine once it is written; until then no J5 lesson names it in `srs`.",
    "No singing in J5 (the guide tones were sung in J1.L04; contracts §8.3 asks for singing where it helps, never as a gate): every step works in Quiet mode as written.",
    'Feedback the grader emits on J5 steps (pin what `bun run content:check <id> --verbose` prints; the exemplar pins these): `harmony.pcset` (a chord with other notes than the target\'s: the right root as a major seventh, the substitute of another key, the device on the wrong chord), `code.unchanged`, `code.unknown-chord` (`Dbmaj7`, `C#dim7`), `code.chord-not-in-dict` (`F6` or `Bbm9` under `lefthand`), `id.chord-quality` / `id.chord-root` (a chord typed as text), `investigate.wrong`, `id.wrong`, `rubric.unmet` (a Make: overridden with the neutral "{label}: not yet.").',
  ],
  lessons: [
    {
      id: "J5.L01",
      author: "spec-J",
      idea: "G7 and D♭7 share their 3rd and their 7th (B and F; in D♭7 the B is spelled C♭), so either one leads into C. Put D♭7 where G7 was and the bass slides down by half steps, D, D♭, C, under the same two guide tones: the tritone substitution, ♭II7 for V7.",
      hook: {
        hear: "Dm7 G7 Cmaj7 beside Dm7 D♭7 Cmaj7. The vibes play the same tune. The hand-written bass rises a fourth from G1 to C2 on the first arrival and drops a half step from D♭2 to C2 on the second.",
        code: L01_HOOK,
      },
      key: C,
      meter: "4/4",
      bpm: 120,
      canDo: ["cd.write.tritone-sub"],
      uses: [...BASE],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          panels: ["chords"],
          what: "Hear the leap and the half step into C under a fixed tune. Sing the bass and check the downbeats in the roll.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: "Both endings in one eight-bar loop, D♭7 in bar 6: from D in bar 5, where does the bass go? (`choose`: down a half step to D♭, then to C / to G as in bar 2 / up to E♭)",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          panels: ["chords"],
          what: 'G7 then D♭7 as their 3rd and 7th (`.dict("guidetones")`) over their roots: how many notes the two chords share (number: 2; evaluated, both voice F4 B4); how far D♭ is from G (choice: six half steps, a tritone).',
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: "The ii–V–I in F from one `const changes` string that drives the comping and a `rootNotes` bass: replace C7 with its substitute (G♭7). `pcset` per onset with the bass on `chords`.",
          term: "term.tritone-sub",
        },
        {
          kind: "quiz",
          exercise: "fact",
          answer: ["text"],
          minutes: 1,
          graded: true,
          what: 'Fm7 B♭7 E♭maj7 plays: type the chord that can replace B♭7 (`text`, `normalize: "chord"`, `spelling: "enharmonic"`): E7, or F♭7.',
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Which way home: through the V7 or through its substitute? A mini-set from `fam.jzz.subs` level 1, seeded here (choices `V7-I`, `bII7-I` as the generator names them).",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "The I–VI–ii–V turnaround of J4.L01 in B♭ (B♭maj7 G7 Cm7 F7), looping over the Band's drums: substitute one dominant or both and move the hand-written bass with it; then a vibes line, a tempo.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "Loop the B♭maj7, G7, Cm7, F7 turnaround. Substitute one dominant or both. Bring out the two roots on bass at the change so the line drops a half step.",
        required: {
          rule: "custom",
          label: "A tritone substitute with the bass roots a half step apart",
          why: "The `approach-phrase` check hears D♭7 into Cm or B7 into B♭. A guide-tone voicing can leave the root to the bass. The bass needs to play both roots at the changes, in octaves that sound the descent. Fills between them are welcome.",
        },
        suggestions: ["The bass plays every root at the change", "A line of your own on top"],
        band: "band.two-five-one",
        tracks: ["drums"],
        flavours:
          "Drums in the flavour's kit; the starter's chords and bass stay on `rhodes` and `upright` in every flavour (the slide is the bass's).",
      },
      srs: [{ family: "fam.jzz.subs", mode: "seed", level: 1 }],
      mistakes: [
        'modify (right device, wrong result): G♭maj7 (`Gb^7`, the right root with no dominant pull): `harmony.pcset`; D♭7 carried over from C into F: `harmony.pcset`; the substitute put on the ii (`<Db7 C7 F^7 F^7>`): `harmony.pcset` in bars 1 and 2; the unchanged starter: `code.unchanged`. Passes: `Gb7`, `F#7`, `<Gm7 Gb7 F^7!2>`, the bass written by hand (`note("<g2 gb2 f2 f2>")`).',
        "quiz: `E^7` (the right root as a major seventh): `id.chord-quality`; `D7` (a half step below home): `id.chord-root`. Passes: `E7`, `Fb7`, `e7`.",
        "ear: the other answer: `id.wrong`.",
        "Make: the starter; `Db^7`/`B^7`; `Gb7` before B♭maj7; the chords line silent: `rubric.unmet` (all pinned in the exemplar).",
      ],
      connects: {
        back: "J1.L03 named the ii–V–I and J1.L04 its guide tones; U04.L03 named the tritone, six half steps; J4.L01 wrote the I–VI–ii–V turnaround; U15 made V7 point at any chord of the key.",
        forward:
          "J5.L02 finds a third way into the same home, from a chord a whole step below it. JC4 asks for the tritone substitute again under a standard's melody.",
      },
      epr: {
        enjoyment:
          "The learner's own turnaround in B♭ with the bass sliding down by half steps under a swinging trio and a vibes line: the sound of the last bar of a jazz record.",
        pace: "One device, heard, written in F, named in E♭ and made in B♭. Why it works is shown once (two shared notes) and not derived; the other devices wait for J5.L02–L04.",
        return:
          "The Coda says: you can now swap a V7 for its tritone substitute and hear the bass slide home. Next: home from a whole step below, the backdoor.",
      },
      notes: [
        "The exemplar: content/advanced/J5/L01 passes every content-CI check with the real grader (7 steps, 3 graded, 8.25 expert minutes, 11.55 scaled; split at S4: 4.55 / 7.0 scaled).",
        'Evaluated: `chord("<G7 Db7>").dict("guidetones").voicing()` plays F4 B4 both times; `.dict("lefthand")` voices D♭7 as B3 E♭4 F4 B♭4 (the 7th lowest). The hook\'s vibes line A F D | F B | C E G B | E fits both endings: its bar-2 notes are the guide tones of G7 and of D♭7.',
        "The Make writes its bass by hand (root and 5th, `[bb1 f2] [g1 d2] [c2 g1] [f1 c2]`) on purpose: with a `rootNotes()` bass the rule heard a chord from the bass alone (gap 1, probed: the substitute with the chords line at `.gain(0)` passed). The modify step keeps the shared string: `pcset` reads the sounding notes and is not fooled.",
      ],
    },
    {
      id: "J5.L02",
      author: "J5a",
      idea: "A tune can come home from a whole step below: Fm7, B♭7, Cmaj7. The minor iv borrowed from C minor leads to the dominant on ♭7, and its A♭ falls to G while B♭ climbs to C: the backdoor, softer and more wistful than G7 to C.",
      hook: {
        hear: "A ballad ending by the trio, eight bars: home through the front door (Dm7 G7 Cmaj7), then through the back (Fm7 B♭7 Cmaj7), the vibes leaning on A♭ in bars 5 and 6 and falling to G.",
        code: L02_HOOK,
      },
      key: C,
      meter: "4/4",
      bpm: 76,
      canDo: ["cd.write.backdoor"],
      uses: [...BASE],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          panels: ["chords"],
          what: "Follow each bass approach to C before looking at the chord names, then sing both approaches from memory.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: "Carry the last B♭–C bass step into D. Choose C7, A7 or E♭7 and listen for the rise from C to D in a fresh setting.",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          panels: ["chords"],
          what: "With the chord band reading numerals: the three chords are iv7, ♭VII7 and Imaj7 (choice); A♭, the 7th of B♭7, moves to G in Cmaj7 by how many half steps (number: 1).",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: "In G: the ii–V–I `<Am7 D7 G^7 G^7>` from one string; come in through the back door instead (`<Cm7 F7 G^7 G^7>`). `pcset` per onset with the bass on `chords`.",
          term: "term.backdoor",
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Three ways home: V7, its substitute or the backdoor. A mini-set from `fam.jzz.subs` level 2 (open from J5.L02), reviewed here.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "A four-bar ballad loop in F (`<F^7 Dm7 Gm7 C7>`, a hand-written bass, a vibes line given): bring it home through the back door, with the bass.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "A slow loop in F with a tune on the vibes: Fmaj7, Dm7, Gm7, C7. Bring it home through the back door: the minor iv and the dominant a whole step below home, the bass moving with them. Keep the tune or write your own.",
        required: {
          rule: "device-count",
          label: "Home through the back door",
          why: '`device-count` with `devices: ["backdoor"]`, `min: 1` (implemented): iv (minor) then ♭VII then I. Probed in F: the starter fails; `<F^7 Dm7 Bbm7 Eb7>` (the loop comes home on its next bar) and `<Bbm7 Eb7 F^7 F^7>` pass; B♭7 (major IV7) then E♭7 fails; a backdoor that lands on Dm7 fails. Right device, wrong result: `Bbm7 Eb^7 F^7` (♭VII as a major seventh: its D does not fall, nothing pulls home) PASSES TODAY (gap 2): the grader engineer adds "the ♭VII is a dominant" to the detection, and the author pins it as a fail once that lands.',
        },
        suggestions: [
          "the tune's note over B♭m7 is D♭ (its 3rd), falling to C over Fmaj7 (`chord-tones-strong` ≥ 0.6)",
          "a tritone substitute somewhere else in the loop (`device-count` `tritone sub`)",
        ],
        band: "band.two-five-one",
        tracks: ["drums"],
        flavours: "Drums in the flavour's kit; the starter stays on `rhodes`, `upright` and `vibes`.",
      },
      srs: [{ family: "fam.jzz.subs", mode: "review-if-due", level: 2 }],
      mistakes: [
        'modify (right device, wrong result): `<Cm7 F^7 G^7 G^7>` (♭VII as a major seventh: no E♭ in it to fall to D): `harmony.pcset`; C\'s backdoor carried over (`<Fm7 Bb7 G^7 G^7>`): `harmony.pcset`; `<C7 F7 G^7 G^7>` (the iv left major, IV7): `harmony.pcset`; unchanged: `code.unchanged`. Passes: `<Cm7 F7 G^7!2>`, the bass written by hand (`note("<c2 f2 g2 g2>")`), the chords and the bass each written out with no const.',
        "ear: the other answer: `id.wrong`.",
        "Make: the starter; IV7–♭VII7–I; a backdoor that never lands: `rubric.unmet` (probed). `Bbm7 Eb^7 F^7`: pinned as a fail when gap 2 is fixed.",
      ],
      connects: {
        back: "U16.L01 borrowed the sad iv and U16.L02 climbed home from ♭VII; J5.L01 slid into the same home from a half step above.",
        forward:
          "J5.L03 aims a ii–V at any chord of a tune, not only at home. JC4 counts the backdoor as one of its devices.",
      },
      epr: {
        enjoyment:
          "A slow F-major ballad loop of the learner's own that comes home the wistful way, A♭-coloured, on Rhodes and vibes over brushes: the ending of a late-night record.",
        pace: "One device built from two chords the learner already owns (the borrowed iv and ♭VII, U16); the step that writes it changes two symbols. The third way home is heard in the ear set, not taught again.",
        return:
          "The Coda says: you can now bring a tune home through the backdoor. Next: aim a ii–V at any chord of a tune, not only at home.",
      },
      notes: [
        "Evaluated: the hook's bars 5–6 vibes notes A♭ F C over Fm7 and A♭ D over B♭7 are chord tones (A♭ is the 3rd of Fm7 and the 7th of B♭7); A♭ falls to G over Cmaj7 in bar 7.",
        "`fam.jzz.subs` level 2 (`backdoor` category, gate J5.L02) asks among V7-I, bII7-I and backdoor (packages/drills/src/gen/jazz.ts); its option labels name the backdoor, which this lesson's S4 has introduced.",
        "The Make's bass is written by hand for the same reason as J5.L01's (gap 1).",
      ],
    },
    {
      id: "J5.L03",
      author: "J5a",
      idea: "Any chord of a tune can have its own ii–V. Em7 A7 before Dm7 makes Dm7 sound like a little home of its own for a moment: the secondary ii–V, the same gesture as the ii–V–I aimed somewhere else.",
      hook: {
        hear: "Four bars by the trio, C, Am, Dm, G, then the same with Em7 A7 in bar 2 aimed at Dm7: the music leans into bar 3 as it leans into home.",
        code: L03_HOOK,
      },
      key: C,
      meter: "4/4",
      bpm: 132,
      canDo: ["cd.write.secondary-ii-v"],
      uses: [...BASE],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          panels: ["chords"],
          what: "Two items: `<C^7 Am7 Dm7 G7>`, then `<C^7 [Em7 A7] Dm7 G7>`. The caption names the bar that leans.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: "Which pair, put in bar 2, makes Dm7 sound like a little home? (`choose`: Em7 A7 / Am7 D7 / Fm7 B♭7)",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          panels: ["chords"],
          what: "Follow E2 up to A2 and down to D2 on the roll. Compare this fourth and fifth with the circle of fifths. A7 is V7/ii and its target arrives in bar 3.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: "In B♭: `<Bb^7 Gm7 Cm7 F7>` from one string; aim a ii–V at Cm7 in bar 2 (`[Dm7 G7]`, or the minor ii–V `[Dm7b5 G7]`, a second reference: Cm7 is minor). `pcset` per onset with the bass on `chords`.",
          term: "term.secondary-ii-v",
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          what: "Compare bass lines on matching quarter notes. The first uses a diminished chord on beat 4 to climb C, C♯, D. J5.L04 puts it under a tune.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          optional: true,
          panels: ["chords"],
          what: "Optional stretch (the 25-minute target only): slip C♯°7 between C^7 and Dm7 on beat 4 (`[C^7@3 C#o7]`). Not graded.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          panels: ["chords"],
          what: "A four-bar tune in G (`<G^7 Em7 Am7 D7>`, a vibes line given): aim a ii–V at one or more of its chords.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "A tune in G loops over the drums: Gmaj7, Em7, Am7, D7, the vibes holding long notes. Aim a ii–V at one of its chords, or at several, so each one sounds like a little home. Keep the tune, and check that its long notes agree with each new chord.",
        required: {
          rule: "device-count",
          label: "A ii–V aimed at a chord of the tune",
          why: '`device-count` with `devices: ["secondary ii–V"]`, `min: 1`: a minor seventh then the dominant a 4th above it, aimed at a non-tonic target that arrives. Probed in C: `[Em7 A7]` before Dm7 and `[Bm7b5 E7]` before Am7 pass; A7 alone (a secondary dominant with no ii), `[E7 A7]` (two dominants), the primary ii–V `[Dm7 G7]` into C, and `[Bm7 E7]` followed by Cmaj7 (aimed, never arriving) all fail.',
        },
        suggestions: [
          "the tune untouched (`reharmonize` against the starter, `min: 1`)",
          "a passing diminished chord between two chords a whole step apart (`device-count` `diminished passing`)",
        ],
        band: "band.two-five-one",
        tracks: ["drums"],
        flavours: "Drums in the flavour's kit; the starter stays on `rhodes`, `upright` and `vibes`.",
      },
      srs: [],
      mistakes: [
        "modify (right device, wrong result): `[D7 G7]` (two dominants: a chain of secondary dominants, not a ii–V): `harmony.pcset`; `[Am7 D7]` (a ii–V aimed at Gm7, the wrong chord): `harmony.pcset`; `[Dm7 Db7]` (a tritone substitute into Cm7: a device, but not the ii–V the step asks for): `harmony.pcset`; unchanged: `code.unchanged`. Cm7 is a minor chord, so the minor ii–V `[Dm7b5 G7]` aims at it too: it is the step's second reference solution, not a mistake. Passes: `[Dm7 G7]`, `[Dm7b5 G7]`, the bass written by hand, the chords written without the const.",
        "compare: the other answer: `id.wrong` (light, never graded).",
        "Make: the starter; A7 alone; two dominants; the primary ii–V; a ii–V that never arrives: `rubric.unmet`.",
      ],
      connects: {
        back: "U15.L02–L04 aimed a V7 at any chord of the key (V7/ii) and named tonicization; J1.L03 heard ii–V–I as one gesture; J5.L01–L02 came home two new ways.",
        forward:
          "J5.L04 puts every device to work under a melody, the passing diminished chord heard here among them.",
      },
      epr: {
        enjoyment:
          "A G-major loop of the learner's own where every chord they aim at arrives like a small homecoming, the trio swinging under long vibes notes.",
        pace: "One device: the ii–V of J1.L03, aimed elsewhere. The passing diminished chord is only compared (and offered as an optional stretch at 25 minutes); it is named and applied in J5.L04 (content lead's settlement, no split).",
        return:
          "The Coda says: you can now aim a ii–V at any chord of a tune. Next: all the devices at once, under a tune whose melody stays.",
      },
      notes: [
        "Check each pairing by ear. A D in the melody can press against C♯ in F♯m7. F♯m7♭5 gives that voice C instead. B sits over Bm7 and E7, E over Em7 and A7.",
        "Gap 3 (the target never arrives) is the one wrong answer this lesson cannot pin today; every other right-device-wrong-result answer fails now.",
      ],
    },
    {
      id: "J5.L04",
      author: "J5b",
      idea: "A melody stays; the chords under it move. Every device so far fits under a tune as long as the tune's long notes agree with the new chord: a passing diminished chord on the last beat of bar 1, D♭7 for the second half of a G7 bar, a ii–V aimed at the next chord. Aura Lee's verse becomes a jazz ballad without one note of its tune changing.",
      hook: {
        hear: "Aura Lee's verse on the tenor, the way the learner wrote it in X1, first over the sevenths from U16.L05 (Cmaj7 D7 G7 Cmaj7), then reharmonized: C♯°7 climbing into D7, D♭7 sliding into C, Am7 D7 aimed at G7.",
        code: L04_HOOK,
      },
      key: C,
      meter: "4/4",
      bpm: 72,
      canDo: ["cd.write.reharm-devices"],
      uses: [...BASE, "snd.tenor", "tb.n", "tb.scale", "scale.major"],
      repertoire: [
        {
          song: "song.aura-lee",
          fragment: "the verse, bars 1–8: two phrases on the same tune",
          degrees: AURA,
          key: "C4:major",
          letters:
            "<[eb4 ab4 g4 ab4] [bb4 f4 bb4@2] [ab4 g4 f4 g4] ab4 [eb4 ab4 g4 ab4] [bb4 bb4 bb4@2] [ab4 g4 f4 g4] ab4>",
          sourceKey: "Ab4:major",
          bars: 8,
          setting:
            "the plain-rhythm setting of content/repertoire/aura-lee (X1, the L5 gym, U16.L05): each dotted quarter and eighth of the 1887 printing is two quarters. The chords are Oak's, not the printed accompaniment.",
        },
      ],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 1.25,
          panels: ["chords"],
          what: "Two items: the verse over `<C^7 D7 G7 C^7 C^7 D7 G7 C^7>`, then over the reharmonization of the hook. The caption: the tune is the same note for note.",
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          what: "Match both attacks on beat 4 as the same tenor tune plays. Hear the difference between C–C–D and C–C♯–D in the bass.",
          term: "term.passing-diminished",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          panels: ["chords"],
          what: "Hear B3 under C5 at the start of both settings. Count a half step ignoring octaves and trace B, the third of G7, into C♭, the seventh of D♭7.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          panels: ["chords"],
          what: "Put the passing diminished chord on beat 4 of bar 1 (`[C^7@3 C#o7]`), tune untouched. `pcset` per onset with the bass on `chords`.",
        },
        {
          kind: "quiz",
          exercise: "identify",
          answer: ["bar-buttons"],
          minutes: 1,
          graded: true,
          what: "The reharmonized verse plays with the chord band hidden: in which bar does the ii–V aimed at G7 sound (`bar-buttons`, 8 bars; bar 6)?",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 3,
          panels: ["chords"],
          what: "Aura Lee's verse over its plain sevenths: reharmonize it with at least two different devices; the tune does not change.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "Aura Lee's verse on the tenor over its own chords. Reharmonize it with at least two different devices: a tritone substitute, a backdoor, a ii–V aimed at a chord, a passing diminished chord. The tune stays exactly as it is: let its long notes tell you where a new chord fits.",
        required: {
          rule: "reharmonize",
          label: "The same tune over at least two different devices",
          why: '`reharmonize` with `melody: "mel"`, `reference` the starter (8 bars), `devices: ["tritone sub", "secondary ii–V", "backdoor", "diminished passing"]`, `min: 2` (PLANNED: feature `reharmonize.devices`; the lesson fails check 2 until the grader lands it). Two requirements for the grader engineer (probed): `min` counts DIFFERENT devices among the chords that differ from the reference\'s, and every chord of a bar is read, not the downbeat\'s only (gap 5: without `devices` the hook\'s three devices counted one new bar). Right device, wrong result: the tune moved to fit a new chord (`.add(note(1))` on the tenor: the rule reports "the tune has G here; yours has A♭", probed); two tritone substitutes and nothing else (one device twice); C°7 over C (not a passing chord: the bass does not climb).',
        },
        suggestions: [
          "the tune's structural notes are chord tones or available tensions of the new chords (`custom` `allowed-tensions`, `minRatio: 0.85`, planned)",
          "three devices, as JC4 will ask",
        ],
        band: "band.blues-12bar",
        tracks: ["drums"],
        flavours: "Drums in the flavour's kit; the starter stays on `rhodes`, `upright` and `tenor`.",
      },
      srs: [{ family: "fam.jzz.subs", mode: "review-if-due" }],
      mistakes: [
        "modify (right device, wrong result): `[C^7@3 Co7]` (a diminished chord on C: the bass does not climb, the common-tone diminished): `harmony.pcset`; `C#o7` on beat 1 instead of beat 4 (it replaces Cmaj7 under the tune's G): `harmony.pcset`; the tune edited (the step adds `edit-only-regions` on the chords string, so this is `code.edit-outside`); unchanged: `code.unchanged`. Passes: `Dbo7` (the same notes), `[C^7 C^7 C^7 C#o7]`, the bass written by hand.",
        "quiz: bar 3 or 7 (the tritone substitutes): `id.wrong`; bar 1 (the passing chord): `id.wrong`.",
        "Make: the starter; the tune moved; one device only: `rubric.unmet`.",
      ],
      connects: {
        back: "U16.L05 reharmonized the same verse with borrowed chords and secondary dominants; X1 transcribed it; J5.L01–L03 each brought one device.",
        forward:
          "J5.L05 (enrichment) moves a ii–V–I through three keys; J.CP2 checks the unit, and JC4 reharmonizes a 1930 standard with three devices.",
      },
      epr: {
        enjoyment:
          "A folk tune the learner has known since X1 turned into a late-night tenor ballad by chords they chose, the tune itself untouched: the sound of a jazz record of an old song.",
        pace: "One idea: devices go under a tune where its long notes agree. The passing diminished chord is the only new chord, named once and written once; the rest are J5.L01–L03's, chosen in the Make.",
        return:
          "The Coda says: you can now reharmonize a tune with several devices and keep its melody (milestone: You can reharmonise a tune). Next: Coltrane changes, three keys in eight bars, then the checkpoint that opens your contrafact and your standard.",
      },
      notes: [
        "Evaluated with the tune: C over C♯°7 (beat 4 of bar 1) is a whole step above its B♭, an available tension (`AVAILABLE_TENSIONS` dim7); A and B over D♭7 (beats 3–4 of bars 3 and 7) are its ♭13 and its 7th; D over Am7 (bar 6) is its 11th and over D7 its root. Probed: `device-count` detects the diminished passing chord, the tritone sub and the secondary ii–V in the hook's changes; `Co7` on beat 4 is detected as none.",
        "The backdoor does not fit Aura Lee's verse (probed against the tune: B over Fm7 on beat 2 and A over B♭7 on beat 3 are a ♯11 over a minor seventh and a major 7th over a dominant): the brief lists it, and the hints steer to the bars where the tune holds 1 (bar 4, bar 8) if the learner tries it there.",
        "content/repertoire/index.ts: `song.aura-lee` lists J5.L04 in `usedIn` (added by this spec writer; the fragment is U16.L05's, unchanged).",
      ],
    },
    {
      id: "J5.L05",
      author: "J5b",
      idea: "Three keys a major 3rd apart, B, G and E♭, split the octave into three equal parts; reach each one through its own V7 and a ii–V–I can travel through all three in eight bars. Coltrane changes: enrichment, the farthest reach of the substitutions.",
      hook: {
        hear: "The cycle B maj7, D7, G maj7, B♭7, E♭ maj7, F♯7, B maj7 by the trio at a brisk swing, the tenor on each new home's 3rd: three homes, each arrived at by its own dominant.",
        code: L05_HOOK,
      },
      key: C,
      meter: "4/4",
      bpm: 144,
      canDo: ["cd.code.coltrane-changes"],
      uses: [...BASE, "snd.tenor"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          panels: ["chords"],
          what: "The hook's cycle, once with the tenor and once without. The caption names the three homes.",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          panels: ["chords"],
          what: "How many half steps from B down to G, and from G down to E♭ (number: 4); three such steps from B land where (choice: on B again: the octave split into three equal parts).",
          term: "term.coltrane-changes",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.5,
          graded: true,
          panels: ["chords"],
          what: "A ii–V–I in C, one chord a bar: `<Dm7 Eb7 Ab^7 ⟪…⟫ ⟪…⟫ G7 C^7 C^7>`: write the two chords that take it through E (B7, E^7). `pcset` per onset with the bass on `chords`.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 3,
          panels: ["chords"],
          what: "A tenor line of your own through the eight bars of the modify step: land on a 3rd or a 7th at every change.",
        },
      ],
      wrapAt: 3,
      make: {
        brief:
          "Keep the eight chords and bass roots. Aim for a 3rd or 7th on beat 1 of at least six of the seven changes. Move by at most four half steps between landings. In between, try leaps, rests or a swung rhythm. The tempo is yours.",
        required: {
          rule: "custom",
          label:
            "Over the trio’s changes, six of seven landings on guide tones and at most four half steps between them",
          why: "`solo-on-chart` checks seven changes in eight bars, the last two sharing Cmaj7. The tenor can leap between changes. Across them, even the move from A♭maj7 to B7 fits within four half steps.",
        },
        suggestions: ["Swing the eighth notes.", "Try the line at 160 to 220 BPM."],
        band: "band.two-five-one",
        tracks: ["drums"],
        flavours: "Drums in the flavour's kit; chords on `rhodes`, the line on `tenor` in every flavour.",
      },
      srs: [],
      mistakes: [
        "modify (right idea, wrong result): `Bb7` before E^7 (the V7 of the old key, a half step off): `harmony.pcset`; `E7` for E^7 (a dominant where the new home is): `harmony.pcset`; `B^7` (the right root, no dominant): `harmony.pcset`; unchanged: `code.unchanged`. Passes: `Cb7` for B7, `<Dm7 Eb7 Ab^7 B7 E^7 G7 C^7!2>`, the chords written in brackets two to a bar at half the tempo.",
        "Make: roots; the guide tones of the plain ii–V–I; a line of leaps: `rubric.unmet` (probed).",
      ],
      connects: {
        back: "J1.L03's ii–V–I; U17's key changes, here three in eight bars; J5.L01–L04's devices, each a way to put a new chord where an old one was.",
        forward:
          "Not in any checkpoint (contracts §2.6): J.CP2 opens next and does not ask for Coltrane changes. The term stays in the glossary; JC3 and JC4 may use the cycle as an optional colour.",
      },
      epr: {
        enjoyment:
          "A tenor line of the learner's own racing through three keys in eight bars over a swinging trio: the sound of the hardest tunes of 1959, played on purpose.",
        pace: "Enrichment, one idea: three homes a major 3rd apart, each with its own V7. Nothing is drilled, nothing gates, and the Make reuses the modify step's eight bars so the session is spent playing, not typing chords.",
        return:
          "The Coda says: you can now play through Coltrane changes. Next: the jazz checkpoint, which opens your rhythm-changes contrafact and your reharmonized standard.",
      },
      notes: [
        "Evaluated: the hook's tenor plays D♯, B, G, D♯ in bars 1, 3, 5 and 7, the 3rds of B, G, E♭ and B major, and rests through the dominants' bars. Each home is a major 3rd below the last (B → G → E♭ → B, four half steps each).",
        'Enrichment: not gated (no later session waits for it) and in no checkpoint (`CHECKPOINT_LESSON_EXCEPTIONS` J.CP2 `without: ["J5.L05"]`). It still counts towards the whole course (ms.28 lists J5.L05).',
        "No melody or recording is quoted: the hook is Oak's own cycle and guide-tone line (contracts §2.8).",
      ],
    },
  ],
  checkpoint: {
    id: "J.CP2",
    author: "CP",
    authored: [
      {
        id: "rhythm-changes-from-numerals",
        kind: "code-modify",
        skills: ["J12", "J10"],
        what: 'Rhythm changes in B♭, the chord band showing numerals only. The starter has the A section written (`changesA`, eight bars) and the bridge const empty; bars 7–8 of the A end plainly (`Bb^7 F7 | Bb^7`). Write the bridge by name, two bars each (`<D7 D7 G7 G7 C7 C7 F7 F7>`, J12), and turn bars 7–8 into the turnaround back to the top (`[Bb^7 Gm7] [Cm7 F7]`, J10). `pcset` per onset with the bass on 16 bars (A and bridge). Right form, wrong result: the bridge one bar per chord and then again (`<D7 G7 C7 F7>`): `harmony.pcset` from bar 18; `D^7` for D7 (no dominant): `harmony.pcset`; the bridge as ii–Vs (`Am7 D7 …`): `harmony.pcset`. Passes: `D7!2 G7!2 C7!2 F7!2`, the bass by hand. Probed: the progression rule with `rn: ["III7","III7","VI7","VI7","II7","II7","V7","V7"]` and `bars: [17, 24]` fails the one-bar-per-chord bridge at bar 18.',
      },
      {
        id: "walk-the-blues",
        kind: "code-modify",
        skills: ["B05", "J11"],
        what: 'Bars 5–8 of a jazz blues in F (B♭7, B°7, F7, D7: the jazz blues\'s own bars, J11) over the drums, with a bass of whole notes. Walk it: four quarter notes a bar, the root on beat 1, a chord tone on beat 3, beat 4 a step from the next bar\'s root. Graded inside a rubric matcher by `custom` `walking-bass` with `changes: ["Bb7", "Bo7", "F7", "D7"]`, `rootOnOne: 0.75`, `chordToneOnThree: 0.5`, `approachOnFour: 0.5` (PLANNED rebuild, `WAVE7_REBUILD`: until it lands, this item uses the fallback below). Right function, wrong result: four notes crowded into beat 1 of each bar (`[bb1 d2 f2 ab2] ~ ~ ~`): `rubric.unmet`; a walk whose beat 4 repeats the next root: `rubric.unmet`. Passes: B♭ D F A | B D F G♭ | F A C E | D F♯ C A (roots on 1, chord tones on 3, every beat 4 a step or a half step from the next root) and any walk that meets the three shares. Fallback until the rebuild: `events` on the bass with `rhythm: "onsets"` against quarter notes plus `bass-line` roots on beat 1 (implemented).',
      },
      {
        id: "two-devices-under-the-tune",
        kind: "code-modify",
        skills: ["J13", "J14"],
        what: 'The last A of rhythm changes in B♭ (bars 25–32) with Oak\'s own eight-bar tune on the muted trumpet (`mutetpt`, J4.L02). Reharmonize it with a tritone substitute and a ii–V aimed at a chord of the tune; the tune does not change. Graded inside a rubric matcher by `reharmonize` with `melody: "mel"`, `reference` the starter, `devices: ["tritone sub", "secondary ii–V"]`, `min: 2` (PLANNED: `reharmonize.devices`, counting different devices). Right devices, wrong result: two tritone substitutes (one device twice): `rubric.unmet`; the tune moved to fit a new chord: `rubric.unmet`. Passes: B7 for F7 into B♭maj7 with `[Dm7 G7]` aimed at Cm7, and any other two different devices placed where the tune\'s long notes agree with them (author:CP checks each one against the tune by running it).',
      },
    ],
    recipe: {
      items: [12, 16],
      families: {
        J03: ["fam.jzz.chord-scale"],
        J09: ["fam.jzz.voicing"],
        J13: ["fam.jzz.subs"],
      },
      why: "`fam.jzz.chord-scale` (J03, J2.L04; which scale fits this chord in this key) and `fam.jzz.voicing` (J09 at weight 0.5, levels 2–3 from J3.L01–L02: rootless and drop-2 by ear) and `fam.jzz.subs` (J13, levels 1–3: V7, ♭II7 or backdoor; the bar of the substitute) are drawn at each skill's level. J10, J11, J12 and B05 have no drill family (`deck.jzz.forms` is planned, and a deck gives no checkpoint item): the three authored items measure them, and the Make measures J14 again.",
    },
    make: {
      brief:
        "Eight bars of your own over the A section of rhythm changes in B♭, over the drums: comp it, walk it or play a tune on it, and put one device in where you hear room for it.",
      required:
        'J14: `device-count` with `devices: ["tritone sub", "secondary ii–V", "backdoor", "diminished passing"]`, `min: 1` (implemented). The starter is rhythm changes\' A section in B♭ (theory `schema.rhythm-a`: `[Bb^7 Gm7] [Cm7 F7] [Bb^7 Gm7] [Cm7 F7] [Bb^7 Bb7] [Eb^7 Ebm7] [Bb^7 F7] Bb^7`) with a hand-written bass (gap 1); it holds no jazz device (its ii–Vs aim at home), so it fails, and one substitute anywhere passes.',
    },
    notes: [
      "J.CP2 opens when J5.L04 is completed (J5.L05 is in no checkpoint, `CHECKPOINT_LESSON_EXCEPTIONS`) and is placed after one intervening session (contracts §7.6: J5.L05 in the default order). Passing or soft-passing it opens JC3 and JC4 (§4.3) and gates nothing else: the track's capstones only (§7.6 rule 5).",
      "Gated: J03 J09 J10 J11 J12 J13 J14 B05; level-setting: none (content/checkpoints.ts). J2.L04 is in its range (J03): a learner who passed over J2.L04 reaches J.CP2 only after taking it, because the checkpoint opens when its last covered lesson is done and J2.L04 is offered as soon as U14.CP is passed (always true at J5).",
      "Keys differ from the lessons on purpose: B♭ for rhythm changes (its own key, J4.L03), F for the blues, B♭ again for the reharmonization, so no item is a copy of a lesson step.",
      "No sung or tapped item (contracts §7.6): a learner in Quiet mode passes the same checkpoint.",
      "Two of the three authored items use planned rules (`walking-bass` rebuild, `reharmonize.devices`); the first and the Make are implemented today. `walk-the-blues` names its fallback; `two-devices-under-the-tune` has none that hears the tune and the devices together, so it waits for `reharmonize.devices` (author:CP says so under notDone if the grader misses it).",
      'The Make\'s Band: `band.two-five-one` with `tracks: ["drums"]` (CHECKPOINT_MAKE_BANDS, author:CP).',
    ],
  },
  capstones: [
    {
      id: "JC3",
      author: "capstones-jazz-b",
      intent:
        "A new head of the learner's own on rhythm changes in B♭: 32 bars, A A B A, the A section's I–vi–ii–V turnarounds and the bridge's chain of dominants D7 G7 C7 F7, two bars each. Jazz musicians have written hundreds of tunes this way, a contrafact, keeping the changes of I Got Rhythm (1930) and writing a new melody; the learner joins them. Session 1 writes the A section's tune; session 2 the bridge's, where the key leans away and the tune must follow it; session 3 arranges the head (who plays it, comping, the drums, the last A) and releases it. It should sound like the first chorus of a bebop record: a horn line with the trio swinging hard underneath.",
      opens:
        'When J.CP2 is passed or soft-passed (contracts §4.3): JC3.S1 is session 214 in the default order (the core, then the jazz track). While closed the card says "Opens after the second jazz checkpoint". Its release shows ms.28 only if it is the last piece of the whole course.',
      band: "None: a capstone is the learner's whole piece, so the starter carries its own `drums:` (the ride pattern) and `hats:` lines on the jazz kit. The flavour sets the starter's sounds (jazz-soul `rhodes` and `upright`; pop `piano` and `upright`; indie `jazzgtr` and `upright`; funk `rhodes` and `fingerbass`) and never changes the rubric (contracts §6.6).",
      sections: [
        {
          title: "What to listen for in the head",
          lead: "Seven checks follow the tune and its chords through all 32 bars. The reference passes all seven.",
          items: [
            '`form`: `{ rule: "form", pattern: "AABA" }` (sections from one `arrange()` per labelled track, contracts §6.3).',
            '`bars`: `{ rule: "bars", min: 32, max: 32 }` (the 32-bar form without I Got Rhythm\'s two-bar tag; repertoire `song.i-got-rhythm` pins 34 vs 32).',
            '`a-changes`: `{ rule: "progression", schema: "schema.rhythm-a" }` (I vi ii V I vi ii V I I7 IV iv I V I, theory\'s schema; compared on the triad core, so sevenths and extensions pass). A VI7 in place of vi (`G7` for `Gm7`) FAILS it (probed): the brief says the A changes stay rhythm changes, coloured with sevenths and extensions, and the jazz substitutes are JC4\'s.',
            "In bars 17–24 the bridge moves through D7, G7, C7 and F7, two bars each. Comping on 2 and 4 still sets out the changes. A short tail from a swung note over the barline can ring into the next bar.",
            '`chord-tones`: `{ rule: "chord-tones-strong", minRatio: 0.55, melody: "@melody", harmony: "@chords", strength: "strong" }`. A piece with no melody fails ("no melody notes on strong beats over a chord", probed).',
            '`bridge-guides`: `{ rule: "guide-tones", track: "@melody", harmony: "@chords", minRatio: 0.5, at: "change", section: { bars: [17, 24] } }` (at least two of the bridge\'s four changes met by a 3rd or a 7th). A bridge tune on roots fails (probed: 0 of 4).',
            "`original` compares the tune with the model and checks each eight-bar section. Use two or more pitches across at least two bars in every A and in the bridge. Leave as much space as the phrase needs.",
          ],
        },
        {
          title: 'How "original" is checked',
          lead: "Honestly and only as far as code can hear it; nothing in pass or fail is a judgement of taste, and no model is asked.",
          items: [
            "Oak compares each bar with I Got Rhythm’s head when an answer key is available. Until then, the reference is the A section read in J4.L04. A quote counts when the notes enter within a sixteenth, start on the same pitch class and trace the same intervals. A copy an octave away still counts. Quote up to one quarter of the bars in which the tune enters.",
            "The changes are I Got Rhythm's: `changesMinRatio: 0.85` of the bars match rhythm changes on the triad core (a contrafact keeps them), which `a-changes` and `bridge` already pin bar by bar.",
            "The comparison can identify only echoes of the model. The listening question is whether a player could sing your riff back after hearing the first A.",
            "Repeating your own riff is welcome. As a listening experiment, give the last A a different ending and decide which take sings better.",
            "The tutor's review (contracts §10.6, consent-gated) may comment on the tune's shape; it never affects pass or fail.",
          ],
        },
        {
          title: "What stays the learner's free choice",
          items: [
            "The tune itself: rhythm, register, how busy, riffs or long lines; the instrument that plays it (`mutetpt`, `trumpet`, `tenor`, `vibes`, `piano`, any unlocked sound).",
            "Tempo 120–220 (the brief's range; `tempo-bpm` is a suggestion line, not required), swing amount inside the swing window, comping rhythm and voicings (`lefthand`, shells, rootless), the bass (two-feel in the A, walking in the bridge, or walking throughout).",
            "Sevenths and extensions on the given chords (`Bb^7` or `Bb6` under `ireal`, `Gm9`), and the last A's variation (a different ending, a held note).",
            "Whether the A melody is the same all three times or the last A ends differently: a last A with its own melody const and a new last bar (`melA2`) still reads `AABA` (probed), as does a `<…>` alternation inside `melA`.",
          ],
        },
      ],
      sessions: [
        {
          id: "JC3.S1",
          goal: "A sections in B♭.",
          opens:
            "The brief and a starter: `setcpm(160/4)`, `const changesA` (rhythm changes' A section in B♭ as theory's `schema.rhythm-a` spells it, two chords a bar: `[Bb^7 Gm7] [Cm7 F7] [Bb^7 Gm7] [Cm7 F7] [Bb^7 Bb7] [Eb^7 Ebm7] [Bb^7 F7] Bb^7`), `chordsA` comping with `.dict(\"lefthand\")` on the Charleston, `bassA` written by hand in a two-feel, the ride pattern and the hi-hat on 2 and 4, and an empty `melA = silence`; one `arrange([8, …A])` per labelled track (8 bars for now).",
          hear: "The A section looping with the comping and the bass; A/B against the last saved draft. The chord band reads numerals (I vi ii V …).",
          see: 'The capstone workspace: code, roll, the chord band, and the JC3 checklist with this session\'s lines live: "A sections on rhythm changes", "Chord tones on strong beats", "A new tune, not the original head"; the bridge and form lines greyed with "session 2" and "session 3". Session bar: "Session 1 of 3: A sections".',
          work: [
            "Listen to the A section and hum over it; find the two places it leans hardest: the F7 in bar 2 and 4 into B♭, and the E♭m7 in bar 6.",
            "Write `melA` as a short idea and an answer. Use two or more pitches, playing in at least two bars. On beats 1 and 3, lean on chord tones more than half the time.",
            "Play it in context: `arrange([8, …A], [8, …A])` on every track, the A twice; adjust what does not sing.",
            "Optional: give the second A a different last bar with `<…>` inside `melA`.",
          ],
          checks: [
            "Session lines (capstone `check`, contracts §6.6 rules on the draft so far): `a-changes`, `chord-tones` (on the A bars), a separate practice check of the first eight bars against the opening A (`maxSharedRatio: 0.25`). The full `original` rule, including the bridge, comes due in session 2. Nothing blocks saving; the draft is the session's Make.",
            "Tests the brief carries for the session (author:capstones-jazz-b): the starter fails `chord-tones` (no melody); a draft whose `melA` copies the model fails the opening tune check; the reference A (the spec's evaluated tune below) passes all three.",
          ],
          ends: 'Draft saved and bound to JC3.S1; the Coda says "Next time: the bridge, where the key leans away".',
          epr: {
            enjoyment:
              "A swinging eight-bar A section with a horn tune the learner wrote, twice through: already a bebop head's first sixteen bars.",
            pace: "Eight bars of tune over changes the starter supplies; no new chord, no new tool. The bridge and the arrangement are the next sessions'.",
            return:
              "The Coda says the A section is written and names the next step: the bridge's four dominants, two bars each.",
          },
        },
        {
          id: "JC3.S2",
          goal: "Bridge D7 G7 C7 F7.",
          opens:
            'The S1 draft with `const changesB = "<D7 D7 G7 G7 C7 C7 F7 F7>"`, `chordsB`, `bassB` (two-feel) and an empty `melB` added, and every `arrange()` now `[8, A], [8, A], [8, B], [8, A]` (32 bars).',
          hear: "The whole head, A A B A; clicking B in the form lens loops the bridge. A/B against the S1 draft.",
          see: 'The same workspace with the chord-tone lens on the melody and the bridge\'s guide tones shown in the chord band (D7: F♯ and C; G7: B and F; C7: E and B♭; F7: A and E♭). Checklist: "Bridge D7 G7 C7 F7", "Bridge changes met by a 3rd or 7th", "AABA, 32 bars" now live. Session bar: "Session 2 of 3: Bridge".',
          work: [
            "Hear how F♯ brings the sound of D7 into B♭ major. Try C, its 7th, as another way in.",
            "In `melB` meet at least two changes on a 3rd or 7th. Try F♯, F, E, E♭ over D7, G7, C7, F7 and hear the line descend by half steps. You can sing the guide with the chord or with its root on beat 1 when the comping waits until beat 2.",
            "Play the head through; let the last bar of the bridge (F7) lead back into the last A.",
          ],
          checks: [
            "Session lines: `bridge`, `bridge-guides`, `form`, `bars`, plus S1's lines still live. Nothing blocks saving.",
            "Tests: a bridge one bar per chord (`<D7 G7 C7 F7>`) fails `bridge` at bar 18 (probed); a bridge tune on roots fails `bridge-guides` (probed); the reference passes.",
          ],
          ends: 'Draft saved and bound to JC3.S2; the Coda says "Next time: arrange the head and release it".',
          epr: {
            enjoyment:
              "The learner hears their head complete for the first time: the bridge's dominants pulling the tune away from B♭ and the last A bringing it home.",
            pace: "Eight bars of tune over four chords the learner wrote in J4.L03; the guide tones are shown, not worked out.",
            return:
              "The Coda says the head is complete, 32 bars, and that the last session dresses it and puts it on the album.",
          },
        },
        {
          id: "JC3.S3",
          goal: "Arrange and release.",
          opens: "The S2 draft, unchanged.",
          hear: "The head through, then the release recording (32 bars at the learner's tempo: 48 s at 160 BPM).",
          see: 'The same workspace, every checklist line live, "Review" and "Release" at the end. Session bar: "Session 3 of 3: Arrange and release".',
          work: [
            "Choose the horn for the head (`mutetpt`, `trumpet`, `tenor`) and the tempo (120–220).",
            "Make the sections differ: comping on the Charleston in the A, pushes in the bridge (J3.L03); a two-feel bass in the A and a walk in the bridge (J3.L04).",
            "Shape the last A: a different last bar, a held note, the drums dropping out for a beat.",
            "Record the take, read the review (optional), release.",
          ],
          checks: [
            "The whole rubric (seven lines above). Release needs every required line met and the latest passing check on the released code (decision 45).",
            "Listen through every section. A silent A or the copied model fails `original`. A bridge on roots alone misses `bridge-guides`. A melody that has room to breathe can pass even when comping stays on beats 2 and 4.",
          ],
          ends: 'Review offered, then release: album track JC3 v1 with a recording, cover and liner notes. The Coda says: "You can now write a new head on rhythm changes." and names JC4 if it is still open.',
          epr: {
            enjoyment:
              "A finished bebop head, the learner's own tune on a muted trumpet over a trio that changes feel at the bridge, on the album beside their earlier tracks.",
            pace: "No new music is written: three arranging choices on a complete head, then the take. Inside the 25 minutes even at the slowest tempo.",
            return:
              "The Coda names what the learner can now do (write a contrafact) and what remains of the jazz track: JC4, or nothing if it is done.",
          },
        },
      ],
      linerNotes: [
        'Deterministic (`linerNotes`, at release): "An original head on rhythm changes: the changes of I Got Rhythm (G. Gershwin, 1930), 32 bars, A A B A, in B♭." Then tempo, bars and duration; the form; the bridge ("D7 G7 C7 F7, two bars each"); the share of strong-beat chord tones; the instrument on the head; the flavour; tools used.',
        "The learner's own line, typed at release; the tutor's listening note only with consent.",
      ],
      tests: [
        'Reference (evaluated and graded in capstone mode; all seven required checks pass): `const changesA = "<[Bb^7 Gm7] [Cm7 F7] [Bb^7 Gm7] [Cm7 F7] [Bb^7 Bb7] [Eb^7 Ebm7] [Bb^7 F7] Bb^7>"`, `changesB = "<D7 D7 G7 G7 C7 C7 F7 F7>"`, `melA = note("<[d5 ~ bb4 d5] [eb5 ~ f5 ~] [d5 ~ bb4 g4] [c5 ~ ~ a4] [bb4 ~ d5 ~] [eb5 ~ gb5 ~] [f5 ~ eb5 ~] [d5 ~ ~ ~]>")`, `melB = note("<[f#5 ~ ~ ~] [e5 d5 c5 a4] [b4 ~ ~ ~] [a4 g4 f4 d4] [e5 ~ ~ ~] [d5 c5 bb4 g4] [a4 ~ ~ ~] [c5 ~ ~ ~]>")`, chords `lefthand` on the Charleston, a `rootNotes` bass struck on 1 and 3 (fine here: no rule of JC3 counts devices), the ride and the hats, `mel` on `mutetpt`, all `arrange([8, A], [8, A], [8, B], [8, A])` at 160.',
        "The shorter bridge fails `bridge`. A bridge tune on roots misses `bridge-guides`. G7 in place of Gm7 misses `a-changes`. Copying the model or leaving all three A sections without a tune fails `original`.",
        "The starter supplies the first eight bars. It leaves space for the tune, the bridge and the rest of the form.",
      ],
      notes: [
        "The first session checks the eight bars already written. The release includes the bridge and the return to A, with all four sections heard.",
        "The model in `JC3_STAND_IN` is Oak’s own J4.L04 tune, placed at bars 1, 9 and 25. When `song.i-got-rhythm` has its own verified melody, that becomes the reference instead.",
        "The score and checklist both use the same rendered attacks for guide tones. A bass root can introduce a change one beat ahead of the first chord of the bar.",
        'Dev seeds (docs/design/wave7.md §6): "JC3 open" (J.CP2 passed), "JC3.S2 done" (A and bridge written), "JC3 released"; the capstone engineer\'s specs start from them.',
      ],
    },
    {
      id: "JC4",
      author: "capstones-jazz-b",
      intent:
        "The jazz track's last piece: a 1930 standard, Georgia on My Mind or Body and Soul, reharmonized by the learner with at least three of the four devices of J5, its melody exactly as written. Session 1 hears the standard in Oak's plain setting and analyses it: the form, the cadences, the places a device fits under the tune's long notes; it ends with one device in place. Session 2 reharmonizes: three different devices or more, the tune untouched, every new chord agreeing with the notes the tune holds. Session 3 voice-leads the comping, so the new chords move as smoothly as the old, and releases. It should sound like a jazz pianist's ballad version of an old song: the tune you know over harmony that keeps surprising you.",
      opens:
        'When J.CP2 is passed or soft-passed (contracts §4.3), and only with a song whose answer key is verified (repertoire `availableFrom`, `verifiedBy`). While closed: "Opens after the second jazz checkpoint". If neither song is verified when J.CP2 is passed, the card says "Waiting for its song" and Today never offers it (the session engineer\'s plan already skips a capstone with no playable song, as CF-T does).',
      band: "The starter plays the original melody over piano chords and upright bass. Change the harmony in the draft and follow how the bass moves beneath the tune.",
      sections: [
        {
          title: "Keeping the tune while changing the harmony",
          lead: "The supplied tune is the reference. Reharmonization comes from the changes the player adds under it.",
          items: [
            "Keep the melody at its original pitches and rhythm, including the pickup. The song already supplies this line, so preserving it earns no independent J14 credit.",
            "At least 85% of the tune’s structural notes must be chord tones or available tensions over their chords. The skill map checks J02 after the player changes the harmony under the original melody.",
            "Use at least three different devices under the tune, choosing among a tritone substitute, secondary ii–V, backdoor and passing diminished chord. Oak counts only devices that start in a bar where the chord roots differ from the original chart. Session one invites one change. The three-device requirement applies to the complete arrangement.",
          ],
        },
        {
          title: "What stays the learner's free choice",
          items: [
            "Which song (Georgia on My Mind or Body and Soul, whichever has a verified answer key), and which three devices (or all four), in which bars.",
            "How many chords a bar (one, two, or a passing chord on beat 4), extensions on the new chords (`7b9` and `9` under `ireal`; sevenths under `lefthand`), the comping rhythm, the bass (two-feel or walking).",
            "Tempo 56–100, the instrument on the tune (`tenor`, `vibes`, `trumpet`, `mutetpt`, `piano`), swing or a straight ballad feel.",
            'In S3, how the chords are voiced: `.dict("lefthand")` (which voice-leads by itself), hand-written shells or rootless voicings (J1.L05, J3.L01) on some bars.',
          ],
        },
      ],
      sessions: [
        {
          id: "JC4.S1",
          goal: "Analyse Georgia on My Mind (1930).",
          opens:
            "A choice of the two songs (only verified ones are offered), then the starter: the picked song's melody as `mel` in Oak's setting from the answer key (`n(…).scale(…)` with its pickup, contracts §6.11), its original changes in `const changes` driving `chords` (`lefthand`) and a hand-written bass, brushes on the jazz kit, at ballad tempo; `arrange()` in the song's sections.",
          hear: "The standard through once in the plain setting; then any section looped from the form lens.",
          see: 'The capstone workspace with the form lens, the chord band in numerals and the chord-tone lens on the melody (each structural note coloured chord tone, tension or outside), and a form map to fill (the `form` answer in `input: "map"`, as CF-T.S1). Checklist: "The form of the song" (S1), "One device that fits the tune" (S1), the three release lines greyed until S2. Session bar: "Session 1 of 3: Analyse".',
          work: [
            "Cut the song into its sections and label them (the form map: A A B A; for Body and Soul the bridge is in another key, the chord band shows where).",
            "Find the cadences: where each ii–V–I lands, which V7s could take a tritone substitute, which bars hold one chord for two bars (room for a ii–V aimed at the next chord), where two chords a whole step apart could take a passing diminished chord.",
            "Put ONE device in, where the tune's long notes agree with it (the chord-tone lens shows it), and hear the whole song with it.",
          ],
          checks: [
            '`formMap` (`id: "form-map"`, `vocabulary: "letters"`, `boundaries: "asked"`, `pass: 1`, implemented, `capstone.form-map`) against the song\'s `answerKey.sections`.',
            "Session line: `reharmonize` with `devices`, `min: 1`, and `melody` (`song-melody-kept`): one device, the tune untouched. Nothing blocks saving.",
          ],
          ends: 'Draft saved and bound to JC4.S1; the Coda says "Next time: three devices, the tune untouched".',
          epr: {
            enjoyment:
              "A 1930 standard played by the learner's own trio with the first new chord under it, the familiar tune suddenly lit differently.",
            pace: "Listening and labelling with the lenses doing the reading; one device placed. The song arrives written: nothing is transcribed (CF-T did that).",
            return:
              "The Coda names the form and the device placed, and says what comes next: two more devices.",
          },
        },
        {
          id: "JC4.S2",
          goal: "Reharmonize with ≥3 devices; melody untouched.",
          opens: "The S1 draft.",
          hear: "The song with every change the learner makes; A/B against the original setting (the starter) and against the last draft.",
          see: 'The same workspace; the checklist with "The melody exactly as written", "Tensions over the new chords are allowed ones" and "At least 3 reharmonization devices" live, each device found named with its bar (as `device-count` names them). Session bar: "Session 2 of 3: Reharmonize".',
          work: [
            "Add devices section by section: a tritone substitute at a V7, a backdoor into a section's last I, a ii–V aimed at a chord the tune holds, a passing diminished chord between two chords a whole step apart.",
            "Check every new chord against the tune's long notes in the chord-tone lens; move a device by a beat or a bar and decide which timing best serves the tune (J5.L04).",
            "Listen to the whole song: keep the devices that make the tune sound new and still like itself.",
          ],
          checks: [
            "The three required lines on each save. Nothing blocks saving.",
            "Tests: the starter fails `devices` (no new chords); two tritone substitutes and a secondary ii–V (two devices) fail `devices`; the tune moved a step to fit a chord fails `melody`; a new chord under the tune's long notes that are neither its chord tones nor its available tensions, on more than 15% of them (a held C over D♭7, J5.L04's example, again and again) fails `tensions`; three different devices placed where the tune agrees pass all three.",
          ],
          ends: 'Draft saved and bound to JC4.S2; the Coda says "Next time: voice-lead the comping and release".',
          epr: {
            enjoyment:
              "The whole standard in the learner's own reharmonization: a tune they know over chords that slide, lean and climb where they chose.",
            pace: "The devices are J5's, the places were found in S1; the session is choosing and listening, three changes at least, more if they like.",
            return:
              "The Coda lists the devices with their bars and says the last session makes the comping move smoothly, then releases.",
          },
        },
        {
          id: "JC4.S3",
          goal: "Voice-lead and release.",
          opens: "The S2 draft, unchanged.",
          hear: "The song through; the release recording (the whole form once).",
          see: 'The same workspace, the voicings shown on the roll; a session line "The top of the comping moves by step" (suggestion); "Review" and "Release". Session bar: "Session 3 of 3: Voice-lead and release".',
          work: [
            'Voice the comping so each new chord moves to the nearest notes: `.dict("lefthand")` does it for every seventh; where a chord is silent in it (`7b9`, `m9`, `6`), write that bar by hand (a shell or a rootless voicing, J1.L05, J3.L01).',
            "Optional stretch: write the bridge's chords by hand so the top voice moves by a step or stays.",
            "Choose the tune's instrument and the tempo; record the take; read the review; release.",
          ],
          checks: [
            "The three required lines (release needs all three and a passing check on the released code).",
            'Session suggestion, never blocking: `voice-leading` with `track: "chords"`, `maxMovePerVoice: 2`, `voice: "top"`, `minRatio: 0.7` on the hand-voiced bars (PLANNED `voice-leading.top`; a `voicing()` line is not graded by its top note, contracts §6.7 item 1, and the line says so).',
          ],
          ends: 'Review offered, then release: album track JC4 v1. The Coda says: "You can now reharmonize a standard without changing its melody." The milestone of JC4 shows (ms list: the reharmonisation capstone); if this was the last of the twenty capstones and every session is done, ms.28 "You have completed Oak." shows.',
          epr: {
            enjoyment:
              "A finished jazz ballad version of a 1930 standard, the learner's harmony moving smoothly under the tune, on the album as the jazz track's last word.",
            pace: "Voicing is one setting for most bars and a few hand-written chords at most; the take is the rest of the session.",
            return:
              "The Coda names what the learner can now do and, if the course is complete, shows the whole of it; otherwise it names what is left of the other tracks.",
          },
        },
      ],
      linerNotes: [
        'Deterministic: "Georgia on My Mind (H. Carmichael, 1930), reharmonized" (or Body and Soul (J. Green, 1930)); the form; each device with its bar ("D♭7 tritone sub bar 4", as `device-count` names them); the share of the tune\'s structural notes that are chord tones or tensions; tempo, duration, instrument, flavour. Never a lyric, never a recording.',
        "The learner's own line; the tutor's listening note only with consent.",
      ],
      tests: [
        "Per offered song (the verified ones), a passing piece with three different devices placed where the tune agrees, per shipped flavour.",
        "Fails, one line each: the starter (`devices`); two devices only (`devices`); the tune moved a step (`melody`); a new chord under a long note that is outside it and not an available tension (`tensions`).",
        "A piece whose only devices are the original song's own (the starter with nothing changed, or with chords changed elsewhere to non-devices) fails `devices`: the reason `reharmonize` replaces `device-count`.",
      ],
      notes: [
        'Scaffold changes for author:capstones-jazz-b (content/capstones.ts JC4; re-read the file before editing): `devices` becomes `reharmonize` with `devices` as above; the starter becomes the picked song\'s setting (needs `song: ["song.georgia-on-my-mind", "song.body-and-soul"]` on the brief, as CF-T\'s `song`, and the session\'s starter built from the answer key); S1 gains the form map; the hints stop naming a particular chord of a particular song (rung 3 may, rung 1–2 never).',
        "Georgia on My Mind has its answer key (content/repertoire/georgia-on-my-mind/song.ts) and JC4 is tested and passing against it; Body and Soul still awaits an answer key. No later arrangement or recording is a source; no lyric is used (contracts §2.8).",
        "Needs from the grader: `song-melody-kept`, `allowed-tensions` (rebuilt to read the melody), `reharmonize.devices` with `min` counting different devices and every chord of a bar read, `reharmonize` choosing the reference whose melody the piece keeps when the brief offers two songs, and `GradeContext.songMelody` for the picked song.",
        "Body and Soul changes key at its bridge (repertoire note): the devices are read in the key in force at each bar (`keysByBar`), so a tritone substitute in the bridge counts in the bridge's key.",
        'Dev seeds: "JC4 open" (J.CP2 passed, a verified song), "JC4.S2 done", "JC4 released"; with JC3 released too, "whole course complete" (wave7.md §6) when every other session is done.',
      ],
    },
  ],
};
