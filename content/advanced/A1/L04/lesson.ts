// A1.L04 Space (spec: content/specs/A1.md). Space is reverb and delay. `.room()` sends a part to a reverb and
// `.roomsize()` sets how big the room is; `.delay()` sends it to an echo, `.delaytime()` sets the gap in
// seconds (60 ÷ BPM a beat) and `.delayfeedback()` how many repeats. Each orbit has one reverb and one delay,
// shared by its parts (superdoughoutput.mjs `getReverb`/`getDelay`: the last note to set a size, time or
// feedback sets it for the orbit); `.orbit(2)` gives a part a space of its own.
//
// A side lesson (contracts §2.6): it opens once U03.L02 is done, so it uses only what U03.L02 guarantees plus
// A1's own unlocks (`.scope()`, `.partials()`, the filters, the envelope, and here `.delay()` at its
// alternative site, `.roomsize()`, `.delaytime()`, `.delayfeedback()` and `.orbit()`). No `ebass`, no `,` inside
// mini-notation, no chords by name, no `arrange()`.
//
// It starts from the A1 loop as A1.L03 leaves it (filtered and shaped, dry) and ends with that loop placed:
// a snare in a room and a riff that echoes on the beat. The Band plays the chords only.
//
// Unit song (content/unit-songs/A1.ts, "Turn the dial"): the Make's loop takes the bridge of the A1 song, the quiet
// part where Oak's drums stop and its tune echoes in a big room on an orbit of its own; it opens with
// the authored starter (`startFrom: 'oak'`: the lesson before is an optional side lesson the
// learner may have skipped, AUTHORING §23.9 rule 2).
//
// How it is graded: S4 is "match this echo" on the `controls` matcher (time within 0.02 s, feedback within
// 0.15), with `edit-only-regions` keeping the notes; S5 gives one part its own orbit, graded with an `events`
// match on both parts, the `orbits-differ` rule (the snare and the riff end on different orbits, so
// `.orbit(2)` on both or on the hats does not pass), `must-use tb.orbit` and `arg-matches` on the first
// `.orbit()` argument; either part may move; S6 is a `fam.snd.params` level 4
// ear step (more room or echoes); the Make requires a room size or an echo time you hear (`control-set` with
// `anyOf`, carry f4).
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

/** The A1 loop's drums: kick, snare and hats, each on its own line. */
const KICK = 'kick: s("bd ~ bd ~")';
const snare = (tail: string) => `snare: s("~ sd ~ sd")${tail}`;
const HATS = 'hats: s("hh*8").gain(.5)';
const DRUMS = [KICK, snare(""), HATS];
/** C | F under the Band's I | IV: root, root, the chord's 5th (G1 below C2, C2 above F1). */
const BASS_NOTES = "<[c2 ~ c2 g1] [f1 ~ f1 c2]>";
/** G G E G – E C – | A A F A – F C –: every note on a beat is in the Band's chord (C, then F). */
const RIFF = "<[4 4 2 4 ~ 2 0 ~] [5 5 3 5 ~ 3 0 ~]>";
const riff = (tail: string) => `mel: n("${RIFF}").scale("C4:major")${tail}`;
/** The bass as A1.L03 leaves it: filtered and plucked. */
const BASS = `bass: note("${BASS_NOTES}").s("sawtooth").lpf(500).decay(.2).sustain(0)`;
/** The riff's sound before any space is added. */
const RIFF_SOUND = '.s("square").lpf(2000)';

/** The loop as A1.L03 leaves it: shaped and dry. The Make's starter. */
const DRY = code(...DRUMS, BASS, riff(`${RIFF_SOUND}.gain(.8)`));
const ROOM_SNARE = code(KICK, snare(".room(.5).roomsize(6)"), HATS, BASS, riff(`${RIFF_SOUND}.gain(.8)`));
/** The hook: the snare in a big room, the riff echoing half a beat later on its own orbit. */
const PLACED = code(
  KICK,
  snare(".room(.5).roomsize(6)"),
  HATS,
  BASS,
  riff(`${RIFF_SOUND}.delay(.4).delaytime(.3).delayfeedback(.4).orbit(2).gain(.8)`),
);

/** S2: the riff over the drums with an echo a beat later. */
const ECHO_BEAT = code(...DRUMS, riff(`${RIFF_SOUND}.delay(.5).delaytime(.6).gain(.8)`));
/** S3: the echo half a beat later, few repeats in bar 1 and many in bar 2. */
const REPEATS = code(
  ...DRUMS,
  riff(`${RIFF_SOUND}.delay(.5).delaytime(.3).delayfeedback("<.2 .7>").gain(.8)`),
);

