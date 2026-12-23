// Oak's own renditions of the 1920s standards (contracts §2.8, §6.12; content/specs/CF.md "The three standards"):
// the three CF-T songs of ladder L8 (Five Foot Two, Ain't She Sweet, Bye Bye Blackbird) and Sweet Georgia Brown
// (U15.L05, ladder L6). Each `song.ts` is built from its registry entry (content/repertoire/index.ts), so title,
// year, status, provenance, key, meter, pickup and form are stated once.
//
// A setting is the tune in note names, one mini-notation group per bar; a group that ends in `@2` spans two bars,
// which is how a note tied over a bar line is written (`"[e4@7 ~]@2"`: an E held for seven beats). From U13 on
// the tunes keep their real rhythm: ties, dots and syncopation are in, eighths written straight (the song
// declares `swing`, the pattern source swings them and the grader straightens them, contracts §6.10). The harmony
// is one chord symbol a bar, or two (the second from beat 3), in the palette the learner can write at CF-T.S1:
// triads, the five seventh qualities and diminished sevenths (no sixth, ninth or suspended chord: a source's C6 is
// set as C, a D9 as D7, and the setting note says so).
//
// From those come the four layers of the rendition (CF.md "The source and its realism"): drums on a ride and a
// backbeat, a two-feel bass (two half notes a bar: the root, then the fifth; in a bar of two chords, each root),
// comping chords on beats 2 and 4 in close position (`.struct("~ x ~ x")`), and the tune. The tune and the bass are
// written as the learner writes them, in degrees over the key (`n` is degree − 1; a note outside the key is a
// degree and a sign, `n("4#")` for ♯5), the chords in note names. The voicings come from @oak/theory
// (`parseChordSymbol`, `chordPcs`), so a chord symbol and its notes cannot disagree.
//
// `verifiedBy` stays the pending marker: no human has checked these answer keys against the cited prints.
// standards.test.ts checks each against a separate transcription (an ABC text kept in the test), attack by attack.
import { defineSong, type KeyPlanEntry, type SongDef, type SongId, type SwingSpec } from "@oak/content-kit";
import { belowLowIntervalLimit, chordPcs, parseChordSymbol, tempoLine } from "@oak/theory";
import { PENDING_VERIFIER } from "./fragment.ts";
import { songById } from "./index.ts";
import { type BarHarmony, chartOf } from "./tunes.ts";

/** Swing 8ths, as every standard declares (CF.md: "Oak's rendition swings its eighths"). */
export const SWING_8THS: SwingSpec = { subdivision: 8, amount: 1 / 3 };

export interface StandardSetting {
  id: SongId;
  bpm: number;
  /** One mini-notation group per bar in note names; `@n` after a group's closing bracket spans n bars. */
  melody: readonly string[];
  /** One entry per bar. */
  harmony: readonly BarHarmony[];
  /** The sections in order (the form map's answer), 1-based bars inclusive; also the phrases unless given. */
  sections: readonly { label: string; bars: [number, number] }[];
  /** The key in force at each modulation, starting with the home key. */
  keyPlan?: KeyPlanEntry[];
  /** Alternative defensible form-label sequences over the same section boundaries (e.g. ABCA / ABAC). */
  altForms?: readonly (readonly string[])[];
  /** Phrases when they are not the sections (the L6 song cuts 4-bar lines). */
  phrases?: readonly [number, number][];
  /** How Oak's setting departs from its source, in words. */
  setting: string;
}

// Names by pitch class: sharps for the raised notes of applied dominants (F♯, C♯, G♯), flats for E♭ and B♭; a
// chord on a flat root is spelled in flats.
const SHARP = ["c", "c#", "d", "eb", "e", "f", "f#", "g", "g#", "a", "bb", "b"] as const;
const FLAT = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"] as const;
const nameOf = (midi: number, flats: boolean): string =>
  `${(flats ? FLAT : SHARP)[midi % 12]}${Math.floor(midi / 12) - 1}`;

function chordOf(symbol: string) {
  const c = parseChordSymbol(symbol);
  if (!c) throw new Error(`not a chord symbol: ${symbol}`);
  return { pcs: chordPcs(c) as number[], flats: /^[A-G]b/.test(symbol) };
}

