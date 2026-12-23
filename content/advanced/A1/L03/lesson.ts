// A1.L03 Envelopes (spec: content/specs/A1.md). Every note has a shape in time, its envelope: how fast it
// starts (attack), how fast it falls (decay), the level it holds while the note lasts (sustain) and how long
// it rings after it ends (release), each set with `.attack() .decay() .sustain() .release()` (`tb.adsr`,
// unlocked here). A pluck is a fast attack and a short decay to nothing; a pad is a slow attack, full sustain
// and a long release.
//
// A side lesson (contracts §2.6): it opens once U03.L02 is done, so it uses only what U03.L02 guarantees plus
// A1's own unlocks (`.scope()`, `.partials()`, the filters of A1.L02, the envelope here). No `ebass`, no `,`
// inside mini-notation, no chords by name, no `arrange()`.
//
// It starts from the A1 loop as A1.L02 leaves it (filtered, every note in its default shape) and ends with a
// bass that punches and stops under a riff that swells in and rings on. The Band plays the chords only. The Make also
// shows the two things this lesson unlocks beside the envelope (`tb.penv`, `snd.sbd`): a kick made from a sine whose
// pitch falls two octaves in 0.08 s with a loudness pluck, and `sbd`, Oak's ready-made synth kick, a wave whose pitch
// falls the same way.
//
// Unit song (content/unit-songs/A1.ts, "Turn the dial"): the Make's loop takes the second verse of the A1 song, and
// opens with the authored starter (`startFrom: 'oak'`: the lesson before is an optional side lesson the
// learner may have skipped, AUTHORING §23.9 rule 2).
// Make v2: the prompt invites a synth kick, and the checklist gains a suggestion, not required: `sbd` or a pitch
// envelope (`uses snd.sbd | tb.penv`). The required rule is unchanged.
//
// How it is graded: S4 and S5 are "match this sound" steps on the `controls` matcher, which applies
// superdough's envelope rules to what the code leaves out (`.decay(.2)` alone falls to nothing; `.attack()`
// alone holds at full level), with `edit-only-regions` keeping the notes; S6 is a `fam.snd.params` level 3
// ear step (softer start or longer tail); the Make requires an envelope you hear (`control-set` with
// `envelope: true`, carry f4). S3 opens
// the scope panel and S3–S5 draw the `envelope` probe beside the part they shape (`ui.probe`, feature
// `step.probe`).
import { defineLesson, type HintLadder } from "@oak/content-kit";

const BPM = 100;
const TEMPO = `setcpm(${BPM}/4)\n\n`;
const code = (...lines: string[]) => `${TEMPO}${lines.join("\n")}`;

const ladder = (nudge: string, pointer: string, partial: string): HintLadder => [
  { text: nudge },
  { text: pointer },
  { text: partial },
  "auto",
];

/** The A1 loop (A1.L01): three drum lines, a bass in note names, a riff in degrees. */
const DRUMS = ['kick: s("bd ~ bd ~")', 'snare: s("~ sd ~ sd")', 'hats: s("hh*8").gain(.5)'];
/** C | F under the Band's I | IV: root, root, the chord's 5th (G1 below C2, C2 above F1). */
const BASS_NOTES = "<[c2 ~ c2 g1] [f1 ~ f1 c2]>";
/** G G E G – E C – | A A F A – F C –: every note on a beat is in the Band's chord (C, then F). */
const RIFF = "<[4 4 2 4 ~ 2 0 ~] [5 5 3 5 ~ 3 0 ~]>";
/** The same riff on quarter notes, room for a slow start: G – E – | A – F –. */
const RIFF_LONG = "<[4 ~ 2 ~] [5 ~ 3 ~]>";
const bass = (tail: string) => `bass: note("${BASS_NOTES}")${tail}`;
const riff = (tail: string) => `mel: n("${RIFF}").scale("C4:major")${tail}`;
const riffLong = (tail: string) => `mel: n("${RIFF_LONG}").scale("C4:major")${tail}`;

