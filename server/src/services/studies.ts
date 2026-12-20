// Original compositions, kept on the server. These scores ARE the source of the performance.
// They are separate from SongDef, whose provenance and verification apply to historical tunes.
import type { SongDef } from "@oak/content-kit";
import { tempoLine } from "@oak/theory";
import type { StoredTranscription } from "../db/repos/library.ts";

type StudySpec = Pick<SongDef, "title" | "meter" | "bpm" | "swing" | "form"> & {
  id: `study.${string}`;
  ladder: 5 | 6 | 8;
  tonic: "C" | "G" | "F" | "D" | "E" | "Bb";
  mode?: "major" | "minor";
  style: string;
  listenFor: string;
  lead:
    | "piano"
    | "cleangtr"
    | "mutetpt"
    | "organ"
    | "vibes"
    | "tenor"
    | "kalimba"
    | "marimba"
    | "trumpet"
    | "rhodes";
  compPattern?: "tresillo";
  bass?: "upright" | "fingerbass";
  comp?: "jazzgtr" | "rhodes" | "piano";
};
export type OakStudy = Omit<StudySpec, "tonic" | "lead" | "bass" | "comp"> &
  Pick<SongDef, "key" | "answerKey" | "pickup" | "keyPlan" | "availableFrom"> & { year: number };
export type LadderScore = OakStudy | SongDef;

// Bass root, fifth and compact chord voicing. One chord per bar, even when the accompaniment
// answers twice. Explicit pitches make it possible to read a revealed score note by note.
const voicings = {
  C: ["c2", "g2", "c3,e3,g3"],
  C7: ["c2", "g2", "c3,e3,g3,bb3"],
  F: ["f2", "c3", "c3,f3,a3"],
  F7: ["f2", "c3", "c3,eb3,f3,a3"],
  G7: ["g2", "d3", "d3,f3,g3,b3"],
  Bb: ["bb1", "f2", "d3,f3,bb3"],
  Eb: ["eb2", "bb2", "eb3,g3,bb3"],
  Cm7: ["c2", "g2", "c3,eb3,g3,bb3"],
  Bb7: ["bb1", "f2", "d3,f3,ab3,bb3"],
  D7: ["d2", "a2", "c3,d3,f#3,a3"],
  A7: ["a1", "e2", "c#3,e3,g3,a3"],
  Am7: ["a1", "e2", "a2,c3,e3,g3"],
  Dm7: ["d2", "a2", "c3,d3,f3,a3"],
  Gm7: ["g2", "d3", "d3,f3,g3,bb3"],
  G: ["g2", "d3", "b2,d3,g3"],
  B7: ["b1", "f#2", "a2,b2,d#3,f#3"],
  E7: ["e2", "b2", "d3,e3,g#3,b3"],
  Em7: ["e2", "b2", "d3,e3,g3,b3"],
} as const;
type Chord = keyof typeof voicings;
interface Section {
  melody: string[];
  harmony: Chord[];
}

