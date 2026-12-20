// Keyboard maps and value operations behind the widgets (ux §4.5, §7.10): which degree a digit picks, the Roman
// numeral palette and its keys, the chromatic typing row, reordering, the rhythm grid's counts and its audition
// code, the slider's steps and labels. Pure: tested with `bun test`.
import type { ChordQuality, Degree, DrumRole, KeySpec } from "@oak/api";
import type { MeterSpec } from "@oak/content-kit";
import { appliedTargets, beatGrid, formatRN, isMinorRef, modalChords } from "@oak/theory";
import { formatNumber } from "./normalize.ts";

// --- degree pad ---------------------------------------------------------------------------------

/** The base number of a degree: `b3` → 3. */
export function degreeBase(d: Degree): number {
  return Number(d.replace(/^[b#]/, ""));
}

/**
 * The degree a digit key picks from the pad's set. Plain digits pick the set's degree on that number (the minor
 * pad shows 1 2 ♭3 4 5 ♭6 ♭7 on the same keys): the natural one when both are present. A pending `-` (flat)
 * or `+`/`#` (sharp) prefix asks for the altered one.
 */
export function degreeForDigit(
  digit: number,
  set: readonly Degree[],
  prefix: "flat" | "sharp" | null = null,
): Degree | null {
  if (digit < 1 || digit > 7) return null;
  const want = prefix === "flat" ? `b${digit}` : prefix === "sharp" ? `#${digit}` : String(digit);
  if (set.includes(want as Degree)) return want as Degree;
  if (prefix) return null;
  const onKey = set.filter((d) => degreeBase(d) === digit);
  return onKey.length === 1 ? (onKey[0] as Degree) : null;
}

/** The pad's buttons in display order: by base number, flat before natural before sharp. */
export function padOrder(set: readonly Degree[]): Degree[] {
  const rank = (d: Degree) => degreeBase(d) * 3 + (d.startsWith("b") ? 0 : d.startsWith("#") ? 2 : 1);
  return [...new Set(set)].sort((a, b) => rank(a) - rank(b));
}

/**
 * Whether a degree pad actually needs `-` (flat) or `+` (sharp) keyboard prefixes: only when an altered degree
 * shares its base digit with another degree in the set (a 7-button natural minor pad picks ♭3/♭6/♭7 on plain 3/6/7).
 */
export function padPrefixNeeds(set: readonly Degree[]): { flat: boolean; sharp: boolean } {
  const counts = new Map<number, number>();
  for (const d of set) counts.set(degreeBase(d), (counts.get(degreeBase(d)) ?? 0) + 1);
  return {
    flat: set.some((d) => d.startsWith("b") && (counts.get(degreeBase(d)) ?? 0) > 1),
    sharp: set.some((d) => d.startsWith("#") && (counts.get(degreeBase(d)) ?? 0) > 1),
  };
}

/**
 * A chromatic pad in two rows (Wave 6, U15.L01): the key's own degrees below, the raised and lowered ones above,
 * each standing between the two degrees it lies between, as the black keys stand on a piano (♯4 between 4 and 5;
 * ♭7 between 6 and 7). A pad is chromatic when a number appears both plain and raised (or the whole major scale
 * stands beside a lowered degree); the minor pads (1 2 ♭3 4 5 ♭6 ♭7, with their raised 6 and 7) and the blues
 * pad (5 beside ♭5) are one row, as before. `col` is the column of a degree in half steps of pad width: the
 * lower row sits on even columns, the upper row on the odd ones between.
 */
export interface PadCell {
  degree: Degree;
  row: "upper" | "lower";
  col: number;
}
export function padRows(set: readonly Degree[]): PadCell[] | null {
  const order = padOrder(set);
  const plain = order.filter((d) => d.length === 1);
  const altered = order.filter((d) => d.length > 1);
  // Raised degrees arrive with U15.L01, and with them the two rows. A pad of flats only keeps the one row it
  // had in U10 and U11 (the minors, the blues: 5 beside ♭5), unless it holds the whole major scale with them.
  const twins = altered.filter((d) => plain.some((p) => degreeBase(p) === degreeBase(d)));
  const chromatic = twins.some((d) => d.startsWith("#")) || (twins.length > 0 && plain.length === 7);
  if (!chromatic || plain.length < 2) return null;
  const colOf = new Map<number, number>();
  plain.forEach((d, i) => {
    colOf.set(degreeBase(d), i * 2);
  });
  const lowerCells: PadCell[] = plain.map((d) => ({
    degree: d,
    row: "lower",
    col: colOf.get(degreeBase(d)) ?? 0,
  }));
  const upper: PadCell[] = [];
  for (const d of altered) {
    const n = degreeBase(d);
    // ♯n stands after n, ♭n before it; without that neighbour in the pad it stands over where n would be.
    const own = colOf.get(n);
    const col =
      own !== undefined
        ? own + (d.startsWith("#") ? 1 : -1)
        : (() => {
            const after = plain.filter((p) => degreeBase(p) < n).length;
            return after * 2 - 1;
          })();
    upper.push({ degree: d, row: "upper", col });
  }
  // Two altered degrees on one column (♯1 with ♭2: one sound, two names) do not fit between the same two
  // degrees: such a pad stays one row. (A pad never offers ♯4 and ♭5 together; contracts §7.3.)
  if (upper.some((a, i) => upper.some((b, j) => i !== j && a.col === b.col))) return null;
  if (upper.some((c) => c.col < -1)) return null;
  return [...upper, ...lowerCells];
}

/** Fills the next empty slot (or replaces the focused one); a full sequence of one slot is replaced. */
export function putSlot<T>(slots: readonly T[], length: number, item: T, at?: number): T[] {
  if (length <= 1) return [item];
  const out = [...slots];
  if (at !== undefined && at >= 0 && at < out.length) {
    out[at] = item;
    return out;
  }
  if (out.length >= length) return out;
  out.push(item);
  return out;
}

/** Backspace: removes the last filled slot. */
export function popSlot<T>(slots: readonly T[]): T[] {
  return slots.slice(0, -1);
}

// --- chord qualities ----------------------------------------------------------------------------

const QUALITY_LABEL: Partial<Record<ChordQuality, { short: string; long: string }>> = {
  maj: { short: "maj", long: "major" },
  min: { short: "min", long: "minor" },
  dim: { short: "dim", long: "diminished" },
  aug: { short: "aug", long: "augmented" },
  sus2: { short: "sus2", long: "suspended 2nd" },
  sus4: { short: "sus4", long: "suspended 4th" },
  maj7: { short: "maj7", long: "major 7th" },
  "7": { short: "7", long: "dominant 7th" },
  m7: { short: "m7", long: "minor 7th" },
  m7b5: { short: "m7♭5", long: "half-diminished 7th" },
  dim7: { short: "dim7", long: "diminished 7th" },
  mMaj7: { short: "m(maj7)", long: "minor-major 7th" },
  "6": { short: "6", long: "major 6th" },
  m6: { short: "m6", long: "minor 6th" },
  "69": { short: "6/9", long: "six-nine" },
  add9: { short: "add9", long: "added 9th" },
  "9": { short: "9", long: "dominant 9th" },
  maj9: { short: "maj9", long: "major 9th" },
  m9: { short: "m9", long: "minor 9th" },
  m11: { short: "m11", long: "minor 11th" },
  "7b9": { short: "7♭9", long: "7 flat 9" },
  "7#9": { short: "7♯9", long: "7 sharp 9" },
  "7#11": { short: "7♯11", long: "7 sharp 11" },
  "7b13": { short: "7♭13", long: "7 flat 13" },
  "13": { short: "13", long: "dominant 13th" },
  "7alt": { short: "7alt", long: "altered dominant" },
  "maj7#11": { short: "maj7♯11", long: "major 7 sharp 11" },
  "7sus4": { short: "7sus4", long: "7 suspended 4th" },
};

export function qualityLabel(q: ChordQuality): { short: string; long: string } {
  return QUALITY_LABEL[q] ?? { short: q, long: q };
}

// --- Roman numeral palette ----------------------------------------------------------------------

export type RnAllow = "triads" | "sevenths" | "inversions" | "secondary" | "borrowed";
export type HarmonicRole = "T" | "PD" | "D" | "chromatic";
export interface RnButton {
  /** Canonical (`formatRN`) text: what the slot holds and the grader parses. */
  rn: string;
  /** Printed: `vii°`, `♭VII`. */
  display: string;
  role: HarmonicRole;
  /** The digit that picks it (with Shift for sevenths, after `-` for borrowed), if any. */
  key: string | null;
}
export interface RnGroup {
  id: "T" | "PD" | "D" | "secondary" | "borrowed";
  label: string;
  buttons: RnButton[];
}

type Q = ChordQuality;
const TRIADS: Q[] = ["maj", "min", "min", "maj", "maj", "min", "dim"];
const SEVENTHS: Q[] = ["maj7", "m7", "m7", "maj7", "7", "m7", "m7b5"];
/** Tonic, predominant and dominant columns (ux §4.5: T | PD | D). */
const ROLE_OF: HarmonicRole[] = ["T", "PD", "T", "PD", "D", "T", "D"];
/**
 * Wave 5, minor keys (contracts §6.8; U10.L04, L06): natural minor's i ii° III iv v VI VII, and the raised 7th's
 * V and vii° (harmonic minor). In a harmonic or melodic minor key the digits give V and vii° directly.
 */
const MINOR_TRIADS: Q[] = ["min", "dim", "maj", "min", "min", "maj", "maj"];
const MINOR_SEVENTHS: Q[] = ["m7", "m7b5", "maj7", "m7", "m7", "maj7", "7"];
/** In minor, VI and III sit with the tonic, iv and ii° lead away, v V VII vii° pull home. */
const MINOR_ROLE_OF: HarmonicRole[] = ["T", "PD", "T", "PD", "D", "T", "D"];

/**
 * The palette a key asks for: `major` (and every key without a minor third, the blues included: I7 IV7 V7),
 * `minor` (natural minor numerals, the minor pentatonic and the other minor-third modes), `harmonic` (harmonic or
 * melodic minor: V and vii° on the digits). Without a key: major.
 */
export type RnMode = "major" | "minor" | "harmonic";
export function rnModeOf(key: KeySpec | null | undefined): RnMode {
  if (!key) return "major";
  if (key.mode === "harmonic minor" || key.mode === "melodic minor") return "harmonic";
  return isMinorRef(key) ? "minor" : "major";
}

const MODAL = new Set<string>(["mixolydian", "dorian", "lydian", "phrygian"]);
/** A key in one of the four colour modes of U14: its palette holds the mode's own chords (♭VII, IV, II, ♭II). */
export function isModalKey(key: KeySpec | null | undefined): key is KeySpec {
  return key !== null && key !== undefined && MODAL.has(key.mode);
}

/** The mode's own numeral on a degree (Wave 6, U14): in G Mixolydian 7 is ♭VII, in Dorian 3/7 are ♭III/♭VII, in Phrygian 2/3/6 are ♭II/♭III/♭VI. */
function modalRn(key: KeySpec, degree: number, seventh: boolean): string | null {
  const rn = modalChords(key, { seventh })[degree - 1]?.rn ?? null;
  if (!rn) return null;
  // In minor-family colour modes (Dorian, Phrygian), modalChords numbers lowered degrees 3, 6, 7 against
  // natural minor (III, VI, VII), whereas U14 writes modal flat-degree major chords with an explicit ♭ prefix
  // (♭III, ♭VI, ♭VII) consistently with Mixolydian's ♭VII and Phrygian's ♭II.
  if (
    (degree === 3 && /^III/.test(rn)) ||
    (degree === 6 && /^VI/.test(rn)) ||
    (degree === 7 && /^VII/.test(rn))
  )
    return `b${rn}`;
  return rn;
}

function triadsOf(mode: RnMode): Q[] {
  if (mode === "major") return TRIADS;
  const t = [...MINOR_TRIADS];
  if (mode === "harmonic") {
    t[4] = "maj";
    t[6] = "dim";
  }
  return t;
}
function seventhsOf(mode: RnMode): Q[] {
  if (mode === "major") return SEVENTHS;
  const t = [...MINOR_SEVENTHS];
  if (mode === "harmonic") {
    t[4] = "7";
    t[6] = "dim7";
  }
  return t;
}
/** The other form of 5 and 7 in minor: the raised 7th's V and vii° (natural), or v and VII (harmonic). */
function raisedOf(mode: RnMode, deg: 5 | 7, seventh: boolean): Q {
  const natural = mode === "minor";
  if (deg === 5) return natural ? (seventh ? "7" : "maj") : seventh ? "m7" : "min";
  return natural ? (seventh ? "dim7" : "dim") : seventh ? "7" : "maj";
}

function rnText(degree: number, quality: Q, alt: -1 | 0 | 1 = 0, inversion: 0 | 1 | 2 | 3 = 0): string {
  return formatRN({ degree: degree as 1, alt, quality, inversion });
}

/** `viio` → `vii°`, `bVII` → `♭VII`. */
export function rnDisplay(rn: string): string {
  return rn
    .split("/")
    .map((p) =>
      p
        .replace(/^b/, "♭")
        .replace(/^#/, "♯")
        .replace(/o(?=\d*$)/, "°"),
    )
    .join("/");
}

function button(rn: string, role: HarmonicRole, key: string | null): RnButton {
  return { rn, display: rnDisplay(rn), role, key };
}

/**
 * The palette for a key: T | PD | D columns, then applied and borrowed rows when allowed. In minor (Wave 5) the
 * columns hold i VI III | iv ii° | V v VII vii° (the raised 7th's chords next to the natural ones, picked with `+`
 * then the digit), the applied row tonicizes iv, III and V, and the borrowed row offers the major key's I and IV
 * and the Neapolitan ♭II.
 */
export function rnPalette(
  allow: readonly RnAllow[],
  mode: RnMode = "major",
  /** Wave 6: a key in a colour mode (U14) fills the columns with the mode's own chords. */
  key?: KeySpec | null,
): RnGroup[] {
  const sevenths = allow.includes("sevenths");
  const triads = allow.includes("triads") || !sevenths;
  const cols: Record<"T" | "PD" | "D", RnButton[]> = { T: [], PD: [], D: [] };
  const tri = triadsOf(mode);
  const sev = seventhsOf(mode);
  const roles = mode === "major" ? ROLE_OF : MINOR_ROLE_OF;
  const modal = isModalKey(key) ? key : null;
  // Column order inside a role follows ux §4.5: T: I vi iii, PD: IV ii, D: V vii°.
  const order = [1, 6, 3, 4, 2, 5, 7];
  for (const deg of order) {
    const role = roles[deg - 1] as "T" | "PD" | "D";
    if (modal) {
      const t = modalRn(modal, deg, false);
      const s7 = modalRn(modal, deg, true);
      if (triads && t) cols[role].push(button(t, role, String(deg)));
      if (sevenths && s7) cols[role].push(button(s7, role, `⇧${deg}`));
      continue;
    }
    if (triads) cols[role].push(button(rnText(deg, tri[deg - 1] as Q), role, String(deg)));
    if (sevenths) cols[role].push(button(rnText(deg, sev[deg - 1] as Q), role, `⇧${deg}`));
    if (mode !== "major" && (deg === 5 || deg === 7)) {
      if (triads) cols[role].push(button(rnText(deg, raisedOf(mode, deg, false)), role, `+${deg}`));
      if (sevenths) cols[role].push(button(rnText(deg, raisedOf(mode, deg, true)), role, `+⇧${deg}`));
    }
  }
  const groups: RnGroup[] = [
    { id: "T", label: "Tonic", buttons: cols.T },
    { id: "PD", label: "Predominant", buttons: cols.PD },
    { id: "D", label: "Dominant", buttons: cols.D },
  ];
  // Wave 6 (U15): the applied chords are not a list of buttons but a second pick, "V7 of …": `appliedPicks`.
  // The group stays in the list (empty) so a caller that draws groups keeps its place for them.
  if (allow.includes("secondary")) groups.push({ id: "secondary", label: "Applied", buttons: [] });
  if (allow.includes("borrowed"))
    groups.push({
      id: "borrowed",
      label: "Borrowed",
      buttons:
        mode === "major"
          ? [
              button(rnText(4, "min"), "chromatic", null),
              button(rnText(3, "maj", -1), "chromatic", "-3"),
              button(rnText(6, "maj", -1), "chromatic", "-6"),
              button(rnText(7, "maj", -1), "chromatic", "-7"),
              button(rnText(2, "maj", -1), "chromatic", "-2"),
              button(rnText(2, "dim"), "chromatic", null),
            ]
          : [
              button(rnText(1, "maj"), "chromatic", null),
              button(rnText(4, "maj"), "chromatic", null),
              button(rnText(2, "maj", -1), "chromatic", "-2"),
            ],
    });
  return groups;
}

/**
 * RN keys (ux §4.5): `1`–`7` the diatonic triad, `Shift+digit` the seventh, `-` then a digit a flat-degree chord.
 * Minor (Wave 5): the digits follow the key's own chords, `+` then 5 or 7 the other form (the raised 7th's V and
 * vii° in natural minor; v and VII in harmonic minor).
 */
export function rnForKey(
  digit: number,
  o: {
    shift?: boolean;
    flat?: boolean;
    raised?: boolean;
    allow: readonly RnAllow[];
    mode?: RnMode;
    key?: KeySpec | null;
  },
): string | null {
  if (digit < 1 || digit > 7) return null;
  const mode = o.mode ?? "major";
  // In a colour mode the digits pick the mode's own chord on that degree (7 in Mixolydian is ♭VII).
  if (isModalKey(o.key) && !o.flat && !o.raised) {
    const sevenths = o.allow.includes("sevenths");
    const triads = o.allow.includes("triads") || !sevenths;
    if (o.shift) return sevenths ? modalRn(o.key, digit, true) : null;
    return modalRn(o.key, digit, !triads);
  }
  if (o.flat) {
    if (!o.allow.includes("borrowed")) return null;
    if (mode !== "major") return digit === 2 ? rnText(2, "maj", -1) : null;
    if (![2, 3, 6, 7].includes(digit)) return null;
    return rnText(digit, "maj", -1);
  }
  const sevenths = o.allow.includes("sevenths");
  const triads = o.allow.includes("triads") || !sevenths;
  if (o.raised) {
    if (mode === "major" || (digit !== 5 && digit !== 7)) return null;
    if (o.shift) return sevenths ? rnText(digit, raisedOf(mode, digit, true)) : null;
    return rnText(digit, raisedOf(mode, digit, !triads));
  }
  const tri = triadsOf(mode);
  const sev = seventhsOf(mode);
  if (o.shift) return sevenths ? rnText(digit, sev[digit - 1] as Q) : null;
  return triads ? rnText(digit, tri[digit - 1] as Q) : rnText(digit, sev[digit - 1] as Q);
}

// --- applied chords: "V7 of …" (Wave 6, U15) ------------------------------------------------------

/** The kinds of applied chord the palette offers, in the order U15 teaches them. */
export const APPLIED_KIND_RNS = ["V7", "V", "viio", "viio7"] as const;
export type AppliedKindRn = (typeof APPLIED_KIND_RNS)[number];

export interface AppliedTarget {
  /** The target's degree in the key (5 for "of V"). */
  degree: number;
  /** The target's own numeral: `V`, `ii`, `iv`. */
  rn: string;
  display: string;
}

/**
 * What an applied chord can lean on in a key (`@oak/theory` `appliedTargets`): in major ii iii IV V vi, in minor
 * III iv V VI VII. Without a key: the major key's.
 */
export function appliedTargetsOf(key: KeySpec | null | undefined): AppliedTarget[] {
  const k: KeySpec = key ?? { tonic: "C", mode: "major" };
  return appliedTargets(k).map((t) => ({ degree: t.degree, rn: t.rn, display: rnDisplay(t.rn) }));
}

/** `V7` + `V` → `V7/V`. */
export function appliedRn(kind: AppliedKindRn, target: string): string {
  return `${kind}/${target}`;
}

/** The applied kind of a numeral (`V7/V` → `V7`), or null when it is not applied. */
export function appliedKindOf(rn: string): AppliedKindRn | null {
  const slash = rn.indexOf("/");
  if (slash < 0) return null;
  const head = rn.slice(0, slash).replace(/(65|43|42|64|6)$/, (f) => (f === "6" || f === "64" ? "" : "7"));
  return (APPLIED_KIND_RNS as readonly string[]).includes(head) ? (head as AppliedKindRn) : null;
}

/** The numeral with its applied part taken off (`V7/V` → `V7`), and the target (`V`), or null. */
export function splitApplied(rn: string): { head: string; target: string } | null {
  const slash = rn.indexOf("/");
  return slash < 0 ? null : { head: rn.slice(0, slash), target: rn.slice(slash + 1) };
}

/**
 * The keyboard's "of": `/` then a digit turns the chord in the slot into the applied chord of that degree.
 * A V, V7, vii° or vii°7 keeps its kind (`V7` then `/ 5` is `V7/V`); any other chord, or an empty slot, becomes
 * the dominant seventh of the target. `null` when the key has no such target (nothing is applied to I or vii°).
 */
export function applyOf(
  current: string,
  digit: number,
  key: KeySpec | null | undefined,
  /** The kind when the slot holds none of the four (the picker's choice; the dominant seventh by default). */
  fallback: AppliedKindRn = "V7",
): string | null {
  const target = appliedTargetsOf(key).find((t) => t.degree === digit);
  if (!target) return null;
  const head = splitApplied(current)?.head ?? current;
  const kind = (APPLIED_KIND_RNS as readonly string[]).includes(head) ? (head as AppliedKindRn) : fallback;
  return appliedRn(kind, target.rn);
}

const FIGURES_TRIAD = ["", "6", "64"] as const;
const FIGURES_SEVENTH = ["7", "65", "43", "42"] as const;

/**
 * Applies an inversion to a palette numeral (`V7` + 1 → `V65`, `I` + 2 → `I64`); applied chords invert their
 * primary. Inversion 3 exists only for sevenths. Returns `null` when it does not apply.
 */
export function withInversion(rn: string, inversion: 0 | 1 | 2 | 3): string | null {
  const slash = rn.indexOf("/");
  const primary = slash < 0 ? rn : rn.slice(0, slash);
  const of = slash < 0 ? "" : rn.slice(slash);
  const m = /^([b#]?)(i{1,3}|iv|v|vi{0,2}|I{1,3}|IV|V|VI{0,2})(maj|o|ø|\+)?(7|65|43|42|6|64)?$/.exec(primary);
  if (!m) return null;
  const [, acc, numeral, mark = "", fig = ""] = m;
  const seventh = fig === "7" || fig === "65" || fig === "43" || fig === "42";
  if (!seventh && inversion === 3) return null;
  const figure = seventh ? FIGURES_SEVENTH[inversion] : FIGURES_TRIAD[inversion as 0 | 1 | 2];
  return `${acc}${numeral}${mark}${figure}${of}`;
}

/** A numeral split for drawing: `♭`, `VII`, the quality mark (°, ø, +, maj), the figures (`65`), the applied part. */
export interface RnGlyphParts {
  acc: "" | "♭" | "♯";
  numeral: string;
  mark: "" | "°" | "ø" | "+" | "maj";
  /** Figured-bass digits, top first: `["6", "5"]`; one entry is a single superscript. */
  figures: string[];
  /** The applied target (`/V`), displayed. */
  of: string;
}

const FIGURE_SPLIT: Record<string, string[]> = {
  "": [],
  "6": ["6"],
  "64": ["6", "4"],
  "7": ["7"],
  "65": ["6", "5"],
  "43": ["4", "3"],
  "42": ["4", "2"],
};

export function rnGlyph(rn: string): RnGlyphParts | null {
  const slash = rn.indexOf("/");
  const primary = slash < 0 ? rn : rn.slice(0, slash);
  const of = slash < 0 ? "" : rnDisplay(rn.slice(slash));
  const m = /^([b#]?)(i{1,3}|iv|v|vi{0,2}|I{1,3}|IV|V|VI{0,2})(maj|o|ø|\+)?(7|65|43|42|6|64)?$/.exec(primary);
  if (!m) return null;
  const mark = m[3] === "o" ? "°" : ((m[3] ?? "") as RnGlyphParts["mark"]);
  return {
    acc: m[1] === "b" ? "♭" : m[1] === "#" ? "♯" : "",
    numeral: m[2] as string,
    mark,
    figures: FIGURE_SPLIT[m[4] ?? ""] ?? [],
    of,
  };
}

/** The inversion a numeral's figures name: none or 7 → 0, 6 or 65 → 1, 64 or 43 → 2, 42 → 3. */
export function rnInversion(rn: string): 0 | 1 | 2 | 3 {
  const fig = /(65|43|42|64|6|7)?(?:\/.*)?$/.exec(rn.replace(/\/.*$/, ""))?.[1] ?? "";
  if (fig === "6" || fig === "65") return 1;
  if (fig === "64" || fig === "43") return 2;
  if (fig === "42") return 3;
  return 0;
}

/** `I`: the next inversion of a numeral (triads root → 6 → 64 → root; sevenths 7 → 65 → 43 → 42 → 7). */
export function cycleInversion(rn: string): string {
  const seventh = /(7|65|43|42)(\/.*)?$/.test(rn);
  const next = ((rnInversion(rn) + 1) % (seventh ? 4 : 3)) as 0 | 1 | 2 | 3;
  return withInversion(rn, next) ?? rn;
}

/** `M`: swaps the case of a numeral (I ↔ i) where that names a real chord (not ø or °). */
export function toggleCase(rn: string): string {
  const slash = rn.indexOf("/");
  const primary = slash < 0 ? rn : rn.slice(0, slash);
  const rest = slash < 0 ? "" : rn.slice(slash);
  const m = /^([b#]?)([ivIV]+)(.*)$/.exec(primary);
  if (!m || /[oø+]/.test(m[3] ?? "")) return rn;
  const numeral = m[2] as string;
  const flipped = numeral === numeral.toUpperCase() ? numeral.toLowerCase() : numeral.toUpperCase();
  let tail = m[3] ?? "";
  // A lower-case maj7 is mMaj7 in Oak's dialect; keep the seventh family sensible: I maj7 ↔ i 7 (m7).
  if (tail.startsWith("maj") && flipped === flipped.toLowerCase()) tail = tail.slice(3) || "7";
  return `${m[1]}${flipped}${tail}${rest}`;
}

// --- chromatic typing row -----------------------------------------------------------------------

/** `A W S E D F T G Y H U J K` (KeyboardEvent.code) → semitones above C (ux §7.10, the workbench's map). */
export const CHROMATIC_CODES: Readonly<Record<string, number>> = {
  KeyA: 0,
  KeyW: 1,
  KeyS: 2,
  KeyE: 3,
  KeyD: 4,
  KeyF: 5,
  KeyT: 6,
  KeyG: 7,
  KeyY: 8,
  KeyH: 9,
  KeyU: 10,
  KeyJ: 11,
  KeyK: 12,
};

/** The MIDI a typing key plays: C of `octave` plus the key's offset. `null` when it is not a typing key. */
export function chromaticMidi(code: string, octave: number): number | null {
  const semis = CHROMATIC_CODES[code];
  return semis === undefined ? null : (octave + 1) * 12 + semis;
}

/** The typing letter printed on a piano key, if the key sits on the typing row for this octave. */
export function typingLetter(midi: number, octave: number): string | null {
  const off = midi - (octave + 1) * 12;
  for (const [code, semis] of Object.entries(CHROMATIC_CODES)) if (semis === off) return code.slice(3);
  return null;
}

/** The keyboard widget's value after a pick, by mode. */
export function pickKey(
  value: readonly number[],
  midi: number,
  mode: "single" | "chord" | "sequence",
): number[] {
  if (mode === "single") return value.length === 1 && value[0] === midi ? [] : [midi];
  if (mode === "chord")
    return value.includes(midi) ? value.filter((m) => m !== midi) : [...value, midi].sort((a, b) => a - b);
  return [...value, midi];
}

/**
 * Backspace on the piano: takes back the last note picked. A chord is kept low to high, so the order of the picks
 * (`picks`, oldest first) says which that was; without it (a value restored from elsewhere) the last one goes.
 */
export function undoPick(
  value: readonly number[],
  picks: readonly number[],
  mode: "single" | "chord" | "sequence",
): number[] {
  if (mode !== "chord") return value.slice(0, -1);
  const last = [...picks].reverse().find((m) => value.includes(m));
  return last === undefined ? value.slice(0, -1) : value.filter((m) => m !== last);
}

// --- ordering (Parsons) -------------------------------------------------------------------------

/** Moves the item at `from` to `to` (clamped). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from < 0 || from >= out.length) return out;
  const [item] = out.splice(from, 1);
  const at = Math.max(0, Math.min(out.length, to));
  out.splice(at, 0, item as T);
  return out;
}

/** Inserts `item` at `at` (default: the end); an item already present moves there instead. */
export function insertItem<T>(list: readonly T[], item: T, at?: number): T[] {
  const out = list.filter((x) => x !== item);
  out.splice(Math.max(0, Math.min(out.length, at ?? out.length)), 0, item);
  return out;
}

export function removeItem<T>(list: readonly T[], item: T): T[] {
  return list.filter((x) => x !== item);
}

/** A stable shuffle of the pool: the same blocks always come out in the same order (seeded by their IDs). */
export function poolOrder<T extends { id: string }>(items: readonly T[]): T[] {
  const hash = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  };
  return [...items].sort((a, b) => hash(`${a.id}·oak`) - hash(`${b.id}·oak`) || a.id.localeCompare(b.id));
}

// --- rhythm grid --------------------------------------------------------------------------------

/** Count syllables of one beat with `per` steps: 1 → "1", 2 → "1 &", 3 → "1 & a", 4 → "1 e & a". */
export function beatSyllables(per: number): string[] {
  if (per === 2) return ["", "&"];
  if (per === 3) return ["", "&", "a"];
  if (per === 4) return ["", "e", "&", "a"];
  if (per === 1) return [""];
  return Array.from({ length: per }, (_, i) => (i === 0 ? "" : "·"));
}

/** The count printed over every step of a grid row: `1 e & a 2 e & a …`, beat numbers restart each bar. */
export function gridCounts(stepsPerBar: number, bars: number, beatsPerBar = 4): string[] {
  const per = Math.max(1, Math.round(stepsPerBar / beatsPerBar));
  const syl = beatSyllables(per);
  const out: string[] = [];
  for (let bar = 0; bar < bars; bar++)
    for (let s = 0; s < stepsPerBar; s++) {
      const beat = Math.floor(s / per) + 1;
      const i = s % per;
      out.push(i === 0 ? String(beat) : (syl[i] ?? "·"));
    }
  return out;
}

/**
 * How a step grid is counted and grouped (Wave 6: 6 and 24 steps, compound meters). With a `meter` the steps are
 * grouped as the meter's beats (6/8: two dotted-quarter beats of three, "1 la li 2 la li"; 12/8 four); six steps
 * with no meter are read as 6/8. In a simple meter three steps to a beat are counted "1 & a" as before, or
 * "1 trip let" with `triplets`; six to a beat are sixteenth-note triplets, "1 trip let & trip let". The syllables
 * are `@oak/theory`'s (`beatGrid`, `barPosition`).
 */
export interface GridLayout {
  /** Beats in a bar (the dotted quarter in a compound meter). */
  beats: number;
  /** Steps in a beat. */
  per: number;
  compound: boolean;
  /** One label per step of the whole grid; beat numbers restart each bar. */
  counts: string[];
}
export function gridLayout(
  stepsPerBar: number,
  bars: number,
  o: { beatsPerBar?: number; meter?: MeterSpec; triplets?: boolean } = {},
): GridLayout {
  const compound = o.meter
    ? o.meter.tempoUnit === "dottedQuarter"
    : o.beatsPerBar === undefined && stepsPerBar === 6;
  const beats = o.meter ? o.meter.unitsPerBar : (o.beatsPerBar ?? (compound ? 2 : 4));
  const per = Math.max(1, Math.round(stepsPerBar / beats));
  let syl: string[];
  if (compound && (per === 3 || per === 6)) {
    const [, la = "la", li = "li"] = o.meter
      ? beatGrid(o.meter)
          .lines.slice(0, 3)
          .map((l) => l.label)
      : ["", "la", "li"];
    syl = per === 3 ? ["", la, li] : ["", "·", la, "·", li, "·"];
  } else if (!compound && per === 3 && o.triplets) syl = ["", "trip", "let"];
  else if (!compound && per === 6) syl = ["", "trip", "let", "&", "trip", "let"];
  else syl = beatSyllables(per);
  const counts: string[] = [];
  for (let bar = 0; bar < bars; bar++)
    for (let s = 0; s < stepsPerBar; s++) {
      const i = s % per;
      counts.push(i === 0 ? String(Math.floor(s / per) + 1) : (syl[i] ?? "·"));
    }
  return { beats, per, compound, counts };
}

/** Which drum sound a grid row auditions with (the self-hosted pack's names). */
export const ROW_SOUND: Readonly<Record<DrumRole | "hit", string>> = {
  hit: "rim",
  kick: "bd",
  snare: "sd",
  clap: "cp",
  rim: "rim",
  hatClosed: "hh",
  hatOpen: "oh",
  tom: "lt",
  crash: "cr",
  ride: "rd",
  shaker: "sh",
  perc: "cb",
};

const ROW_LABEL: Readonly<Record<DrumRole | "hit", string>> = {
  hit: "Hits",
  kick: "Kick",
  snare: "Snare",
  clap: "Clap",
  rim: "Rim",
  hatClosed: "Closed hat",
  hatOpen: "Open hat",
  tom: "Tom",
  crash: "Crash",
  ride: "Ride",
  shaker: "Shaker",
  perc: "Perc",
};
export function rowLabel(row: DrumRole | "hit"): string {
  return ROW_LABEL[row];
}

/** STYLE §2 labels: kick, snare, hats, perc; everything else plays on `perc`, a one-row grid on `hit`… as `perc`. */
const ROW_TRACK: Readonly<Record<DrumRole | "hit", string>> = {
  hit: "perc",
  kick: "kick",
  snare: "snare",
  clap: "perc",
  rim: "perc",
  hatClosed: "hats",
  hatOpen: "hats",
  tom: "perc",
  crash: "perc",
  ride: "hats",
  shaker: "perc",
  perc: "perc",
};

/**
 * Strudel code that plays a grid (STYLE §2: one labelled line per drum, `setcpm(bpm/4)` first). Each bar is one
 * `<…>` step so several bars alternate; an empty row is left out, an empty grid is a single rest line.
 */
export function gridToCode(
  rows: readonly (DrumRole | "hit")[],
  cells: readonly (readonly boolean[])[],
  o: { stepsPerBar: number; bars: number; bpm: number; beatsPerBar?: number },
): string {
  const beats = o.beatsPerBar ?? 4;
  const lines: string[] = [`setcpm(${formatNumber(o.bpm)}/${beats})`, ""];
  const used = new Map<string, number>();
  rows.forEach((row, r) => {
    const cellsOf = cells[r] ?? [];
    if (!cellsOf.some(Boolean)) return;
    const sound = ROW_SOUND[row];
    const bars: string[] = [];
    for (let b = 0; b < o.bars; b++) {
      const steps = Array.from({ length: o.stepsPerBar }, (_, s) =>
        cellsOf[b * o.stepsPerBar + s] ? sound : "~",
      );
      bars.push(steps.join(" "));
    }
    const pat = o.bars === 1 ? bars[0] : `<${bars.map((x) => `[${x}]`).join(" ")}>`;
    const base = ROW_TRACK[row];
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    lines.push(`${n === 1 ? base : `${base}${n}`}: s("${pat}")`);
  });
  if (lines.length === 2) lines.push(`perc: s("~")`);
  return lines.join("\n");
}

// --- slider -------------------------------------------------------------------------------------

/** Snaps to the slider's step from `min`, clamped to `[min, max]`. */
export function snapToStep(v: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, v));
  if (step <= 0) return clamped;
  const snapped = min + Math.round((clamped - min) / step) * step;
  return Math.max(min, Math.min(max, Math.round(snapped * 1e6) / 1e6));
}

/** How a slider value reads: `96 BPM`, `40%`, `0.33 (triplet swing)`. */
export function sliderText(
  v: number | null,
  o: { unit?: string; format?: "number" | "percent" | "swing" | "ms" | "hz" },
): string {
  if (v === null) return "Not set";
  if (o.format === "percent") return `${Math.round(v * 100)}%`;
  if (o.format === "ms") return `${Math.round(v)} ms`;
  if (o.format === "hz")
    return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} kHz` : `${Math.round(v)} Hz`;
  if (o.format === "swing") {
    if (Math.abs(v) < 1e-6) return "0 (straight)";
    if (Math.abs(v - 1 / 3) < 0.005) return "1/3 (triplet swing)";
    return formatNumber(Math.round(v * 100) / 100);
  }
  return o.unit ? `${formatNumber(v)} ${o.unit}` : formatNumber(v);
}

/** The digit keys a pad answers to, as printed: "1–7", "1–6" for a pad without 7, "1, 4, 5" for a few. */
export function digitRange(set: readonly string[]): string {
  const ds = [...new Set(set.map((d) => Number(d.replace(/^[b#]/, ""))))]
    .filter((n) => n >= 1 && n <= 7)
    .sort((a, b) => a - b);
  if (ds.length === 0) return "1–7";
  const lo = ds[0] as number;
  const hi = ds[ds.length - 1] as number;
  if (ds.length === 1) return String(lo);
  return hi - lo + 1 === ds.length && ds.length > 2 ? `${lo}–${hi}` : ds.join(", ");
}
