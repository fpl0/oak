// Chord symbols for the lint: family (toolbox row), canonical spelling, and membership in a voicing
// dictionary. `@oak/theory` owns the one chord table (contracts §6.7 rule 7) and is asked first. While a
// theory function is still a stub (Wave 1 is built in parallel) the lint falls back to the measured
// matrix of STYLE §5.2 below, which is data about Strudel 1.2.6's dictionaries, not a second spelling
// table; content CI re-derives both against Strudel.
import type { ChordFamilyId } from "@oak/content-kit";
import * as theory from "@oak/theory";

export type DictVerdict = "ok" | "missing" | "wrong" | "unknown-chord";
export const VOICING_DICTS = ["ireal", "ireal-ext", "triads", "lefthand", "guidetones"] as const;
type Dict = (typeof VOICING_DICTS)[number];

type Row = { family: ChordFamilyId; dicts: Partial<Record<Dict, "ok" | "wrong">>; alias?: string };
const IREAL = { ireal: "ok", "ireal-ext": "ok" } as const;
const SEVENTHS = { ...IREAL, lefthand: "ok", guidetones: "ok" } as const;

/** Suffix after the root → row (STYLE §5.1 and §5.2, executed against 1.2.6 in spike S1). */
const SUFFIXES: Readonly<Record<string, Row>> = {
  "": { family: "chord.triad", dicts: { ...IREAL, triads: "ok" } },
  m: { family: "chord.triad", dicts: { ...IREAL, triads: "ok" } },
  o: { family: "chord.triad", dicts: { ...IREAL, triads: "ok" } },
  aug: { family: "chord.triad", dicts: { ...IREAL, triads: "wrong" } },
  "^7": { family: "chord.seventh", dicts: SEVENTHS },
  "7": { family: "chord.dom7", dicts: SEVENTHS },
  m7: { family: "chord.seventh", dicts: SEVENTHS },
  m7b5: { family: "chord.seventh-dim", dicts: SEVENTHS },
  o7: { family: "chord.seventh-dim", dicts: SEVENTHS },
  m6: { family: "chord.sixth-sus", dicts: SEVENTHS },
  "69": { family: "chord.sixth-sus", dicts: SEVENTHS },
  "6": { family: "chord.sixth-sus", dicts: SEVENTHS },
  "7b9": { family: "chord.alt", dicts: SEVENTHS },
  "7#9": { family: "chord.alt", dicts: SEVENTHS },
  "7#11": { family: "chord.alt", dicts: SEVENTHS },
  "7b13": { family: "chord.alt", dicts: SEVENTHS },
  "7b5": { family: "chord.alt", dicts: IREAL },
  "7#5": { family: "chord.alt", dicts: IREAL },
  "7alt": { family: "chord.alt", dicts: IREAL },
  "m^7": { family: "chord.alt", dicts: IREAL },
  mM7: { family: "chord.alt", dicts: { lefthand: "ok", guidetones: "ok" } },
  "^9": { family: "chord.ext", dicts: { ...IREAL, guidetones: "ok" } },
  m9: { family: "chord.ext", dicts: { ...IREAL, guidetones: "ok" } },
  "9": { family: "chord.ext", dicts: IREAL },
  "13": { family: "chord.ext", dicts: IREAL },
  m11: { family: "chord.ext", dicts: IREAL },
  "^7#11": { family: "chord.ext", dicts: IREAL },
  sus: { family: "chord.sixth-sus", dicts: IREAL },
  "7sus": { family: "chord.sixth-sus", dicts: IREAL },
  "2": { family: "chord.sixth-sus", dicts: IREAL },
  add9: { family: "chord.sixth-sus", dicts: IREAL },
  // ireal-only aliases: they sound in the ireal dictionaries only and are never authored.
  "-": { family: "chord.triad", dicts: IREAL, alias: "m" },
  "-7": { family: "chord.seventh", dicts: IREAL, alias: "m7" },
  h7: { family: "chord.seventh-dim", dicts: IREAL, alias: "m7b5" },
  M: { family: "chord.triad", dicts: IREAL, alias: "" },
  M7: { family: "chord.seventh", dicts: IREAL, alias: "^7" },
};

