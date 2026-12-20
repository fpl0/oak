// R2 Odd Meters & Cross-Rhythm: the unit spec (rendered to content/specs/R2.md by `bun scripts/content/spec.ts`).
// The second unit of the rhythm track (contracts §2.6): five lessons, no checkpoint of its own (R.CP covers R1–R3;
// its spec and RC1/RC2 are the R3 spec's). Every hook was evaluated with headless Strudel and is linted in its
// lesson by content/validate/specs.test.ts; every onset named below was read from evaluated events. The meters and
// their tempo lines are contracts §6.9 and STYLE §8; the canonical groupings, the polymeter period and the
// simultaneous-polyrhythm rule are the Wave 7 content lead's settlement of the pre-flight (AUTHORING §20.4).
import type { UnitSpec } from "./types.ts";

const Em = { tonic: "E", mode: "minor" } as const;
const Am = { tonic: "A", mode: "minor" } as const;
const Cm = { tonic: "C", mode: "minor" } as const;
const Dm = { tonic: "D", mode: "minor" } as const;

/**
 * What every R2 lesson may use on its earliest legal route: U13.CP passed, U14–U17 possibly unfinished
 * (contracts §4.3, §7.6 rule 5), R1 not required (R1 and R2 both open at U13.CP; nothing in R2 calls R1 back
 * as known except in prose that also works without it). No mode names (U14), no `horns` (U15.L05), no `.pan()`
 * (U14.L06), no clave or Euclid (R3), no swing in compound or odd meters (contracts §6.10 item 1).
 */
const BASE = [
  "tb.setcpm",
  "tb.label",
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
  "snd.drum.rim",
  "snd.drum.cb",
  "tb.velocity",
  "tb.struct",
  "tb.clip",
  "tb.n",
  "tb.scale",
  "scale.minor",
  "tb.note",
  "tb.note.names",
  "tb.s.pitched",
  "tb.chord",
  "tb.voicing",
  "chord.seventh",
  "tb.feature.chord-symbols",
  "snd.fingerbass",
  "snd.rhodes",
] as const;
/** R2.L01's own unlock: the odd-meter tempo lines (contracts §3.2 `tb.meter.odd`). */
const ODD = "tb.meter.odd";