/** S4: the riff with an echo; only its time and its repeats change. */
const echoWith = (time: string, fb: string) =>
  code(...DRUMS, riff(`${RIFF_SOUND}.delay(.4).delaytime(${time}).delayfeedback(${fb}).gain(.8)`));
const ECHO_STARTER = echoWith("⟪.6⟫", "⟪.7⟫");
const ECHO_SOLUTION = echoWith(".3", ".3");

/** S5: the snare in a big room and the riff in a small one, on one orbit unless an `.orbit()` moves one. */
const rooms = (snareTail: string, riffTail: string) =>
  code(
    KICK,
    snare(`.room(.5).roomsize(6)${snareTail}`),
    HATS,
    riff(`${RIFF_SOUND}.room(.3).roomsize(1)${riffTail}.gain(.8)`),
  );
/** Either line may take the orbit: both ends are marked. */
const ROOMS_STARTER = rooms("⟪⟫", "⟪⟫");
const ROOMS_RIFF_MOVED = rooms("", ".orbit(2)");
const ROOMS_SNARE_MOVED = rooms(".orbit(2)", "");

/**
 * S8 (Oak 2.0, Silence and Noise): sparse chords, two hits a bar, dry and short, stacked on three lines (no `,` at
 * this gate): C (C3 E3 G3) then F (C3 F3 A3), the Band's I | IV. Card B lays a quiet bed of brown noise (A1.L02's
 * noise, low-passed) under the same chords, so the gaps between them are never silent.
 */
/** One voice of the sparse chords: its note under C in bar 1 and under F in bar 2, on beat 1 and the and of 3. */
const sparse = (underC: string, underF: string) =>
  `"<[${underC} ~ ~ ~ ~ ${underC} ~ ~] [${underF} ~ ~ ~ ~ ${underF} ~ ~]>"`;
const DRY_SHORT = '.s("triangle").decay(.3).sustain(0).gain(.5)';
const SPARSE = [
  `chords: note(${sparse("c3", "c3")})${DRY_SHORT}`,
  `chords2: note(${sparse("e3", "f3")})${DRY_SHORT}`,
  `chords3: note(${sparse("g3", "a3")})${DRY_SHORT}`,
];
const CLINICAL = code(...SPARSE);
const NOISE_BED = code(...SPARSE, 'bed: s("brown").lpf(800).gain(.12)');

const NONE = { roll: false, staff: false, keyboard: false } as const;
const ROLL = { roll: true, staff: false, keyboard: false } as const;
const CHORDS = { band: "band.two-chord-vamp", tracks: ["chords"], feel: "straight" } as const;

