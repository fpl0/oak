// What a music token in tutor text means and does (contracts §10.7, ux §6.4). Pure: the chip component renders
// this. Every musical fact comes from @oak/theory (spelling, function, chord tones, keys, intervals), never from
// a table here.
//
// The key: the panel passes the subject's key (the lesson's declared key, the `.scale()` of the code on screen,
// the capstone's brief) as `ctx.key`. Degrees, numerals and intervals then sound in that key, a note says which
// degree it is there, a chord which numeral. Without a key, playback is in C major and the hover says so.
//
// Wave 3 vocabulary inside the closed grammar of contracts §10.7 (no new token kinds):
// - degrees with alterations (`[[deg:b3]]`, `[[deg:#4]]`) carry their movable-do syllable (do-based minor);
//   markdown.ts also reads `[[deg:♭3]]` and a syllable (`[[deg:me]]`) as the same degree;
// - a `term` that is not a glossary ID but names an interval (`[[term:m3]]`, `[[term:perfect-fifth]]`), a key
//   (`[[term:e-flat-major]]`) or a key signature (`[[term:2-sharps]]`) becomes a playable chip described by
//   @oak/theory; a glossary ID always wins (`[[term:tritone]]` is the glossary's, and it also plays one).
import type { MusicToken, TrackLensId } from "@oak/api";
import type { TermEntry, ToolEntry } from "@oak/content-kit";
import {
  characteristicTonesOf,
  chordPcs,
  chromaticChordKind,
  type Degree,
  degreeSemitones,
  displayName,
  displayRN,
  functionOf,
  type KeySpec,
  keyDisplay,
  keyOf,
  labelPitch,
  modeColour,
  noteToMidi,
  parentMajor,
  parseChordSymbol,
  parseChordWithBass,
  parseInterval,
  parseRN,
  relativeKey,
  rnToChord,
  romanOf,
  scaleDefOf,
  scaleNotes,
  signatureOf,
  syllableOf,
  toLeadSheet,
} from "@oak/theory";
import type { FormViewSection } from "../lib/form-view.ts";
import { barsPhrase, barsWhere, type ChordAt, type KeySpanAt, runsOf } from "./harmony-chips.ts";
import {
  barsText,
  claveFromSlug,
  claveText,
  TRACK_WORDS,
  type TrackMarks,
  type TrackWord,
  trackLensLabel,
} from "./track-chips.ts";

export const PLAY_KEY: KeySpec = { tonic: "C", mode: "major" } as KeySpec;

/** Which labels the learner sees (the lenses, docs/design/wave3.md §4.3): extras on chips follow them. */
export interface TokenLabels {
  degrees: boolean;
  solfege: boolean;
}

export interface TokenContext {
  terms: readonly TermEntry[];
  /** Term IDs from completed lessons (`GET /terms/introduced`); null while unknown (no badge then). */
  introduced: ReadonlySet<string> | null;
  tools: readonly ToolEntry[];
  /** Unlocked item IDs (`GET /unlocks`); null while unknown. */
  unlocked: ReadonlySet<string> | null;
  /** The subject's key; null or absent: C major, said in the hover. */
  key?: KeySpec | null;
  /** Shown lenses (preference ∧ unlocked). Absent: no extra labels. */
  labels?: TokenLabels;
  /**
   * Wave 4: the chords of the music on screen, bar by bar (harmony-chips.ts), so a chord or numeral chip can light
   * the bars it sounds in. Absent or empty: the chip only plays.
   */
  harmony?: readonly ChordAt[];
  /**
   * Wave 5: the sections of the music on screen (the form view's), so section names in tutor text become chips that
   * select them. Absent or empty: section names stay plain words.
   */
  sections?: readonly FormViewSection[];
  /** Wave 5: the music on screen has a pickup (section and bar numbers count from the first full bar). */
  pickup?: boolean;
  /**
   * Wave 6: the key plan of the music on screen (two or more keys), so a key or mode chip lights the bars it is in
   * force and a numeral is read in the key of its bar. Absent or one key: the subject's key everywhere.
   */
  keyPlan?: readonly KeySpanAt[];
  /**
   * Wave 7: what the Workbench's track lenses found in the music on screen (voicing types, tensions, the clave,
   * register clashes, by bar), so a voicing, tension, clave or register chip lights its bars. Absent: the chip
   * switches its lens on and says what it is, without bars.
   */
  track?: TrackMarks | null;
}

export type TokenVariant =
  | "interval"
  | "key"
  | "signature"
  | "mode"
  // Wave 7: the advanced tracks' words (track-chips.ts).
  | "voicing"
  | "tension"
  | "clave"
  | "register"
  | "lens";