/** The loop as A1.L02 leaves it: filtered, every note in its default shape. The Make's starter. */
const FILTERED = code(...DRUMS, bass('.s("sawtooth").lpf(500)'), riff('.s("square").lpf(2000).gain(.8)'));
/** Keep the quarter-note riff, wave, gain and filters identical across the listening passes. */
const UNCHANGED = code(
  ...DRUMS,
  bass('.s("sawtooth").lpf(500)'),
  riffLong('.s("square").lpf(2000).gain(.4)'),
);
const PLUCKED = code(
  ...DRUMS,
  bass('.s("sawtooth").lpf(500).decay(.2).sustain(0)'),
  riffLong('.s("square").lpf(2000).gain(.4)'),
);
/** The hook: a plucked bass under a riff that swells in and rings on. */
const SHAPED = code(
  ...DRUMS,
  bass('.s("sawtooth").lpf(500).decay(.2).sustain(0)'),
  riffLong('.s("square").lpf(2000).attack(.3).release(.8).gain(.4)'),
);

/** S2: one held c4, its start slower each bar. */
const SWELL = 'mel: note("c4").s("sawtooth").lpf(2000).attack("<0 .1 .3 .6>").gain(.4)';
/** S3: one quarter note with all four stages set. */
const ONE_NOTE =
  'mel: note("c4 ~ ~ ~").s("sawtooth").attack(.3).decay(.2).sustain(.5).release(.8).gain(.5).scope()';

/** S4: the bass over the drums; only its shape changes. */
const bassWith = (tail: string) => code(...DRUMS, bass(`.s("sawtooth").lpf(500)${tail}`));
const PLUCK_STARTER = bassWith("⟪⟫");
const PLUCK_SOLUTION = bassWith(".decay(.2).sustain(0)");

/** S5: the riff on quarter notes over the drums; only its shape changes. */
const padWith = (tail: string) => code(...DRUMS, riffLong(`.s("square").lpf(2000)${tail}.gain(.4)`));
const PAD_STARTER = padWith("⟪⟫");
// SuperDough compares the resulting stages. Allow equivalent controls and pairs,
// while keeping the starter's pitch, instrument, gain, timing and filters intact.
const SHAPE_CALLS = [
  "attack",
  "decay",
  "sustain",
  "release",
  "att",
  "dec",
  "sus",
  "rel",
  "ad",
  "ar",
  "ds",
  "adsr",
];
const PAD_SOLUTION = padWith(".attack(.3).release(.8)");

/**
 * S7: a kick made by a synth. Bar 1: a c2 sine with a pitch envelope (`.penv(24)`: each note starts two octaves up and
 * falls to c2 in 0.08 s) and a loudness pluck. Bar 2: `sbd`, Oak's synth kick, a triangle whose pitch falls the same way.
 */
const SYNTH_KICK = code(
  'kick: note("<[c2 ~ c2 ~] ~>").s("sine").penv(24).pdecay(.08).decay(.4).sustain(0)',
  'kick2: s("<~ [sbd ~ sbd ~]>")',
  'snare: s("~ sd ~ sd")',
  'hats: s("hh*8").gain(.5)',
);

/** The Make, beyond the brief: the kick made from a sine with a pitch envelope (`tb.penv`), the bass plucked. */
const SYNTH_KICK_LOOP = code(
  'kick: note("c2 ~ c2 ~").s("sine").penv(24).pdecay(.08).decay(.4).sustain(0)',
  ...DRUMS.slice(1),
  bass('.s("sawtooth").lpf(500).decay(.2).sustain(0)'),
  riff('.s("square").lpf(2000).gain(.8)'),
);

const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;
const CHORDS = { band: "band.two-chord-vamp", tracks: ["chords"], feel: "straight" } as const;