function compose(
  { tonic, mode = "major", lead, bass = "upright", comp = "jazzgtr", ...spec }: StudySpec,
  melody: string[],
  harmony: Chord[] = [],
  lengths?: readonly number[],
): OakStudy {
  const bars = melody.length;
  const spans = lengths ?? Array.from({ length: bars / 4 }, () => 4);
  let cursor = 0;
  const phrases = spans.map((length): [number, number] => {
    const from = cursor + 1;
    cursor += length;
    return [from, cursor];
  });
  if (cursor !== bars || (spec.ladder !== 5 && bars !== harmony.length))
    throw new Error(`Incomplete score for ${spec.id}`);
  const layers: SongDef["answerKey"]["layers"] = {};
  const notes = (cells: string[]) => `note("<${cells.join(" ")}>")`;
  const swing = spec.swing ? ".swingBy(1/3, 4)" : "";
  layers.melody = `${notes(melody.map((cell) => `[${cell}]`))}${swing}.s("${lead}")`;
  const lines = [tempoLine(spec.bpm, spec.meter), "", `mel: ${layers.melody}`];
  if (harmony.length) {
    const low = harmony.map((symbol) => {
      const [root, fifth] = voicings[symbol];
      if (spec.ladder === 6) return root;
      return spec.meter === "3/4" ? `[${root} ~ ${fifth}]` : `[${root} ${fifth}]`;
    });
    const grip = harmony.map((symbol) => `[${voicings[symbol][2]}]`);
    const pulse =
      spec.compPattern === "tresillo"
        ? "x ~ ~ x ~ ~ x ~"
        : spec.meter === "3/4"
          ? "~ x x"
          : spec.meter === "6/8"
            ? spec.ladder === 8
              ? "~ ~ x ~ x ~"
              : "~ x"
            : mode === "minor"
              ? "~ ~ x ~ ~ x ~ ~"
              : "~ x ~ x";
    layers.bass = `${notes(low)}.s("${bass}")`;
    layers.chords = `${notes(grip)}.struct("${pulse}").s("${comp}").gain(.5)`;
    lines.push(`bass: ${layers.bass}`, `chords: ${layers.chords}`);
  }
  return {
    ...spec,
    key: { tonic, mode },
    year: 2026,
    answerKey: {
      bars,
      code: lines.join("\n"),
      layers,
      phrases,
      ...(harmony.length ? { chords: harmony.map((symbol, i) => ({ bar: i + 1, beat: 1, symbol })) } : {}),
      ...(spec.ladder === 8
        ? { sections: phrases.map((bars, i) => ({ label: spec.form.charAt(i), bars })) }
        : {}),
    },
  };
}

function arrangement(spec: StudySpec & { ladder: 8 }, parts: Record<string, Section>): OakStudy {
  const sections = [...spec.form].map((label) => {
    const part = parts[label];
    if (!part?.melody.length || part.harmony.length !== part.melody.length)
      throw new Error(`Missing section ${label}`);
    return part;
  });
  return compose(
    spec,
    sections.flatMap((s) => s.melody),
    sections.flatMap((s) => s.harmony),
    sections.map((s) => s.melody.length),
  );
}

