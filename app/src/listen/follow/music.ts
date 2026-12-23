import type { KeySpec, NEvent } from "@oak/content-kit";
import { instrumentMidi } from "@oak/grader";
import { stripComments } from "@oak/grader/song";
import { noteToMidi, tempoLine } from "@oak/theory";
import { toneName } from "../../lib/tone-name.ts";
import type { StarterSong } from "../../studio/templates.ts";
import { displayToneName } from "../display-tone.ts";
import { soundingEvents } from "../write/compare.ts";
import { expression } from "../write/phrase.ts";

const palette = [
  ["C", "major", "vibes"],
  ["E", "minor", "piano"],
  ["F", "major", "cleangtr"],
  ["A", "minor", "vibes"],
  ["D", "major", "piano"],
  ["G", "major", "cleangtr"],
  ["C", "minor", "piano"],
  ["Bb", "major", "vibes"],
  ["D", "minor", "cleangtr"],
  ["Eb", "major", "piano"],
  ["G", "minor", "vibes"],
  ["A", "major", "cleangtr"],
] as const;

// Each cell holds the solo, the band line for saved scores 1 and 2, and
// three alternative degrees. Score 3 uses just one alternative, on its own
// beat. This keeps the contours singable even when the opening changes.
const cells = [
  [
    [4, 2, 0],
    [4, 2, 1],
    [1, 3, 1],
  ],
  [
    [2, 4, 0],
    [2, 1, 0],
    [5, 1, 2],
  ],
  [
    [0, 2, 4],
    [0, 2, 7],
    [2, 1, 7],
  ],
  [
    [4, 7, 5],
    [4, 7, 4],
    [5, 2, 4],
  ],
  [
    [7, 4, 2],
    [7, 5, 2],
    [4, 5, 4],
  ],
  [
    [2, 1, 0],
    [2, 4, 0],
    [4, 4, 2],
  ],
  [
    [0, 4, 2],
    [0, 4, 5],
    [1, 3, 5],
  ],
  [
    [7, 5, 4],
    [7, 2, 4],
    [4, 2, 5],
  ],
  [
    [0, 1, 2],
    [0, 4, 2],
    [1, 4, 1],
  ],
  [
    [2, 0, 4],
    [2, 0, 2],
    [1, 3, 2],
  ],
  [
    [4, 2, 4],
    [4, 0, 4],
    [0, 0, 2],
  ],
] as const;
export type Part = "solo" | "mix";
export const referencePitches = Array.from({ length: 49 }, (_, i) => 48 + i);
export const METER = "3/4";
// Keep the first call, then change register and instrument over small, singable
// moves before asking for a sixth on a high vibraphone. The full set follows.
const opening = [
  {
    key: 1,
    pair: [
      [2, 1, 0],
      [2, 1, 2],
    ],
  },
  {
    key: 2,
    pair: [
      [0, 1, 2],
      [0, 1, 0],
    ],
  },
  {
    key: 3,
    pair: [
      [2, 3, 2],
      [2, 3, 4],
    ],
  },
  {
    key: 4,
    pair: [
      [4, 2, 1],
      [4, 2, 0],
    ],
  },
  {
    key: 6,
    pair: [
      [0, 1, 2],
      [0, 1, 3],
    ],
  },
] as const;
export const TOTAL = palette.length * cells.length + opening.length;
export const CURRENT_SCORE = 3;
export type Edition = 1 | 2 | typeof CURRENT_SCORE;

// Each cell visits all twelve keys. Vary the beat across both key and
// contour so that a familiar sound alone never gives away the position.
const beatOffsets = [2, 2, 1, 1, 0, 0, 0, 2, 1, 1, 0, 2];