/**
 * Wave 6: the lens a chip switches on when clicked, so the learner sees on the roll and the staff what the tutor
 * named: an applied or borrowed numeral the chord band's numerals, a key the key ribbon, a mode its colour degree.
 * Only ever on, and only a lens the learner has unlocked (the panel checks).
 */
export type TokenLens =
  | { group: "chords"; id: "romanNumerals"; label: string }
  | { group: "music"; id: "keyPlan"; label: string }
  | { group: "base"; id: "degrees"; label: string }
  // Wave 7: a voicing, tension, clave, register (and the other track words) switch their track lens on.
  | { group: "track"; id: TrackLensId; label: string };

export interface TokenInfo {
  kind: MusicToken["kind"];
  /** A term chip that names an interval, a key or a key signature. */
  variant?: TokenVariant;
  /** What the chip shows. */
  label: string;
  /** A quieter second label on the chip: a degree's syllable, a note's degree in the key. */
  sub?: string;
  /** Hover and focus text: the definition. */
  title: string;
  /** Spoken name (aria-label). */
  aria: string;
  /** Degree number for the colour (deg tokens and the root function of numerals). */
  degree?: string;
  /** Chords to play one after another (MIDI numbers; one note is a one-element chord). */
  play?: number[][];
  bars?: { from: number; to: number };
  /** A note to light on the staff and the roll (note tokens). */
  midi?: number;
  href?: string;
  /** A term beyond the learner's vocabulary, or a tool they have not unlocked. */
  preview?: boolean;
  /** For a locked tool: where it unlocks. */
  unlocksAt?: string;
  /** Wave 4: bars a chord or numeral chip lights on the roll and the staff (the first run of where it sounds). */
  highlight?: { from: number; to: number };
  /** Wave 4: every bar it sounds in. */
  where?: number[];
  /** Wave 6: the lens a click switches on. */
  lens?: TokenLens;
}

const NUMERAL_LENS: TokenLens = { group: "chords", id: "romanNumerals", label: "Roman numerals" };
const KEY_LENS: TokenLens = { group: "music", id: "keyPlan", label: "Key" };
const DEGREE_LENS: TokenLens = { group: "base", id: "degrees", label: "Degrees" };