function hasLilViolation(notes: readonly number[]): boolean {
  for (let i = 0; i < notes.length; i++)
    for (let j = i + 1; j < notes.length; j++)
      if (belowLowIntervalLimit(notes[i] as number, notes[j] as number)) return true;
  return false;
}

/** All close-position voicings of `pcs` with bottom >= `floor` and top <= `ceiling`. */
function closeCandidates(pcs: readonly number[], floor: number, ceiling: number): number[][] {
  const uniq = [...new Set(pcs.map((pc) => ((pc % 12) + 12) % 12))];
  const out: number[][] = [];
  for (const lowPc of uniq) {
    for (let low = floor; low <= ceiling; low++) {
      if (((low % 12) + 12) % 12 !== lowPc) continue;
      const notes = uniq.map((pc) => low + ((pc - lowPc + 12) % 12)).sort((a, b) => a - b);
      if ((notes.at(-1) as number) <= ceiling) out.push(notes);
    }
  }
  return out;
}

/** Voice-leading distance between two voicings: bidirectional nearest-voice motion + slight top-note weight. */
function voiceDistance(prev: readonly number[], next: readonly number[]): number {
  let sum = 0;
  for (const n of next) sum += Math.min(...prev.map((p) => Math.abs(p - n)));
  for (const p of prev) sum += Math.min(...next.map((n) => Math.abs(p - n)));
  return sum + Math.abs((prev.at(-1) as number) - (next.at(-1) as number)) * 0.25;
}

function bassMidisOf(symbol: string): [number, number] {
  const { pcs } = chordOf(symbol);
  const root = 36 + (pcs[0] as number);
  const fifthInterval = ((pcs[2] as number) - (pcs[0] as number) + 12) % 12;
  const interval = fifthInterval === 6 ? ((pcs[1] as number) - (pcs[0] as number) + 12) % 12 : fifthInterval;
  const up = root + interval;
  const second = up > 47 ? root - (12 - interval) : up;
  return [root, second];
}

function chooseVoicing(
  symbol: string,
  prev: readonly number[] | null,
  ceiling: number,
  splitBar = false,
): number[] {
  const { pcs } = chordOf(symbol);
  const [bassRoot, bassSecond] = bassMidisOf(symbol);
  const bassNotes = splitBar ? [bassRoot] : [bassRoot, bassSecond];
  const floor = 48; // C3: always strictly above bass C2–B2
  const clean = (cap: number) =>
    closeCandidates(pcs, floor, cap).filter((v) => bassNotes.every((b) => !hasLilViolation([b, ...v])));
  let candidates = clean(ceiling);
  if (candidates.length === 0) candidates = clean(Math.max(ceiling, 62));
  if (candidates.length === 0) candidates = clean(67);
  if (candidates.length === 0) candidates = closeCandidates(pcs, floor, 72);
  const centre = 55; // G3
  return [...candidates].sort((a, b) =>
    prev
      ? voiceDistance(prev, a) - voiceDistance(prev, b) ||
        (a.at(-1) as number) - (b.at(-1) as number) ||
        (a[0] as number) - (b[0] as number)
      : Math.abs((a[0] as number) + (a.at(-1) as number) - 2 * centre) -
          Math.abs((b[0] as number) + (b.at(-1) as number) - 2 * centre) ||
        (a.at(-1) as number) - (b.at(-1) as number) ||
        (a[0] as number) - (b[0] as number),
  )[0] as number[];
}

/** Close position, LIL-clean voicing at or above C3 with top note at or below `ceiling` (default D4 = 62). */
export function voicingOf(symbol: string, ceiling = 62): string[] {
  const { flats } = chordOf(symbol);
  return chooseVoicing(symbol, null, ceiling).map((m) => nameOf(m, flats));
}

/**
 * The bass of one chord for a span: its root between C2 and B2, then its fifth (folded down above B2).
 * Diminished / half-diminished chords (♭5 = 6 semitones) step to the minor 3rd instead of a tritone leap.
 */
