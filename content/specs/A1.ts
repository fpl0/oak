// A1 Sound Design: the spec (rendered to content/specs/A1.md by `bun scripts/content/spec.ts`). A1.L01–L04 are the
// side lessons of Wave 5 (open after U03.L02); A1.L05–L07 (grit, movement, FM) open after U09.CP and were added in
// the Wave 7 Foundation by spec-A, with the pre-flight settled by the content lead (A1.L07 requires FM and only
// compares the supersaw). Every superdough fact quoted for A1.L05–L07 was read from
// node_modules/superdough@1.3.0 (superdough.mjs, helpers.mjs, worklets.mjs, synth.mjs, sampler.mjs) and every
// level claim computed by running the waveshaper and the bit crusher on a sine.
// Every hook was evaluated with headless Strudel and linted at its lesson; every superdough default quoted
// below was read from node_modules/superdough (synth.mjs, helpers.mjs, superdough.mjs, superdoughoutput.mjs).
// A1.L01 is the exemplar, written and passing with the real grader (content/advanced/A1/L01).
import type { UnitSpec } from "./types.ts";

const C = { tonic: "C", mode: "major" } as const;
const BPM = 100;
const T = `setcpm(${BPM}/4)\n\n`;

/**
 * What every A1 side lesson may use: only what U03.L02 guarantees in every legal order (contracts §3.1 rule
 * 10). No `ebass`, no `,` inside mini-notation (U04.L03), no `.add()`, no chords by name.
 */
const BASE = [
  "tb.setcpm",
  "tb.label",
  "tb.mini.seq",
  "tb.mini.rest",
  "tb.mini.sub",
  "tb.mini.alt",
  "tb.mini.repeat",
  "tb.gain",
  "tb.s",
  "tb.s.pitched",
  "tb.n",
  "tb.scale",
  "scale.major",
  "tb.note",
  "tb.note.names",
  "snd.drum.bd",
  "snd.drum.sd",
  "snd.drum.hh",
  "snd.wave.sine",
  "snd.wave.triangle",
  "snd.wave.square",
  "snd.wave.sawtooth",
] as const;
/** What A1.L01 unlocks; A1.L02–L04 follow it in every legal order (a track's lessons are in order). */
const L01 = ["tb.scope", "tb.partials"] as const;
const L02 = ["tb.lpf", "tb.hpf", "tb.bpf", "tb.lpq", "tb.lpenv"] as const;
/** What A1.L03 and A1.L04 unlock: every A1.L05–L07 learner has them (the track's order). */
const L04 = [
  "tb.adsr",
  "tb.room",
  "tb.roomsize",
  "tb.delay",
  "tb.delaytime",
  "tb.delayfeedback",
  "tb.orbit",
] as const;
/** A1.L05's, A1.L06's and A1.L07's own unlocks (contracts §3.2). */
const L05 = ["tb.distort", "tb.crush", "tb.coarse", "tb.distorttype"] as const;
const L06 = ["tb.vib", "tb.phaser", "tb.tremolo", "tb.lpmod"] as const;
const L07 = ["tb.fm", "tb.unison", "tb.pw", "snd.wave.supersaw", "snd.wave.pulse"] as const;

/** The A1 loop: the learner's kind of loop (C1's shape), over the Band's chords C | F. */
const DRUMS = 'kick: s("bd ~ bd ~")\nsnare: s("~ sd ~ sd")\nhats: s("hh*8").gain(.5)';
const BASS = 'bass: note("<[c2 ~ c2 g1] [f1 ~ f1 c2]>")';
const RIFF = 'mel: n("<[4 4 2 4 ~ 2 0 ~] [5 5 3 5 ~ 3 0 ~]>").scale("C4:major")';
const loop = (bass: string, riff: string, drums = DRUMS) => `${T}${drums}\n${BASS}${bass}\n${RIFF}${riff}`;
/** The A1 loop as A1.L04 left it: a plucked, filtered bass, the riff on a square with echoes on its own orbit. */
const PLACED_SNARE = 'snare: s("~ sd ~ sd").room(.5).roomsize(6)';
const PLACED_BASS = `${BASS}.s("sawtooth").lpf(500).decay(.2).sustain(0)`;
const PLACED_RIFF = `${RIFF}.s("square").lpf(2000).delay(.4).delaytime(.3).delayfeedback(.4).orbit(2)`;
const placed = (bass: string, riff: string, hats = "") =>
  `${T}kick: s("bd ~ bd ~")\n${PLACED_SNARE}\nhats: s("hh*8").gain(.5)${hats}\n${PLACED_BASS}${bass}\n${PLACED_RIFF}${riff}`;

