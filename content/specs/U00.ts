// U00 Onboarding: the unit spec (rendered to content/specs/U00.md by `bun scripts/content/spec.ts`).
import { ONBOARDING_LOOP } from "../lib/first-loop.ts";
import type { UnitSpec } from "./types.ts";

export { ONBOARDING_LOOP };

const C = { tonic: "C", mode: "major" } as const;

export const U00: UnitSpec = {
  unit: "U00",
  title: "Onboarding",
  summary:
    "Two short sessions take a learner from a first edit to a first musical choice. In Hello, Loop they meet the band and choose how to listen. In Find the Home Note they follow one pitch by ear and choose the ending of Sketch 002.",
  conventions: [
    "Both lessons use the onboarding loop (`ONBOARDING_LOOP` in content/specs/U00.ts, the STYLE §14 opener with named labels). Import it from content/lib/first-loop.ts in both lessons. content:check and the grader treat all U00 code as a preview context (`ONBOARDING_PREVIEW` in content/validate/harness.ts), so its locked tools lint clean there and nowhere else.",
    "The learner edits only `n` values in the melody line (the 'one editable number' of rule 5a): mark them as editable regions (`⟪…⟫`) and use `edit-only-regions` where a step is checked. No other tool is taught or named: the Coda's Toolbox ceremony, not the prose, says what unlocks.",
    "Headphones, timing and voice setup live in Hello, Loop. Learners can return to settings from the first listening step without repeating calibration.",
    "U00 Makes need no Band: the onboarding loop is already a full band. Set `ui.band: false` with a one-line reason comment.",
    "Voice: this is the learner's first ten minutes. Short sentences, no theory words before their sound (no 'tonic', 'scale', 'degree', 'chord' as teaching), no promises about what the app hears beyond what it measures. Mic copy, verbatim: 'Your voice is analysed live on this computer. Nothing is recorded or sent.'",
  ],
  lessons: [
    {
      id: "U00.L01",
      author: "U00",
      idea: "Code makes music here: each line is a musician, and changing one number changes what you hear.",
      hook: {
        hear: "The onboarding loop building up: drums alone, then bass, then chords, then the piano melody (one listen item per layer).",
        code: ONBOARDING_LOOP,
        preview: true,
      },
      key: C,
      meter: "4/4",
      bpm: 92,
      canDo: ["cd.code.first-loop"],
      uses: ["tb.label", "tb.feature.transport", "tb.feature.roll", "tb.feature.studio", "tb.feature.tutor"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          what: "Four items: drums; + bass; + chords; + melody (the loop builds up). Roll in part colours, no staff.",
          term: "term.loop",
        },
        {
          kind: "investigate",
          exercise: "run-investigate",
          answer: ["choice"],
          minutes: 0.75,
          what: "Mute lines with the buttons: which line plays the lowest notes? (bass) How many different notes does it play? (four)",
          term: "term.timbre",
        },
        {
          kind: "modify",
          exercise: "code-modify",
          answer: ["code"],
          minutes: 1,
          what: "Change the highlighted last melody number (`⟪4⟫`) to any number from 0 to 7 and run. Not graded: any change passes (`edit-only-regions`, `max-changed-tokens` 1); the unchanged starter fails with `code.unchanged`.",
        },
        {
          kind: "concept",
          minutes: 0.75,
          what: "Meet the tutor: it is docked on the right and knows this lesson; one suggested question. The connection card (API key or Claude login) is the onboarding flow's `onb.tutor` screen, skippable.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2.5,
          what: "Sketch 001. Move the second note earlier or try another edit. Play, compare the affected bars before and after if you like, and save your version.",
        },
      ],
      wrapAt: 3,
      make: {
        brief: "Make the loop yours: change any of the melody's numbers, run it, and save it as Sketch 001.",
        required: {
          rule: "tracks",
          label: "The loop still plays (at least two parts)",
          why: "`tracks` min 2. Saving is never blocked; the rule only catches a loop the learner emptied by accident.",
        },
        suggestions: ["the melody changed (no generic rule: leave it to the tutor's first note)"],
        band: false,
        flavours: "No Band; the flavour choice is made later in onboarding (`onb.prefs`).",
      },
      srs: [],
      mistakes: [
        "unchanged starter in the modify: `code.unchanged`",
        "edited outside the highlighted number: `code.edit-outside`",
      ],
      connects: {
        back: "Nothing: this is the first screen after 'Start sound'.",
        forward: "U00.L02 follows one pitch across a silence. U01.L01 takes the drums apart.",
      },
      notes: [
        "The deterministic reaction keyed by the chosen number (ux §8 `onb.react`, 8 variants) is app copy owned by the onboarding flow; the lesson's own pass text stays general and true for every value.",
        "Two terms: `term.loop` (S1 pass text, after the loop has played) and `term.timbre` (S2).",
      ],
    },
    {
      id: "U00.L02",
      author: "U00",
      idea: "Hold a note through a rest. Recognise two Cs and choose an ending by ear.",
      hook: {
        hear: "One C on piano, a space for a silent echo, then the same note again.",
        code: 'setcpm(92/4)\n\nmel: n("0 ~ ~ 0").scale("C4:major").s("piano")',
        preview: true,
      },
      key: C,
      meter: "4/4",
      bpm: 92,
      canDo: ["cd.sing.first-note"],
      uses: ["tb.feature.tuner", "tb.label"],
      steps: [
        {
          kind: "listen",
          exercise: "listen",
          minutes: 0.75,
          what: "Remember the piano note through the silence. Audio and voice settings are optional.",
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          what: "Two four-note groups end on D and C. Hear which comes back to the first note.",
        },
        {
          kind: "listen",
          exercise: "listen",
          minutes: 1,
          what: "Trace a climb and a descent. Hear low C at 0 and high C at 7.",
        },
        {
          kind: "compare",
          exercise: "identify",
          answer: ["choice"],
          minutes: 1,
          what: "Decide by ear whether a fresh four-note line ends higher or lower than it started.",
        },
        {
          kind: "sing",
          exercise: "sing",
          answer: ["mic"],
          minutes: 1.25,
          what: "Hear C4 over C on a soft keyboard. Hum or sing back one note. Quiet mode uses an ungraded listening self-check.",
        },
        {
          kind: "make",
          exercise: "code-make",
          answer: ["code"],
          minutes: 2,
          what: "Sketch 002: the loop again; make the melody end on the note you just heard (home).",
        },
      ],
      wrapAt: 4,
      make: {
        brief:
          "The loop is back, and this time the band ends on its home chord (bar 4: C instead of G, so the home note is not a sus4 over G). Change the last melody number so the tune ends on the note that feels like home too, then save.",
        required: {
          rule: "ends-on-degree",
          label: "The melody ends on the home note",
          why: "`ends-on-degree` [\"1\"] on `mel`: the learner heard C, then chose an ending (`0` or `7`). The word 'degree' stays out of the prose.",
        },
        suggestions: [],
        band: false,
        flavours: "No Band.",
      },
      srs: [{ family: "fam.pit.match", mode: "seed" }],
      mistakes: ["unchanged loop (ends on 5): `rubric.unmet`"],
      connects: {
        back: "U00.L01's loop and its editable melody numbers.",
        forward:
          "U01.L01 starts the course with the pulse; singing returns in U02.L07 and from U03.L02 on numbers.",
      },
      notes: [
        "The first sing uses the lenient 100-cent window after octave folding.",
        "The singing step is optional. The listening route gives no voice evidence.",
        "Sing tests are pending in content CI (no recorded fixtures).",
      ],
    },
  ],
  capstones: [],
};