/** Spellings that are silent (or a parse error) in Strudel, with the canonical code to suggest. */
const SUGGEST: Readonly<Record<string, string>> = {
  maj7: "^7",
  maj: "",
  maj9: "^9",
  dim: "o",
  dim7: "o7",
  min: "m",
  mi: "m",
  min7: "m7",
  // Wave 7 integration (build-author-J2b, J4a): the long spellings a jazz chart uses, which Strudel cannot voice.
  mi7: "m7",
  min9: "m9",
  min11: "m11",
  dom7: "7",
  dom9: "9",
  dom13: "13",
  sus4: "sus",
  sus2: "2",
  "+": "aug",
  "°": "o",
  "°7": "o7",
  ø: "m7b5",
  ø7: "m7b5",
  mmaj7: "m^7",
  "7sus4": "7sus",
  "m7-5": "m7b5",
  add2: "add9",
  "6/9": "69",
};

export interface ChordParse {
  root: string;
  suffix: string;
}

export function splitChord(symbol: string): ChordParse | null {
  const m = /^([A-Ga-g])([#b]?)(.*)$/.exec(symbol);
  return m ? { root: `${m[1]}${m[2]}`, suffix: m[3] as string } : null;
}

function fromTheory<T>(fn: () => T): { ok: true; value: T } | { ok: false } {
  try {
    return { ok: true, value: fn() };
  } catch (e) {
    if (/not implemented/i.test(String((e as { message?: unknown }).message ?? e))) return { ok: false };
    throw e;
  }
}

export interface ChordCheck {
  /** Parsed and known to Strudel in at least one dictionary (possibly as an ireal-only alias). */
  known: boolean;
  /** The canonical Oak spelling (STYLE §5.1); false for aliases and unknown spellings. */
  canonical: boolean;
  family: ChordFamilyId | null;
  /** Canonical code to suggest for a non-canonical or silent spelling. */
  suggest: string | null;
  lowercaseRoot: boolean;
}

export function checkChord(symbol: string): ChordCheck {
  const parts = splitChord(symbol);
  if (!parts) return { known: false, canonical: false, family: null, suggest: null, lowercaseRoot: false };
  const lowercaseRoot = /^[a-g]/.test(parts.root);
  const upper = `${(parts.root[0] as string).toUpperCase()}${parts.root.slice(1)}`;
  const row = SUFFIXES[parts.suffix];
  const suggestSuffix = row?.alias ?? SUGGEST[parts.suffix];
  const suggest =
    suggestSuffix !== undefined
      ? `${upper}${suggestSuffix}`
      : lowercaseRoot
        ? `${upper}${parts.suffix}`
        : null;
  // Strudel parses `/` as mini-notation `slow`, so slash-containing suffixes like `6/9` are never valid chord symbols.
  if (parts.suffix.includes("/")) {
    return { known: false, canonical: false, family: null, suggest, lowercaseRoot };
  }
  const family = fromTheory(() => theory.chordFamilyOf(lowercaseRoot ? `${upper}${parts.suffix}` : symbol));
  const canonical = fromTheory(() => theory.isCanonicalCode(symbol));
  const fam = (family.ok ? family.value : null) ?? row?.family ?? null;
  const rowCanonical = !lowercaseRoot && row !== undefined && row.alias === undefined;
  return {
    known: !lowercaseRoot && (row !== undefined || (family.ok && family.value !== null)),
    canonical: rowCanonical || (canonical.ok ? canonical.value : false),
    family: fam,
    suggest,
    lowercaseRoot,
  };
}

/** Does `dict` voice `symbol`, and with the right notes? */
export function chordInDict(symbol: string, dict: string): DictVerdict {
  const parts = splitChord(symbol);
  if (!parts || /^[a-g]/.test(parts.root) || parts.suffix.includes("/")) return "unknown-chord";
  const viaTheory = fromTheory(() => theory.chordInDict(symbol, dict as theory.VoicingDict));
  if (viaTheory.ok && (viaTheory.value === "ok" || viaTheory.value === "wrong")) return viaTheory.value;
  const row = SUFFIXES[parts.suffix];
  if (row) return row.dicts[dict as Dict] ?? "missing";
  if (viaTheory.ok) return viaTheory.value;
  return "unknown-chord";
}

/** Dictionaries that voice `symbol` correctly: for the fix text. */
export function dictsFor(symbol: string): string[] {
  return VOICING_DICTS.filter((d) => chordInDict(symbol, d) === "ok");
}