export function rootAndFifth(symbol: string): [string, string] {
  const { flats } = chordOf(symbol);
  const [root, second] = bassMidisOf(symbol);
  return [nameOf(root, flats), nameOf(second, flats)];
}

const LETTERS = "cdefgab";
const MAJOR = [0, 2, 4, 5, 7, 9, 11] as const;
function parseNote(name: string): { step: number; midi: number } {
  const m = /^([a-g])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`not a note name: ${name}`);
  const letter = LETTERS.indexOf(m[1] as string);
  const oct = Number(m[3]);
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return { step: letter + 7 * oct, midi: 12 * (oct + 1) + (MAJOR[letter] as number) + acc };
}
/**
 * A note name as an `n` value over a major key whose tonic sits at `octave` (`.scale("F4:major")`): 0-based
 * degree, with `#` or `b` for a note outside the key (`degreeOf("f#4", "F", 4)` → `"0#"`, `"b4"` → `"3#"`).
 */
export function degreeOf(note: string, tonic: string, octave: number): string {
  const n = parseNote(note);
  const t = parseNote(`${tonic.toLowerCase()}${octave}`);
  const deg = n.step - t.step;
  const diatonic = t.midi + 12 * Math.floor(deg / 7) + (MAJOR[((deg % 7) + 7) % 7] as number);
  const acc = n.midi - diatonic;
  if (Math.abs(acc) > 1) throw new Error(`${note} is more than a half step from a degree of ${tonic} major`);
  return `${deg}${acc === 1 ? "#" : acc === -1 ? "b" : ""}`;
}
/** Every note name of a mini-notation string as an `n` value (rests, weights and brackets kept). */
export const toDegrees = (mini: string, tonic: string, octave: number): string =>
  mini.replace(/([a-g](?:#|b)?-?\d)/g, (name) => degreeOf(name, tonic, octave));

/** How many bars a melody group spans (`"[e4@7 ~]@2"` → 2). */
export const barsOfGroup = (group: string): number => {
  const m = /\]@(\d+)$/.exec(group.trim());
  return m ? Number(m[1]) : 1;
};

/** Lowest melody MIDI note in a setting, used to keep chord voicings underneath the tune. */
function melodyFloor(melody: readonly string[]): number {
  let min = 72;
  for (const group of melody)
    for (const m of group.matchAll(/([a-g](?:#|b)?-?\d)/g))
      min = Math.min(min, parseNote(m[1] as string).midi);
  return min;
}

// Keep degrees local to the current key. A group can span two bars when the tune
// ties across a bar line, so count bars rather than array indexes.
function standardMelody(s: StandardSetting, tonic: string): string {
  const plan = s.keyPlan;
  let bar = 1;
  const degrees = s.melody.map((group) => {
    const key = plan?.findLast((change) => change.bar <= bar)?.key;
    bar += barsOfGroup(group);
    return toDegrees(group, key?.tonic ?? tonic, 4);
  });
  let scale = `${tonic}4:major`;
  if (plan?.length) {
    if (plan[0]?.bar !== 1) throw new Error(`${s.id}: key plan must start at bar 1`);
    const scales = plan.map(({ bar, key }, i) => {
      const length = (plan[i + 1]?.bar ?? s.harmony.length + 1) - bar;
      if (key.mode !== "major" || length < 1) throw new Error(`${s.id}: invalid key plan at bar ${bar}`);
      return `${key.tonic}4:major!${length}`;
    });
    scale = `<${scales.join(" ")}>`;
  }
  return `n("<${degrees.join(" ")}>").scale("${scale}").s("piano")`;
}

/** The four layers of a setting, each a labelled-track body without its label (as `SongDef.answerKey.layers`). */
export function standardLayers(s: StandardSetting, tonic: string) {
  const ballad = s.bpm < 100;
  const hasSplits = s.harmony.some((h) => typeof h !== "string");
  const ceiling = Math.min(62, melodyFloor(s.melody) - 1);
  let prev: number[] | null = null;
  const voiceStack = (symbol: string, splitBar = false): string => {
    const { flats } = chordOf(symbol);
    const notes = chooseVoicing(symbol, prev, ceiling, splitBar);
    prev = notes;
    return `[${notes.map((m) => nameOf(m, flats)).join(",")}]`;
  };
  const bass = s.harmony.map((h) =>
    typeof h === "string"
      ? `[${rootAndFifth(h).join(" ")}]`
      : `[${rootAndFifth(h[0])[0]} ${rootAndFifth(h[1])[0]}]`,
  );
  const comp = s.harmony.map((h) =>
    typeof h === "string" ? voiceStack(h) : `[${voiceStack(h[0], true)} ${voiceStack(h[1], true)}]`,
  );
  // Ballads (e.g. Georgia on My Mind in JC4, post-J1.L01) use jazzkit brushes/ride; core CF-T/L6 standards use
  // lofikit (Virtuosity Drums, unlocked in U01.L09) so their answerKey.code lints clean before J1.L01.
  const drums = ballad
    ? 's("rd [rd rd] rd [rd rd], ~ hh ~ hh").bank("jazzkit").gain(.3)'
    : 'stack(s("bd ~ bd ~").gain(.35), s("~ sd ~ sd").gain(.4), s("rd*8").velocity("[1 .6]*4").gain(.3)).bank("lofikit")';
  const chords = ballad
    ? `note("<${comp.join(" ")}>").clip(.9).s("jazzgtr").gain(.45)`
    : `note("<${comp.join(" ")}>").struct("${hasSplits ? "x ~ x ~" : "~ x ~ x"}").clip(.5).s("jazzgtr").gain(.5)`;
  return {
    drums,
    bass: `n("<${toDegrees(bass.join(" "), tonic, 2)}>").scale("${tonic}2:major").s("upright").lpf(900)`,
    chords,
    melody: standardMelody(s, tonic),
  };
}

export function standardSong(s: StandardSetting): SongDef {
  const entry = songById.get(s.id);
  if (!entry) throw new Error(`no repertoire entry ${s.id}`);
  if (entry.pickup) throw new Error(`${s.id}: standards.ts writes no pickup bar`);
  const bars = s.harmony.length;
  const tuneBars = s.melody.reduce((n, g) => n + barsOfGroup(g), 0);
  if (tuneBars !== bars) throw new Error(`${s.id}: ${tuneBars} bars of tune, ${bars} of harmony`);
  let next = 1;
  for (const sec of s.sections) {
    if (sec.bars[0] !== next) throw new Error(`${s.id}: the sections leave a gap at bar ${next}`);
    next = sec.bars[1] + 1;
  }
  if (next - 1 !== bars) throw new Error(`${s.id}: the sections end at bar ${next - 1}`);
  if (entry.key.mode !== "major") throw new Error(`${s.id}: standards.ts writes major keys`);
  const layers = standardLayers(s, entry.key.tonic);
  const code = [
    tempoLine(s.bpm, entry.meter),
    "",
    `drums: ${layers.drums}`,
    `bass: ${layers.bass}`,
    `chords: ${layers.chords}`,
    `mel: ${layers.melody}`,
  ].join("\n");
  return defineSong({
    id: entry.id,
    title: entry.title,
    year: entry.year,
    status: entry.status,
    provenance: entry.provenance,
    verifiedBy: PENDING_VERIFIER,
    key: entry.key,
    ...(s.keyPlan ? { keyPlan: s.keyPlan } : {}),
    meter: entry.meter,
    bpm: s.bpm,
    swing: SWING_8THS,
    form: entry.form,
    answerKey: {
      bars,
      code,
      layers,
      chords: chartOf(s.harmony, Number(entry.meter.split("/")[0])),
      phrases: (s.phrases ?? s.sections.map((x) => x.bars)).map(([a, b]) => [a, b] as [number, number]),
      sections: s.sections.map((x) => ({ label: x.label, bars: [x.bars[0], x.bars[1]] as [number, number] })),
      ...(s.altForms ? { altForms: s.altForms.map((f) => [...f]) } : {}),
    },
    ...(entry.availableFrom ? { availableFrom: entry.availableFrom } : {}),
  });
}