const pretty = (s: string) => s.replace(/b(?=\d)/g, "♭").replace(/#(?=\d)/g, "♯");
const ORDINAL = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"];

/** "E♭ major", "F♯ minor". */
export function keyName(key: KeySpec): string {
  // Wave 6: the colour modes are proper names ("D Dorian"); major, minor and the rest read as written.
  return modeColour(key.mode) && key.mode !== "major" && key.mode !== "minor"
    ? keyDisplay(key)
    : `${displayName(key.tonic)} ${key.mode}`;
}

/** The tonic's MIDI note between G3 and F♯4, so a degree played above it stays in a comfortable register. */
export function tonicMidi(key: KeySpec): number {
  const m = noteToMidi(`${key.tonic}4`) ?? 60;
  return m > 66 ? m - 12 : m;
}

/** MIDI notes of a chord: the root in octave 3, every other tone stacked above it. */
export function chordMidis(rootPc: number, pcs: readonly number[]): number[] {
  const root = 48 + rootPc;
  return pcs.map((pc) => root + ((((pc - rootPc) % 12) + 12) % 12));
}

/** Mode-true cadences for modal and blues keys so degree chips never sound contradicting non-diatonic chords. */
const MODAL_CADENCE: Partial<Record<KeySpec["mode"], readonly string[]>> = {
  dorian: ["i", "IV", "i"],
  mixolydian: ["I", "bVII", "I"],
  lydian: ["I", "II", "I"],
  phrygian: ["i", "bII", "i"],
  locrian: ["io", "bII", "io"],
  blues: ["I7", "IV7", "V7", "I7"],
};

/** The minor modes whose cadence is i iv V i (V from the raised 7, as Oak teaches minor). */
const MINOR_HOME = new Set(["minor", "harmonic minor", "melodic minor", "minor pentatonic"]);

/**
 * I IV V I in a key (i iv V i in the minor modes, mode-true cadences in the church modes, I7 IV7 V7 I7 in a
 * blues key): what sets up the key before a degree is played (ux §6.4).
 */
export function cadenceIn(key: KeySpec): number[][] {
  const plan =
    MODAL_CADENCE[key.mode] ?? (MINOR_HOME.has(key.mode) ? ["i", "iv", "V", "i"] : ["I", "IV", "V", "I"]);
  return plan.map((t) => {
    const rn = parseRN(t, key);
    const chord = rn ? rnToChord(rn, key) : null;
    return chord ? chordMidis(chord.rootPc, chordPcs(chord)) : [];
  });
}

/** The cadence in C major (Wave 2's constant; `cadenceIn` for any key). */
export const CADENCE: readonly number[][] = cadenceIn(PLAY_KEY);

const where = (key: KeySpec | null | undefined) => (key ? `in ${keyName(key)}` : "in C major");

function degreeInfo(value: string, ctx: TokenContext): TokenInfo {
  const m = /^([b#]?)([1-7])$/.exec(value) as RegExpExecArray;
  const num = Number(m[2]);
  const alt = m[1] === "b" ? "lowered a half step" : m[1] === "#" ? "raised a half step" : null;
  // Syllables follow the solfège lens (none before U03.L08, wave3 §4.3); while the lenses are unknown, as in
  // Wave 2, the hover names it.
  const sylOn = ctx.labels === undefined || ctx.labels.solfege;
  const syl = syllableOf(value as Degree);
  const sylText = sylOn ? ` (${syl})` : "";
  const label = pretty(value);
  const key = ctx.key ?? PLAY_KEY;
  const idx = scaleDefOf(key.mode).degrees.indexOf(value as Degree);
  const tonic = tonicMidi(key);
  const midi = tonic + degreeSemitones(value as Degree);
  const name = displayName(labelPitch(midi, key).name.replace(/-?\d+$/, ""));
  const hear = `Hear it after a cadence ${where(ctx.key)}${ctx.key ? ` (${name})` : ""}.`;
  const keyLabel = ctx.key ? keyName(ctx.key) : "the key";
  const title =
    idx >= 0
      ? `Degree ${label}${sylText}: the ${ORDINAL[idx] ?? `${idx + 1}th`} note of ${keyLabel}. In code it is n("${idx}"), because n counts from 0. ${hear}`
      : alt
        ? `Degree ${label}${sylText}: degree ${num} ${alt}, a chromatic pitch outside ${keyName(key)}. ${hear}`
        : `Degree ${label}${sylText}: a chromatic pitch outside ${keyName(key)}. ${hear}`;
  return {
    kind: "deg",
    label,
    ...(ctx.labels?.solfege ? { sub: syl } : {}),
    title,
    aria: `degree ${label.replace("♭", "flat ").replace("♯", "sharp ")}${ctx.labels?.solfege ? `, ${syl}` : ""}`,
    degree: value,
    play: [...cadenceIn(key), [midi]],
  };
}

const FUNCTION_NAME: Record<string, string> = {
  T: "a home (tonic) chord",
  PD: "a chord that leads away from home (predominant)",
  D: "a chord that pulls back home (dominant)",
  chromatic: "a chord borrowed from outside the key",
};

function rnInfo(value: string, ctx: TokenContext): TokenInfo {
  const key = ctx.key ?? PLAY_KEY;
  const rn = parseRN(value, key);
  if (!rn)
    return { kind: "rn", label: value, title: `Roman numeral ${value}.`, aria: `Roman numeral ${value}` };
  const chord = rnToChord(rn, key);
  const label = displayRN(rn);
  const fn = functionOf(rn, key);
  const preview = beyond(ctx, NUMERALS_TERM);
  const at = located({ kind: "rn", value }, ctx);
  // Wave 6: a chord from outside the key says what it is and switches the numeral lens on, so the chord band
  // writes it over the bars it lights.
  const outside = outsideWords(rn.of !== undefined, chord, key, rn.degree === 7);
  return {
    kind: "rn",
    label,
    title: `${preview ? "Roman numerals come later. " : ""}${label}: ${outside ?? FUNCTION_NAME[fn] ?? "a chord in the key"}. ${ctx.key ? `In ${keyName(ctx.key)}` : "In C major"} it is ${toLeadSheet(chord)}.${at.title}${outside && at.title ? " Turns the Roman numerals lens on." : ""}`,
    aria: `Roman numeral ${label}${preview ? ", preview" : ""}${at.aria}`,
    ...(fn === "chromatic" ? {} : { degree: fn === "T" ? "1" : fn === "PD" ? "4" : "5" }),
    play: [chordMidis(chord.rootPc, chordPcs(chord))],
    ...(preview ? { preview: true } : {}),
    ...at.info,
    ...(outside ? { lens: NUMERAL_LENS } : {}),
  };
}

/** What an applied or borrowed chord is, in the course's words; `null` for a chord of the key. */
function outsideWords(
  applied: boolean,
  chord: ReturnType<typeof rnToChord>,
  key: KeySpec,
  leadingTone = false,
): string | null {
  // vii°7/V is the leading-tone chord of its target, not its V (U15.L04).
  if (applied && leadingTone)
    return "an applied chord: the diminished chord a half step below the chord it leans into (its vii°)";
  if (applied) return "an applied chord: the V of the chord it leans into";
  let kind: string;
  try {
    kind = chromaticChordKind(chord, key);
  } catch {
    return null;
  }
  if (kind === "borrowed")
    return "a chord borrowed from the other key on the same home note, with one note changed";
  if (kind === "picardy") return "a major home chord ending a minor piece";
  if (kind === "dorian-iv") return "the major IV, with the raised 6 of Dorian";
  return null;
}

/** The glossary terms after which chord symbols and numerals are part of the learner's vocabulary. */
export const CHORD_SYMBOL_TERM = "term.chord-symbol";
export const NUMERALS_TERM = "term.roman-numeral";

/** A form the learner has not met yet (and we know what they have met): the chip is badged "preview". */
function beyond(ctx: TokenContext, term: string): boolean {
  return ctx.introduced !== null && !ctx.introduced.has(term);
}

/** Where a chord or numeral sounds in the music on screen, as chip info and hover/aria text. */
function located(
  token: { kind: "chord" | "rn"; value: string },
  ctx: TokenContext,
): { info: Pick<TokenInfo, "highlight" | "where">; title: string; aria: string } {
  const where =
    ctx.harmony && ctx.harmony.length > 0 ? barsWhere(ctx.harmony, token, ctx.key ?? null, ctx.keyPlan) : [];
  const first = runsOf(where)[0];
  if (!first) return { info: {}, title: "", aria: "" };
  const phrase = barsPhrase(where);
  return {
    info: { highlight: first, where },
    title: ` Sounds in ${phrase}: click to hear it and light it on the roll and the staff.`,
    aria: `, in ${phrase}`,
  };
}

function noteInfo(value: string, ctx: TokenContext): TokenInfo {
  const midi = noteToMidi(value);
  const label = value.replace(/^([A-G])#/, "$1♯").replace(/^([A-G])b/, "$1♭");
  if (midi === null) return { kind: "note", label, title: label, aria: `note ${label}` };
  const key = ctx.key ?? null;
  const l = key ? labelPitch(midi, key) : null;
  const sylOn = ctx.labels === undefined || ctx.labels.solfege;
  const inKey = l
    ? ` In ${keyName(key as KeySpec)} it is degree ${l.degreeDisplay}${sylOn ? ` (${l.syllable})` : ""}.`
    : "";
  return {
    kind: "note",
    label,
    ...(l && ctx.labels?.degrees ? { sub: l.degreeDisplay } : {}),
    ...(l && ctx.labels?.degrees ? { degree: l.degree } : {}),
    title: `${label}: MIDI note ${midi}.${inKey} Click to hear it and find it in the music.`,
    aria: `note ${label}${l ? `, degree ${l.degreeDisplay}` : ""}`,
    play: [[midi]],
    midi,
  };
}

function chordInfo(value: string, ctx: TokenContext): TokenInfo {
  const chord = parseChordSymbol(value) ?? parseChordWithBass(value);
  if (!chord) return { kind: "chord", label: value, title: `Chord ${value}.`, aria: `chord ${value}` };
  const label = toLeadSheet(chord);
  const stacked = chordMidis(chord.rootPc, chordPcs(chord));
  // A slash chord sounds its bass below the stack.
  const names = chord.bassPc === chord.rootPc ? stacked : [36 + chord.bassPc, ...stacked];
  let inKey = "";
  if (ctx.key) {
    try {
      inKey = ` In ${keyName(ctx.key)} it is ${displayRN(romanOf(chord, ctx.key))}.`;
    } catch {
      inKey = "";
    }
  }
  const preview = beyond(ctx, CHORD_SYMBOL_TERM);
  const at = located({ kind: "chord", value }, ctx);
  return {
    kind: "chord",
    label,
    title: `${preview ? "Chord symbols come later. " : ""}${label}: ${names.length} notes stacked on ${label.replace(/^([A-G](?:[♯♭]{1,2})?).*$/, "$1")}.${inKey}${at.title || " Click to hear it."}`,
    aria: `chord ${label}${preview ? ", preview" : ""}${at.aria}`,
    play: [names],
    ...(preview ? { preview: true } : {}),
    ...at.info,
  };
}

function barsInfo(value: string, ctx: TokenContext): TokenInfo {
  // The same bars the highlight lights (`barsToCycles`): a range written backwards ("4-2") is bars 2–4, not bar 2.
  const [a, b0] = value.split("-").map(Number) as [number, number | undefined];
  const b = b0 ?? a;
  const minBar = ctx.pickup === true ? 0 : 1;
  const from = Math.max(minBar, Math.min(a, b));
  const to = Math.max(from, a, b);
  const label =
    from === 0 && to === 0 ? "pickup (bar 0)" : from === to ? `bar ${from}` : `bars ${from}–${to}`;
  return {
    kind: "bars",
    label,
    title: `Loop ${label} in the workbench and light it on the roll and the staff.`,
    aria: `Show ${label}`,
    bars: { from, to },
  };
}

function toolInfo(value: string, ctx: TokenContext): TokenInfo {
  const entry = ctx.tools.find((t) => t.id === value);
  const short = entry?.code ?? value.replace(/^tb\./, "");
  const at = entry ? (Array.isArray(entry.unlock.at) ? entry.unlock.at[0] : entry.unlock.at) : undefined;
  const locked = ctx.unlocked !== null && entry !== undefined && !ctx.unlocked.has(value);
  return {
    kind: "tool",
    label: short,
    title: entry
      ? `${short}: ${entry.concept}.${locked && at ? ` Unlocks in ${at}.` : ""}`
      : `${short} in the Toolbox.`,
    aria: `tool ${short}${locked ? ", locked" : ""}`,
    href: `/toolbox/${encodeURIComponent(value)}`,
    ...(locked ? { preview: true } : {}),
    ...(locked && at ? { unlocksAt: at } : {}),
  };
}

// --- intervals, keys and signatures named in a term token -------------------------------------------------

const QUALITY_WORD: Record<string, string> = {
  perfect: "P",
  major: "M",
  maj: "M",
  minor: "m",
  min: "m",
  augmented: "A",
  aug: "A",
  diminished: "d",
  dim: "d",
};
const NUMBER_WORD: Record<string, number> = {
  unison: 1,
  prime: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  octave: 8,
  ninth: 9,
  tenth: 10,
};

/** An Oak interval name ("m3", "P5", "A4") from a lower-case slug, or null. */
export function intervalFromSlug(slug: string): string | null {
  const s = slug.toLowerCase();
  // Short forms: p5, a4, d5, m3 (lower-case m is minor), maj3, min6.
  let m = /^(p|a|d|m|maj|min|aug|dim)(\d{1,2})$/.exec(s);
  if (m) {
    const q = m[1] === "p" ? "P" : m[1] === "a" ? "A" : m[1] === "d" ? "d" : m[1] === "m" ? "m" : null;
    const quality = q ?? QUALITY_WORD[m[1] as string];
    const name = `${quality}${m[2]}`;
    return parseInterval(name) ? name : null;
  }
  // Long forms: perfect-fifth, minor-3rd, major-third, augmented-4th.
  m = /^(perfect|major|minor|augmented|diminished)-(\w+)$/.exec(s);
  if (m) {
    const n = NUMBER_WORD[m[2] as string] ?? Number(/^(\d{1,2})(st|nd|rd|th)$/.exec(m[2] as string)?.[1]);
    if (!n) return null;
    const name = `${QUALITY_WORD[m[1] as string]}${n}`;
    return parseInterval(name) ? name : null;
  }
  return null;
}

const LONG_Q: Record<string, string> = {
  P: "perfect",
  M: "major",
  m: "minor",
  A: "augmented",
  d: "diminished",
  AA: "doubly augmented",
  dd: "doubly diminished",
};
const ORD = ["", "unison", "2nd", "3rd", "4th", "5th", "6th", "7th", "octave", "9th", "10th", "11th", "12th"];

function intervalInfo(name: string, ctx: TokenContext, glossary?: TermEntry): TokenInfo {
  const parts = parseInterval(name) as NonNullable<ReturnType<typeof parseInterval>>;
  const long =
    parts.num === 1 && parts.quality === "P"
      ? "unison"
      : parts.num === 8 && parts.quality === "P"
        ? "octave"
        : `${LONG_Q[parts.quality]} ${ORD[parts.num] ?? `${parts.num}th`}`;
  const key = ctx.key ?? PLAY_KEY;
  const low = tonicMidi(key);
  const high = low + parts.semitones;
  const lowName = displayName(labelPitch(low, key).name);
  const steps = parts.semitones === 1 ? "1 half step" : `${parts.semitones} half steps`;
  const tritone = parts.semitones % 12 === 6 ? " The tritone: it splits the octave in half." : "";
  const def = glossary ? `${glossary.term}: ${glossary.definition} ` : "";
  return {
    kind: "term",
    variant: "interval",
    label: glossary ? glossary.term : name,
    title: `${def}${glossary ? "" : `${name}, a ${long}: `}${steps}.${tritone} Hear it from ${lowName}: one note, then the other, then both.`,
    aria: `interval ${long}`,
    play: [[low], [high], [low, high]],
  };
}

/** A key from a slug: "g-major", "e-flat-major", "f-sharp-minor", "a-harmonic-minor", "c-blues", "b-locrian". */
export function keyFromSlug(slug: string): KeySpec | null {
  const m =
    /^([a-g])(?:-?(flat|sharp|b|s))?-(major|minor|harmonic-minor|melodic-minor|dorian|mixolydian|lydian|phrygian|locrian|blues|major-pentatonic|minor-pentatonic)$/.exec(
      slug.toLowerCase(),
    );
  if (!m) return null;
  const acc = m[2] === "flat" || m[2] === "b" ? "b" : m[2] === "sharp" || m[2] === "s" ? "#" : "";
  const mode = (m[3] as string).replace(/-/g, " ");
  return keyOf(`${(m[1] as string).toUpperCase()}${acc} ${mode}`);
}

function signatureText(fifths: number): string {
  const s = signatureOf(fifths);
  if (fifths === 0) return "no sharps or flats";
  const list = (fifths > 0 ? s.sharps : s.flats).map((n) => displayName(n)).join(" ");
  const count = Math.abs(fifths);
  return `${count} ${fifths > 0 ? (count === 1 ? "sharp" : "sharps") : count === 1 ? "flat" : "flats"} (${list})`;
}

function scalePlay(key: KeySpec): number[][] {
  const t = tonicMidi(key);
  const notes = scaleNotes(key);
  const midis: number[] = [];
  let prev = t - 1;
  for (const n of [...notes, notes[0] as string]) {
    let m = noteToMidi(`${n}4`) ?? t;
    while (m <= prev) m += 12;
    while (m - 12 > prev) m -= 12;
    midis.push(m);
    prev = m;
  }
  return midis.map((m) => [m]);
}

const sameKey = (a: KeySpec, b: KeySpec) =>
  a.mode === b.mode && (noteToMidi(`${a.tonic}4`) ?? 0) % 12 === (noteToMidi(`${b.tonic}4`) ?? 0) % 12;

/** Where a key, or a mode on any home note, is in force in the music on screen (Wave 6). */
function keyLocated(
  ctx: TokenContext,
  match: (k: KeySpec) => boolean,
): { info: Pick<TokenInfo, "highlight" | "where">; title: string; aria: string } {
  const spans = (ctx.keyPlan ?? []).filter((sp) => match(sp.key));
  const where: number[] = [];
  for (const sp of spans) for (let b = sp.from; b <= sp.to; b++) where.push(b);
  const first = runsOf(where)[0];
  if (!first) return { info: {}, title: "", aria: "" };
  const phrase = runsOf(where)
    .map((r) => (r.from === r.to ? `bar ${r.from}` : `bars ${r.from}–${r.to}`))
    .join(" and ");
  return { info: { highlight: first, where }, title: ` In force in ${phrase}.`, aria: `, in ${phrase}` };
}

/** A key chip: in a piece that changes key it lights the bars in that key and switches the key lens on. */
function keyInfo(key: KeySpec, ctx: TokenContext): TokenInfo {
  let sig: string | null = null;
  try {
    sig = signatureText(signatureOf(key).fifths);
  } catch {
    sig = null;
  }
  const colour = key.mode === "major" || key.mode === "minor" ? null : modeColour(key.mode);
  const rel = relativeKey(key);
  const related = colour
    ? ` The notes of ${keyName(parentMajor(key))} from ${displayName(key.tonic)}; its colour note is ${pretty(colour.colour)}.`
    : ` Its relative ${rel.mode.startsWith("minor") ? "minor" : "major"} is ${keyName(rel)}.`;
  const at = keyLocated(ctx, (k) => sameKey(k, key));
  const plan = (ctx.keyPlan?.length ?? 0) > 1 && at.title !== "";
  return {
    kind: "term",
    variant: "key",
    label: keyName(key),
    title: `${keyName(key)}:${sig ? ` a key signature of ${sig}.` : ""}${related}${at.title} Click to hear its scale${plan ? " and turn the Key lens on" : ""}.`,
    aria: `key ${keyName(key)}${at.aria}`,
    play: scalePlay(key),
    ...at.info,
    ...(plan ? { lens: KEY_LENS } : {}),
  };
}

/** The glossary's mode terms (U14), by the mode they name. */
const MODE_TERMS: Readonly<Record<string, string>> = {
  "term.mixolydian": "mixolydian",
  "term.dorian": "dorian",
  "term.lydian": "lydian",
  "term.phrygian": "phrygian",
};

/**
 * A mode chip (Wave 6): the mode on the subject's home note (or the home note of the span in that mode), its colour
 * note named by degree and spelled; a click plays its scale, lights the bars in that mode and switches the degree
 * lens on, so the colour note's degree shows on the roll and the staff.
 */
function modeInfo(mode: string, entry: TermEntry, preview: boolean, ctx: TokenContext): TokenInfo {
  const span = ctx.keyPlan?.find((sp) => sp.key.mode === mode);
  const tonic = span?.key.tonic ?? ctx.key?.tonic ?? "C";
  const key = { tonic, mode } as KeySpec;
  const tone = characteristicTonesOf(key)[0];
  const at = keyLocated(ctx, (k) => k.mode === mode);
  const toneText = tone
    ? ` In ${keyName(key)} its colour note is ${displayName(tone.name)}, degree ${tone.display}.`
    : "";
  return {
    kind: "term",
    variant: "mode",
    label: entry.term,
    title: `${entry.term}: ${entry.definition}${preview ? ` (Comes in ${entry.introducedBy}.)` : ""}${toneText}${at.title} Click to hear ${keyName(key)} and turn the Degrees lens on.`,
    aria: `mode ${entry.term}${preview ? ", preview" : ""}${at.aria}`,
    ...(tone ? { degree: tone.degree } : {}),
    play: scalePlay(key),
    ...(preview ? { preview: true } : {}),
    ...at.info,
    lens: DEGREE_LENS,
  };
}

function signatureInfo(fifths: number): TokenInfo {
  const s = signatureOf(fifths);
  const count = Math.abs(fifths);
  const label =
    fifths === 0
      ? "no sharps or flats"
      : `${count} ${fifths > 0 ? (count === 1 ? "sharp" : "sharps") : count === 1 ? "flat" : "flats"}`;
  return {
    kind: "term",
    variant: "signature",
    label,
    title: `A key signature of ${signatureText(fifths)}: ${keyName(s.major)} or ${keyName(s.minor)}. Click to hear ${keyName(s.major)}.`,
    aria: `key signature, ${label}`,
    play: scalePlay(s.major),
  };
}

/** "2-sharps", "1-flat", "no-sharps-or-flats" → fifths. */
export function fifthsFromSlug(slug: string): number | null {
  const s = slug.toLowerCase();
  if (s === "no-sharps-or-flats" || s === "0-sharps" || s === "0-flats") return 0;
  const m = /^([1-7])-(sharps?|flats?)$/.exec(s);
  if (!m) return null;
  return Number(m[1]) * (m[2]?.startsWith("sharp") ? 1 : -1);
}

const GLOSSARY_INTERVAL: Record<string, string> = {
  "term.tritone": "A4",
  "term.octave": "P8",
  "term.semitone": "m2",
  "term.whole-step": "M2",
};

/**
 * Wave 7: a voicing type, a tension, the clave or a register (and the other track lenses' words) as a chip: it lights
 * the bars where the music on screen has it and switches its lens on; a voicing chip plays the learner's own chord of
 * that type (else a model on Dm7).
 */
function trackInfo(word: TrackWord, entry: TermEntry, preview: boolean, ctx: TokenContext): TokenInfo {
  const bars = ctx.track ? word.bars(ctx.track) : [];
  const first = runsOf(bars)[0];
  const lens = trackLensLabel(word.lens);
  const where =
    bars.length > 0
      ? ` Here: ${word.what} in ${barsText(bars)}. Click to light them on the roll and turn the ${lens} lens on.`
      : word.what && ctx.track
        ? ` The music on screen has none. Click to turn the ${lens} lens on.`
        : ` Click to turn the ${lens} lens on.`;
  const play = word.play?.(ctx.track ?? null);
  return {
    kind: "term",
    variant: word.variant,
    label: entry.term,
    title: `${entry.term}: ${entry.definition}${preview ? ` (Comes in ${entry.introducedBy}.)` : ""}${where}`,
    aria: `term ${entry.term}${preview ? ", preview" : ""}${bars.length > 0 ? `, in ${barsText(bars)}` : ""}`,
    ...(play ? { play } : {}),
    ...(preview ? { preview: true } : {}),
    ...(first ? { highlight: first, where: bars } : {}),
    lens: { group: "track", id: word.lens, label: lens },
  };
}

/** Wave 7: a clave named by type and direction (`[[term:son-3-2]]`): its strokes, and the bars that hold it here. */
function claveInfo(c: { type: "son" | "rumba"; direction: "3-2" | "2-3" }, ctx: TokenContext): TokenInfo {
  const name = `${c.type === "son" ? "Son" : "Rumba"} clave, ${c.direction}`;
  const here = ctx.track?.clave ?? null;
  const same = here !== null && here.type === c.type && here.direction === c.direction;
  const bars = same ? here.bars : [];
  const first = runsOf(bars)[0];
  const note = same
    ? ` Here it holds in ${barsText(bars)}.`
    : here
      ? ` The music on screen plays ${here.type} ${here.direction}.`
      : "";
  return {
    kind: "term",
    variant: "clave",
    label: `${c.type} ${c.direction}`,
    title: `${name}: strokes on the eighths of two bars, ${claveText(c.type, c.direction)}; the ${c.direction.startsWith("3") ? "three" : "two"} side first.${note} Click to turn the Clave lens on.`,
    aria: `clave ${c.type} ${c.direction}${bars.length > 0 ? `, in ${barsText(bars)}` : ""}`,
    ...(first ? { highlight: first, where: bars } : {}),
    lens: { group: "track", id: "clave", label: trackLensLabel("clave") },
  };
}

function termInfo(value: string, ctx: TokenContext): TokenInfo {
  const id = value.startsWith("term.") ? value : `term.${value}`;
  const entry = ctx.terms.find((t) => t.id === id);
  const preview = ctx.introduced !== null && !ctx.introduced.has(id);
  if (entry) {
    const mode = MODE_TERMS[id];
    if (mode) return modeInfo(mode, entry, preview, ctx);
    const word = TRACK_WORDS[id];
    if (word) return trackInfo(word, entry, preview, ctx);
    const iv = GLOSSARY_INTERVAL[id];
    if (iv)
      return {
        ...intervalInfo(iv, ctx, entry),
        aria: `term ${entry.term}${preview ? ", preview" : ""}`,
        ...(preview ? { preview: true } : {}),
      };
  } else {
    const slug = value.replace(/^term\./, "");
    const iv = intervalFromSlug(slug);
    if (iv) return intervalInfo(iv, ctx);
    const key = keyFromSlug(slug);
    if (key) return keyInfo(key, ctx);
    const fifths = fifthsFromSlug(slug);
    if (fifths !== null) return signatureInfo(fifths);
    const clave = claveFromSlug(slug);
    if (clave) return claveInfo(clave, ctx);
  }
  const word = entry?.term ?? value.replace(/^term\./, "").replace(/-/g, " ");
  return {
    kind: "term",
    label: word,
    title: entry
      ? `${entry.term}: ${entry.definition}${preview ? ` (Comes in ${entry.introducedBy}.)` : ""}`
      : `${word}: a word from the glossary.`,
    aria: `term ${word}${preview ? ", preview" : ""}`,
    ...(preview ? { preview: true } : {}),
  };
}

/** Everything the chip needs for one token. `reveal` has no info: the panel renders it as the Reveal button. */
export function describeToken(token: MusicToken, ctx: TokenContext): TokenInfo | null {
  switch (token.kind) {
    case "reveal":
      return null;
    case "deg":
      return degreeInfo(token.value, ctx);
    case "rn":
      return rnInfo(token.value, ctx);
    case "note":
      return noteInfo(token.value, ctx);
    case "chord":
      return chordInfo(token.value, ctx);
    case "bars":
      return barsInfo(token.value, ctx);
    case "tool":
      return toolInfo(token.value, ctx);
    case "term":
      return termInfo(token.value, ctx);
  }
}

// --- token values written in other notations ----------------------------------------------------------

const SYLLABLE_DEGREE: Record<string, Degree> = {
  do: "1",
  di: "#1",
  ra: "b2",
  re: "2",
  ri: "#2",
  me: "b3",
  mi: "3",
  fa: "4",
  fi: "#4",
  se: "b5",
  sol: "5",
  so: "5",
  si: "#5",
  le: "b6",
  la: "6",
  li: "#6",
  te: "b7",
  ti: "7",
};

/**
 * The canonical spelling of a token the tutor wrote in another notation Oak teaches, or the token unchanged:
 * Unicode accidentals (`[[deg:♭3]]`, `[[note:F♯4]]`, `[[chord:B♭]]`) and, for degrees, a movable-do syllable
 * (`[[deg:me]]` = `[[deg:b3]]`), and intervals named with a capital quality (`[[term:M3]]` = `[[term:major-3rd]]`).
 * Anything else is left for `parseTutorText` to accept or refuse.
 */
export function canonicalTokenRaw(raw: string): string {
  // An interval in Oak's own short names (`[[term:M3]]`, `[[term:P5]]`, `[[term:A4]]`): term IDs are lower case,
  // and lower-casing would turn a major third into a minor one, so the capital qualities are spelled out.
  const iv = /^\[\[term:([PMA])(\d{1,2})\]\]$/.exec(raw);
  if (iv) {
    const n = Number(iv[2]);
    const word = iv[1] === "P" ? "perfect" : iv[1] === "M" ? "major" : "augmented";
    const suffix =
      n % 10 === 1 && n !== 11
        ? "st"
        : n % 10 === 2 && n !== 12
          ? "nd"
          : n % 10 === 3 && n !== 13
            ? "rd"
            : "th";
    return `[[term:${word}-${n}${suffix}]]`;
  }
  const m = /^\[\[(deg|note|chord|rn):([^\][\n]{1,64})\]\]$/.exec(raw);
  if (!m) return raw;
  let value = (m[2] as string).trim().replace(/♭/g, "b").replace(/♯/g, "#");
  // The half-diminished sign has two spellings (ø, and the diameter sign ⌀ some fonts offer for it).
  if (m[1] === "rn" || m[1] === "chord") value = value.replace(/⌀/g, "ø");
  if (m[1] === "deg") value = SYLLABLE_DEGREE[value.toLowerCase()] ?? value;
  if (m[1] === "note")
    value = value.replace(
      /^([a-g])([#b]?-?\d)$/,
      (_, l: string, rest: string) => `${l.toUpperCase()}${rest}`,
    );
  return `[[${m[1]}:${value}]]`;
}