export const R2: UnitSpec = {
  unit: "R2",
  title: "Odd Meters & Cross-Rhythm",
  summary:
    "Five lessons on pulses that do not divide into the bars the learner has played so far (contracts §2.6). A bar of five or seven is made of groups of two and three, and the tempo line counts its own unit (R2.L01); grooves in 7/8 and in the irregular 9/8 (2+2+2+3) put the long group last (R2.L02); six pulses heard as two groups of three, then as three groups of two, is a hemiola (R2.L03); two even pulses at once, three against two and four against three, are a polyrhythm, heard only when both play together (R2.L04); a pattern of three steps at four to the bar drifts across the bar line and meets it again every three bars, and regrouping a steady pulse can make the beat seem to change speed while the bar stays the same length (R2.L05). Every rhythm is felt before it is counted: tapped, then coded, then read. The track opens after U13.CP and may interleave with U14–U17; R1 and R2 may be taken in either order.",
  conventions: [
    "Written for the learner at the gate (contracts §7.6 rule 5, AUTHORING §20.1): an R2 lesson may be taken with U14–U17 and R1 unfinished, so it uses only what U13.CP guarantees (compound meter and the dotted-quarter tempo line from U13.L04, triplets and `.ply()` from U13.L05, `.velocity()` from U13.L02) plus R2's own unlocks: the odd-meter tempo lines at R2.L01, `{ }%n` at R2.L05. It never needs R1's words (metric weight, interlock, displacement); when it echoes them it says the plain thing (\"the heavy places\").",
    'Feel first, then code, then read (the rhythm track\'s order): every lesson taps the new rhythm before its first graded code step, and reads it on the roll (group lines drawn by the meter) or in the step string after. Taps are never graded and never gate; their tests pin one right tapping and three wrong ones. Counting words: groups are counted by their sizes, "1-2 1-2 1-2-3" (the group counts of contracts §6.9), never by beat numbers across the bar.',
    'Meters and tempo lines (contracts §6.9, STYLE §8; `METER_GROUPINGS`, `groupStarts`): 5/4 counts quarters, `setcpm(bpm/5)`, grouped 3+2 or 2+3; 7/8 counts EIGHTHS, `setcpm(bpm/7)` (`setcpm(240/7)` is 240 eighths a minute), grouped 2+2+3, 2+3+2 or 3+2+2 (group starts of 2+2+3 at 0, 2/7, 4/7); the irregular 9/8 is `meter: "9/8i"` (NEVER `"9/8"`, which is compound 3+3+3 with a dotted-quarter tempo line), `setcpm(bpm/9)`, grouped 2+2+2+3 (starts 0, 2/9, 4/9, 6/9); 6/8 counts the dotted quarter, `setcpm(60/2)`. One tempo and one meter per piece (§6.9): an exercise in another meter declares its own `meter`, the lesson keeps one. No Band is written in an odd meter.',
    "The 4/4 habit is the realistic wrong answer of the unit: a bar of five written with `setcpm(150/4)` plays five beats at 187.5 BPM, not 150 (the `tempo` constraint, which reads BPM through the meter table, fails it and gives the specific hint of §6.9: divide by the beats per bar); seven eighths spread as `bd ~ bd ~ bd ~ bd` group 2+2+2+1. Every lesson pins one.",
    'Grading (AUTHORING §20.2, the corrections-pass standard): every required rule checks what is HEARD. A grouping in a code step is `onsets` on the accent line with `contains` the group starts and `excludes` the other eighths (`perBar`), plus the `tempo` constraint; a Make\'s grouping is `grouping-accents` (planned; accents at every group start and nowhere else on the eighth grid); a hemiola is `regrouped` (planned; some bars 3+3, others 2+2+2); a polyrhythm is `polyrhythm` with `minBars` (planned field `polyrhythm.together`: BOTH pulses evenly spaced and sounding in the SAME bars, so tracks that take turns bar by bar fail, the pre-flight\'s A6 counterexample `perc: s("<cb*3 ~>")` against `drums: s("<~ sd*2>")`); a polymeter is `polymeter-cycle` (planned). In code steps the same effects are pinned with implemented `onsets` (`perBar: false` reads absolute positions across bars, so a two- or three-bar figure is checked whole). For every graded step: the reference, at least three other right answers, the unchanged starter, and at least one WRONG answer that uses the right function: `setcpm(150/4)` in 5/4, 3+3+3 in 9/8i, the regrouping written in both bars (no change between the two bars), `cb*3` in alternate bars, `{bd ~ ~ ~}%4` (a four-step cycle at four a bar never leaves the bar).',
    "Hemiola and polyrhythm are different things and the unit keeps them apart: a hemiola regroups ONE stream of six pulses, bar after bar (3+3, then 2+2+2); a polyrhythm sounds TWO streams at once in the same span (3 against 2 in one bar). A polymeter repeats a pattern whose length is not the bar's over the same pulse, so it drifts and meets the bar again (`polymeterPeriodBars(3, 4)` = 3: `{bd ~ ~}%4` plays 0, 3/4, 3/2, 9/4, then 3 again). Metric modulation is taught only as IMPLIED (contracts §6.9, §2.1): the same cycle, the same pulse, a new grouping; the tempo line never changes, and `cps` or a second `setcpm` never appears.",
    'Words that wait: "clave", "tresillo", "Euclid" are R3\'s (a 3+3+2 figure in R2 is described, never named); "metric weight", "interlock" and "displacement" are R1\'s (R2 may be taken first). New terms: odd meter and grouping (L01), hemiola (L03), polyrhythm (L04), polymeter and metric modulation (L05). L02 introduces none.',
    "Bands: no Band is written in 5/4, 7/8 or 9/8i, so R2.L01 and R2.L02 write their backing in the step's code (`NO_BAND` in content/validate/specs.test.ts). R2.L03 plays its hemiola over `band.soul-68` (`tracks: [\"drums\"]`: the Band's drums keep 3+3 while the learner's chords and bass regroup, the cross-rhythm the lesson is about). R2.L04 and R2.L05 have no Band: both pulses (and the line that keeps the bar) are the learner's, because the rule reads both.",
    "Ear training, stage H (contracts §7.3): `fam.rhy.odd-grouping` is seeded in R2.L01 (its level 1 plays 5/8, the same 3+2 and 2+3 groupings at eighth speed) and played at level 3 (9/8i, gated at R2.L02) in R2.L02; `fam.rhy.meter` level 5 (5/4, 7/8, gated at R2.L01) and level 3 (6/8) are reviewed; `fam.rhy.polyrhythm` is seeded in R2.L04 and played at level 4 (5:4 and the 3-against-4 polymeter, gated at R2.L05) in R2.L05. The planned deck `deck.rhy.meters` (content/decks/planned.ts: groupings at R2.L01, 9/8 at R2.L02, hemiola at R2.L03, polymeter periods at R2.L05) is seeded where those lessons say once the drills engine writes it; until then the lessons list it under notes, not `srs`.",
    "Feedback the grader emits on R2 steps (pin what `bun run content:check <id> --verbose` prints): `rubric.unmet`, `tempo` (the constraint's code, with the divide-by-the-beats hint), `code.setcpm-form` (`setcpm(30)` for 150 in 5/4: accepted with a note), `code.unchanged`, `code.edit-outside`, `rhythm.missing` / `rhythm.extra`, `id.wrong`, `investigate.wrong`, `tap.missed` / `tap.extra`.",
  ],
  lessons: [
    {
      id: "R2.L01",
      author: "R2a",
      idea: "A bar of five does not split into equal beats of two or three: it is a group of three and a group of two (3+2, or 2+3), and seven is 2+2+3 or one of its rotations. The groups decide where the bar feels heavy. In code a bar is still one cycle; the tempo line divides by the units in the bar, `setcpm(150/5)` for five quarters at 150, `setcpm(240/7)` for seven eighths at 240.",
      hook: {
        hear: "A groove in 5/4 at 150 BPM, grouped 3+2: kick and bass on the start of each group, the snare closing each group, Rhodes chords that change every other bar. Counted 1-2-3 1-2, it loops without a seam.",
        code: 'setcpm(150/5)\n\nkick: s("bd ~ ~ bd ~")\nsnare: s("~ ~ sd ~ sd")\nhats: s("hh*10").gain(.4)\nbass: n("<0 3>").struct("x ~ ~ x ~").scale("E2:minor").s("fingerbass")\nchords: chord("<Em7 Am7>").voicing().struct("x ~ ~ x ~").s("rhodes").gain(.5)',
      },
      key: Em,
      meter: "5/4",
      bpm: 150,
      canDo: ["cd.code.odd-meters"],
      uses: [...BASE, ODD],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Two items in 5/4: the groove grouped 3+2, then the same notes grouped 2+3 (kick and bass on 1 and 3). The captions count the groups.",
        },
        {
          kind: "tap",
          exercise: "tap",
          answer: ["tap"],
          minutes: 1,
          what: 'Feel it first: tap the start of each group with the kick, two taps a bar for four bars, the count "1-2-3 1-2" shown. Tests: on 0 and 3/5 of every bar (pass), on every beat (fail), on 0 and 2/5 (2+3, fail), none (fail).',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: "Run the groove and read the roll and the tempo line: how many beats in a bar (number: 5); the grouping (choice: 3+2 / 2+3 / 5 equal beats). The pass text names an **odd meter** and its **grouping**, and reads `setcpm(150/5)` as 150 quarter notes a minute, five to the bar.",
          term: ["term.odd-meter", "term.grouping"],
        },
        {
          kind: "ear",
          exercise: "all",
          parts: ["identify"],
          answer: ["grouping"],
          minutes: 1.25,
          graded: true,
          what: 'Now seven: four grooves in 7/8 at 240 eighths a minute (exercise `meter: "7/8"`), each grouped 2+2+3, 2+3+2 or 3+2+2 by its kick and snare. Answer with the planned `grouping` widget (`{ ui: "grouping", meter: "7/8" }`, `correct: { grouping: [2, 2, 3] }`). The same generator as `fam.rhy.odd-grouping` level 2. Fallback while `grouping` is planned: a `choice` of the three groupings.',
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: "A groove in 4/4 (`setcpm(150/4)`, four-step lines). Make it a bar of five at the same 150, grouped 3+2: the tempo line and a kick on each group start. Graded: the `tempo` constraint (150 BPM in 5/4) and `onsets` on `kick` `contains` [0, 3/5] `excludes` [1/5, 2/5, 4/5] and the eighths between (`perBar`). Passes: the reference `setcpm(150/5)` with `bd ~ ~ bd ~`; `bd@3 bd@2`; `setcpm(30)` (with `code.setcpm-form`); the kick with a softer second hit. Fails: unchanged; `setcpm(150/4)` with five steps (the right function, 187.5 BPM: `tempo`); `bd ~ bd ~ ~` (2+3); `bd ~ ~ bd ~` at `.gain(0)`.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Your bar of five: a groove in 5/4 grouped 3+2, with a bass, chords and a line of your own.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "A groove in five, grouped 3+2. The starter has five beats but no groups: the kick plays every beat. Put the kick on the start of each group and nowhere else, then make it yours: a bass that follows the groups, chords, a melody, a tempo between 120 and 180.",
        required: {
          rule: "onsets",
          label: "The kick marks 3+2",
          why: '`onsets` on `kick`, `contains` [0, 3/5], `excludes` [1/10, 1/5, 3/10, 2/5, 1/2, 7/10, 4/5, 9/10], `perBar`: the kick starts each group and plays nowhere else on the eighth grid. The starter (`bd*5`) fails; 2+3 (`bd ~ bd ~ ~`) fails; the right places at `.gain(0)` fail (not heard); the reference, `bd@3 bd@2`, and any piece whose other lines move freely around a 3+2 kick pass. Implemented today; the planned `grouping-accents` (`groups: ["3", "2"]`) is the same check that would also accept a louder hit in place of a kick.',
        },
        suggestions: [
          "a tempo for a groove in five, 120–180 (`tempo-bpm`)",
          "the bass on each group start (`onsets` on `bass`, `contains` [0, 3/5], `perBar`)",
          "a melody that keeps the groups (`range` and `in-key` on `mel`)",
        ],
        band: false,
        flavours:
          "No Band in 5/4: the starter carries kick, snare, hats and a bass in the default kit and `fingerbass`.",
      },
      srs: [
        { family: "fam.rhy.odd-grouping", mode: "seed", level: 1 },
        { family: "fam.rhy.meter", mode: "review-if-due", level: 5 },
      ],
      mistakes: [
        "ear: a neighbouring rotation (2+3+2 for 2+2+3): `id.wrong`, the feedback counts the groups of the right answer aloud",
        "modify: `setcpm(150/4)` with five steps (the right function, the 4/4 habit): `tempo`; 2+3 for 3+2: `rubric.unmet`; a kick on every beat: `rubric.unmet`; the kick silent: `rubric.unmet`; unchanged: `code.unchanged`",
        "Make: the starter's `bd*5`; 2+3; a silent kick: `rubric.unmet`",
      ],
      connects: {
        back: "U01.L08 counted beats per bar and wrote `setcpm(bpm/3)`; U13.L04 grouped six eighths 3+3 under a dotted-quarter tempo line. R2.L01 lets the groups be unequal.",
        forward:
          "R2.L02 writes grooves in 7/8 and the irregular 9/8 with the long group last; R2.L03 regroups six pulses 3+3 against 2+2+2.",
      },
      epr: {
        enjoyment:
          "A groove in five that sounds like it was meant to limp, with the learner's own kick, bass and chords: the odd-meter sound of film themes and modern jazz.",
        pace: "One idea: a bar is groups of two and three, and the tempo line divides by its units. 5/4 is written; 7/8 is heard and named in one ear step; writing 7/8 and 9/8 waits for R2.L02.",
        return:
          "The Coda says: you can now write and count grooves in 5/4 and 7/8. Next: grooves in seven and nine that put the long group last.",
      },
      notes: [
        'The pre-flight ran `setcpm(140/5)` with `s("bd ~ ~ sd ~")` and `setcpm(240/7)` with `s("bd ~ sd ~ bd ~ ~")` (✓). The hook here is evaluated: kick 0 and 3/5, snare 2/5 and 4/5 of each bar.',
        "`fam.rhy.odd-grouping` has no 5/4 category: its level 1 drills 5/8 (the same groupings at eighth speed). The drills engine may add 5/4 categories (apiNotes of this spec's result); the lesson does not depend on it.",
        "Odd meters have no feature flag the way compound meter has `meter.compound`: the roll's group lines, the tap pad and the staff in 5/4, 7/8 and 9/8i are requested as a planned feature `meter.odd` (apiNotes). The deck `deck.rhy.meters` (planned) opens here.",
      ],
    },
    {
      id: "R2.L02",
      author: "R2a",
      idea: "Seven eighths grouped 2+2+3 are short, short, long. Nine grouped 2+2+2+3 is the irregular 9/8 of Balkan dance music, short, short, short, long: not the 3+3+3 of a compound 9/8. In both the long group comes last and pulls the bar round.",
      hook: {
        hear: "A groove in 7/8 at 240 eighths a minute, grouped 2+2+3: kick on the first group, snare on the second, kick on the long third; accented eighth hi-hats; a bass and Rhodes on the group starts.",
        code: 'setcpm(240/7)\n\nkick: s("bd ~ ~ ~ bd ~ ~")\nsnare: s("~ ~ sd ~ ~ ~ ~")\nhats: s("hh*7").velocity("1 .5 1 .5 1 .5 .5").gain(.5)\nbass: n("<0 5>").struct("x ~ x ~ x ~ ~").scale("A1:minor").s("fingerbass")\nchords: chord("<Am7 F^7>").voicing().struct("x ~ ~ ~ x ~ ~").s("rhodes").gain(.5)',
      },
      key: Am,
      meter: "7/8",
      bpm: 240,
      canDo: ["cd.hear.odd-grooves"],
      uses: [...BASE, ODD],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: 'Two items: the 7/8 groove (2+2+3), then a groove in 9/8i (2+2+2+3, `setcpm(240/9)`, exercise `meter: "9/8i"`).',
        },
        {
          kind: "tap",
          exercise: "tap",
          answer: ["tap"],
          minutes: 1,
          what: 'Feel it first: tap the group starts of the 7/8 groove, three a bar ("short, short, long"), four bars, with a rim on the starts (`perc: s("rim ~ rim ~ rim ~ ~")`, `target: { track: "perc" }`). Tests: 0, 2/7, 4/7 each bar (pass), even taps every two eighths (fail), 3+2+2 (fail), none (fail).',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: "Hear two bars over steady eighths. Count the slots in bar 1 (9) and identify its drum accents (2+2+2+3). Bar 2 plays 3+3+3 at the same speed. `setcpm(80/3)` counts dotted quarters and `setcpm(240/9)` counts eighths, giving identical bar lengths.",
        },
        {
          kind: "ear",
          exercise: "all",
          parts: ["identify"],
          answer: ["grouping"],
          minutes: 1.25,
          graded: true,
          what: "Group it: four items, two in 7/8 (2+2+3, 3+2+2) and two in 9/8i (2+2+2+3, 3+2+2+2), answered with the planned `grouping` widget in the item's meter; `fam.rhy.odd-grouping` levels 2–3. Fallback: a `choice` per item.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: 'Exercise `meter: "9/8i"`. A 7/8 groove (`setcpm(240/7)`, 2+2+3) becomes nine at the same 240 eighths, grouped 2+2+2+3: the tempo line and the kick on every group start. Graded: the `tempo` constraint and `onsets` on `kick` `contains` [0, 2/9, 4/9, 2/3] `excludes` [1/9, 1/3, 5/9, 7/9, 8/9] `perBar`. Passes `bd ~ bd ~ bd ~ bd ~ ~`, `bd@2 bd@2 bd@2 bd@3`, `bd ~ bd ~ bd ~ bd@3` (the long group held), the kick softer. Fails: unchanged; 3+3+3 (`bd ~ ~ bd ~ ~ bd ~ ~`, the right function, compound nine); `setcpm(240/7)` left in place (`tempo`); a kick on every eighth.',
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Repair a groove in seven by moving the drum accents and writing a matching bass rhythm.",
        },
      ],
      wrapAt: 3,
      make: {
        brief:
          "Count short, short, long over seven eighths. Give the drums and bass the same group starts. Try a pickup on the clav.",
        required: {
          rule: "custom",
          label: "Drums and bass agree on 2+2+3",
          why: "`grouping-accents` on `@drums` with `withBass` reads each part separately in each bar. Both need accents at 0, 2/7 and 4/7 and nowhere else on the eighth grid. A fixed kick with a missing bass or an extra bass attack on seven fails. A pickup on another part is free.",
        },
        suggestions: ["a clav line above the groove"],
        band: false,
        flavours: "No Band in 7/8: drums, bass and chords are in the starter.",
      },
      srs: [{ family: "fam.rhy.odd-grouping", mode: "review-if-due", level: 3 }],
      mistakes: [
        "ear: a rotation of the right grouping: `id.wrong`; 3+3+3 heard in 9/8i: `id.wrong` with the compound/irregular contrast named",
        "modify: 3+3+3 (the right function, the wrong nine): `rubric.unmet`; `setcpm(240/7)` kept: `tempo`; `setcpm(240/8)`: `tempo`; unchanged: `code.unchanged`",
        "Make: the starter (2+2+2+1); 3+2+2; silent accents: `rubric.unmet`",
      ],
      connects: {
        back: "R2.L01 wrote five and heard seven; U13.L04 wrote compound time (6/8, 12/8), the contrast for a nine that is 2+2+2+3, not 3+3+3.",
        forward:
          "R2.L03 keeps six pulses and changes only their grouping, bar by bar; R3 puts 3+3+2 inside an even bar (the tresillo).",
      },
      epr: {
        enjoyment:
          "A groove in seven the learner built from short and long groups, the lopsided drive of prog rock and Balkan dance music, looping without a seam.",
        pace: "One idea: the long group last, in seven and in nine. 9/8i is coded once in one step; the rotations are heard, not written; R2.L03 owns regrouping.",
        return:
          "The Coda says: you can now hear how an odd-meter groove is grouped, and write grooves in 7/8 and 9/8. Next: six pulses that regroup from threes into twos.",
      },
      notes: [
        'The pre-flight ran `setcpm(240/9)` with `drums: s("bd ~ sd ~ bd ~ sd ~ ~")` (✓) and found the lint passes only with `meter: "9/8i"`. The hook is STYLE §8\'s 7/8 example grown into a groove: kick 0 and 4/7, snare 2/7, accents at 0, 2/7, 4/7.',
        "The hook's hi-hat writes STYLE §8's accent pattern with `.velocity(\"1 .5 1 .5 1 .5 .5\")` and its level with `.gain(.5)`: two `.gain()` calls would not multiply, the second replaces the first.",
        "The required rule `grouping-accents` is planned; the Build lands it before the Make can pass, or the author uses the stated fallback.",
      ],
    },
    {
      id: "R2.L03",
      author: "R2b",
      idea: "Six pulses can be heard as two groups of three or as three groups of two. In 6/8 the bar is 3+3; when the chords and the bass regroup one bar into 2+2+2 while the drums keep 3+3, the music seems to shift into 3/4 and back without changing speed. That regrouping of the same six pulses is a hemiola.",
      hook: {
        hear: "A 6/8 soul groove in A minor at 60 dotted quarters a minute: in the first bar the Rhodes and the bass play on the two big beats (3+3); in the second they play three times, every two eighths (2+2+2), while the drums stay in six. Then again.",
        code: 'setcpm(60/2)\n\ndrums: s("bd ~ ~ sd ~ ~")\nhats: s("hh*6").gain(.4)\nchords: chord("<Am7 Dm7>").voicing().struct("<[x ~ ~ x ~ ~] [x ~ x ~ x ~]>").s("rhodes").gain(.6)\nbass: n("<0 3>").struct("<[x ~ ~ x ~ ~] [x ~ x ~ x ~]>").scale("A1:minor").s("fingerbass")',
      },
      key: Am,
      meter: "6/8",
      bpm: 60,
      canDo: ["cd.hear.hemiola"],
      uses: [...BASE, "tb.meter.compound"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Two items: the 6/8 groove with chords and bass on 3+3 every bar, then the hook (bar 2 regrouped 2+2+2).",
        },
        {
          kind: "tap",
          exercise: "tap",
          answer: ["tap"],
          minutes: 1,
          what: 'Feel it first: tap with the chords for four bars, two taps in the 3+3 bars and three in the 2+2+2 bars (ten taps), `target: { track: "chords" }`. Tests: the ten onsets (pass), two taps every bar (fail), three every bar (fail), none (fail).',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: "Read the roll: how many eighths in bar 2 (number: 6, the same as bar 1); bar 2's grouping (choice: 2+2+2 / 3+3 / 3+2+1). The pass text names **hemiola**: the same six pulses, regrouped, with no change of tempo or bar.",
          term: "term.hemiola",
        },
        {
          kind: "ear",
          exercise: "all",
          parts: ["identify"],
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Threes or twos? Four one-bar items in 6/8 over a drum line that keeps 3+3: is the Rhodes grouped in threes (two chords) or in twos (three chords)? `choice` with two options; items fixed.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: 'Two bars of chords, both 3+3 (`struct("x ~ ~ x ~ ~")`). Regroup bar 2 into 2+2+2 and keep bar 1. Graded: `onsets` on `chords` (`perBar: false`, two bars) `contains` [0, 1/2, 1, 4/3, 5/3] `excludes` [3/2]. Passes `struct("<[x ~ ~ x ~ ~] [x ~ x ~ x ~]>")`, `struct("<[x@3 x@3] [x@2 x@2 x@2]>")`, `struct("<[x ~ ~ x ~ ~] [x x x]>")` (three equal steps are the same places), the same on the bass too. Fails: unchanged; both bars 2+2+2 (the right function everywhere: that is 3/4, no hemiola; `rubric.unmet`); `[x ~ x ~ x]` in bar 2 (five steps: 0, 2/5, 4/5); the regrouped bar at `.gain(0)`.',
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Your hemiola: a 6/8 piece over the Band's drums whose chords and bass regroup into twos somewhere and come back to threes.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The band's drums play 6/8 in two big beats. Write chords and a bass that follow them, then regroup one bar in every two or four into three groups of two, and come back. Choose where the hemiola falls: every other bar, or the last bar of a phrase as a cadence.",
        required: {
          rule: "custom",
          label: "Your six pulses regroup: some bars in threes, others in twos",
          why: "`custom` `regrouped` (planned, `TRACK_CUSTOM_RULES`): on a learner line, at least one bar accents 3+3 and at least one 2+2+2 (onsets at 0, 1/2 against 0, 1/3, 2/3 of the bar). The starter (3+3 throughout) fails; 2+2+2 throughout (3/4, the right regrouping everywhere) fails; the regrouped bar silent fails; the hook, a hemiola in bar 4 of four, and one in bar 2 of two pass. FALLBACK while planned: `onsets` `perBar: false` on `chords` over the starter's two bars, as in S5.",
        },
        suggestions: [
          "the bass regroups with the chords (`onsets` on `bass` matching the chords' places)",
          'the hemiola as a cadence: the regrouped bar is the last of the phrase (`regrouped` with `section: "last"`)',
        ],
        band: "band.soul-68",
        tracks: ["drums"],
        flavours:
          "The Band's drums in every flavour keep 3+3; the learner's chords and bass carry the regrouping, so the cross-rhythm is heard against the Band.",
      },
      srs: [{ family: "fam.rhy.meter", mode: "review-if-due", level: 3 }],
      mistakes: [
        "ear: threes for twos: `id.wrong`",
        "modify: both bars regrouped (the right function in the wrong place): `rubric.unmet`; five steps in bar 2: `rubric.unmet`; the bar silent: `rubric.unmet`; unchanged: `code.unchanged`",
        "Make: the starter; 2+2+2 throughout; a silent regrouped bar: `rubric.unmet`",
      ],
      connects: {
        back: "U13.L04 grouped six eighths 3+3 in 6/8 (and its pace note left hemiola out on purpose); U01.L08 played three to a bar. R2.L03 puts the two in one piece.",
        forward:
          "R2.L04 plays the twos and the threes AT ONCE, in two parts: polyrhythm; R2.L05 regroups a steady pulse inside 4/4 (implied metric modulation).",
      },
      epr: {
        enjoyment:
          "A 6/8 soul groove whose chords tip into three-in-a-bar and back while the band keeps swaying, the lift a gospel band gives a phrase before it lands.",
        pace: "One idea: the same six pulses, grouped two ways, one bar after another. Playing both at once is R2.L04's; triplets inside 4/4 (U13.L05) are not revisited.",
        return:
          "The Coda says: you can now hear six pulses regroup from threes into twos, and write it. Next: threes and twos at the same time, in two parts.",
      },
      notes: [
        'Evaluated: `struct("<[x ~ ~ x ~ ~] [x ~ x ~ x ~]>")` plays 0, 1/2 in bar 1 and 1, 4/3, 5/3 in bar 2; the pre-flight\'s `drums: s("<[bd ~ ~ bd ~ ~] [bd ~ bd ~ bd ~]>")` at `setcpm(60/2)` (✓) is the term example.',
        "6/8 is `meter.compound` (implemented). No swing in compound meter (contracts §6.10 item 1).",
        "The required rule `regrouped` is planned; the Build lands it before the Make can pass, or the author uses the stated fallback.",
      ],
    },
    {
      id: "R2.L04",
      author: "R2b",
      idea: "A polyrhythm is two even pulses at once in the same span: three against two puts three even notes in the time of two, and they meet only on the downbeat; four against three does the same with four and three. Heard alone each pulse is simple; together they make a rhythm neither plays.",
      hook: {
        hear: "A slow C minor groove at 80 BPM: the kick and the bass play two even notes a bar, the cowbell and the Rhodes three. They meet on the one and nowhere else, and the bar seems to roll.",
        code: 'setcpm(80/4)\n\nkick: s("bd bd")\nperc: s("cb cb cb").gain(.6)\nbass: n("<0 3>").struct("x x").scale("C2:minor").s("fingerbass")\nchords: chord("<Cm7 Fm7>").voicing().struct("x x x").s("rhodes").gain(.5)',
      },
      key: Cm,
      meter: "4/4",
      bpm: 80,
      canDo: ["cd.code.polyrhythm"],
      uses: [...BASE],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Three items: the two alone, the three alone, both together (the hook).",
        },
        {
          kind: "tap",
          exercise: "tap",
          answer: ["tap"],
          features: ["tap.lanes"],
          minutes: 1.25,
          what: 'Feel it first, with both hands: the left taps the two with the kick, the right the three with the cowbell, four bars at 66 BPM (`lanes: [{ label: "Left hand: the two, with the kick", track: "kick", key: "f" }, { label: "Right hand: the three, with the cowbell", track: "perc", key: "j" }]`, `tap.lanes`). "Nice cup of tea" is shown as a say-it guide (nice: both, cup: three, of: two, tea: three, at 0, 1/3, 1/2, 2/3; "pass the bread and butter" has six syllables, the six places of 4:3). Tests (`{ lanes: [[…], […]] }`): both right (pass), both a little late together (pass), the lanes swapped (fail, `tap.lanes-swapped`), only the left lane (fail), both hands on every place of either pulse (fail), four for three (fail). Never gates (practice). Shipped as two lanes once `tap.lanes` was implemented (Wave 7 integration; the one-lane fallback is gone).',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          what: "Read the roll: where do the two pulses meet (choice: only on the one / on every beat / never); on how many places in a bar does at least one of them play (number: 4: 0, 1/3, 1/2, 2/3). The pass text names **polyrhythm**.",
          term: "term.polyrhythm",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: "The kick plays the two (locked). Write the three on the cowbell, in every bar. Graded: a rubric matcher with `onsets` on `perc` `contains` [0, 1/3, 2/3] `excludes` [1/2, 1/4, 3/4] `perBar` (the three really sounds in EVERY bar the kick does, so taking turns fails) and `onsets` on `kick` `contains` [0, 1/2] `perBar`. Passes `cb*3`, `cb cb cb`, `[cb cb cb]`, `cb@1 cb@1 cb@1`, a softer cowbell. Fails: unchanged; `<cb*3 ~>` (the A6 counterexample: three in alternate bars, never together with the two); `cb*6` (six against two: three to one); `cb*4` (four against two: no polyrhythm); `cb*3` at `.gain(0)`.",
        },
        {
          kind: "ear",
          exercise: "all",
          parts: ["identify"],
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Four items from `fam.rhy.polyrhythm` levels 1–2 (seeded here): 3:2 (the three on top), 2:3 (the two on top), straight (no polyrhythm), 4:3. Answer which.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Your three against two: a groove of your own in which two parts play the two pulses at once for at least four bars, with chords and a bass.",
        },
      ],
      wrapAt: 3,
      make: {
        brief:
          "Make three against two last: two parts, one playing three even notes a bar and one playing two, together for at least four bars. Choose the sounds (drums, bass, chords), a tempo you can feel it at, and if you like add a third part that plays four against the three.",
        required: {
          rule: "polyrhythm",
          label: "Three against two, both at once",
          why: '`polyrhythm` with `a: "perc"`, `b: "kick"`, `ratio: [3, 2]`, `minBars: 4` (planned rule and planned field `polyrhythm.together`): both pulses evenly spaced and audible in the SAME four bars. The starter (the two only) fails; the three and the two taking turns (`<cb*3 ~>` against `<~ bd*2>`, the pre-flight\'s A6) fails; `cb*3` at `.gain(0)` fails; `cb*3` with `bd*2`, `cb cb cb` with `bd ~ bd ~`, and the hook pass. The brief names the lines: the three on `perc`, the two on `kick`.',
        },
        suggestions: [
          "four against three in a third part (`polyrhythm`, `ratio: [4, 3]`, `minBars: 2`)",
          "the bass on the two with the kick (`onsets` on `bass`, `contains` [0, 1/2], `perBar`)",
        ],
        band: false,
        flavours:
          "No Band: both pulses are the learner's, because the rule reads both; a Band's drums would add a third pulse.",
      },
      srs: [{ family: "fam.rhy.polyrhythm", mode: "seed", level: 1 }],
      mistakes: [
        "modify: three in alternate bars (`<cb*3 ~>`: the right three, never at the same time as the two): `rubric.unmet`; `cb*6`: `rubric.unmet`; `cb*4`: `rubric.unmet`; silent: `rubric.unmet`; an edit to the locked kick: `code.edit-outside`; unchanged: `code.unchanged`",
        "ear: 2:3 for 3:2 (which pulse is on top): `id.wrong`",
        "Make: the two only; the two pulses in turns; a silent three: `rubric.unmet`",
      ],
      connects: {
        back: "R2.L03 regrouped six pulses one bar after another; U13.L05 played three in the time of two for a single beat.",
        forward:
          "R2.L05 lets a pattern drift across the bar line (polymeter); RC2 (Clave & Polyrhythm) layers a 3:2 over the clave for four bars or more.",
      },
      epr: {
        enjoyment:
          "A rolling groove where the learner's two parts pull against each other and meet on every downbeat, the cross-rhythm at the heart of Afro-Cuban and West African music.",
        pace: "One idea: two even pulses at once. 4:3 is heard in the ear step and offered as a suggestion; the two-hand tap is the feel step, never graded; polymeter waits for R2.L05.",
        return:
          "The Coda says: you can now play three against two, and four against three (milestone: You can play three against two). Next: two patterns of different lengths that drift apart and meet again.",
      },
      notes: [
        'Evaluated: `perc: s("<cb*3 ~>")` plays 0, 1/3, 2/3 in bar 1 and nothing in bar 2; against `<~ bd*2>` the two pulses never sound in the same bar. The pre-flight\'s grader passed it (`poly-disjoint-bars: ok=true`); the planned `polyrhythm.together` field and the S5 `onsets perBar` pair both fail it.',
        'The hook\'s `kick: s("bd bd")` is a half-note pulse (0, 1/2) against the three (0, 1/3, 2/3): four places a bar, meeting only on 0.',
        'The required rule `polyrhythm` and its `minBars` field are planned (`PLANNED.rubricRules`, `polyrhythm.together`); the two-lane tap is `tap.lanes` (implemented). ms.25 ("You can play three against two") fires on this lesson.',
      ],
    },
    {
      id: "R2.L05",
      author: "R2c",
      idea: "A pattern of three steps played at four steps a bar does not fit the bar: it crosses the bar line, drifts, and lines up with it again every three bars. That is a polymeter, `{bd ~ ~}%4` in mini-notation. Regrouping a steady pulse does something related: twelve even notes heard in fours, then in twos, make the beat seem to speed up while the bar stays exactly as long. That is a metric modulation, implied, with no change of tempo.",
      hook: {
        hear: "A D minor groove at 100 BPM: the snare and hi-hats keep 4/4, the kick and the bass repeat a three-step figure at four steps a bar, so they land somewhere new each bar and meet beat 1 together again every third bar.",
        code: 'setcpm(100/4)\n\nkick: s("{bd ~ ~}%4")\nsnare: s("~ sd ~ sd")\nhats: s("hh*8").gain(.4)\nbass: n("{0 ~ 4}%4").scale("D2:minor").s("fingerbass")\nchords: chord("Dm7").voicing().struct("x ~ ~ ~").s("rhodes").gain(.5)',
      },
      key: Dm,
      meter: "4/4",
      bpm: 100,
      canDo: ["cd.code.polymeter"],
      uses: [...BASE, "tb.mini.polymeter"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          what: "Two six-bar takes. Mark the kick on 1 and 3, then count its return to the downbeat in the drifting take.",
        },
        {
          kind: "tap",
          exercise: "tap",
          answer: ["tap"],
          minutes: 1,
          what: "Feel it first: tap with the kick for six bars (eight taps: 0, 3/4, 3/2, 9/4 of each three bars), the bar's beat 1 marked on screen. Tests: the drifting kick (pass), on 1 and 3 every bar (fail), every beat (fail), none (fail).",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: "Read three bars on the roll: after how many bars does the kick land on beat 1 again (number: 3); why (choice: three steps at four a bar repeat every three bars / the kick slows down / the bar gets longer). The pass text names **polymeter** and shows `polymeterPeriodBars(3, 4)` in words.",
          term: "term.polymeter",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: 'The kick plays `"bd ~ ~ ~"` (the bar). Make it a three-step cycle at four steps a bar. Graded: `onsets` on `kick` (`perBar: false`, three bars) `contains` [0, 3/4, 3/2, 9/4] `excludes` [1, 2]. Passes `{bd ~ ~}%4`, `{[bd] ~ ~}%4`, the three bars written out (`<[bd ~ ~ bd] [~ ~ bd ~] [~ bd ~ ~]>`), and `{bd ~ ~}%4` with `.gain(.8)`. Fails: unchanged; `{bd ~ ~ ~}%4` (the right function: a four-step cycle at four a bar IS the bar); `{bd ~ ~}%3` (three at three a bar: the bar again); `{bd ~ ~}` without `%` (Strudel steps it by its own length: every bar the same); `{bd ~ ~}%4` at `.gain(0)`.',
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          what: 'Implied metric modulation, by ear: hats play twelve even notes a bar (`hh*12`); the kick groups them in threes for a bar (four beats) and then in twos (six beats: `s("<[bd ~ ~]*4 [bd ~]*6>")`). What changed? (choice: the beat seems faster, the bar is just as long / the tempo went up / the bar got shorter). The pass text names **metric modulation** and says the tempo line never changed. Never graded.',
          term: "term.metric-modulation",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Your drift: a groove in which one part repeats a cycle that is not a bar long while another keeps the bar, and they meet again.",
        },
      ],
      wrapAt: 3,
      make: {
        brief:
          "Keep the bar with the snare and hi-hats, then give the kick, the bass or a melody a cycle that is not a bar long, `{…}%4` with three or five steps, or `%8` with six, so it drifts across the bar line and lands on the one together with the bar again a few bars later.",
        required: {
          rule: "custom",
          label: "One part drifts across the bar and meets it again",
          why: '`custom` `polymeter-cycle` (planned, `TRACK_CUSTOM_RULES`) with `a` the drifting line and `b: "snare"`: `a` repeats a cycle whose length is not a bar and lines up with the bar again after its period (`polymeterPeriodBars`; at least 2 bars), while `b` keeps the bar. The starter (`bd ~ ~ ~`) fails; `{bd ~ ~ ~}%4` fails (the right function, period one bar); `{bd ~ ~}%3` fails; `{bd ~ ~}%4` (period 3), `{bd ~ ~ ~ ~}%4` (period 5) and `n("{0 2 4}%4")` on the bass pass. FALLBACK while planned: `custom` `bars-differ` on `a` (`min: 2`, implemented) with `alsoUses: ["tb.mini.polymeter"]`, which fails a one-bar cycle and a silent line but cannot tell a drift from a written-out variation.',
        },
        suggestions: [
          'the bass drifts with the kick (`polymeter-cycle` with `a: "bass"`)',
          'a melody of five notes at four a bar over the drift (`n("{0 2 4 2 1}%4")`)',
        ],
        band: false,
        flavours:
          "No Band: the line that keeps the bar and the line that drifts are both the learner's, because the rule reads both.",
      },
      srs: [{ family: "fam.rhy.polyrhythm", mode: "review-if-due", level: 4 }],
      mistakes: [
        "modify: `{bd ~ ~ ~}%4` (period one bar): `rubric.unmet`; `{bd ~ ~}%3`: `rubric.unmet`; `{bd ~ ~}`: `rubric.unmet`; silent: `rubric.unmet`; unchanged: `code.unchanged`",
        'compare: never graded; a wrong pick ("the tempo went up") gets the bar\'s length in seconds before and after (the same)',
        "Make: the starter; a one-bar cycle; a silent drifting line: `rubric.unmet`",
      ],
      connects: {
        back: "R2.L04 played two pulses at once inside one bar; R2.L03 regrouped six pulses bar by bar; U01.L04 wrote groups inside a bar with `[ ]`.",
        forward:
          "R3 builds the clave, tresillo and Euclidean rhythms on the same idea of pulses grouped unevenly; RC2 layers a 3:2 over the clave.",
      },
      epr: {
        enjoyment:
          "A groove whose kick and bass slide across the bar line and click back into place every few bars, the hypnotic drift of minimalist and electronic music, built from one bracket.",
        pace: "One idea: a cycle that is not a bar long. `{ }%n` is the one new tool; the implied metric modulation is heard once in a comparison step and named, never coded or graded; 5:4 waits for the drill.",
        return:
          "The Coda says: you can now write two parts that drift apart and meet again, and hear a beat change speed while the bar stays the same. Next: the clave, three and two over two bars.",
      },
      notes: [
        'Evaluated: `kick: s("{bd ~ ~}%4")` plays 0, 3/4, 3/2, 9/4, 3, 15/4 over four bars (the pre-flight\'s ✓); `{bd ~ ~ ~}%4` and `{bd ~ ~}` play 0, 1, 2, 3 (every bar the same); the hook\'s `n("{0 ~ 4}%4")` plays D at 0, A at 1/2, D at 3/4, A at 5/4, … (a three-step figure with a rest).',
        'The term example of `term.metric-modulation` was corrected in this spec: the old `kick: s("<[bd ~ bd ~] [bd ~ ~ bd ~ ~]>")` plays 0 and 1/2 in BOTH bars (no regrouping heard); the new `kick: s("<[bd ~ ~]*4 [bd ~]*6>")` over `hh*12` plays every quarter, then every sixth of the bar.',
        "`polymeter()` and `pm()` are not substitutes for `{ }%n` (they time differently, AUTHORING §20.5) and are uncatalogued. The required rule `polymeter-cycle` is planned; the Build lands it before the Make can pass, or the author uses the stated fallback.",
      ],
    },
  ],
  capstones: [],
};