const swing = { subdivision: 8, amount: 1 / 3 } as const;
export const OAK_STUDIES: readonly OakStudy[] = [
  compose(
    {
      id: "study.towpath",
      title: "Towpath",
      lead: "piano",
      ladder: 5,
      style: "Walking song",
      tonic: "C",
      meter: "4/4",
      bpm: 88,
      form: "Question and answer",
      listenFor:
        "Walk four steady beats. Tap the first two bars from memory. Where does the second phrase start to differ? Which ending sounds settled?",
    },
    [
      "c4 e4 [g4 a4] g4",
      "e4 d4 e4 ~",
      "g4 g4 a4 e4",
      "d4 ~",
      "c4 e4 [g4 a4] g4",
      "a4 g4 e4 ~",
      "d4 e4 [g4 e4] d4",
      "c4",
    ],
  ),
  compose(
    {
      id: "study.ferry-light",
      title: "Ferry Light",
      lead: "cleangtr",
      ladder: 5,
      style: "Folk waltz",
      tonic: "G",
      meter: "3/4",
      bpm: 102,
      form: "Three lines",
      listenFor:
        "Sway on one and count the two lighter beats. Mark the highest pitch of each line with a raised hand. Keep counting through the breaths before you write the shorter notes.",
    },
    [
      "d4 g4 b4",
      "a4 [g4 a4] b4",
      "e5 d5 b4",
      "a4 ~ ~",
      "b4 d5 b4",
      "a4 [g4 a4] b4",
      "c5 b4 a4",
      "d5 ~ ~",
      "d4 g4 b4",
      "a4 [g4 a4] d5",
      "c5 a4 f#4",
      "g4",
    ],
  ),
  compose(
    {
      id: "study.last-tram",
      title: "Last Tram",
      lead: "mutetpt",
      ladder: 6,
      style: "Shuffle blues",
      tonic: "C",
      meter: "4/4",
      bpm: 104,
      form: "12-bar blues",
      swing,
      listenFor:
        "Follow one low note per bar and listen for an early change. Check the chords on beats two and four for sevenths. Tap the long and short swing pairs before finding their pitches.",
    },
    [
      "~ [g4 bb4] c5 [bb4 g4]",
      "a4 f4 [eb4 f4] ~",
      "[e4 g4] bb4 g4 e4",
      "c4 ~",
      "~ [c5 eb5] f5 [eb5 c5]",
      "a4 f4 [eb4 f4] ~",
      "[e4 g4] bb4 [a4 g4] e4",
      "c4 ~",
      "d5 [b4 g4] ~ f4",
      "a4 [g4 f4] eb4 c4",
      "e4 [g4 bb4] c5 ~",
      "~ [d5 b4] g4 ~",
    ],
    ["C7", "F7", "C7", "C7", "F7", "F7", "C7", "C7", "G7", "F7", "C7", "G7"],
  ),
  compose(
    {
      id: "study.after-rain",
      title: "After Rain",
      lead: "organ",
      bass: "fingerbass",
      comp: "rhodes",
      ladder: 6,
      style: "Slow gospel blues",
      tonic: "F",
      meter: "6/8",
      bpm: 58,
      form: "12-bar blues",
      listenFor:
        "Tap two big beats. Feel three subdivisions inside each. Follow the bass on each downbeat, then catch the chord on the second pulse. Does the final line turn back or come to rest?",
    },
    [
      "[~ c4 f4] a4",
      "g4 [f4 ~ c4]",
      "[f4 a4 c5] [eb5 c5 a4]",
      "f4 ~",
      "[~ f4 bb4] d5",
      "c5 [bb4 ~ f4]",
      "[a4 c5 eb5] [d5 c5 a4]",
      "f4 ~",
      "[g4 ~ c5] bb4",
      "[ab4 g4 f4] d4",
      "[c4 f4 a4] [g4 ~ e4]",
      "f4",
    ],
    ["F", "F", "F7", "F7", "Bb7", "Bb7", "F7", "F", "C7", "Bb7", "F", "F"],
  ),
  arrangement(
    {
      id: "study.night-window",
      title: "Night Window",
      lead: "vibes",
      ladder: 8,
      style: "Small-group swing",
      tonic: "F",
      meter: "4/4",
      bpm: 128,
      form: "AABA",
      swing,
      listenFor:
        "Mark each return of the opening offbeat figure and any new material. Number the bars from one. Then trace both low notes in each bar and check the chords on two and four.",
    },
    {
      A: {
        melody: [
          "[~ c5] a4 [g4 a4] c5",
          "f5 [e5 d5] c5 ~",
          "bb4 d5 [f5 e5] d5",
          "g4 [bb4 a4] g4 ~",
          "[~ c5] e5 [g5 e5] c5",
          "a4 [f4 a4] c5 ~",
          "bb4 [a4 g4] e4 g4",
          "f4 ~",
        ],
        harmony: ["F", "Dm7", "Gm7", "C7", "Am7", "Dm7", "C7", "F"],
      },
      B: {
        melody: [
          "a4 c#5 e5 [d5 c#5]",
          "d5 [a4 c5] f5 ~",
          "a4 c#5 e5 [g5 e5]",
          "f5 [e5 d5] a4 ~",
          "b4 d5 f5 [e5 d5]",
          "g5 [f5 d5] b4 ~",
          "bb4 [c5 d5] g5 e5",
          "c5 ~",
        ],
        harmony: ["A7", "Dm7", "A7", "Dm7", "G7", "G7", "C7", "C7"],
      },
    },
  ),
  arrangement(
    {
      id: "study.blue-stair",
      title: "Blue Stair",
      lead: "tenor",
      comp: "piano",
      ladder: 8,
      style: "Jazz waltz",
      tonic: "C",
      meter: "3/4",
      bpm: 120,
      form: "ABAC",
      listenFor:
        "Count in three. Sketch the shape of the first line and predict how each return will start. Follow the low part on one and three separately from the chords on two and three.",
    },
    {
      A: {
        melody: [
          "e4 [g4 c5] b4",
          "a4 e4 ~",
          "f4 [a4 d5] c5",
          "b4 g4 ~",
          "g4 [b4 e5] d5",
          "c5 a4 ~",
          "f4 [a4 c5] d5",
          "b4 g4 d4",
        ],
        harmony: ["C", "Am7", "Dm7", "G7", "Em7", "Am7", "Dm7", "G7"],
      },
      B: {
        melody: [
          "c4 g4 e4",
          "f#4 a4 c5",
          "b4 [a4 g4] e4",
          "b4 d5 g5",
          "e5 [d5 c5] b4",
          "a4 e5 c#5",
          "d5 [c5 a4] f4",
          "g4 ~ ~",
        ],
        harmony: ["C", "D7", "Em7", "G7", "C", "A7", "Dm7", "G7"],
      },
      C: {
        melody: [
          "c4 g4 e4",
          "f#4 a4 c5",
          "b4 [a4 g4] d5",
          "c#5 e5 g5",
          "f5 [e5 d5] a4",
          "b4 [c5 d5] f5",
          "e5 d5 b4",
          "c5",
        ],
        harmony: ["C", "D7", "G7", "A7", "Dm7", "G7", "C", "C"],
      },
    },
  ),
  // A third choice leaves fresh material when a learner has already seen a
  // score. Keep the change of sound audible without changing the level’s task.
  compose(
    {
      id: "study.rowan-steps",
      title: "Rowan Steps",
      ladder: 5,
      style: "Two-step",
      tonic: "E",
      mode: "minor",
      lead: "kalimba",
      meter: "2/4",
      bpm: 88,
      form: "Two paired lines",
      listenFor:
        "Keep two footsteps per bar. Notice which bar steps off the beat and which leaves the second foot in silence.",
    },
    [
      "e4 [g4 b4]",
      "[a4 g4] e4",
      "[~ b3] [e4 f#4]",
      "g4 ~",
      "e4 [g4 b4]",
      "[d5 b4] a4",
      "[~ g4] [f#4 d4]",
      "e4@3 ~",
    ],
  ),
  compose(
    {
      id: "study.matchbox",
      title: "Matchbox",
      ladder: 6,
      style: "Minor blues",
      tonic: "D",
      mode: "minor",
      lead: "marimba",
      bass: "fingerbass",
      comp: "rhodes",
      meter: "4/4",
      bpm: 96,
      form: "12-bar minor blues",
      listenFor:
        "The bass tells you when each bar begins. The keys answer twice in the gaps. Follow the first marimba idea into a higher register and back down.",
    },
    [
      "[~ a4] c5 [a4 f4] ~",
      "d4 ~ [f4 g4] a4",
      "[~ f4] a4 [c5 d5] c5",
      "a4@2 ~ [~ d5]",
      "[~ d5] f5 [d5 bb4] ~",
      "g4 ~ [bb4 c5] d5",
      "c5 a4 [~ g4] f4",
      "d4@2 ~ [d4 f4]",
      "[~ ab4] bb4 [d5 f5] d5",
      "[~ g4] a4 [c#5 e5] c#5",
      "d5 [c5 a4] f4 d4",
      "e4@2 ~ [g4 e4]",
    ],
    ["Dm7", "Gm7", "Dm7", "Dm7", "Gm7", "Gm7", "Dm7", "Dm7", "Bb7", "A7", "Dm7", "A7"],
  ),
  arrangement(
    {
      id: "study.harbour-lights",
      title: "Harbour Lights",
      ladder: 8,
      style: "Ballad in six",
      tonic: "Bb",
      lead: "trumpet",
      bass: "upright",
      comp: "jazzgtr",
      meter: "6/8",
      bpm: 74,
      form: "ABBA",
      listenFor:
        "Follow the start of each long trumpet phrase. Which one returns after a change of scene? Listen for two bass notes per bar under the shorter guitar answers.",
    },
    {
      A: {
        melody: [
          "~ f4 bb4 d5@2 c5",
          "bb4@3 g4@2 ~",
          "eb4 g4 bb4 c5@2 g4",
          "a4@3 ~ f4 a4",
          "bb4 d5 f5 d5@2 c5",
          "bb4@2 a4 g4@2 ~",
          "f4 g4 a4 c5@2 a4",
          "bb4@4 ~ ~",
        ],
        harmony: ["Bb", "Gm7", "Cm7", "F7", "Bb", "Eb", "F7", "Bb"],
      },
      B: {
        melody: [
          "g4@3 bb4 g4 f4",
          "eb4@2 f4 g4@3",
          "a4@3 c5 a4 g4",
          "f4@2 g4 a4@3",
          "bb4@2 d5 f5@2 eb5",
          "d5@2 bb4 g4@2 f4",
          "eb4 g4 bb4 d5 c5 bb4",
          "a4@3 ~ ~ ~",
        ],
        harmony: ["Eb", "Cm7", "F7", "Dm7", "Gm7", "Gm7", "Cm7", "F7"],
      },
    },
  ),
  // The short refrain doubles as the ending. The longer idea changes
  // the placement of the first attack. The bridge sustains above the
  // guitar’s 3+3+2, bringing out the changing thirds of C, E and A.
  arrangement(
    {
      id: "study.turnstile",
      title: "Turnstile",
      ladder: 8,
      style: "Electric soul",
      lead: "rhodes",
      comp: "jazzgtr",
      bass: "fingerbass",
      compPattern: "tresillo",
      tonic: "G",
      meter: "4/4",
      bpm: 104,
      form: "ABCBA",
      listenFor:
        "Keep four even beats while the guitar groups the smaller steps. Mark each time the electric piano starts a new idea. Which tune comes back at the very end?",
    },
    {
      A: {
        melody: ["b4 ~ d5@2 g4 ~ ~ ~", "c5 ~ e5@2 a4 ~ ~ ~", "a4 b4 c5@2 a4@2 f#4@2", "g4@5 ~ ~ ~"],
        harmony: ["G", "Am7", "D7", "G"],
      },
      B: {
        melody: [
          "~ d4 g4 a4 b4@3 ~",
          "~ e4 g4 a4 b4@2 d5@2",
          "c#5@3 b4 a4@2 e4@2",
          "f#4@2 ~ a4 c5@2 ~ ~",
          "~ f#4 b4 c5 d#5@3 ~",
          "e5@3 d5 b4@2 g4@2",
          "~ e4 a4 b4 c#5@2 b4@2",
          "a4@2 f#4@2 d4@2 ~ ~",
        ],
        harmony: ["G", "Em7", "A7", "D7", "B7", "Em7", "A7", "D7"],
      },
      C: {
        melody: [
          "e5@6 d5 c5",
          "eb5@6 d5 c5",
          "b4@4 g4@2 b4@2",
          "d5@4 b4@2 g#4@2",
          "a4@4 c5@4",
          "a4@4 c#5@4",
          "d5@3 c5 a4@2 f#4@2",
          "d4@4 ~ ~ ~ ~",
        ],
        harmony: ["C", "Cm7", "G", "E7", "Am7", "A7", "D7", "D7"],
      },
    },
  ),
];

export const studyOf = (id: string | null) => OAK_STUDIES.find((study) => study.id === id);
export function isOakStudy(score: LadderScore): score is OakStudy {
  return studyOf(score.id) === score;
}
export function projectStudy(t: StoredTranscription) {
  if (t.sourceKind !== "generated" || !t.ladder?.song || t.ladder.song.songId !== t.songId) return undefined;
  const study = studyOf(t.songId);
  return study && study.ladder === t.ladderLevel && t.ladder.song.level === study.ladder ? study : undefined;
}
/** Existing runs have a frozen performance. Only the original orchestration
 * differed. Recognise that exact score, never arbitrary code in a backup. */
export function studyScore(score: OakStudy, stored?: string | null) {
  const code = score.answerKey.code;
  if (!stored || stored === code) return code;
  const previous = code
    .replace(/^(mel: .*)\.s\("[a-z]+"\)/m, '$1.s("piano")')
    .replace(/^(bass: .*)\.s\("[a-z]+"\)/m, '$1.s("upright")')
    .replace(/^(chords: .*)\.s\("[a-z]+"\)/m, '$1.s("jazzgtr")');
  return stored === previous ? previous : code;
}

export const studyInfo = ({ style, listenFor }: OakStudy) => ({ style, listenFor });