export default defineLesson({
  id: "A1.L04",
  version: 11,
  title: "Space",
  objective: "I can put my loop in a room and give a part echoes in time, each part in its own space.",
  key: { tonic: "C", mode: "major" },
  meter: "4/4",
  bpm: BPM,
  introduces: [],
  practises: ["D05"],
  terms: [
    { id: "term.delay", step: "S3" },
    { id: "term.feedback", step: "S4" },
  ],
  canDo: ["cd.code.space"],
  wrapAt: "S4",
  steps: [
    {
      id: "S1",
      kind: "listen",
      title: "Dry and placed",
      minutes: 0.5,
      ui: { panels: ROLL, band: CHORDS },
      example: { id: "hook", code: PLACED, bars: 2 },
      exercise: {
        kind: "listen",
        id: "dry-and-placed",
        version: 2,
        role: "practice",
        prompt:
          "Listen in the gaps after the snare. Does a sound linger there? Then follow a high note into a rest. Can you hear that note again?",
        skills: [{ skill: "D05", w: 1 }],
        hints: null,
        tests: [],
        recallCue:
          "Copy the tail of each sound with your voice. Which fades smoothly, and which breaks into separate echoes?",
        items: [
          { code: DRY, caption: "A dry snare and riff.", bars: 2 },
          { code: ROOM_SNARE, caption: "The snare rings in a room.", bars: 2 },
          { code: PLACED, caption: "The riff adds echoes half a beat later.", bars: 2 },
        ],
      },
    },
    {
      id: "S2",
      kind: "predict",
      title: "Where the echo lands",
      minutes: 0.5,
      ui: { panels: NONE },
      exercise: {
        kind: "predict",
        id: "where-the-echo-lands",
        version: 1,
        role: "practice",
        prompt:
          "The riff with an echo, `.delaytime(.6)`: each echo comes 0.6 seconds after its note. At 100 BPM a beat lasts 60 ÷ 100 = 0.6 seconds. Predict where each echo lands, and pick it.",
        skills: [{ skill: "D05", w: 1 }],
        hints: null,
        tests: [],
        code: ECHO_BEAT,
        bars: 2,
        mode: "choose",
        choices: [
          { id: "beat", label: "One beat after its note" },
          { id: "half", label: "Half a beat after its note" },
          { id: "bar", label: "On the next bar" },
        ],
        correct: ["beat"],
      },
    },
    {
      id: "S3",
      kind: "investigate",
      title: "Half a beat later",
      minutes: 1,
      ui: { panels: NONE },
      example: { id: "half-a-beat", code: REPEATS, bars: 2 },
      exercise: {
        kind: "run-investigate",
        id: "half-a-beat",
        version: 1,
        role: "practice",
        prompt:
          "The echo now comes 0.3 seconds after each note, and the `.delayfeedback()` number changes between the two bars. Listen to how long the echoes go on in each bar. Then answer both questions: which bar's echoes last longer, and which `.delaytime()` lands half a beat late.",
        skills: [{ skill: "D05", w: 1 }],
        feedbackText: {
          "investigate.wrong":
            "Not quite. Listen to the gaps in each bar: in one the echoes die at once, in the other they keep coming. A beat is 0.6 seconds here.",
        },
        hints: ladder(
          "Listen to the riff's rests in each bar. In which bar do echoes still sound there?",
          "The bars differ only in the `.delayfeedback()` number: 0.2, then 0.7. A beat at 100 BPM lasts 0.6 seconds.",
          "A whole beat is 0.6 seconds. What is half of it?",
        ),
        code: { starter: REPEATS },
        mustPlayLoops: 1,
        questions: [
          {
            q: "choice",
            prompt: "In which bar do the echoes go on longer?",
            options: [
              { id: "bar1", label: "Bar 1" },
              { id: "bar2", label: "Bar 2" },
            ],
            correct: ["bar2"],
          },
          {
            q: "number",
            prompt: "At 100 BPM, which `.delaytime()` puts the echo half a beat after its note?",
            correct: 0.3,
            tol: 0.01,
          },
        ],
        tests: [
          {
            name: "both right",
            response: { answer: { number: 0.3, choice: ["bar2"] } },
            expect: "pass",
          },
          {
            name: "bar 1",
            response: { answer: { number: 0.3, choice: ["bar1"] } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
          {
            name: "a whole beat",
            response: { answer: { number: 0.6, choice: ["bar2"] } },
            expect: "fail",
            feedback: ["investigate.wrong"],
          },
        ],
      },
    },
    {
      id: "S4",
      kind: "modify",
      title: "Match the echo",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL },
      exercise: {
        kind: "code-modify",
        id: "match-the-echo",
        version: 2,
        role: "check",
        prompt:
          "Yours echoes a beat after each note and keeps going. The target echoes half a beat after each note and dies out after two or three repeats. Change the `.delaytime()` and `.delayfeedback()` numbers on the mel line to match. Done when both are close to the target's.",
        skills: [{ skill: "D05", w: 1 }],
        code: { starter: ECHO_STARTER },
        reference: { solutions: [ECHO_SOLUTION], bars: 2 },
        matcher: {
          m: "controls",
          track: "mel",
          controls: [
            { control: "delaytime", scale: "linear", tol: 0.02 },
            { control: "delayfeedback", scale: "linear", tol: 0.15 },
          ],
        },
        constraints: [
          { c: "edit-only-regions", allowedCalls: [], feedback: "code.edit-outside" },
          // A pattern can match the first two bars and silently change later.
          // The controls matcher owns numerical tolerance. Each box sets one value.
          {
            c: "arg-matches",
            fn: "delaytime",
            argIndex: 0,
            effectiveControl: "delaytime",
            pattern: ".+",
            feedback: "code.arg-mismatch",
          },
          {
            c: "arg-matches",
            fn: "delayfeedback",
            argIndex: 0,
            effectiveControl: "delayfeedback",
            pattern: ".+",
            feedback: "code.arg-mismatch",
          },
        ],
        feedbackText: {
          "code.edit-outside":
            "Only change the two numbers in the boxes. Keep the riff, its sound and the echo level as they were.",
          "code.arg-mismatch":
            "Set one steady value in each box. The gap and the feedback should stay the same as the loop repeats.",
        },
        target: { audible: true, showRoll: false },
        hints: ladder(
          "Two numbers need to change: one sets when the echo comes, the other how long it keeps repeating. Which is which?",
          "`.delaytime()` is in seconds. A beat at 100 BPM lasts 0.6 seconds. Keep `.delayfeedback()` above zero to hear echoes. Smaller values let them fade sooner.",
          "Half a beat is half of 0.6. For the repeats, try something well under the 0.7 you have.",
        ),
        tests: [
          { name: "reference", response: { code: ECHO_SOLUTION }, expect: "pass" },
          { name: "close enough", response: { code: echoWith(".30", ".25") }, expect: "pass" },
          {
            name: "unchanged",
            response: { code: echoWith(".6", ".7") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "three seconds for three tenths",
            response: { code: echoWith("3", ".3") },
            expect: "fail",
            feedback: ["code.control-off"],
          },
          {
            name: "the time right, the repeats left long",
            response: { code: echoWith(".3", ".7") },
            expect: "fail",
            feedback: ["code.control-off"],
          },
          {
            name: "the riff's notes changed as well",
            response: {
              code: code(
                ...DRUMS,
                `mel: n("<[4 4 2 4 ~ 2 0 ~] [5 5 3 5 ~ 3 2 ~]>").scale("C4:major")${RIFF_SOUND}.delay(.4).delaytime(.3).delayfeedback(.3).gain(.8)`,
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
      title: "Two rooms",
      minutes: 1.25,
      graded: true,
      ui: { panels: ROLL },
      exercise: {
        kind: "code-modify",
        id: "two-rooms",
        version: 2,
        role: "check",
        prompt:
          "The snare wants a big room and the riff a small one. Both start on orbit 1. Add `.orbit()` with a whole number from 2 to 9 after `.roomsize()` on the snare or the mel line. You can move both. Give each part a different, steady orbit and keep the music and room settings as they are.",
        skills: [{ skill: "D05", w: 1 }],
        code: { starter: ROOMS_STARTER },
        reference: { solutions: [ROOMS_RIFF_MOVED, ROOMS_SNARE_MOVED], bars: 2 },
        // The two rooms are apart only when the snare and the riff end up on different orbits: `.orbit(2)` on
        // both, or on the hats, still leaves them sharing one reverb (corrections pass, theory-b 1).
        matcher: {
          m: "all",
          of: [
            { m: "events", pitch: "absolute", rhythm: "onsets", durations: false, tracks: ["mel", "snare"] },
            {
              m: "rubric",
              rules: [
                {
                  id: "two-rooms",
                  label: "The snare and the riff on different orbits",
                  required: true,
                  skills: [],
                  rule: "custom",
                  fn: "orbits-differ",
                  params: { a: "snare", b: "mel", maxOrbit: 9 },
                },
              ],
            },
          ],
        },
        constraints: [
          { c: "edit-only-regions", allowedCalls: ["orbit", "o"], feedback: "code.edit-outside" },
          { c: "must-use", tool: "tb.orbit", feedback: "code.must-use" },
          {
            c: "arg-matches",
            fn: "orbit",
            argIndex: 0,
            effectiveControl: "orbit",
            pattern: "^[2-9]$",
            feedback: "code.arg-mismatch",
          },
        ],
        target: { audible: false, showRoll: false },
        feedbackText: {
          "code.edit-outside":
            "Use the boxes after `.roomsize()` to set the orbit. Keep both room settings and the music as they were.",
          "code.must-use": "Give the snare or riff its own reverb with `.orbit()`.",
          "code.arg-mismatch":
            "Keep each part on a steady orbit. Move at least one of them from orbit 1 to a whole number from 2 to 9.",
          "rhythm.missing":
            "A hit went missing in bar {bar}. Use a steady orbit number so the snare and the riff keep playing.",
          "melody.wrong-degree":
            "Bar {bar}: the riff's notes changed. Add `.orbit()` and leave the notes as they are.",
        },
        hints: ladder(
          "The snare and the riff share one reverb now. How many reverbs can one orbit have?",
          "Every part starts on orbit 1. A part on another orbit gets its own reverb, with its own room size.",
          "Pick either line, the snare or the riff, and send it to orbit 2.",
        ),
        tests: [
          { name: "the riff moved", response: { code: ROOMS_RIFF_MOVED }, expect: "pass" },
          { name: "the snare moved", response: { code: ROOMS_SNARE_MOVED }, expect: "pass" },
          { name: "orbit 3", response: { code: rooms("", ".orbit(3)") }, expect: "pass" },
          {
            name: "unchanged",
            response: { code: rooms("", "") },
            expect: "fail",
            feedback: ["code.unchanged"],
          },
          {
            name: "the riff's room taken away instead",
            response: {
              code: code(
                KICK,
                snare(".room(.5).roomsize(6)"),
                HATS,
                riff(`${RIFF_SOUND}.room(0).roomsize(1).gain(.8)`),
              ),
            },
            expect: "fail",
            feedback: ["code.must-use"],
          },
          {
            name: "orbit 1 written out",
            response: { code: rooms("", ".orbit(1)") },
            expect: "fail",
            feedback: ["code.arg-mismatch"],
          },
          {
            name: "both lines sent to orbit 2, so they still share one",
            response: { code: rooms(".orbit(2)", ".orbit(2)") },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "the hats moved, the snare and the riff left together",
            response: {
              code: code(
                KICK,
                snare(".room(.5).roomsize(6)"),
                `${HATS}.orbit(2)`,
                riff(`${RIFF_SOUND}.room(.3).roomsize(1).gain(.8)`),
              ),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "each line on an orbit of its own",
            response: { code: rooms(".orbit(2)", ".orbit(3)") },
            expect: "pass",
          },
          {
            name: "the snare on orbit 4",
            response: { code: rooms(".orbit(4)", "") },
            expect: "pass",
          },
        ],
      },
    },
    {
      id: "S6",
      kind: "ear",
      title: "Room or echoes",
      minutes: 1.25,
      graded: true,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "room-or-echoes",
        version: 2,
        role: "check",
        prompt:
          "Bar 2 repeats the phrase of bar 1 with a space added around it. Listen to what follows each note in bar 2, and pick: more room or echoes.",
        skills: [{ skill: "D05", w: 1 }],
        hints: [
          { text: "After each note in bar 2, do you hear a wash or a repeat?" },
          {
            text: "A reverb is a smooth wash around the sound. A delay repeats the note, clearly, after a gap.",
          },
          { text: "Hear it again, slower, and listen to the end of bar 2.", replay: { rate: 0.75 } },
          "auto",
        ],
        stimulus: { src: "generator", family: "fam.snd.params", level: 4 },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: {
          ui: "choice",
          options: [
            { id: "room", label: "More room (reverb)" },
            { id: "delay", label: "Echoes (delay)" },
          ],
        },
        correct: {},
        srs: [{ family: "fam.snd.params", mode: "review-if-due" }],
        tests: [],
      },
    },
    {
      // Oak 2.0 (W2): the book's Silence and Noise, an ungraded compare. Clinical gaps or a bed under them are both
      // choices; the question only asks the learner to hear which card fills its gaps.
      id: "S8",
      kind: "compare",
      title: "Clinical or a bed",
      minutes: 0.5,
      ui: { panels: NONE },
      exercise: {
        kind: "identify",
        id: "clinical-or-a-bed",
        reviewPart: { track: "bed", label: "The background noise alone" },
        version: 1,
        role: "practice",
        prompt:
          "Listen to card A and card B: the same short, dry chords, two a bar. Listen to the gaps between the chords, and pick the card where something still sounds in them.",
        skills: [{ skill: "D05", w: 1 }],
        hints: ladder(
          "Listen right after each chord dies away. Is it quiet there in both cards?",
          "In one card the gaps are silent. In the other a soft, dark hiss stays under everything, chords or no chords.",
          "Play card A, then card B, and listen to the end of beat 4 in each.",
        ),
        stimulus: { src: "code", code: CLINICAL, bars: 2, showCode: false },
        cue: { context: "none", countInBars: 0, click: false, replays: -1 },
        answer: {
          ui: "choice",
          layout: "audio-cards",
          options: [
            { id: "clinical", label: "Card A", audio: CLINICAL, audioBars: 2 },
            { id: "bed", label: "Card B", audio: NOISE_BED, audioBars: 2 },
          ],
        },
        correct: { choice: ["bed"] },
        feedbackText: {
          "id.wrong":
            "Not that card. Listen right after each chord fades in both cards: compare whether the gap drops to complete silence or keeps a soft, steady sound underneath.",
        },
        tests: [
          { name: "the card with a bed", response: { answer: { choice: ["bed"] } }, expect: "pass" },
          {
            name: "the clinical card",
            response: { answer: { choice: ["clinical"] } },
            expect: "fail",
            feedback: ["id.wrong"],
          },
        ],
      },
    },
    {
      id: "S7",
      kind: "make",
      title: "Place your loop",
      minutes: 2.75,
      ui: { panels: ROLL, band: CHORDS },
      exercise: {
        kind: "code-make",
        id: "place-your-loop",
        version: 2,
        role: "practice",
        prompt:
          "Give at least one part a bigger room or an echo you time yourself. For a bigger room, raise `.room()` above zero and set `.roomsize()` above 2.5. For an echo, raise `.delay()` above zero and set the gap in seconds with `.delaytime()`. Your loop fills your song’s quiet part, where Oak’s drums stop.",
        skills: [{ skill: "D05", w: 1 }],
        code: { starter: DRY },
        bars: [2, 8],
        saveAs: "sketch",
        rubric: [
          {
            id: "a-space-you-set",
            label: "Give a part an audible room with `.roomsize()` above 2.5 or an echo with a time you set",
            required: true,
            skills: ["D05"],
            // Carry f4 (corrections pass): what is heard, not the call. A room bigger than the one you get without
            // `.roomsize()` (about 2), on a part sent to the reverb; or echoes timed by `.delaytime()` on a part sent
            // to the delay. A size or a time on a dry part sets nothing you hear.
            rule: "custom",
            fn: "control-set",
            params: {
              anyOf: [
                { control: "roomsize", above: 2.5 },
                { control: "delaytime", above: 0 },
                { control: "delaysync", above: 0 },
              ],
            },
          },
          {
            id: "echoes",
            label: "Add audible echoes to a part",
            required: false,
            skills: ["D05"],
            rule: "custom",
            fn: "control-set",
            params: { anyOf: [{ control: "delay", above: 0 }] },
          },
          {
            id: "own-orbit",
            label: "Use `.orbit()` to separate one part from the others",
            required: false,
            skills: ["D05"],
            rule: "custom",
            fn: "orbits-differ",
            params: { own: true },
          },
        ],
        hints: ladder(
          "Pick the part that would sound best further away, the snare or the riff, and give it a room or echoes. Which one?",
          "`.room()` sends a part to the reverb and `.roomsize()` sets how big the room is. `.delay()` sends it to the echo and `.delaytime()` sets when, in seconds.",
          "Try the snare first. Set the room level to half and the size above 2.5.",
        ),
        tests: [
          {
            name: "the starter as it is",
            response: { code: DRY },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "minimal: the snare in a big room",
            response: {
              code: code(KICK, snare(".room(.4).roomsize(4)"), HATS, BASS, riff(`${RIFF_SOUND}.gain(.8)`)),
            },
            expect: "pass",
          },
          { name: "beyond the brief: room and echoes", response: { code: PLACED }, expect: "pass" },
          {
            name: "echoes timed to half a beat on the riff",
            response: {
              code: code(KICK, snare(""), HATS, BASS, riff(`${RIFF_SOUND}.delay(.3).delaytime(.3).gain(.8)`)),
            },
            expect: "pass",
          },
          {
            name: "the riff in a big room of its own",
            response: {
              code: code(
                KICK,
                snare(""),
                HATS,
                BASS,
                riff(`${RIFF_SOUND}.room(.4).roomsize(5).orbit(2).gain(.8)`),
              ),
            },
            expect: "pass",
          },
          {
            name: "right function, nothing sent: a room size on a dry snare",
            response: {
              code: code(KICK, snare(".roomsize(6)"), HATS, BASS, riff(`${RIFF_SOUND}.gain(.8)`)),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "right function, nothing sent: an echo time with no delay",
            response: {
              code: code(KICK, snare(""), HATS, BASS, riff(`${RIFF_SOUND}.delaytime(.3).gain(.8)`)),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "right function, the size you already had",
            response: {
              code: code(KICK, snare(".room(.5).roomsize(2)"), HATS, BASS, riff(`${RIFF_SOUND}.gain(.8)`)),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
          {
            name: "a room with no size",
            response: {
              code: code(KICK, snare(".room(.5)"), HATS, BASS, riff(`${RIFF_SOUND}.gain(.8)`)),
            },
            expect: "fail",
            feedback: ["rubric.unmet"],
          },
        ],
      },
    },
  ],
});