export const A1: UnitSpec = {
  unit: "A1",
  title: "Sound Design",
  summary:
    "Four optional side lessons on the sound of the learner's own loop. They open once U03.L02 is done (contracts §2.6, §4.3) and may be taken on any day after it, at any point of the course; they never gate anything and nothing in the core waits for them. Each is one session's New block within §9.2 and each starts from the same loop, the A1 loop: kick, snare, hats, a bass in note names and a two-bar riff in degrees over the Band's chords, the shape of the learner's C1 loop. A1.L01 gives its bass and riff waves with harmonics (and shows the waves on Oak's scope), A1.L02 filters them, A1.L03 shapes each note in time, A1.L04 puts the parts in a room and gives the riff echoes in time. By the end of A1.L04 the loop the learner started with sounds like a record. In order inside the track (A1.L02 opens after A1.L01, and so on, wave5.md §5.1); each lesson counts 1 in track A, a streak day and 1 in the pace estimate (§9.6), never in the core map. A1.L05–L07 (Wave 7) are track lessons, not side lessons: they open after U09.CP, follow A1.L04 in the track's order and lead into A2. They take the same loop further: grit (saturation and bit reduction, A1.L05), movement (a slow wave that moves the pitch, the cutoff, the level or a phaser, A1.L06) and a richer source (FM, A1.L07, with the supersaw heard beside it). Each is heard first as a before and after on a part of the loop and ends with the learner's loop sounding like a record they would replay.",
  conventions: [
    "Written for the learner at the gate. A side lesson is judged at the earliest point it can be taken, just after U03.L02 (AUTHORING §18.5): tools in every legal order are U03.L02's (labels, `setcpm`, mini-notation without `,`, `.gain()`, `s`, `note` with names and accidentals, `n` with `.scale()`, the drums, the four waves, `.room()`, `.clip()`) plus what A1 itself unlocks (`tb.scope` and `tb.partials` from A1.L01, the filters from A1.L02, `tb.adsr` from A1.L03); terms through `laterTerms`; singing, if any, on numbers. A learner at U11 reads the same lesson, so nothing in it may look backward at their level either: no chords by name, no numerals, no minor, no `arrange()`, no `.add()`, no `,` inside mini-notation (U04.L03; stack lines with labels), no `ebass` (C1.S1 or U03.L03; the bass is a synth wave). `.lpf()` is A1.L02's own alternative site (contracts §3.1 rule 11), so A1.L01 never uses it and A1.L02–L04 do.",
    'The A1 loop, in C major at 100 BPM, over `band.two-chord-vamp` with `tracks: ["chords"]` (I | IV, C | F): `kick: s("bd ~ bd ~")`, `snare: s("~ sd ~ sd")`, `hats: s("hh*8").gain(.5)`, `bass: note("<[c2 ~ c2 g1] [f1 ~ f1 c2]>")` (root, root, the 5th below) and `mel: n("<[4 4 2 4 ~ 2 0 ~] [5 5 3 5 ~ 3 0 ~]>").scale("C4:major")` (G G E G – E C – | A A F A – F C –: every note on a beat is in the Band\'s chord). Each lesson\'s Make starts from the loop as the previous lesson leaves it (A1.L01: on sines; A1.L02: sawtooth bass and square riff, unfiltered; A1.L03: filtered; A1.L04: shaped and dry), and its brief invites the learner to paste a loop of their own instead: the rubric reads only what the lesson taught, so any loop with a bass and a tune works.',
    'Today describes the offer in one sentence (wave5.md §5.1; the session engineer\'s chip and the Coda\'s "one more" use it): "Optional side lesson, about 15 minutes: {title}. {offer}" with the offer line each lesson\'s notes give. Never "required", never a count of side lessons left, never shown on a checkpoint or capstone day or during a return warm-up. Example: "Optional side lesson, about 15 minutes: Waves & Harmonics. Hear why a sawtooth bass sounds bigger than a sine, and give your loop\'s bass and riff their colour."',
    "Oak's scope panel. `.scope()` at the end of a line (unlocked by A1.L01) opens the panel and draws the master bus's wave (contracts §3.1 rule 9; the grader stubs it to identity). That works today, so every step that shows a wave writes `.scope()` in its code. A step may also open the panel itself (`initialPanels: [\"scope\"]`, feature `panel.wave5`) and draw a probe beside the sound (`ui.probe`, feature `step.probe`: `harmonics` needs `tb.partials`, `filter` needs `tb.lpf`, `envelope` needs `tb.adsr`); both are PLANNED until the lesson host and the Workbench list them, so a step that needs them says so in `features` and keeps working with `.scope()` alone. The spectrum panel (`.fscope()`, `\"spectrum\"`) is `tb.fscope`, A2.L01's: no A1 lesson opens it; A1.L01's harmonics are the `harmonics` probe and the scope's measured harmonic levels (wave5.md §3.4).",
    "Only controls the S3 audibility harness marks audible are taught or required (packages/strudel/audibility.json, contracts §3.1 rule 7): `tb.partials`, `tb.lpf`, `tb.hpf`, `tb.bpf`, `tb.lpq`, `tb.lpenv` (with `lpa lpd lps lpr`), `tb.adsr`, `tb.room`, `tb.roomsize`, `tb.delay`, `tb.delaytime`, `tb.delayfeedback`, `tb.orbit` are all `true`. `tb.scope` is a view, not a control (`audible: false`); content:check lists it as pending in check 10 until that check exempts view rows. The silent no-ops (`leslie`, `lrate`, `lsize`, `amp`, `squiz`, `triode`, `ring`) never appear.",
    "Superdough facts the lessons rest on (read from the installed package; the sound engineer pins them in `@oak/strudel/probes`): `.partials([…])` builds the wave from its list, one entry per harmonic from the first, each multiplying the wave's own level (sawtooth 1/n, square odd 1/n, triangle odd 1/n²), and does nothing on `sine`; `s(\"user\")` is not in Oak's toolbox. The low-pass filter is a 12 dB/octave biquad, Q 1 unless `.lpq()` sets it. `.lpenv(n)` opens the cutoff n octaves above `.lpf()` on each note with the filter envelope's defaults attack 0.005 s, decay 0.14 s, sustain 0, release 0.1 s (a pluck). A synth note with no envelope control set uses attack 0.001, decay 0.05, sustain 0.6, release 0.01; set only `.decay()` and the sustain falls to nothing (a pluck); set only `.attack()` or only `.release()` and the sustain is 1. `.delaytime()` is in seconds (at 100 BPM a beat is 0.6, an eighth 0.3, three quarters of a beat 0.45); left out, it is 3/16 of a bar, which at 100 BPM is 0.45; `.delayfeedback()` defaults to 0.5 and is capped at 0.98. `.roomsize()` is the reverb's length, about 2 when left out. Every orbit has ONE reverb and ONE delay: `.room()` and `.delay()` are each part's send, but the room size, delay time and feedback are the orbit's, set by whichever note wrote them last; `.orbit(2)` gives a part its own.",
    'Grading. A sound cannot be graded by its notes, so the "match this sound" steps use the `controls` matcher (PLANNED: `{ m: "controls", track, controls: [{ control, scale, tol }] }`, AUTHORING §18.5): `lpf`, `roomsize` on a `log` scale in octaves (tol 0.5 = within half an octave), `lpq`, `lpenv`, `attack`, `decay`, `sustain`, `release`, `delaytime`, `delayfeedback` on a `linear` scale, `orbit` and `s` `exact`. Until the grader lists it, an author grades the same step as A1.L01 S5 does, which content CI accepts today: an `events` match on the notes (they must not change) plus an `arg-matches` constraint on the control\'s argument (a regex over the number, generous enough for equivalent spellings), with the feedback override naming the control; switch to `controls` when it lands. The Makes require one `uses` rule (implemented) on the lesson\'s new tool; `sounds`, `tracks` and other `uses` rules are suggestions. Ear steps draw on `fam.snd.params` (seeded by A1.L02; levels 1 cutoff, 2 resonance, 3 attack and release (A1.L03), 4 room and delay (A1.L04), 5 two changes).',
    'Terms (eight, all in content/terms.ts): "frequency" and "harmonic series" (A1.L01), "filter", "cutoff" and "resonance" (A1.L02), "envelope" (A1.L03), "delay" and "feedback" (A1.L04). "Waveform", "timbre", "reverb" and "octave" are the learner\'s already (U00–U02). Words that wait: "spectrum" (A2.L01), "LFO" and "modulation" (A1.L06), "saturation" (A1.L05), "mix" as a term (A2.L05), "attack" and friends are plain English until A1.L03 names the envelope. Hertz are taught as "times a second" first.',
    "Scaffolds: roll on where notes matter, staff off (a sound lesson; the U03–U04 rule of at most two of roll, staff and keyboard holds). No singing step: these are sound lessons, and a learner at U03 sings on numbers only. Flavours change nothing here: the learner's synth sounds are the point, and the Band's chords carry the flavour's sound.",
    "A1.L05–L07 (Wave 7): written for the learner at their gate, U09.CP with A1.L01–L04 behind them (AUTHORING §20.1). Tools in every legal order: everything A1.L01–L04 unlocks, plus the core through U09.CP: chords by name with `.voicing()` (U05.L09), stacks with `,` (U04.L03), `ebass` and `.lpf()` (C1.S1 or U03.L03), `arrange()` and section consts (U09). Not yet: minor keys and `strings` (U10), dominant sevenths, the blues, `crunch` and `.swingBy()` (U11), sevenths by name (U12), `.pan()` (U14.L06 or A2.L05), `.late()` (U13.L01). A learner at session 185 reads the same lessons, so none of them calls a core idea new. They are track lessons (no `side` flag): they count in track A, appear on the Oak's A branch and are offered by the planner like any track lesson (wave7.md §5).",
    'A1.L05–L07 keep the A1 loop, as A1.L04 left it (a plucked, filtered sawtooth bass; the riff on a square with echoes on orbit 2; the snare in a big room), in C major at 100 BPM over `band.two-chord-vamp` with `tracks: ["chords"]`. A1.L06 and A1.L07 add a held line (`pad:` or a long-note lead) because movement and FM are heard on notes that last. Each graded step is a before and after on one part of that loop; each Make starts from it and invites the learner\'s own loop instead (their C3 verse, a Studio sketch): the required rule reads any line.',
    "Only controls the audibility harness marks audible (packages/strudel/audibility.json: `tb.distort`, `tb.crush`, `tb.coarse`, `tb.distorttype`, `tb.vib`, `tb.phaser`, `tb.tremolo`, `tb.lpmod`, `tb.fm`, `tb.unison`, `tb.pw` are all `true`), and each at a value that is heard. The harness proved one value per control (`distort` 2, `crush` 4, `coarse` 8, `vib` 6, `phaser` 4, `tremolosync` 4, `lprate` 2 over `.lpf(500)`, `fm` 4, `unison` 5, `pw` .2); the thresholds below are computed (spec-A ran superdough's own curves on a sine): `.distort(x)` shapes with k = e^x − 1, so .25 adds harmonics at about −37 dB, .5 at −30 dB, 1 at −23 dB and 2 at −16 dB of the sound (on a sine at a third of full scale), and it also makes the part louder (+3 dB at .5, +6 dB at 1, +9 dB at 2: compare at equal loudness); `.crush(b)` rounds every sample to 2^(b−1) steps a side, so 16 bits is −87 dB (nothing heard), 8 bits −39 dB (barely), 6 bits −27 dB, 4 bits −16 dB: fewer bits, more grit; `.coarse(n)` holds every n-th sample, so `.coarse(1)` changes nothing.",
    "Superdough facts for A1.L05–L07 (read from superdough@1.3.0): `.vib(hz)` wobbles the pitch hz times a second by `.vibmod(st)` semitones each way (default .5 when only `.vib()` is set; `.vibmod(0)` is no vibrato), on synths, samples and the soundfont instruments alike. `.phaser(hz)` sweeps a notch filter hz times a second (depth .75 unless set). `.tremolosync(n)` dips the level n times a bar, `.tremolodepth(x)` how far (default 1, all the way). `.lprate(hz)` and `.lpdepth(x)` move the low-pass cutoff (depth 1 = up and down by the cutoff itself) and need `.lpf()` on the line: without a cutoff they do nothing. `.fm(i)` sets how far a second sine bends the note's pitch (0: none) and `.fmh(r)` that sine's speed as a multiple of the note's (default 1); FM works on the synth waves only (`sine`, `triangle`, `square`, `sawtooth`, `supersaw`, `pulse`): on `piano`, `rhodes` or any sample it does nothing (sampler.mjs and the soundfont loader never call it). Whole-number ratios put the new partials on the harmonic series (bright, brassy at 1, hollow at 2); others (1.41, 3.5) put them between the harmonics: a bell or a clang. `s(\"supersaw\")` is already five detuned saws (unison 5, detune .18, spread .6 by default): `.detune(0)` puts the five saws on one pitch, so they stop beating and the sound turns narrow and still; `.detune(.4)` spreads them further and it gets wider.",
    'Grading A1.L05–L07 (the corrections-pass standard, AUTHORING §20.2). "Match this sound" steps use the `controls` matcher (implemented) on the line, with the notes held by an `events` match. The Makes require the corrections rule `control-set` (implemented) on what is heard, never a bare `uses`. Grader requests (apiNotes): (1) `SOUND_CONTROL_KEYS` (packages/grader/src/normalize/hap.ts) lacks `vib`, `vibmod`, `phaserrate`, `phaserdepth`, `tremolosync`, `tremolodepth`, `lprate`, `lpdepth`, `fmi`, `fmh`, `unison`, `detune`, `spread`, `pw`, `postgain`, `compressor`, `begin`, `end`, `speed`, `duckorbit`, `duckdepth`: until they are added, `control-set` and `controls` cannot see A1.L06–L07\'s controls (`distort`, `crush`, `coarse` are there today). (2) `control-set` gains `anyOf: [{ control, above?, below?, not? }]` (one of these controls heard) and `below` (for `crush`, where fewer is more), and judges each control with its silencers: `vib` with `vibmod` 0, `phaserrate` with `phaserdepth` 0, `tremolosync` with `tremolodepth` 0, `lprate` without a cutoff or with `lpdepth` 0, `fmi` on a sound that is not a synth wave, any control on a line at `.gain(0)` or masked (decision 71). Each silencer is pinned below as a WRONG ANSWER THAT USES THE RIGHT FUNCTION.',
    'Terms: "saturation" and "bitcrusher" (A1.L05), "vibrato" and "LFO" (A1.L06), "FM synthesis" and "detune" (A1.L07), all in content/terms.ts. "Grit", "lo-fi", "wobble", "sweep", "bell", "wide" stay plain English. Words that wait: "spectrum" (A2.L01; A1.L05–L07 show waves with `.scope()` only), "register" (A2.L01), "mix" and "compression" (A2.L05), "sample" (A2.L04: a soundfont instrument is "a recorded instrument").',
    "Ear steps: `fam.snd.params` covers cutoff, resonance, envelope and space (A1.L02–L04), not grit, movement or FM, so A1.L05–L07 ask with a fixed `identify` item each (tests in the lesson) and review `fam.snd.params` level 5 (two changes) when due. The planned deck `deck.snd.controls` (content/decks/planned.ts) deals its grit, movement and FM cards from these lessons once the drills engine writes it; until then the lessons list no deck.",
  ],
  lessons: [
    {
      id: "A1.L01",
      author: "spec-A1",
      idea: "Every pitched note is a stack of sine waves at 1, 2, 3, 4 … times its frequency, the harmonic series, and a wave's colour is which harmonics it has and how loud: a sine only the first, a square and a triangle the odd ones, a sawtooth all of them. `.scope()` shows the shape; `.partials([…])` chooses the harmonics.",
      hook: {
        hear: "The A1 loop twice within 20 seconds: bass and riff on sines (thin, far away), then the same notes with the bass on a six-harmonic sawtooth and the riff on a square (full, close).",
        code: loop(
          '.s("sawtooth").partials([1, 1, 1, 1, 1, 1])',
          '.s("square").partials([1, 1, 1, 1, 1]).gain(.8)',
        ),
      },
      key: C,
      meter: "4/4",
      bpm: BPM,
      canDo: ["cd.code.harmonics"],
      uses: [...BASE, ...L01, "tb.note.accidentals"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Hear the bass and riff on sines, change only the bass to a sawtooth, then change the riff to a square. Same notes and levels across all three takes.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: 'One c3 on each wave in turn, a bar each (`.s("<sine triangle square sawtooth>")`): which bar will sound the brightest? (`choose`: the sawtooth)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: "The same four bars with `.scope()`: which bar draws a smooth, round curve (number: 1); which wave climbs slowly and drops straight down (choice: sawtooth). Pass text names each wave by its shape.",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: 'Bar 1: a2 on a sawtooth; bar 2: a2 a3 e4 a4 c#5 e5 on a sine with `.scope()`, the first six harmonics of a2 on the nearest keys (110, 220, 330, 440, 550, 660 Hz; e4 is 329.6, c#5 554.4, e5 659.3). a2 repeats 110 times a second: how many times does a3? (number: 220); how do the six notes climb? (choice: "each adds about another 110").',
          term: "term.frequency",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: 'Build a sawtooth: the riff over the drums on `.s("sawtooth").partials([1, ⟪0, 0, 0⟫])` (sounds like a sine) → `[1, 1, 1, 1]`. Graded: `events` (absolute, `tracks: ["mel"]`: the notes do not change) + `arg-matches` on `partials` argument 0 (four 1s, trailing 0s allowed) + edit-only-regions. Equivalent: `[1,1,1,1]`.',
          term: "term.harmonic-series",
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Odd ones only: the A1 bass line on a square, heard without the code. Sine (harmonic 1 only), square (the odd harmonics) or sawtooth (every one)? Hint 3 replays it at 0.75.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Voice your loop: the A1 loop on sines; give the bass and the riff waves with harmonics and choose at least one part's harmonics with `.partials()`.",
        },
      ],
      wrapAt: 5,
      make: {
        brief:
          "Your kind of loop, with the bass and the riff on a sine. Give each a wave with harmonics, and choose the harmonics of at least one with `.partials()`: a full bass under a riff that cuts through. Add `.scope()` to a line to see it.",
        required: {
          rule: "custom",
          label: "One part's harmonics chosen with .partials()",
          why: '`custom` `control-set` `{ control: "partials", above: 1, call: "partials" }` (carry f4, Wave 7: the bare `uses` `tb.partials` passed `.partials([1])`, a plain sine): two harmonics or more, heard. The starter (all sines) fails; so does a loop that only swaps the waves. The brief and hint 2 say `.partials()` works on a sawtooth, square or triangle (on a sine it changes nothing).',
        },
        suggestions: [
          'a part on a wave with harmonics (`sounds`, `anyOf: ["snd.wave.sawtooth", "snd.wave.square", "snd.wave.triangle"]`)',
          'drums, a bass and a riff (`tracks`, `min: 3`, `roles: ["drums", "bass", "melody"]`)',
        ],
        band: "band.two-chord-vamp",
        tracks: ["chords"],
        flavours: "No sound swaps: the waves are the lesson. The Band's chords carry the flavour.",
      },
      srs: [],
      mistakes: [
        "S5: harmonic 4 left off (`[1, 1, 1, 0]`): `code.arg-mismatch`, overridden to say four 1s",
        "S5: the sawtooth's own levels written in (`[1, .5, .33, .25]`, which makes harmonics 2–4 quieter twice over): `code.arg-mismatch`",
        "S5: the riff's notes changed: `code.edit-outside` (and `melody.wrong-degree`, overridden with numbers: before U03.L08 the catalog text names syllables)",
        "S5 unchanged: `code.unchanged`",
        "S6: sawtooth or sine for the square: `id.wrong`, overridden to name the odd harmonics",
        'Make starter, and new waves without `.partials()`: `rubric.unmet` ("{label}: not yet.")',
      ],
      connects: {
        back: 'U02.L06 named the four waves ("waveform") by ear; U02.L01 heard the octave as the same note higher; U03.L02 wrote the riff in degrees.',
        forward:
          "A1.L02 takes the harmonics away again, gradually: a filter keeps the low ones and cuts the rest, which is how the raw sawtooth bass of this Make becomes a record's bass.",
      },
      epr: {
        enjoyment:
          "The learner's own kind of loop goes from a thin sine demo to a full bass and a riff with an edge, with harmonics they picked, and they can see each wave move on the scope while it plays.",
        pace: "One idea: a sound is a stack of harmonics and its colour is the mix. Filters, envelopes and effects wait for A1.L02–L04; the spectrum panel waits for A2.L01; hertz appear only as times a second.",
        return:
          "The Coda says: you can see a wave's shape, hear its harmonics and choose them with `.partials()`. Next, whenever you like: A1.L02 filters, which turn a raw sawtooth into a record's bass.",
      },
      notes: [
        'Today offer: "Hear why a sawtooth bass sounds bigger than a sine, and give your loop\'s bass and riff their colour."',
        "The exemplar: content/advanced/A1/L01 passes every content-CI section with the real grader (check 10 lists `tb.scope` as pending: a view row the audibility harness cannot prove). Evaluated: the hook's events carry `partials: [1, 1, 1, 1, 1, 1]` on the bass and `[1, 1, 1, 1, 1]` on the square riff; `.scope()` lints at A1.L01 and is identity in the grader realm.",
        'Build upgrades, not required to ship: open the panel from S3–S5 with `initialPanels: ["scope"]` (feature `panel.wave5`) and draw the `harmonics` probe beside S4 and S5 (`ui.probe: { kind: "harmonics", track: "mel" }`, feature `step.probe`) once the lesson host lists them; until then the learner\'s `.scope()` opens the panel. S5 moves to the `controls` matcher only if it can compare a list (it cannot today: `partials` stays `arg-matches`).',
        "Physics, checked: a2 = 110 Hz and its harmonics 220, 330, 440, 550, 660 sound as a3, ≈e4, a4, ≈c#5, ≈e5 (14 cents high at c#5); a square has harmonics 1, 3, 5 … at 1/n, a triangle 1, 3, 5 … at 1/n², a sawtooth every one at 1/n. A bass with harmonics carries on small speakers because the ear hears the low note through the harmonics above it.",
      ],
    },
    {
      id: "A1.L02",
      author: "A1",
      idea: "A low-pass filter lets a sound's low harmonics through and takes away those above its cutoff: lower the cutoff and the sound gets darker (`.lpf()`; `.hpf()` takes the lows away instead, `.bpf()` keeps a band). Resonance (`.lpq()`) adds a ringing peak at the cutoff, and a filter envelope (`.lpenv()` with `.lpa() .lpd() .lps() .lpr()`) moves the cutoff on every note: the pluck of a synth riff.",
      hook: {
        hear: "The A1 loop as A1.L01 left it (a raw sawtooth bass, a bright riff), then with the bass under `.lpf(400).lpq(4)` and the riff plucked by a filter envelope; both within the first 20 seconds.",
        code: loop('.s("sawtooth").lpf(400).lpq(4)', '.s("sawtooth").lpf(300).lpenv(4).lpd(.2).gain(.8)'),
      },
      key: C,
      meter: "4/4",
      bpm: BPM,
      canDo: ["cd.code.filters"],
      uses: [...BASE, ...L01, ...L02],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Hear two raw sawtooths, then change the bass cutoff and resonance. Keep the bass there as the riff gains a filter envelope.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: 'The riff on a sawtooth with `.lpf("<4000 2000 1000 500>")`, a bar each: what happens bar by bar? (`choose`: it gets darker / it gets quieter but keeps its colour / it gets higher)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          features: ["step.probe"],
          what: 'The same with `.scope()` and the `filter` probe (`ui.probe: { kind: "filter", track: "mel" }`; without the probe the scope alone shows the wave smoothing out): which harmonics go first as the cutoff falls (choice: the highest); the riff\'s G4 is about 392 Hz, so with `.lpf(1000)` how many of its harmonics sit below the cutoff? (number: 2: 392 and 784; 1176 is above).',
          term: ["term.filter", "term.cutoff"],
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          features: ["step.probe"],
          what: "Match this bass: the target (audible only) is the A1 bass on a sawtooth with `.lpf(400)`; the starter has `.lpf(⟪4000⟫)`. Graded: `controls` on `bass`, `lpf` `log` tol 0.5 (PLANNED; until then `events` on the notes + `arg-matches` on `lpf` argument 0 accepting 280–570, i.e. `^(2[89]\\d|[34]\\d\\d|5[0-6]\\d|570)$`). Equivalent: `.lpf(350)`. The filter probe shows both curves after a try.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 0.75,
          what: "Ring: the riff with `.lpf(800).lpq(⟪0⟫)`: raise the number to 10 or more and hear a whistle at the cutoff; then move `.lpf()` and hear the whistle move with it (not graded; `must-use tb.lpq`; the notes must not change).",
          term: "term.resonance",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          features: ["step.probe"],
          what: "Pluck: the riff on `.lpf(300)`; the target opens it on every note and closes it fast (`.lpf(300).lpenv(4).lpd(.2)`: up four octaves to 4800 Hz, back down in 0.2 s). Starter `.lpf(300)⟪⟫`. Graded: `controls` on `mel`, `lpenv` `linear` tol 1, `lpdecay` (`lpd`) `linear` tol 0.1 (PLANNED; until then `must-use tb.lpenv` + `arg-matches` on `lpenv` `^[3-5](\\.\\d+)?$`). Equivalent: `.lpenv(3.5).lpd(.25)`.",
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "From `fam.snd.params` level 1 (generator stimulus, cutoff): two bars, the filter moved between them; brighter or darker?",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Filter your loop: the A1 loop with a raw sawtooth bass and square riff; sit the bass under a low-pass and give one part a filter envelope.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The loop from Waves & Harmonics, raw: a sawtooth bass and a square riff with nothing taken away. Put the bass under a low-pass so the riff sits on top, then give one part movement with a filter envelope. Or bring a loop of your own.",
        required: {
          rule: "custom",
          label: "One part moves with a filter envelope",
          why: '`custom` `control-set` `{ control: "lpenv", call: "lpenv", not: 0, example: "3", alsoUses: ["tb.lpenv"] }` (the corrections gate, fix:leftovers, replaced the Wave 5 `uses` `tb.lpenv`: `.lpenv(0)` moves nothing and now fails). The starter (no filter) fails; a loop with only `.lpf()` fails too: the static filter is C1\'s preset already, the movement is this lesson\'s. Override `rubric.unmet` with "{label}: not yet."',
        },
        suggestions: ["a low-pass on the bass (`uses` `tb.lpf`)", "resonance somewhere (`uses` `tb.lpq`)"],
        band: "band.two-chord-vamp",
        tracks: ["chords"],
        flavours: "No sound swaps; the Band's chords carry the flavour.",
      },
      srs: [{ family: "fam.snd.params", mode: "seed", level: 1 }],
      mistakes: [
        'S4: the cutoff lowered but not far enough (`.lpf(1200)`): the `controls` miss (pin the code the grader prints; with the fallback, `code.arg-mismatch` overridden: "Darker still: the target keeps only the bass\'s lowest harmonics.")',
        "S4: `.hpf(400)` instead of `.lpf(400)`: the low note disappears; `code.must-use` `tb.lpf` overridden to say which way each filter cuts",
        "S6: `.lpenv(4)` with no `.lpd()`: passes on `lpenv`, and the default decay 0.14 s is within 0.1 of 0.2 (so it passes; say so in the pass text)",
        "S6: the cutoff raised instead (`.lpf(4800)`): no movement; the `controls` miss on `lpenv`",
        "S4/S6 unchanged: `code.unchanged`",
        "Make starter and a static `.lpf()` only: `rubric.unmet`",
      ],
      connects: {
        back: "A1.L01: a sound is a stack of harmonics, and a sawtooth has them all. C1 (if taken) used `.lpf(600)` as a preset; here it becomes a dial.",
        forward:
          "A1.L03 shapes the loudness of each note the way `.lpenv()` shaped its cutoff: attack, decay, sustain and release. U08.L05 chooses a bass's tone with the same filter.",
      },
      epr: {
        enjoyment:
          "The raw sawtooth bass becomes a round record bass under the riff, and the riff gets the plucked, rubbery attack of a real synth part: the learner's own loop, sounding produced.",
        pace: "One idea: a filter takes harmonics away above a cutoff, and the cutoff can move. High-pass and band-pass are named once in a hint, not practised; filter LFOs wait for A1.L06; amplitude envelopes for A1.L03.",
        return:
          "The Coda says: you can shape a sound with a filter and a filter envelope. Next, whenever you like: A1.L03 shapes how every note starts and ends.",
      },
      notes: [
        'Today offer: "Tame a raw synth bass with a filter and give your riff the pluck of a record."',
        "Evaluated: the hook's bass events carry `cutoff: 400, resonance: 4`; the riff's `cutoff: 300, lpenv: 4, lpdecay: 0.2`. With the filter envelope's sustain 0 by default, the cutoff falls back to 300 Hz after each pluck.",
        "`.lpf()` is granted at A1.L02 itself (its alternative site) for a learner who has not reached C1 or U03.L03; no ceremony if they already have it (contracts §3.1 rule 11). The ear step plays `fam.snd.params` level 1, the family this lesson seeds: one short in-lesson set is within budget; the blocked-intro sets run in tomorrow's warm-up.",
        "If `step.probe` is not listed when you author, drop `features` and the `ui.probe` lines: S3 still works with `.scope()` (the wave visibly loses its corners as the cutoff falls).",
      ],
    },
    {
      id: "A1.L03",
      author: "A1",
      idea: "Every note has a shape in time, its envelope: how fast it starts (attack), how fast it falls (decay), the level it holds while the note lasts (sustain) and how long it rings after (release), each set with `.attack() .decay() .sustain() .release()`. A pluck is a fast attack and a short decay to nothing; a pad is a slow attack, full sustain and a long release.",
      hook: {
        hear: "The A1 loop with a punchy plucked bass (`.decay(.2).sustain(0)`) under a riff that swells in like a pad (`.attack(.3).release(.8)`), after the same loop with every note the default shape.",
        code: `${T}${DRUMS}\n${BASS}.s("sawtooth").lpf(500).decay(.2).sustain(0)\nmel: n("<[4 ~ 2 ~] [5 ~ 3 ~]>").scale("C4:major").s("square").attack(.3).release(.8).gain(.7)`,
      },
      key: C,
      meter: "4/4",
      bpm: BPM,
      canDo: ["cd.code.envelopes"],
      uses: [...BASE, ...L01, ...L02, "tb.adsr"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Hold the long riff and bass pitches, durations, filters, levels and waves fixed. Add the bass pluck, then the swell and tail on the riff.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: 'One held c4 on a sawtooth with `.attack("<0 .1 .3 .6>")`, a bar each: what changes? (`choose`: it fades in more slowly each bar / it gets shorter / it gets higher)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          features: ["step.probe"],
          what: '`note("c4 ~ ~ ~").s("sawtooth").attack(.3).decay(.2).sustain(.5).release(.8).scope()` with the `envelope` probe (`ui.probe: { kind: "envelope", track: "mel" }`): which control makes the note ring on after it ends (choice: `.release()`); for how many seconds does it ring after the note ends? (number: 0.8). The pass text adds what `.sustain(0)` would do: the note dies away while it is still held.',
          term: "term.envelope",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          features: ["step.probe"],
          what: 'Pluck the bass: the A1 bass on `.s("sawtooth").lpf(500)⟪⟫`; the target (audible only) is `.decay(.2).sustain(0)`. Graded: `controls` on `bass`, `decay` `linear` tol 0.1, `sustain` `linear` tol 0.1 (PLANNED; until then `must-use tb.adsr` + `arg-matches` on `decay` `^0?\\.(1|2|3)\\d*$`). Equivalent: `.decay(.2)` alone (sustain then falls to nothing, superdough\'s rule).',
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          features: ["step.probe"],
          what: 'A pad from the riff: the riff on quarter notes (`n("<[4 ~ 2 ~] [5 ~ 3 ~]>")`, square); the target swells in and rings on (`.attack(.3).release(.8)`). Graded: `controls` on `mel`, `attack` `linear` tol 0.15, `release` `linear` tol 0.3 (PLANNED; until then `arg-matches` on `attack` `^0?\\.(2|3|4)\\d*$` and on `release` `^(0?\\.[5-9]\\d*|1(\\.\\d+)?)$`). Equivalent: `.attack(.25).release(1)`.',
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "From `fam.snd.params` level 3 (generator stimulus, attack and release): two bars; softer start or longer tail?",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Shape your loop: the filtered A1 loop; give the bass a shape and the riff another (pluck, pad, or something between).",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The loop from Filters, every note in its default shape. Give the bass a shape and the riff another: a punchy pluck, a slow swell, a long tail. Or bring a loop of your own.",
        required: {
          rule: "custom",
          label: "A part shaped with attack, decay, sustain or release",
          why: '`custom` `control-set` `{ envelope: true }` (carry f4, Wave 7: the bare `uses` `tb.adsr` passed an envelope set to superdough\'s default): an attack, decay, sustain or release that changes the note you hear. The starter fails. Override `rubric.unmet` with "{label}: not yet."',
        },
        suggestions: [
          "two parts with different shapes (`uses` `tb.adsr`, `min: 2`)",
          "a filter envelope as well (`uses` `tb.lpenv`)",
        ],
        band: "band.two-chord-vamp",
        tracks: ["chords"],
        flavours: "No sound swaps; the Band's chords carry the flavour.",
      },
      srs: [{ family: "fam.snd.params", mode: "review-if-due", level: 3 }],
      mistakes: [
        "S4: `.sustain(0)` alone (with no attack or decay set, both fall to 0.001 s: each note is a click): the `controls` miss on `decay`",
        "S4: `.release(.2)` for `.decay(.2)` (the tail, not the fall): the `controls` miss; override names the difference",
        "S5: `.attack(.3)` only: the release miss (pin it); `.attack(3)`: attack far off (seconds, not tenths)",
        "S4/S5 unchanged: `code.unchanged`; the riff's notes changed: `code.edit-outside`",
        "Make starter: `rubric.unmet`",
      ],
      connects: {
        back: "A1.L02 moved a filter's cutoff with an envelope (`.lpenv()`, `.lpd()`); this lesson moves the loudness with the same four stages. U02.L08 heard `.clip()` shorten a note: release is what happens after it.",
        forward:
          "A1.L04 puts the shaped loop in a space: a room and echoes. A long release and a reverb tail are two different things, and A1.L04 says how to hear which is which.",
      },
      epr: {
        enjoyment:
          "The loop gets a bass that punches and stops and a riff that blooms like a pad: the same notes, now with the feel of a produced track the learner would loop on repeat.",
        pace: "One idea: a note's loudness has a shape in time. Filter envelopes were A1.L02's; reverb and delay tails are A1.L04's; no new notes or rhythms (the pad riff is the A1 riff on quarter notes).",
        return:
          "The Coda says: you can shape a note's attack, decay, sustain and release. Next, whenever you like: A1.L04 places your loop in a room, with echoes in time.",
      },
      notes: [
        'Today offer: "Shape how each note starts and ends: a punchy bass, a riff that swells in, a tail that rings."',
        "Evaluated: the hook's bass carries `decay: 0.2, sustain: 0` and `cutoff: 500`; the riff `attack: 0.3, release: 0.8`. Superdough's synth defaults when nothing is set are attack 0.001, decay 0.05, sustain 0.6, release 0.01, so a note with only `.attack()` or `.release()` set holds at full level (sustain 1), a little louder than the default: say so if a learner asks why.",
        "S3's investigate response carries one `choice` and one `number` (the grader reads one of each), so the second question is the release time, 0.8. If the `envelope` probe is not listed, the scope shows the note's loudness as the wave's height swelling and dying.",
        "S4's equivalent `.decay(.2)` alone relies on superdough's dependent default (decay set without sustain → sustain 0.001). The `controls` matcher must apply that rule for a left-out `sustain`; if it uses the static default 0.6 instead, drop the equivalent and report it to the grader engineer.",
      ],
    },
    {
      id: "A1.L04",
      author: "A1",
      idea: "Space is reverb and delay. `.room()` sends a part to a reverb and `.roomsize()` sets how big the room is; `.delay()` sends it to an echo, `.delaytime()` sets the gap in seconds (60 ÷ BPM per beat) and `.delayfeedback()` how many repeats. Each orbit has one reverb and one delay shared by its parts; `.orbit(2)` gives a part a space of its own.",
      hook: {
        hear: "The A1 loop dry, then with the snare in a big room and the riff echoing an eighth later (on its own orbit): the loop sounds like it was recorded somewhere.",
        code: `${T}kick: s("bd ~ bd ~")\nsnare: s("~ sd ~ sd").room(.5).roomsize(6)\nhats: s("hh*8").gain(.5)\n${BASS}.s("sawtooth").lpf(500).decay(.2).sustain(0)\n${RIFF}.s("square").lpf(2000).delay(.4).delaytime(.3).delayfeedback(.4).orbit(2)`,
      },
      key: C,
      meter: "4/4",
      bpm: BPM,
      canDo: ["cd.code.space"],
      uses: [
        ...BASE,
        ...L01,
        ...L02,
        "tb.adsr",
        "tb.room",
        "tb.roomsize",
        "tb.delay",
        "tb.delaytime",
        "tb.delayfeedback",
        "tb.orbit",
        "snd.noise",
      ],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Compare dry instruments, then a room on the snare, then echoes on the riff. Each addition changes a single line.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: "The riff with `.delay(.5).delaytime(.6)` at 100 BPM: where does each echo land? (`choose`: one beat after its note / half a beat after / on the next bar). A beat lasts 60 ÷ 100 = 0.6 seconds.",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          what: 'The riff with `.delay(.5).delaytime(.3).delayfeedback("<.2 .7>")`: in which bar do the echoes go on longer? (choice: bar 2); what `delaytime` puts the echo half a beat after the note at 100 BPM? (number: 0.3, tol 0.01).',
          term: "term.delay",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: "Match the echo: the riff with `.delay(.4).delaytime(⟪.6⟫).delayfeedback(⟪.7⟫)`; the target (audible only) echoes half a beat later, twice or so (`.delaytime(.3).delayfeedback(.3)`). Graded: `controls` on `mel`, `delaytime` `linear` tol 0.02, `delayfeedback` `linear` tol 0.15 (PLANNED; until then `arg-matches` on `delaytime` `^0?\\.(29\\d*|3|30\\d*|31\\d*)$` and on `delayfeedback` `^0?\\.[1-4]\\d*$`). Equivalent: `.delaytime(.30).delayfeedback(.25)`. Avoid a target of 0.45: it equals the left-out default (3/16 of a bar at 100 BPM).",
          term: "term.feedback",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: "Two rooms: the snare in a big room (`.room(.5).roomsize(6)`) and the riff in a small one (`.room(.3).roomsize(1)`) on the same orbit, so the one reverb keeps switching size and its tails are cut. Give the riff its own: `.orbit(2)`. Graded: `controls` on `mel`, `orbit` `exact` (PLANNED; until then `must-use tb.orbit` + `arg-matches` on `orbit` `^[2-9]$`, which reads the first `.orbit(…)` call) with `events` on the notes. Equivalent: `.orbit(3)`, or the snare moved to orbit 2 instead (the point is two orbits, so this step keeps the `arg-matches` form even once `controls` lands: a `controls` match on one track cannot see the other).",
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "From `fam.snd.params` level 4 (generator stimulus, room and delay): two bars; more room, or echoes?",
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 0.5,
          what: "Oak 2.0 (W2), the book's Silence and Noise, ungraded: clinical or a bed. Two audio cards of the same sparse chords (C then F, two short dry hits a bar, three labelled lines, no `,`): card A with silent gaps, card B over a quiet `brown` noise bed (`.lpf(800).gain(.12)`, A1.L02's noise). Pick the card where something still sounds in the gaps (card B). The pass text says both are choices: a bed glues the parts and places them somewhere; empty gaps keep each chord clean.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Place your loop: the shaped A1 loop, dry; give it a room and the riff echoes in time, each part where it belongs.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The loop from Envelopes, dry. Put it somewhere: a room for the drums or the riff, echoes timed to the beat (60 ÷ BPM seconds a beat), and an orbit of its own for any part that needs a different space. Or bring a loop of your own.",
        required: {
          rule: "custom",
          label: "A space you set: a room size or an echo time",
          why: '`custom` `control-set` `{ anyOf: [{ control: "roomsize", above: 2.5 }, { control: "delaytime", above: 0 }] }` (carry f4, Wave 7; the room size counts only with `.room()` above 0, the echo time only with `.delay()` above 0): the lesson\'s two new dials, heard. The starter (dry) fails; `.room()` alone fails (U02.L08\'s, already the learner\'s). Override `rubric.unmet` with "{label}: not yet."',
        },
        suggestions: ["echoes on a part (`uses` `tb.delay`)", "a part on its own orbit (`uses` `tb.orbit`)"],
        band: "band.two-chord-vamp",
        tracks: ["chords"],
        flavours: "No sound swaps; the Band's chords carry the flavour.",
      },
      srs: [{ family: "fam.snd.params", mode: "review-if-due", level: 4 }],
      mistakes: [
        "S4: `.delaytime(3)` for 0.3 (seconds, not tenths): the `controls` miss; override says the unit",
        "S4: the default delay time left in place by deleting `.delaytime()` (0.45 s): the miss on `delaytime`",
        "S5: `.room(0)` on the riff instead of a new orbit (the riff loses its room): the `controls` miss on `orbit`; hint 3 says the room is shared, not the send",
        "S4/S5 unchanged: `code.unchanged`; the riff's notes changed: `code.edit-outside`",
        "Make starter, and `.room()` only: `rubric.unmet`",
      ],
      connects: {
        back: "U02.L08 heard `.room()` as the sound of a space; A1.L03 gave notes their tails. A1.L01–L03 made the parts themselves; this lesson places them.",
        forward:
          "U10.L09 uses `.delay()` on a minor ballad (no ceremony if it is already granted here). A2 (after U10.CP) mixes the parts: levels, panning and room for each.",
      },
      epr: {
        enjoyment:
          "The loop the learner started A1 with now has a snare in a room and a riff that echoes on the beat: it sounds recorded rather than typed, and it is theirs to keep in Studio.",
        pace: "One idea: space, as reverb and delay, with orbits only as the reason two spaces can coexist. Panning and the mix wait for A2; no new notes, rhythms or synthesis.",
        return:
          "The Coda says: you can place a sound in a space with reverb and delay. The four side lessons are done; A1.L05–L07 (grit, movement, richer synths) open after U09.CP.",
      },
      notes: [
        'Today offer: "Put your loop in a room: reverb, echoes in time, and a space for each part."',
        "Evaluated: the hook's snare carries `room: 0.5, roomsize: 6`; the riff `delay: 0.4, delaytime: 0.3, delayfeedback: 0.4, orbit: 2`. At 100 BPM a beat is 0.6 s, so 0.3 is half a beat (an eighth).",
        "`tb.delay` has two sites (U10.L09 or A1.L04): granted here for a learner who has not reached U10.L09, silently if already granted. The orbit fact is superdough's (superdoughoutput.mjs `getDelay`/`getReverb` are per orbit; the last note to set a time, feedback or size sets it for the orbit).",
        "S5's grading accepts either part moving: two reference solutions (riff on orbit 2; snare on orbit 2), an `events` matcher on the notes, `must-use tb.orbit` and `arg-matches` on the first `.orbit(…)` argument.",
      ],
    },
    {
      id: "A1.L05",
      author: "A1a",
      idea: "Grit is damage you choose. Saturation (`.distort()`) pushes a sound until its peaks round off and flatten, which adds new harmonics: warm and thick a little, harsh a lot, and louder either way. A bitcrusher (`.crush()`) rebuilds the sound from fewer steps of level: the fewer bits, the grainier and more lo-fi. `.coarse()` does the same to time, holding every n-th sample.",
      hook: {
        hear: "The A1 loop as A1.L04 left it, clean; then the same loop with the bass saturated and the hats crushed to five bits: the bass growls under the riff and the hats turn to grain, within the first 20 seconds.",
        code: placed(".distort(1.5).gain(.6)", "", ".crush(5)"),
      },
      key: C,
      meter: "4/4",
      bpm: BPM,
      canDo: ["cd.code.grit"],
      uses: [...BASE, ...L01, ...L02, ...L04, ...L05],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Trim the bass level as distortion is introduced, then add five-bit hats. Compare timbre at similar perceived levels.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: 'The A1 bass with `.distort("<0 .5 1 2>")`, a bar each: what happens bar by bar? (`choose`: it gets dirtier and louder / it gets darker / it gets higher). The pass text says why it gets louder and that a fair comparison turns it back down.',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: '`note("c3").s("sine").distort("<0 1 3>").gain(.5).scope()`: which bar draws a wave with flat tops (number: 3); what flattening the round sine added (choice: "more harmonics: it buzzes" / "a lower note" / "an echo"; A1.L01\'s harmonics).',
          term: "term.saturation",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: "Warm the bass: the placed bass with `.distort(⟪0⟫)`; the target (audible only) is `.distort(1)`. Graded: `controls` on `bass`, `distort` `linear` tol .5 (implemented today: `distort` is in the grader's control keys) with `events` on the notes. Right answers: `.distort(1.2)`, `.distort(.8).gain(.7)` (quieter to match), `.distort(1.4)`. Wrong with the right function: `.distort(4)` (harsh, out of the window), `.distort(1)` on the riff (the bass is unchanged), `.distort(1)` with the bass at `.gain(0)` (nothing heard).",
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          what: 'Fewer bits: two cards, the riff with `.crush(16)` and with `.crush(4)` (`SOUND_COMPARE_OPTIONS` "grit"): which is grittier? The pass text says 16 bits is too fine to hear and each bit fewer halves the steps.',
          term: "term.bitcrusher",
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Which grit: the placed loop twice, and in bar 2 the riff changed (a fixed item, tests in the lesson). Options: saturated (warmer, thicker, louder), bit-crushed (grainy, lo-fi), darker (the filter closed). The stimulus is `.crush(4)`; a second item in the tests checks saturation is told apart.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Dirty it up: the placed A1 loop, clean; give one part grit you can hear, saturated or crushed, and keep it in proportion.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The loop from Space, clean. Give it some dirt: a bass that growls, crushed hats, a riff that sounds like an old record. Saturate or crush at least one part so you can hear it, and turn a saturated part down so it does not just win by being louder. Or bring a loop of your own.",
        required: {
          rule: "custom",
          label: "A part with grit you can hear",
          why: '`custom` `control-set` with the planned param `anyOf`: `[{ control: "distort", above: .5 }, { control: "crush", below: 7 }, { control: "coarse", above: 3 }]` on any learner line (`.distort(.5)` adds harmonics at about −30 dB, 6 bits about −27 dB; 8 bits is about −40 dB, at the edge of hearing). Until the grader lands `anyOf` and `below`, the lesson ships with `{ control: "distort", above: .5 }` (implemented today) and the brief says "saturate"; crushing is then a suggestion. Fails: the starter (clean), `.distort(.2)`, `.crush(16)` and `.coarse(1)` (the right function, nothing heard), a saturated part at `.gain(0)` or masked. Passes: `.distort(2).gain(.5)` on the bass, `.crush(5)` on the hats, `.coarse(6)` on the riff, `.distorttype("diode").distort(1)`.',
        },
        suggestions: [
          "a second part with another kind of grit (`control-set` on `crush` or `coarse`)",
          'a saturation curve of your own (`uses` `tb.distorttype`: `"soft"`, `"diode"`, `"fold"`)',
        ],
        band: "band.two-chord-vamp",
        tracks: ["chords"],
        flavours: "No sound swaps; the Band's chords carry the flavour.",
      },
      srs: [{ family: "fam.snd.params", mode: "review-if-due", level: 5 }],
      mistakes: [
        'S4: `.distort(4)`: the `controls` miss on `distort` (pin the text; the override describes the sound: "Rougher than the target: listen to the low notes, they should growl, not rasp.")',
        "S4: the grit put on the riff: the `controls` miss on `bass` (nothing changed there)",
        "S4: the right value with the bass at `.gain(0)`: no events heard, `melody.missing-note` from the `events` part",
        "S4 unchanged: `code.unchanged`",
        "S6: saturation or filter for the crushed riff: `id.wrong`, overridden to name the grain and the lo-fi edge",
        "Make starter, `.distort(.2)`, `.crush(16)`, `.coarse(1)`, a gritty part at `.gain(0)`: `rubric.unmet`",
      ],
      connects: {
        back: "A1.L01: a wave's colour is its harmonics; saturation adds harmonics to any sound. A1.L02 took harmonics away with a filter; grit puts new ones back. U11.L03 (if taken) put `.distort()` on a blues riff as a preset; here it is a dial (no ceremony if already granted, contracts §3.1 rule 11).",
        forward:
          "A1.L06 makes a sound move over time with a slow wave; A2.L05 balances a gritty part against the others so it sits in the loop instead of on top of it.",
      },
      epr: {
        enjoyment:
          "The learner's own loop gets a bass that growls and hats like a dusty record, at an amount they chose by ear: the first of their loops with an attitude.",
        pace: "One idea: grit is new harmonics from a damaged wave, made two ways (saturation, fewer bits). `.coarse()` and the saturation curves are named once and left to the Make; amp simulation, parallel distortion and the mix wait for A2.L05.",
        return:
          "The Coda says: you can add warmth or grit with saturation and a bitcrusher. Next: a slow wave that makes a sound move, vibrato and sweeps.",
      },
      notes: [
        'Today offer (track lesson, wave7.md §5): "Give your loop some dirt: a growling bass, crushed hats, a riff like an old record."',
        'Evaluated: the hook\'s bass carries `distort: 1.5`, the hats `crush: 5`; `.distorttype("diode")` reaches the events as `distorttype: "diode"`. Superdough\'s distortion is k = e^x − 1 through an S-curve, `(1 + k)x / (1 + k|x|)`: computed on a sine at a third of full scale, the new harmonics sit at −37 dB (.25), −30 (.5), −23 (1), −16 (2), and the level rises +1.6, +3, +5.6, +9.3 dB. `.crush(b)` rounds to 2^(b−1) steps: −87 dB at 16 bits, −64 at 12, −39 at 8, −27 at 6, −16 at 4.',
        "S3's flat tops: at `.distort(3)` (k = 19) a sine at half level comes out within a few percent of the same height across most of each half cycle; at `.distort(1)` it only rounds. If the scope panel does not show the difference clearly at the learner's zoom, the question reads \"which bar sounds buzziest\" instead (number 3).",
        "`tb.distort` has two sites (U11.L03 or A1.L05): granted here silently if already granted.",
      ],
    },
    {
      id: "A1.L06",
      author: "A1a",
      idea: "A sound that moves stays alive. A slow wave, too slow to hear as a pitch, can push a setting up and down while a note sounds: that slow wave is an LFO. On the pitch it is vibrato (`.vib()` how many times a second, `.vibmod()` how far); on a notch filter it is a phaser (`.phaser()`); on the level, tremolo (`.tremolosync()`); on the cutoff, a filter sweep (`.lprate()` with `.lpf()`).",
      hook: {
        hear: "The A1 loop with a held pad and a long-note lead, first still, then moving: the lead sings with vibrato and the pad's cutoff opens and closes slowly, within the first 20 seconds.",
        code: `${T}kick: s("bd ~ bd ~")\n${PLACED_SNARE}\nhats: s("hh*8").gain(.5)\n${PLACED_BASS}\npad: note("<[c4,e4,g4] [c4,f4,a4]>").s("sawtooth").lpf(900).lprate(.5).lpdepth(.6).gain(.3)\nmel: n("<[4@3 2] [5@3 3]>").scale("C5:major").s("triangle").vib(5).vibmod(.25)`,
      },
      key: C,
      meter: "4/4",
      bpm: BPM,
      canDo: ["cd.code.movement"],
      uses: [...BASE, ...L01, ...L02, ...L04, ...L05, ...L06, "tb.mini.stack", "tb.mini.elongate"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Hold a lead and pad still, then introduce vibrato on the lead. Add a slow filter sweep to the pad on the third pass.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: '`note("g4@4").s("triangle").vib("<0 5>")`: what changes in bar 2? (`choose`: the pitch wobbles up and down / it gets louder and softer / it echoes)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: '`note("g4@4").s("triangle").vib("<2 6>").vibmod(.3)`: how many wobbles a second in bar 2 (number: 6); which call sets how far the pitch moves (choice: `.vibmod()`, in semitones each way; `.vib()` is how often).',
          term: "term.vibrato",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: "Match the vibrato: the lead held on the triangle, `⟪⟫` after it; the target (audible only) sings with `.vib(5).vibmod(.3)`. Graded: `controls` on `mel`, `vib` `linear` tol 1.5 and `vibmod` `linear` tol .15, with `events` on the notes (PLANNED until `vib`/`vibmod` join the grader's control keys; until then `must-use tb.vib` and `arg-matches` on `vib` `^[4-6](\\.\\d+)?$` and on `vibmod` `^0?\\.(1[5-9]|[2-4])\\d*$`). Right answers: `.vib(5.5).vibmod(.25)`, `.vibmod(.3).vib(5)`, `.vib(4).vibmod(.4)`. Wrong with the right function: `.vib(5).vibmod(0)` (no wobble at all), `.vib(30)` (a fast buzz, not a singer's wobble), `.vib(5)` alone (it passes on `vib`, and the default `vibmod` .5 is out of the window: pin it).",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice", "number"],
          minutes: 1,
          what: "Other things a slow wave can move: one chord a bar on three lines, `.phaser(2)` in bar 1, `.tremolosync(4)` in bar 2, `.lpf(800).lprate(1)` in bar 3. In which bar does the loudness dip and swell (choice: bar 2); how many dips in that bar (number: 4). The pass text names the **LFO** and says the phaser and the filter sweep are the same idea on other settings.",
          term: "term.lfo",
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "What moves: a held pad, one setting moved by a slow wave (a fixed item, tests in the lesson). Options: the pitch (vibrato), the loudness (tremolo), the brightness (a filter sweep). The stimulus is `.lpf(700).lprate(1).lpdepth(.8)`: the brightness.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1,
          graded: true,
          what: 'Oak 2.0 (W2), the book\'s Rhythm of Automation: steps, not sweeps. The A1 drums and bass under eighth-note sawtooth chords (`decay(.12).sustain(0)`) whose cutoff glides on `sine.range(400, 3000).slow(2)` (editable). Replace the glide with held values that jump. Graded: `events` on the chords\' notes and `custom` `stepped-control { track: "chords", control: "lpf", minSteps: 3 }` (each value held for two chords or more, three values or more, jumps of at least a fifth of the range: Oak\'s call, in the rule). Right answers: `"400 1200 2000 2800"`, a new order per bar, `"<[400 1600] [800 3200]>"`, `saw.range(400, 2000).segment(4)`. Wrong: a new value on every chord, one constant value. Pins: content/validate/pins/A1.L06.ts.',
        },
        {
          kind: "run",
          exercise: "run-investigate",
          minutes: 0.75,
          optional: true,
          what: "Oak 2.0 (W2), the book's Humanizing With Automation, optional and ungraded: slow drift. The same pulse with `.decay(perlin.range(.08, .2))` and `.lpf(perlin.range(900, 1600).slow(3))`: no two chords alike. Run it, then widen or narrow the ranges and run it again. (`.detune()` waits for A1.L07, so the drift is on decay and cutoff.)",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "Make it move: the A1 loop with a still pad and lead; give at least one held part a movement you can hear.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The loop with a pad and a long-note lead, both perfectly still. Make something move: vibrato on the lead, a phaser on the pad, a slow filter sweep, a level that pulses with the beat. Choose how fast and how far by ear. Or bring a loop of your own with a held part.",
        required: {
          rule: "custom",
          label: "A part that moves: you can hear it change while a note sounds",
          why: '`custom` `control-set` with the planned `anyOf`: `[{ control: "vib", above: 0 }, { control: "phaserrate", above: 0 }, { control: "tremolosync", above: 0 }, { control: "lprate", above: 0 }]`, each judged with its silencers (grader request 2 in the conventions): `.vibmod(0)`, `.phaserdepth(0)`, `.tremolodepth(0)`, `.lprate()` on a line with no `.lpf()` or with `.lpdepth(0)`, any of them at `.gain(0)` or masked: all fail. PLANNED (the control keys and `anyOf`): the lesson fails check 2 until the grader lands them; there is no bare `uses` fallback (a `.vib(5).vibmod(0)` would pass it). Passes: `.vib(5)`, `.phaser(2)`, `.tremolosync(4)`, `.lpf(700).lprate(.5)`.',
        },
        suggestions: [
          "two parts that move differently (`control-set` on two lines)",
          'a sweep in time with the bar (`uses` `tb.lpmod`; `.lpsync()` is not catalogued: say "a slow rate" instead)',
        ],
        band: "band.two-chord-vamp",
        tracks: ["chords"],
        flavours: "No sound swaps; the Band's chords carry the flavour.",
      },
      srs: [{ family: "fam.snd.params", mode: "review-if-due", level: 5 }],
      mistakes: [
        'S4: `.vib(5).vibmod(0)`: the `controls` miss on `vibmod` (the wobble has no width); override: "Nothing wobbles yet: the pitch has to move."',
        "S4: `.vib(30)`: the miss on `vib` (a fast buzz, not a singer's vibrato)",
        "S4: `.vib(5)` alone: the miss on `vibmod` (the default .5 is twice as wide as the target)",
        "S4 unchanged: `code.unchanged`; the lead's notes changed: the `events` part",
        "S6: pitch or loudness for the filter sweep: `id.wrong`, overridden to say the notes stay on their pitch and level and only the brightness moves",
        "Make: `.lprate(1)` with no `.lpf()`, `.vibmod(0)`, the moving part muted: `rubric.unmet`",
      ],
      connects: {
        back: "A1.L02 moved the cutoff once per note with an envelope; an LFO moves it in a cycle that ignores the notes. A1.L03 shaped loudness per note; tremolo moves it on a clock. U07 (`sine.range()` as a signal, if the learner used it) is an LFO written by hand.",
        forward:
          "A1.L07 replaces the plain waves with richer sources: FM and the supersaw. A2.L03 gives a moving pad a counter-melody to sit under.",
      },
      epr: {
        enjoyment:
          "The pad breathes and the lead sings: the learner's loop stops sounding like a machine holding notes and starts sounding like a synth player leaning into them.",
        pace: "One idea: a slow wave moving one setting. Vibrato is practised and graded; the phaser, tremolo and filter sweep are heard and named as the same idea, chosen freely in the Make. LFO shapes, sync to the bar and FM (a fast wave) wait.",
        return:
          "The Coda says: you can make a sound move with vibrato and a slow modulation. Next: two richer sources, FM and the supersaw.",
      },
      notes: [
        'Today offer: "Make your loop breathe: vibrato on a lead, a slow sweep on a pad."',
        "Evaluated: the hook's pad carries `cutoff: 900, lprate: 0.5, lpdepth: 0.6`, the lead `vib: 5, vibmod: 0.25`; `.phaser(2)` reaches the events as `phaserrate: 2`, `.tremolosync(4)` as `tremolosync: 4`. The lead G5 E5 | A5 F5 holds chord tones of C and of F over the Band.",
        "`.lpsync()`, `.lpshape()`, `.phaserdepth()` are superdough controls without a toolbox row: never in authored code (they would be a lint error); `.phaserdepth(0)` appears only in a grader test as a silencer.",
        "S5's three lines each play in one bar (`<[c4,e4,g4] ~ ~>`, `<~ [c4,e4,g4] ~>`, `<~ ~ [c4,e4,g4]>`), so each movement is heard alone.",
      ],
    },
    {
      id: "A1.L07",
      author: "A1b",
      idea: "FM synthesis lets a second sine bend a note's pitch hundreds of times a second: `.fm()` says how far (0 is a plain wave, more is brighter), `.fmh()` how fast, as a multiple of the note. Whole-number ratios give bright or hollow tones on the harmonic series; ratios between them give bells and clangs. FM works on the synth waves, not on recorded instruments. Beside it, the supersaw stacks five saws a little out of tune with each other: detune makes it wide.",
      hook: {
        hear: "The A1 loop with its riff on a plain sine, then rung like a bell with FM, over a wide supersaw pad: within the first 20 seconds.",
        code: `${T}kick: s("bd ~ bd ~")\n${PLACED_SNARE}\nhats: s("hh*8").gain(.5)\n${PLACED_BASS}\n${RIFF}.s("sine").fm(3).fmh(3.5).decay(.4).sustain(0).delay(.3).delaytime(.3).orbit(2)\npad: note("<[c3,g3,e4] [f3,c4,a4]>").s("supersaw").lpf(2000).gain(.25)`,
      },
      key: C,
      meter: "4/4",
      bpm: BPM,
      canDo: ["cd.code.fm"],
      uses: [...BASE, ...L01, ...L02, ...L04, ...L05, ...L06, ...L07, "tb.mini.stack"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.5,
          what: "Hear the sine riff over a triangle pad, then the riff with FM. Change only the pad to a supersaw in the last pass.",
        },
        {
          kind: "predict",
          exercise: "predict",
          answer: ["choice"],
          minutes: 0.5,
          what: '`note("c4").s("sine").fm("<0 1 2 4>")`, a bar each: what happens? (`choose`: it gets brighter each bar / it gets louder / it gets higher)',
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["number", "choice"],
          minutes: 1,
          what: '`note("c4").s("sine").fm("<0 3 3>").fmh("<1 2 3.5>").scope()`: which bar draws a plain round wave (number: 1); which bar rings like a bell, its new tones between the harmonics (choice: bar 3, ratio 3.5). Pass text: whole-number ratios keep the new tones on the harmonic series.',
          term: "term.fm-synthesis",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          graded: true,
          what: 'Ring the riff: the riff on `.s("sine")⟪⟫`; the target (audible only) is `.fm(3).fmh(3.5)`. Graded: `controls` on `mel`, `fm` (value key `fmi`) `linear` tol 1 and `fmh` `linear` tol .3, with `events` on the notes (PLANNED until `fmi`/`fmh` join the grader\'s control keys and the matcher knows FM is silent on a recorded instrument; until then `arg-matches` on `fm` `^(2|3|4)(\\.\\d+)?$` and on `fmh` `^3\\.[2-8]\\d*$` plus `must-not-use` a sample sound on `mel`). Right answers: `.fm(2.5).fmh(3.5)`, `.fmh(3.5).fm(3)`, `.s("triangle").fm(3).fmh(3.5)`. Wrong with the right function: the riff moved to `.s("piano")` with `.fm(3).fmh(3.5)` (FM does nothing on a recorded instrument), `.fm(3)` alone (ratio 1: brassy, not a bell), `.fm(0).fmh(3.5)`.',
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          what: 'Wide and narrow: two cards, the supersaw pad with `.detune(0)` and with `.detune(.4)` (`SOUND_COMPARE_OPTIONS` "width"): which is wider? The pass text says a supersaw is five saws; pulled apart in pitch they beat against each other and spread.',
          term: "term.detune",
        },
        {
          kind: "ear",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1.25,
          graded: true,
          what: "Which source: a riff on one of three (a fixed item, tests in the lesson). Options: a plain sine, FM (bright, bell-like), a supersaw (wide and thick). The stimulus is FM at ratio 3.5.",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1.25,
          optional: true,
          what: 'Stretch (25-minute target only, never graded): thicken the pad. The supersaw pad with `.unison(⟪5⟫).detune(⟪.18⟫)`: more voices and more detune until it fills the space behind the riff. `must-use tb.unison`; the notes must not change (`events`). The pulse wave (`s("pulse").pw(.2)`) is named in its hint as another source.',
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.75,
          what: "A richer source: the A1 loop with its riff on a plain sine; give a part an FM sound of your choice, bright, hollow or bell-like, and a supersaw if you like.",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The loop with its riff on a plain sine. Give a part an FM sound: a bright lead, a hollow bass, a bell that rings over the chords. Choose how far and how fast by ear. Then, if you like, put a wide supersaw pad behind it. Or bring a loop of your own.",
        required: {
          rule: "custom",
          label: "A part with FM you can hear",
          why: '`custom` `control-set` `{ control: "fmi", above: .5 }` (the value key `.fm()` writes), judged with its silencer: on a recorded instrument (`piano`, `rhodes`, any `gm_` sound or sample) FM does nothing and the rule fails. PLANNED until `fmi` joins the grader\'s control keys and the silencer lands; no bare `uses` fallback (a `.s("piano").fm(4)` would pass it). Fails: the starter (plain sine), `.fm(0)`, `.fm(.2)`, `.s("rhodes").fm(4)`, an FM part at `.gain(0)`. Passes: `.fm(2)` on the riff, `.s("square").fm(1).fmh(2)` on the bass, `.fm(4).fmh(1.41)` on a bell line, the hook itself.',
        },
        suggestions: [
          'a supersaw part (`sounds` `anyOf: ["snd.wave.supersaw"]`)',
          "a ratio between the harmonics for a bell (`uses` `tb.fm`, its `.fmh()` half)",
        ],
        band: "band.two-chord-vamp",
        tracks: ["chords"],
        flavours: "No sound swaps; the Band's chords carry the flavour.",
      },
      srs: [{ family: "fam.snd.params", mode: "review-if-due", level: 5 }],
      mistakes: [
        'S4: the riff moved to `piano` with the right FM values: the `controls` miss (FM silent on a recorded instrument); override: "A recorded instrument has no wave for FM to bend: the riff needs a synth wave."',
        "S4: `.fm(3)` with no `.fmh()`: the miss on `fmh` (ratio 1 sounds brassy, not a bell)",
        "S4 unchanged: `code.unchanged`; the riff's notes changed: the `events` part",
        "S6: supersaw or sine for the FM bell: `id.wrong`, overridden to name the clang between the harmonics",
        'Make: `.fm(0)`, `.s("rhodes").fm(4)`, the starter: `rubric.unmet`',
      ],
      connects: {
        back: "A1.L01: a wave's colour is its harmonics, chosen there by hand with `.partials()`; FM makes many at once, and not only on the harmonic series. A1.L06: a slow wave moving the pitch is vibrato; a fast one is FM.",
        forward:
          "A2 (after U10.CP) arranges with these sounds: registers, density, a counter-melody, the mix. AC1 and AC2 ask the learner to design the sounds of a whole track; the supersaw is applied there.",
      },
      epr: {
        enjoyment:
          "A bell-like FM riff over a wide supersaw pad in the learner's own loop: a sound no preset gave them, and the end of the sound-design unit.",
        pace: "One idea: FM, one wave bending another. The supersaw is heard and named in a comparison and written only in an optional stretch; the pulse wave is named in a hint; FM envelopes and multi-operator FM are uncatalogued and never appear.",
        return:
          "The Coda says: you can build a bright, bell-like sound with FM (milestone: You can now shape a sound). Next: Arrangement & Mix, which opens after the minor-key checkpoint: each part's place, how full the music is, a second line, the mix.",
      },
      notes: [
        'Today offer: "Build a bell-like FM riff and a wide supersaw pad for your loop."',
        "Evaluated: the hook's riff carries `fmi: 3, fmh: 3.5` on a sine with `decay: 0.4, sustain: 0`; the pad `unison`, `detune` and `spread` absent (the supersaw's defaults: 5, .18, .6). FM's new tones sit at the note's frequency ± whole multiples of the modulator's (`fmh` × the note): at 3.5 they fall at 2.5, 4.5, 6, 8 … times the note, between the harmonics; at 2 at 1, 3, 5 … (hollow, odd harmonics); at 1 on every harmonic (brassy).",
        'ms.26 ("You can now shape a sound") is reached here (content/milestones.ts).',
        "The FM envelope methods (`fmenv`, `fmattack` …) are uncatalogued (AUTHORING §20.5) and never appear; FM that fades within a note is made with the amplitude envelope of A1.L03 instead (the hook's `.decay(.4).sustain(0)`).",
      ],
    },
  ],
  capstones: [],
};