export function tune(index: number, edition: Edition = CURRENT_SCORE) {
  // A saved take always comes back to the performance the learner heard.
  const original = edition === 1;
  const intro = original ? undefined : opening[index - 1];
  const seed = original || index <= opening.length ? index : index - opening.length;
  const [tonic, mode, lead] = palette[intro?.key ?? seed % palette.length] ?? palette[0];
  const key: KeySpec = { tonic, mode };
  const home = (noteToMidi(`${tonic}4`) ?? 60) - (["A", "Bb"].includes(tonic) ? 12 : 0);
  const steps = mode === "major" ? [0, 2, 4, 5, 7, 9, 11, 12] : [0, 2, 3, 5, 7, 8, 10, 12];
  const pitches = (degrees: readonly number[], octave: number) =>
    degrees.map((n) => home + octave * 12 + (steps[n] ?? 0));
  const cell = (seed * 7) % cells.length;
  const [one, saved, alternatives] = cells[cell] ?? cells[0];
  const beat = (cell + (beatOffsets[seed % palette.length] ?? 0)) % 3;
  const [call, answer] =
    edition === 3 && index > opening.length
      ? [one, one.map((n, i) => (i === beat ? (alternatives[i] ?? n) : n))]
      : (intro?.pair ?? [one, saved]);
  const high = seed % 4 === 0 || seed % 4 === 3;
  const solo = pitches(call, high ? 0 : 1);
  const mix = pitches(answer, high ? 1 : 0);
  const root = home - 12 < 48 ? home : home - 12;
  const bass = root - 12;
  const inner = original
    ? index % 3 === 0
      ? [
          [0, 2],
          [1, 4],
          [0, 2],
        ]
      : index % 3 === 1
        ? [
            [2, 4],
            [1, 4],
            [0, 2],
          ]
        : [
            [0, 2],
            [0, 3],
            [2, 4],
          ]
    : support(answer, mode, seed);
  const tones = inner.map((pair) => pair.map((d) => root + (steps[d] ?? 0)));
  const lows = [bass, bass + (!original && answer[1] === 5 ? 5 : 7), bass + (seed % 2 === 0 ? 0 : 12)];
  const bpm = [84, 92, 76, 88, 80][index % 5] ?? 84;
  const name = (m: number) => toneName(m, key).toLowerCase();
  const band = [
    `keys: note("${tones.map((ns) => `[${ns.map(name).join(",")}]`).join(" ")}").s("rhodes").gain(.21)`,
    `bass: note("${lows.map(name).join(" ")}").s("upright").gain(.48)`,
    'drums: s("bd rim rim").bank("RolandTR909").gain(".24 .13 .13")',
  ];
  return { index, key, home, solo, mix, bpm, lead, band, tones, lows, name };
}
// The lead can be as low as the tonic. Put the inner parts below it,
// leave space for the rising bass, and avoid a minor ninth against the
// held third or sixth. The second beat can lean on V, I over V, or IV.
function support(line: readonly number[], mode: KeySpec["mode"], seed: number) {
  const tonic = (degree: number | undefined, up: boolean) => {
    if (degree === 1 && mode === "minor") return up ? [4, 6] : [0, 4];
    if (degree === 5 && mode === "minor") return up ? [2, 6] : [0, 2];
    return up ? [2, 4] : [0, 2];
  };
  const middle =
    line[1] === 5
      ? [0, 3]
      : line[1] === 2 || line[1] === 0 || line[1] === 7
        ? [0, 2]
        : line[1] === 3
          ? [1, 6]
          : seed % 3 === 2
            ? [1, 3]
            : [1, 6];
  return [tonic(line[0], seed % 3 === 1), middle, tonic(line[2], seed % 2 !== 0 || seed % 3 === 2)];
}
export type Tune = ReturnType<typeof tune>;
export function pattern(t: Tune, pitches: readonly number[], instrument = "piano") {
  return `note("${pitches.map(t.name).join(" ")}").s("${instrument}").gain(.75)`;
}
function sourceVoice(t: Tune, part: Part) {
  const soloInstrument = t.lead === "piano" ? "vibes" : "piano";
  return part === "solo" ? soloInstrument : t.lead;
}
export function line(t: Tune, part: Part) {
  return pattern(t, t[part], sourceVoice(t, part));
}
// Copy only beat one, including the accompaniment. Always keep the
// answer implicit, even when the learner lands on the right pitch.
export type OpeningSound = "original" | "piano" | "lower";
export function compareOpening(t: Tune, part: Part, pitch: number, sound: OpeningSound = "original") {
  const offset = sound === "lower" ? 12 : 0;
  const twice = (n: string) => `"~ ${n} ${n}"`;
  const first = twice(t.name((t[part][0] ?? t.home) - offset));
  const test = t.name(pitch - offset);
  const keys = twice(`[${t.tones[0]?.map(t.name).join(",")}]`);
  return [
    tempoLine(t.bpm, METER),
    `reference: note("${test} ~ ${test}").s("piano").gain(.55).release(.06)`,
    `melody: note(${first}).s("${sound === "original" ? sourceVoice(t, part) : "piano"}").gain(.75)`,
    ...(part === "solo" || sound !== "original"
      ? []
      : [
          `keys: note(${keys}).s("rhodes").gain(.21)`,
          `bass: note(${twice(t.name(t.lows[0] ?? t.home))}).s("upright").gain(.48)`,
          'drums: s("~ bd bd").bank("RolandTR909").gain(.24)',
        ]),
  ].join("\n");
}
function voiced(text: string, sound: string) {
  const part = expression(text);
  const visible = stripComments(part).trimEnd();
  if (/\.(?:s|sound)\s*\(/.test(visible)) return part;
  // Insert before a trailing comment so the requested instrument sounds.
  return `${part.slice(0, visible.length)}.s("${sound}")${part.slice(visible.length)}`;
}
export function music(t: Tune, melody: string, band: boolean) {
  return [tempoLine(t.bpm, METER), `melody: ${voiced(melody, "piano")}`, ...(band ? t.band : [])].join("\n");
}
/** Two piano taps on a pitch the learner picked and a beat to imagine
 * the start. The next bar stays in the source register and instrument. */
export function tunedLine(t: Tune, part: Part, pitch: number) {
  const name = t.name(pitch);
  const reference = `note("${name} ${name} ~").s("piano").gain(.65).release(.06)`;
  const backing =
    part === "solo"
      ? []
      : t.band.map(
          (track) => `${track.slice(0, track.indexOf(":"))}: arrange([1, s("~")], [1, ${expression(track)}])`,
        );
  return [
    tempoLine(t.bpm, METER),
    `melody: arrange([1, ${reference}], [1, ${line(t, part)}])`,
    ...backing,
  ].join("\n");
}

export function replySong(t: Tune, code: string): StarterSong {
  const draft = voiced(code, t.lead);
  return {
    id: `write-follow-${t.index}`,
    name: `Three notes · ${t.index + 1}`,
    key: t.key,
    bpm: t.bpm,
    meter: METER,
    bars: 2,
    about: "Your three notes over the band, with a second bar for an answer.",
    hint: "Keep the first note in the second bar. Change the last two. Which ending brings you home?",
    code: [
      tempoLine(t.bpm, METER),
      "",
      `const melodyCall = ${draft}`,
      `const melodyReply = ${draft}`,
      "",
      "melody: arrange([1, melodyCall], [1, melodyReply])",
      ...t.band,
    ].join("\n"),
  };
}
function soundingPitch(e: NEvent) {
  if (e.drum || e.midi === null) return NaN;
  const midi = instrumentMidi(e);
  if (midi === null) throw Error("That sound has no clear pitch. Try a piano at its normal speed.");
  if (!Number.isFinite(midi) || Math.abs(midi - Math.round(midi)) >= 0.005)
    throw Error(
      e.midi === midi || e.controls?.speed === undefined
        ? "That pitch falls between piano keys. Try the nearest key."
        : "Try a normal playback speed. Changing sample speed can silence a note or put it between keys.",
    );
  return Math.round(midi);
}

export function notesIn(events: readonly NEvent[]) {
  const notes = soundingEvents(events);
  const pitches = notes.map(soundingPitch);
  if (
    notes.length !== 3 ||
    pitches.some((p) => !Number.isInteger(p) || p < 12 || p > 119) ||
    notes.some((e, i) => Math.abs(e.onset[0] / e.onset[1] - i / 3) > 0.01)
  )
    throw Error('Try three single pitches, one on each beat. For example, note("a4 a4 a4").');
  return pitches;
}

/** A comparison of relative pitch after both first takes. Keep every
 * interval signed, including octave changes. Never wrap individual notes. */
export function fromMiddleC(pitches: readonly number[]) {
  const offset = 60 - Number(pitches[0]);
  const shifted = pitches.map((n) => n + offset);
  return shifted.length === 3 && shifted.every((n) => n >= 24 && n <= 96) ? shifted : null;
}

export function hearFeedback(target: readonly number[], draft: readonly number[]) {
  const miss = target.findIndex((m, i) => m !== draft[i]);
  if (miss < 0) return "All three pitches match in the same octave.";
  const distance = Number(draft[miss]) - Number(target[miss]);
  if (distance % 12 === 0 && target.every((m, i) => draft[i] === m + distance))
    return `You kept both jumps and all three note names. Your line is ${distance > 0 ? "higher" : "lower"}. Try changing the octave number on each note.`;
  if (target.every((m, i) => draft[i] === m + distance))
    return `Both jumps match. Your whole line is ${distance > 0 ? "higher" : "lower"}. Try the first note against your reference, then move the shape ${distance > 0 ? "down" : "up"}.`;
  const at = ["first", "second", "last"][miss];
  const ending = miss === 0 && target[1] === draft[1] && target[2] === draft[2];
  if (distance % 12 === 0)
    return `${ending ? "Keep the last two notes. " : ""}The ${at} note has the right name. Listen for the octave.`;
  if (miss === 0) {
    const opening = `Your first note is ${distance > 0 ? "higher" : "lower"}.`;
    return ending
      ? `${opening} Keep the last two notes. Compare the opening with your reference.`
      : `${opening} Hold onto the first sound while you play your reference.`;
  }
  const before = Number(target[miss - 1]);
  const move = (m: number) => (m === before ? "stays still" : m > before ? "rises" : "falls");
  const wanted = move(Number(target[miss]));
  const got = move(Number(draft[miss]));
  return wanted !== got
    ? `At the ${at} note, your line ${got}. The melody ${wanted}. Listen to just that pair.`
    : `Your ${at} note moves the right way. Listen for a ${Math.abs(Number(target[miss]) - before) < Math.abs(Number(draft[miss]) - before) ? "smaller" : "larger"} jump.`;
}

/** A single comparison after committing both takes. Keep each sound one
 * beat long, then give the learner a beat of silence to remember the jump.
 * If the opening was wrong, compare against a known note first. */
export function jumpCheck(t: Tune, part: Part, guess: readonly number[], reference: number, lower = false) {
  const wanted = t[part];
  const index = wanted.findIndex((n, i) => n !== guess[i]);
  if (index < 0) return null;
  const shift = lower ? 12 : 0;
  const from = (index === 0 ? reference : Number(wanted[index - 1])) - shift;
  const cues = [Number(wanted[index]) - shift, Number(guess[index]) - shift];
  const description =
    index === 0
      ? `Reference ${displayToneName(from, t.key)} to the first note`
      : index === 1
        ? "First to second note"
        : "Second to last note";
  const items = cues.map((to, i) => ({
    id: String(i),
    label: i === 0 ? "Melody" : "Your take",
    meter: METER as typeof METER,
    bars: 1,
    code: music(t, `note("${t.name(from)} ${t.name(to)} ~").s("piano").gain(.75)`, false),
  }));
  return { description, items };
}