export default defineLesson({
  id: "A1.L03",
  version: 8,
  title: "Envelopes",
  objective:
    "I can shape how each note starts, falls, holds and ends with `.attack() .decay() .sustain() .release()`.",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: ["D04"],
  practises: [],
  terms: [{ id: "term.envelope", step: "S3" }],
  canDo: ["cd.code.envelopes"],
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Pluck and swell",
      minutes: 0.5,
      ui: { panels: ROLL, band: CHORDS },
      example: { id: "hook", code: SHAPED, bars: 2 },
      exercise: {
        kind: "listen",
        id: "pluck-and-swell",
        version: 2,
        role: "practice",
        prompt:
          "Listen for the gaps between low notes. When do they grow? Now listen for a high note that seems to hang in the air.",
        skills: [{ skill: "D04", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Sing a low note and a high note from the last loop. How does each one start and stop? Check where those changes appear in the code.",
        items: [
          { code: UNCHANGED, caption: "Listen to each note’s edges.", bars: 2 },
          { code: PLUCKED, caption: "A fast decay clears space between bass notes.", bars: 2 },
          { code: SHAPED, caption: "The riff swells in and rings on.", bars: 2 },
        ],
      },
    },
    {
      id: "S2",
      kind: "predict",
      title: "A slower start",
      minutes: 0.5,
      ui: { panels: NONE },
      exercise: {
        kind: "predict",
        id: "a-slower-start",
        version: 1,
        role: "practice",
        prompt:
          "One c4 is held for a whole bar, four bars in a row. `.attack()` sets how many seconds a note takes to reach full level: 0, then 0.1, 0.3 and 0.6. Predict what changes from bar to bar, and pick it.",
        skills: [{ skill: "D04", w: 1 }],
        hints: null,
        tests: [],
        code: code(SWELL),
        bars: 4,
        mode: "choose",
        choices: [
          { id: "fade-in", label: "It fades in more slowly each bar" },
          { id: "shorter", label: "It gets shorter each bar" },
          { id: "higher", label: "It gets higher each bar" },
        ],
        correct: ["fade-in"],
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "Four stages",
      minutes: 1,
      ui: { panels: NONE, initialPanels: ["scope"], probe: { kind: "envelope", track: "mel" } },
      example: { id: "four-stages", code: code(ONE_NOTE), bars: 1 },
      exercise: {
        kind: "run-investigate",
        id: "four-stages",
        version: 1,
        role: "practice",
        prompt:
          "One note, one beat long, has all four controls set. Watch the scope: the wave grows, falls back to half, holds, then dies away after the beat. Then answer both questions: which control makes the note ring on after it ends, and for how many seconds.",
        skills: [{ skill: "D04", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Not quite. Four controls, four stages in order: the start, the fall, the level held while the note lasts, and the tail after it ends.",
        },
        hints: ladder(
          "The note lasts one beat. Watch and listen to what happens after that beat is over: which control could set that?",
          "The controls come in the order they happen to the note: start, fall, hold, and what happens after the note ends.",
          "`.attack(.3)` is the start and `.decay(.2)` the fall. Two left.",
        ),
        code: { starter: code(ONE_NOTE) },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "Which control makes the note ring on after it ends?",
            options: [
              { id: "attack", label: "`.attack()`" },
              { id: "sustain", label: "`.sustain()`" },
              { id: "release", label: "`.release()`" },
            ],
            correct: ["release"],
          },
          {
            q: "number",
            prompt: "For how many seconds does it ring on after the note ends?",
            correct: 0.8,
            tol: 0.05,
          },
        ],
        tests: [
          {
            name: "both right",
            response: { answer: { number: 0.8, choice: ["release"] } },
            expect: "pass",
          },
          {
            name: "sustain for the tail",
            response: { answer: { number: 0.8, choice: ["sustain"] } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
          {
            name: "the sustain level read as seconds",
            response: { answer: { number: 0.5, choice: ["release"] } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "modify",
      title: "Pluck the bass",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL, probe: { kind: "envelope", track: "bass" } },
      exercise: {
        kind: "code-modify",
        id: "pluck-the-bass",
        version: 2,
        role: "check",
        prompt:
          "In the target each bass note hits, then fades to silence in a fraction of a second, even while held. That’s a pluck. Change only the bass envelope. Match the fall time and held level by ear, keeping the start quick and the tail short.",
        skills: [{ skill: "D04", w: 1 }],
        code: { starter: PLUCK_STARTER },
        reference: { solutions: [PLUCK_SOLUTION], bars: 2 },
        matcher: {
          m: "controls",
          track: "bass",
          controls: [
            { control: "decay", scale: "linear", tol: 0.1 },
            { control: "sustain", scale: "linear", tol: 0.1 },
            { control: "attack", scale: "linear", tol: 0.01 },
            { control: "release", scale: "linear", tol: 0.02 },
          ],
        },
        constraints: [{ c: "edit-only-regions", allowedCalls: SHAPE_CALLS, feedback: "code.edit-outside" }],
        feedbackText: {
          "code.edit-outside":
            "Use only envelope controls on the bass. Keep the notes, wave, filter, volume and timing as they are.",
        },
        target: { audible: true, showRoll: false },
        hints: ladder(
          "Compare one target note with yours. The target's start and tail sound like yours; which stages are left: the fall, the hold, or both?",
          "The fall is `.decay()`, in seconds; the level the note holds after it is `.sustain()`, from 0 to 1.",
          "The target holds nothing after its fall, so its sustain is 0. How fast does it fall: a fifth of a second, or two seconds?",
        ),
        tests: [
          { name: "reference", response: { code: PLUCK_SOLUTION }, expect: "pass" },
          {
            name: "decay alone: the sustain falls to nothing",
            response: { code: bassWith(".decay(.25)") },
            expect: "pass",
          },
          {
            name: "unchanged",
            response: { code: bassWith("") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "sustain 0 alone: every note a click",
            response: { code: bassWith(".sustain(0)") },
            expect: "fail",
            feedback: ["code.control-off"],
          },
          {
            name: "the tail set instead of the fall",
            response: { code: bassWith(".release(.2)") },
            expect: "fail",
            feedback: ["code.control-off"],
          },
          {
            name: "the bass's notes changed as well",
            response: {
              code: code(
                ...DRUMS,
                'bass: note("<[c2 ~ c2 g1] [f1 ~ f1 g1]>").s("sawtooth").lpf(500).decay(.2).sustain(0)',
              ),
            },
            expect: "fail",
            feedback: ["code.edit-outside"],
          },
        ],
      },
    },
    {
      id: "S5",
      kind: "modify",
      title: "Swell the riff",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL, probe: { kind: "envelope", track: "mel" } },
      exercise: {
        kind: "code-modify",
        id: "swell-the-riff",
        version: 2,
        role: "check",
        prompt:
          "The riff plays G and E, then A and F. In the target each note swells in, holds at full level and rings on after it ends. Change only the envelope on the mel line. Match the start and tail by ear and keep the held sound full.",
        skills: [{ skill: "D04", w: 1 }],
        code: { starter: PAD_STARTER },
        reference: { solutions: [PAD_SOLUTION], bars: 2 },
        matcher: {
          m: "controls",
          track: "mel",
          controls: [
            { control: "attack", scale: "linear", tol: 0.15 },
            { control: "release", scale: "linear", tol: 0.3 },
            { control: "sustain", scale: "linear", tol: 0.1 },
          ],
        },
        constraints: [{ c: "edit-only-regions", allowedCalls: SHAPE_CALLS, feedback: "code.edit-outside" }],
        feedbackText: {
          "code.edit-outside":
            "Use only envelope controls on the mel line. Keep the notes, wave, volume and timing as they are.",
        },
        target: { audible: true, showRoll: false },
        hints: ladder(
          "Compare the start and the end of each target note with yours. Which two stages of the envelope differ?",
          "The start is `.attack()` and the tail `.release()`, both in seconds. A beat here lasts 0.6 seconds.",
          "The swell takes about half a beat. Now the tail: longer or shorter than a beat?",
        ),
        tests: [
          { name: "reference", response: { code: PAD_SOLUTION }, expect: "pass" },
          { name: "close enough", response: { code: padWith(".attack(.25).release(1)") }, expect: "pass" },
          {
            name: "unchanged",
            response: { code: padWith("") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "the swell without the tail",
            response: { code: padWith(".attack(.3)") },
            expect: "fail",
            feedback: ["code.control-off"],
          },
          {
            name: "three seconds for three tenths",
            response: { code: padWith(".attack(3).release(.8)") },
            expect: "fail",
            feedback: ["code.control-off"],
          },
          {
            name: "the riff's notes changed as well",
            response: {
              code: code(
                ...DRUMS,
                'mel: n("<[4 ~ 2 ~] [5 ~ 4 ~]>").scale("C4:major").s("square").lpf(2000).attack(.3).release(.8).gain(.4)',
              ),
            },
            expect: "fail",
            feedback: ["code.edit-outside"],
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "ear",
      title: "Start or tail",
      minutes: 1.25,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "start-or-tail",
        version: 2,
        role: "check",
        prompt:
          "Bar 2 plays the phrase of bar 1 with one stage of the envelope changed. Listen to the start of each note and the gap after it, and pick: a softer start or a longer tail.",
        skills: [{ skill: "D04", w: 1 }],
        hints: [
          { text: "Listen to the first moment of each note in bar 2, then to the gap after it." },
          {
            text: "A longer attack blurs the start of each note; a longer release fills the gaps between notes.",
          },
          { text: "Hear it again, slower, and listen to the gaps.", replay: { rate: 0.75 } },
          "auto",
        ],
        stimulus: { src: "generator", family: "fam.snd.params", level: 3 },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: {
          ui: "choice",
          options: [
            { id: "slow-attack", label: "Softer start (longer attack)" },
            { id: "long-release", label: "Longer tail (longer release)" },
          ],
        },
        correct: {},
        srs: [{ family: "fam.snd.params", mode: "review-if-due" }],
        tests: [],
      },
    },
    {
      id: "S7",
      kind: "make",
      title: "Shape your loop",
      minutes: 2.75,
      ui: { panels: ROLL, band: CHORDS },
      example: { id: "synth-kick", code: SYNTH_KICK, bars: 2 },
      exercise: {
        kind: "code-make",
        id: "shape-your-loop",
        // v3 checks audible controls and a second part for the optional contrast.
        version: 3,
        role: "practice",
        prompt:
          "Give one part a punchy pluck, a slow swell or a long tail. One audible shape is enough. For contrast, try a different shape on a second part. A synth kick (`sbd`, or a sine with `.penv()`) is optional. Your loop plays after your song’s first loud part.",
        skills: [{ skill: "D04", w: 1 }],
        code: { starter: FILTERED },
        bars: [2, 8],
        saveAs: "sketch",
        rubric: [
          {
            id: "a-shape",
            label: "Shape one part with a slower start, a longer tail or a fall to a lower level",
            required: true,
            skills: ["D04"],
            // Carry f4 (corrections pass): what is heard, not the call. The envelope superdough plays must differ
            // from the default: a start of 20 ms or more, a tail of 100 ms or more, or a fall to .4 or under.
            // `.attack(.001)` or `.sustain(.6)` is where the sound already is.
            rule: "custom",
            fn: "control-set",
            params: { envelope: true },
          },
          {
            id: "two-shapes",
            label: "Give two parts different envelope shapes",
            required: false,
            skills: ["D04"],
            rule: "custom",
            fn: "control-set",
            params: { envelope: true, contrast: true },
          },
          {
            id: "filter-envelope-too",
            label: "Move a low-pass filter with `.lpenv()`",
            required: false,
            skills: ["D03"],
            rule: "custom",
            fn: "control-set",
            params: { control: "lpenv", not: 0 },
          },
          {
            id: "a-synth-kick",
            label: "The synth kick `sbd`, or a pitch envelope, `.penv()`",
            required: false,
            skills: ["D04"],
            rule: "custom",
            fn: "control-set",
            params: { control: "penv", not: 0, orSound: "sbd" },
          },
        ],
        hints: ladder(
          "Choose one part. Should it punch and stop, or float into the next note?",
          "A pluck falls fast to nothing: `.decay()` with `.sustain(0)`. A swell starts slowly and rings on: `.attack()` with `.release()`.",
          "Try the bass first: a decay of a fifth of a second and nothing held.",
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: FILTERED },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "minimal: the bass plucked",
            response: {
              code: code(
                ...DRUMS,
                bass('.s("sawtooth").lpf(500).decay(.15)'),
                riff('.s("square").lpf(2000).gain(.8)'),
              ),
            },
            expect: "pass",
          },
          { name: "beyond the brief: pluck and swell", response: { code: SHAPED }, expect: "pass" },
          {
            name: "beyond the brief: a sine kick with a pitch envelope, the bass plucked",
            response: { code: SYNTH_KICK_LOOP },
            expect: "pass",
          },
          {
            name: "the riff swelling in, on a line of its own",
            response: {
              code: code(
                ...DRUMS,
                bass('.s("sawtooth").lpf(500)'),
                riff('.s("square").lpf(2000).attack(.2).gain(.8)'),
              ),
            },
            expect: "pass",
          },
          {
            name: "a long tail on the riff",
            response: {
              code: code(
                ...DRUMS,
                bass('.s("sawtooth").lpf(500)'),
                riff('.s("square").lpf(2000).release(.6).gain(.8)'),
              ),
            },
            expect: "pass",
          },
          {
            name: "right function, the default shape written out",
            response: {
              code: code(
                ...DRUMS,
                bass('.s("sawtooth").lpf(500).attack(.001).sustain(.6)'),
                riff('.s("square").lpf(2000).gain(.8)'),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "plucked, then muted",
            response: {
              code: code(
                ...DRUMS,
                bass('.s("sawtooth").lpf(500).decay(.15).gain(0)'),
                riff('.s("square").lpf(2000).gain(.8)'),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "short notes with .clip() instead",
            response: {
              code: code(
                ...DRUMS,
                bass('.s("sawtooth").lpf(500).clip(.5)'),
                riff('.s("square").lpf(2000).gain(.8)'),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
