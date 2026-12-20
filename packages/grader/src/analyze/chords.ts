// Chord segmentation and what is read from it: slots, Roman numerals, harmonic rhythm, cadences,
// progressions on the triad core, the blues form, voice leading and guide tones (exercises §3.5;
// contracts §6.6 and §6.7). Chord identity always comes from the symbol when the events carry one.
import type { CadenceType, KeySpec, NEvent, Rat } from "@oak/content-kit";
import { R, rat } from "@oak/content-kit";
import type { ChordId, Pc, RomanNumeral, SchemaDef } from "@oak/theory";
import {
  chordPcs,
  degreeOf,
  displayRN,
  formatRN,
  identifyChord,
  parseChordSymbol,
  parseRN,
  readChord,
  rnToChord,
  romanOf,
  SCHEMAS,
  SEVENTH_CORE,
  triadCore,
} from "@oak/theory";
import { mod12, pitched, ratKey, sounding } from "./events.ts";
import type { Note } from "./melody.ts";

export interface ChordSlot {
  /** [start, end) in cycles. */
  span: [Rat, Rat];
  /** `null` when the sounding notes name no chord. */
  chord: ChordId | null;
  /** The symbol as written, when the events carry one. */
  symbol?: string;
  /** Sounding MIDI notes at the slot start, ascending. */
  midis: number[];
  /** Lowest sounding MIDI across the pitched tracks given as `bass`. */
  bassMidi?: number;
  ambiguous?: ChordId[];
  ids: string[];
}

const pcsOfMidis = (midis: readonly number[]): number[] =>
  [...new Set(midis.map(mod12))].sort((a, b) => a - b);

/** Pitch classes of a slot: from its chord when it has one, else from its sounding notes. */
export function slotPcs(slot: ChordSlot): number[] {
  return slot.chord ? [...chordPcs(slot.chord)] : pcsOfMidis(slot.midis);
}
/** The slot sounding at `at`. */
export function slotAt(slots: readonly ChordSlot[], at: Rat): ChordSlot | undefined {
  return slots.find((s) => R.lte(s.span[0], at) && R.lt(at, s.span[1]));
}

function withBass(chord: ChordId | null, bassMidi: number | undefined): ChordId | null {
  if (!chord || bassMidi === undefined) return chord;
  const bassPc = mod12(bassMidi) as Pc;
  if (bassPc === chord.bassPc) return chord;
  const { bass: _bass, ...rest } = chord;
  return { ...rest, bassPc };
}

/**
 * Chord slots of a chord track.
 *  1. Events with a `chordSymbol` (from `chord()` or the voicing shim): one slot per run of equal symbols.
 *  2. Otherwise: segments where the sounding pitch-class set is constant; equal neighbours are merged,
 *     segments shorter than `minDur` (default 1/8 bar) are dropped as passing, and `identifyChord` names them.
 * The bass is the lowest note sounding at the slot start across `bass` (default: the chord events), so a
 * separate bass track sets the inversion.
 */
export function chordSlots(
  events: readonly NEvent[],
  o: { bass?: readonly NEvent[]; minDur?: Rat } = {},
): ChordSlot[] {
  const bassPool = o.bass ?? events;
  const eventSet = new Set(events);
  const eventIds = new Set(events.map((e) => e.id).filter((id) => id !== ""));
  const otherBass = o.bass
    ? pitched(o.bass).filter((e) => !eventSet.has(e) && (e.id === "" || !eventIds.has(e.id)))
    : [];
  const lowestAt = (at: Rat): number | undefined => {
    const s = sounding(bassPool, at);
    return s.length === 0 ? undefined : Math.min(...s.map((e) => e.midi));
  };
  const slots: ChordSlot[] = [];
  const minDur = o.minDur ?? rat(1, 8);
  const symbolic = events.filter((e) => e.chordSymbol !== undefined);
  if (symbolic.length > 0) {
    const sorted = [...symbolic].sort((a, b) => R.cmp(a.onset, b.onset));
    for (const e of sorted) {
      const end = R.add(e.onset, e.dur);
      const last = slots[slots.length - 1];
      // A chord struck again (comping stabs, `.struct("x ~ ~ x")`) is the same chord held until the next one,
      // as long as the gap is under a bar: Dm7 Dm7 G7 G7 reads as Dm7 G7, and a ii–V comped in stabs resolves.
      if (
        last &&
        last.symbol === e.chordSymbol &&
        (R.lte(e.onset, last.span[1]) || R.lt(R.sub(e.onset, last.span[1]), rat(1)))
      ) {
        last.span[1] = R.max(last.span[1], end);
        if (R.eq(e.onset, last.span[0]) && e.midi !== null) last.midis.push(e.midi);
        last.ids.push(e.id);
        continue;
      }
      if (last && R.lt(e.onset, last.span[1])) last.span[1] = e.onset;
      slots.push({
        span: [e.onset, end],
        chord: parseChordSymbol(e.chordSymbol as string),
        symbol: e.chordSymbol as string,
        midis: e.midi === null ? [] : [e.midi],
        ids: [e.id],
      });
    }
  } else {
    const notes = pitched(events);
    const cuts = new Map<string, Rat>();
    for (const e of notes) {
      cuts.set(ratKey(e.onset), e.onset);
      const end = R.add(e.onset, e.dur);
      cuts.set(ratKey(end), end);
    }
    const points = [...cuts.values()].sort(R.cmp);
    for (let i = 0; i + 1 < points.length; i++) {
      const [from, to] = [points[i] as Rat, points[i + 1] as Rat];
      const here = sounding(notes, from);
      const pcs = pcsOfMidis(here.map((e) => e.midi));
      if (pcs.length < 2) continue;
      const last = slots[slots.length - 1];
      if (last && R.eq(last.span[1], from) && pcsOfMidis(last.midis).join() === pcs.join()) {
        last.span[1] = to;
        continue;
      }
      slots.push({
        span: [from, to],
        chord: null,
        midis: here.map((e) => e.midi).sort((a, b) => a - b),
        ids: here.map((e) => e.id),
      });
    }
  }
  // A harmony line that is written partly with `chord()` and partly by hand (a verse of symbols, a chorus voiced
  // in `note("[e3,g#3,b3]")`): the hand-voiced chords where no symbol sounds are read from their pitches.
  if (symbolic.length > 0) {
    const free = pitched(events).filter(
      (e) =>
        e.chordSymbol === undefined &&
        !slots.some((s) => R.lte(s.span[0], e.onset) && R.lt(e.onset, s.span[1])),
    );
    if (free.length >= 2) {
      const extra = chordSlots(free, { ...o, bass: bassPool }).filter(
        (x) => !slots.some((s) => R.lt(s.span[0], x.span[1]) && R.lt(x.span[0], s.span[1])),
      );
      if (extra.length > 0) {
        for (let i = 0; i < slots.length; i++) finishSlot(slots[i] as ChordSlot, slots[i - 1]);
        return [...slots, ...extra].sort((a, b) => R.cmp(a.span[0], b.span[0]));
      }
    }
  }
  for (let i = 0; i < slots.length; i++) finishSlot(slots[i] as ChordSlot, slots[i - 1]);
  if (symbolic.length > 0 && slots.length > 0 && R.floor((slots[0] as ChordSlot).span[0]) === 0) {
    const first = slots[0] as ChordSlot;
    if (isAnticipated(first)) {
      const zero = rat(0);
      const otherAtZero = sounding(otherBass, zero);
      const symAtZero = otherAtZero.find((e) => e.chordSymbol !== undefined);
      const bass0 = lowestAt(zero);
      if (symAtZero?.chordSymbol) {
        const match = slots.find((s) => s.symbol === symAtZero.chordSymbol);
        slots.unshift({
          span: [zero, first.span[0]],
          chord: withBass(parseChordSymbol(symAtZero.chordSymbol), bass0),
          symbol: symAtZero.chordSymbol,
          midis: match ? [...match.midis] : [symAtZero.midi],
          ...(bass0 === undefined ? {} : { bassMidi: bass0 }),
          ids: [],
        });
      } else if (otherAtZero.length > 0 && bass0 !== undefined) {
        const last = slots[slots.length - 1] as ChordSlot;
        if (
          last.chord &&
          R.eq(R.frac(last.span[0]), R.frac(first.span[0])) &&
          isAnticipated(last) &&
          last.chord.rootPc === mod12(bass0)
        ) {
          slots.unshift({
            span: [zero, first.span[0]],
            chord: withBass(last.chord, bass0),
            ...(last.symbol === undefined ? {} : { symbol: last.symbol }),
            midis: [...last.midis],
            bassMidi: bass0,
            ids: [],
          });
        }
      }
    }
  }
  // Apply the same < 1 bar same-chord rest-merging rule as symbolic chords to hand-voiced comping stabs
  // (same triad core and seventh family, no intervening chord) BEFORE dropping segments shorter than `minDur`,
  // so repeated 16th-note comping stabs survive and merge while isolated passing 16th dyads are still dropped.
  // A second merge pass reunites same-chord neighbours that were only separated by a dropped passing segment.
  // Never merge an unclustered non-chord (cluster).
  if (symbolic.length === 0 && slots.length > 0) {
    const bassSymbolAt = (at: Rat): string | undefined =>
      sounding(otherBass, at).find((e) => e.chordSymbol !== undefined)?.chordSymbol;
    const alterationsOf = (c: ChordId): string =>
      `${c.quality.match(/(?:b5|#5|b9|#9|#11|b13|alt|sus[24]?)/g)?.join("") ?? ""}|${c.ext.filter((x) => /[b#]|alt|sus/.test(x)).join(",")}`;
    const mergeHandVoiced = (input: readonly ChordSlot[]): ChordSlot[] => {
      const merged: ChordSlot[] = [];
      for (const s of input) {
        const last = merged[merged.length - 1];
        const prevBassSym = last ? bassSymbolAt(last.span[0]) : undefined;
        const nextBassSym = bassSymbolAt(s.span[0]);
        const bassSymDiffers =
          prevBassSym !== undefined && nextBassSym !== undefined && prevBassSym !== nextBassSym;
        const crossBarQualityDiffers =
          last?.chord &&
          s.chord &&
          R.floor(last.span[0]) !== R.floor(s.span[0]) &&
          last.chord.quality !== s.chord.quality;
        if (
          last?.chord &&
          s.chord &&
          !bassSymDiffers &&
          !crossBarQualityDiffers &&
          unclustered(last).chord !== null &&
          unclustered(s).chord !== null &&
          sameCore(coreOf(last.chord), coreOf(s.chord)) &&
          seventhFamily(last.chord) === seventhFamily(s.chord) &&
          alterationsOf(last.chord) === alterationsOf(s.chord) &&
          (R.lte(s.span[0], last.span[1]) || R.lt(R.sub(s.span[0], last.span[1]), rat(1)))
        ) {
          last.span[1] = R.max(last.span[1], s.span[1]);
          last.ids.push(...s.ids);
          continue;
        }
        merged.push(s);
      }
      return merged;
    };
    const merged = mergeHandVoiced(slots);
    const kept = merged.filter((s) => !R.lt(R.sub(s.span[1], s.span[0]), minDur));
    return kept.length > 1 ? mergeHandVoiced(kept) : kept;
  }
  return slots;

  function isAnticipated(slot: ChordSlot): boolean {
    const barStart = rat(R.floor(slot.span[0]));
    const nextBar = R.add(barStart, rat(1));
    return (
      R.lt(barStart, slot.span[0]) &&
      R.lte(R.sub(nextBar, slot.span[0]), rat(1, 4)) &&
      R.lt(nextBar, slot.span[1])
    );
  }

  function finishSlot(slot: ChordSlot, prev?: ChordSlot): void {
    slot.midis.sort((a, b) => a - b);
    let bass = lowestAt(slot.span[0]);
    // When syncopated comping enters off beat 1 (e.g. RC1 clav on the "and" of 1) after a short beat-1 bass note
    // has released, no non-chord bass note is sounding at slot.span[0], so lowestAt() only sees the upper voicing.
    // Recover the structural beat-1 bass note for the first chord of its bar without ever letting a late pickup
    // (such as a beat-4 16th) override beat 1. For anticipated chords pushed across a bar line (`.early(1/8)`),
    // recover the bass from the upcoming downbeat rather than the previous bar's downbeat.
    if (otherBass.length > 0) {
      const chordFloor = slot.midis[0] ?? Number.POSITIVE_INFINITY;
      const otherAtStart = sounding(otherBass, slot.span[0]);
      if (!otherAtStart.some((e) => e.midi <= chordFloor)) {
        const barStart = rat(R.floor(slot.span[0]));
        if (isAnticipated(slot)) {
          const otherAtNext = sounding(otherBass, R.add(barStart, rat(1))).filter(
            (e) => e.midi <= chordFloor,
          );
          if (otherAtNext.length > 0) {
            const nextBass = Math.min(...otherAtNext.map((e) => e.midi));
            bass = bass === undefined ? nextBass : Math.min(bass, nextBass);
          }
        } else if (R.lt(barStart, slot.span[0]) && (!prev || R.lte(prev.span[1], barStart))) {
          const otherAtBar = sounding(otherBass, barStart).filter((e) => e.midi <= chordFloor);
          if (otherAtBar.length > 0) {
            const barBass = Math.min(...otherAtBar.map((e) => e.midi));
            bass = bass === undefined ? barBass : Math.min(bass, barBass);
          } else if (
            R.lt(rat(0), barStart) &&
            !sounding(otherBass, R.sub(barStart, rat(1))).some((e) => e.midi <= chordFloor)
          ) {
            // Tumbao / beat-4 anticipated bass (e.g. `band.son-montuno`): beat 1 is systematically empty
            // and the bar's structural bass arrives on beat 4 of the previous bar.
            const windowStart = R.sub(barStart, rat(1, 4));
            const anticipated = otherBass.filter(
              (e) => R.lte(windowStart, e.onset) && R.lt(e.onset, barStart) && e.midi <= chordFloor,
            );
            if (anticipated.length > 0) {
              const latestOnset = anticipated.reduce(
                (max, e) => (R.lt(max, e.onset) ? e.onset : max),
                (anticipated[0] as NEvent).onset,
              );
              const antBass = Math.min(
                ...anticipated.filter((e) => R.eq(e.onset, latestOnset)).map((e) => e.midi),
              );
              bass = bass === undefined ? antBass : Math.min(bass, antBass);
            }
          }
        }
      }
    }
    if (bass !== undefined) slot.bassMidi = bass;
    if (slot.symbol === undefined && slot.midis.length > 0) {
      // A re-attack of the exact same hand-voiced upper structure within the same bar over a chord-tone
      // (or silent) bass keeps the bar's chord identity (e.g. rootless G7 over tumbao's D on beat 2&).
      if (
        prev &&
        prev.symbol === undefined &&
        prev.chord &&
        R.floor(slot.span[0]) === R.floor(prev.span[0]) &&
        pcsOfMidis(prev.midis).join() === pcsOfMidis(slot.midis).join() &&
        (bass === undefined || (chordPcs(prev.chord) as number[]).includes(mod12(bass)))
      ) {
        slot.chord = { ...prev.chord };
      } else {
        const found = identifyChord(slot.midis, bass === undefined ? {} : { bassPc: mod12(bass) as Pc });
        const [best, ...others] = found;
        slot.chord = best
          ? {
              rootPc: best.rootPc,
              root: best.root,
              quality: best.quality,
              bassPc: best.bassPc,
              ext: best.ext,
            }
          : null;
        if (best && others.some((c) => c.fit === best.fit))
          slot.ambiguous = others.filter((c) => c.fit === best.fit);
      }
    }
    slot.chord = withBass(slot.chord, slot.bassMidi);
  }
}

/**
 * A chord track played one note at a time (a broken chord: `n("<[0,2,4] …>").arp("0 1 2 1")`, `tb.arp` from
 * U05.L04) never sounds two notes together, so `chordSlots` finds no chord in it. Read it the way a listener
 * does: the notes that start in each bar, or in each half bar when the whole bar is not one chord, name a chord
 * when they are stacked in 3rds (`readChord`). The bass is the lowest note sounding at the segment's start
 * across `bass` (default: the segment's own lowest note). Segments that are not stacked in 3rds give no slot.
 */
export function brokenChordSlots(
  events: readonly NEvent[],
  o: { bass?: readonly NEvent[] } = {},
): ChordSlot[] {
  const notes = pitched(events);
  if (notes.length < 3) return [];
  const out: ChordSlot[] = [];
  const read = (from: Rat, to: Rat): ChordSlot | null => {
    const inside = notes.filter((e) => R.lte(from, e.onset) && R.lt(e.onset, to));
    const pcs = [...new Set(inside.map((e) => mod12(e.midi)))];
    if (pcs.length < 3) return null;
    const sound = o.bass ? sounding(pitched(o.bass), from) : [];
    const lowest = Math.min(...inside.map((e) => e.midi), ...sound.map((e) => e.midi));
    const named = readChord(pcs, mod12(lowest) as Pc);
    if (!named) return null;
    return {
      span: [from, to],
      chord: withBass(named.chord, lowest),
      midis: inside.map((e) => e.midi).sort((a, b) => a - b),
      ids: inside.map((e) => e.id),
      bassMidi: lowest,
    };
  };
  const last = notes.reduce((m, e) => Math.max(m, R.floor(e.onset)), 0);
  for (let c = 0; c <= last; c++) {
    const whole = read(rat(c), rat(c + 1));
    if (whole) {
      out.push(whole);
      continue;
    }
    for (const [a, b] of [
      [rat(c), rat(2 * c + 1, 2)],
      [rat(2 * c + 1, 2), rat(c + 1)],
    ] as const) {
      const half = read(a, b);
      if (half) out.push(half);
    }
  }
  return out;
}

/** A harmony part may switch from playing all the notes together to one at a
 * time. Only fill bars with no chord slot at all, never repair a wrong chord,
 * cluster or missing note by pooling pitches with another part. */
export function withBrokenBars(
  slots: ChordSlot[],
  events: readonly NEvent[],
  bass?: readonly NEvent[],
): ChordSlot[] {
  const bars = new Map<number, NEvent[]>();
  for (const e of events) {
    const b = R.floor(e.onset);
    if (e.drum || e.midi === null) continue;
    const notes = bars.get(b) ?? [];
    notes.push(e);
    bars.set(b, notes);
  }
  const free = [...bars].flatMap(([bar, notes]) => {
    if (notes.length < 3 || slots.some(({ span }) => R.lt(span[0], rat(bar + 1)) && R.lt(rat(bar), span[1])))
      return [];
    notes.sort((a, b) => R.cmp(a.onset, b.onset));
    const solo = notes.every((note, i) => {
      const previous = notes[i - 1];
      return (
        !previous || (note.track === previous.track && R.lte(R.add(previous.onset, previous.dur), note.onset))
      );
    });
    return solo ? notes : [];
  });
  if (!free.length) return slots;
  return [...slots, ...brokenChordSlots(free, bass ? { bass } : {})].sort((a, b) =>
    R.cmp(a.span[0], b.span[0]),
  );
}

/**
 * A hand-stacked slot of three or more pitch classes names a chord only when it is stacked in 3rds (a
 * triad or seventh, `readChord`), holds a whole triad under its extensions (C E G D is Cadd9), or is a
 * clean extended/shell/rootless voicing with a 3rd and 6th/7th guide tone where every pitch class (including
 * any separate bass note) belongs to the identified chord; a cluster such as C D E is no chord, so it can
 * never pass as I (content lead, Wave 4).
 */
export function unclustered(slot: ChordSlot): ChordSlot {
  if (slot.symbol !== undefined || !slot.chord) return slot;
  const pcs = [
    ...new Set([...slot.midis.map(mod12), ...(slot.bassMidi === undefined ? [] : [mod12(slot.bassMidi)])]),
  ];
  if (pcs.length < 3) return slot;
  if (readChord(pcs, slot.chord.bassPc)) return slot;
  const core = triadCore(slot.chord);
  const third =
    core.quality === "min" || core.quality === "dim"
      ? 3
      : core.quality === "sus2"
        ? 2
        : core.quality === "sus4"
          ? 5
          : 4;
  const fifth = core.quality === "dim" ? 6 : core.quality === "aug" ? 8 : 7;
  const whole = [0, third, fifth].every((i) => pcs.includes(mod12(core.rootPc + i)));
  if (whole) return slot;
  const allowed = chordPcs(slot.chord) as number[];
  const hasThird = pcs.includes(mod12(core.rootPc + third));
  const hasGuide = [9, 10, 11].some((i) => {
    const pc = mod12(core.rootPc + i);
    return allowed.includes(pc) && pcs.includes(pc);
  });
  const allChordTones = pcs.every((pc) => allowed.includes(pc));
  return hasThird && hasGuide && allChordTones ? slot : { ...slot, chord: null };
}

/** The Roman numeral of every slot (`null` where the slot has no chord). */
export function slotRomans(slots: readonly ChordSlot[], key: KeySpec): (RomanNumeral | null)[] {
  return slots.map((s, i) => (s.chord ? romanOf(s.chord, key, slots[i + 1]?.chord ?? undefined) : null));
}
export function romanText(rn: RomanNumeral | null): string {
  return rn ? formatRN(rn) : "?";
}
/** A numeral as messages show it ("vii°", "♭VII"); comparisons never use text (they compare parts). */
export function romanShown(rn: RomanNumeral | null): string {
  return rn ? displayRN(rn) : "?";
}

/** Chord changes per bar over `bars` bars (the first chord of the piece counts as a change). */
export function harmonicRhythm(slots: readonly ChordSlot[], bars: number): number[] {
  const out = Array.from({ length: bars }, () => 0);
  for (const s of slots) {
    const b = R.floor(s.span[0]);
    if (b >= 0 && b < bars) (out[b] as number)++;
  }
  return out;
}

/** The chord sounding at the start of every bar; a bar keeps the previous chord when nothing changes. */
export function chordPerBar(slots: readonly ChordSlot[], bars: number): (ChordId | null)[] {
  // Wave 7 Build: comping that leaves beat 1 empty (Charleston, chords on 2 and 4) still names the bar's chord: with
  // nothing sounding as the bar begins, the first chord that starts in the bar is the bar's chord.
  return Array.from(
    { length: bars },
    (_, b) =>
      slotAt(slots, rat(b))?.chord ?? slots.find((s) => R.floor(s.span[0]) === b && s.chord)?.chord ?? null,
  );
}

type Core = { rootPc: number; quality: string };
const coreOf = (c: ChordId): Core => triadCore(c);
const sameCore = (a: Core | null, b: Core | null): boolean =>
  !!a && !!b && a.rootPc === b.rootPc && a.quality === b.quality;
/** A chord's seventh, as a family (a 9th, 13th or altered dominant keeps its seventh's family); null for a triad or a sixth. */
export function seventhFamily(c: ChordId): "dom" | "maj7" | "m7" | "m7b5" | "dim7" | "mMaj7" | null {
  const q = c.quality;
  if (q === "m7b5") return "m7b5";
  if (q === "dim7") return "dim7";
  if (q === "mMaj7") return "mMaj7";
  if (/^maj(7|9|13)/.test(q)) return "maj7";
  if (/^m(7|9|11|13)/.test(q)) return "m7";
  if (/^(7|9|11|13)/.test(q)) return "dom";
  return null;
}

/** Roman numerals (Oak dialect) to chords in a key; `null` where a numeral does not parse. */
export function chordsOfRomans(rns: readonly string[], key: KeySpec): (ChordId | null)[] {
  return rns.map((text) => {
    const rn = parseRN(text, key);
    return rn ? rnToChord(rn, key) : null;
  });
}

export interface ProgressionMatch {
  /** Leading chords (or bars) that follow the loop. */
  matched: number;
  /** Length of one turn of the loop. */
  length: number;
  /** Where in the loop the answer starts; 0 = as written. */
  rotation: number;
}
/**
 * How far a chord sequence follows a loop, compared on the triad core (root pitch class + triad quality)
 * so sevenths and extensions pass (contracts §6.6). With `allowRotation` the best starting point wins.
 */
export function matchProgression(
  got: readonly (ChordId | null)[],
  expected: readonly (ChordId | null)[],
  allowRotation: boolean,
): ProgressionMatch {
  const want = expected.map((c) => (c ? coreOf(c) : null));
  const have = got.map((c) => (c ? coreOf(c) : null));
  let best: ProgressionMatch = { matched: 0, length: want.length, rotation: 0 };
  if (want.length === 0) return best;
  for (let r = 0; r < (allowRotation ? want.length : 1); r++) {
    let m = 0;
    while (m < have.length && sameCore(have[m] ?? null, want[(m + r) % want.length] ?? null)) m++;
    if (m > best.matched) best = { matched: m, length: want.length, rotation: r };
  }
  return best;
}

/** A schema by ID (`schema.axis`) or bare name (`axis`). */
export function findSchema(id: string, lib: readonly SchemaDef[] = SCHEMAS): SchemaDef | undefined {
  return lib.find((s) => s.id === id || s.id === `schema.${id}`);
}
/** A schema's Roman numerals, one per bar when it has `slotBars`, else one per chord. */
export function schemaRomans(schema: SchemaDef): { rn: string[]; perBar: boolean } {
  if (!schema.slotBars) return { rn: [...schema.rn], perBar: false };
  return {
    rn: schema.rn.flatMap((r, i) => Array.from({ length: schema.slotBars?.[i] ?? 1 }, () => r)),
    perBar: true,
  };
}

/** The chord sequence of the slots with repeated neighbours merged. */
export function chordChanges(slots: readonly ChordSlot[]): (ChordId | null)[] {
  const out: (ChordId | null)[] = [];
  for (const s of slots) {
    const last = out[out.length - 1];
    if (out.length > 0 && s.chord && last && sameCore(coreOf(s.chord), coreOf(last))) continue;
    out.push(s.chord);
  }
  return out;
}

const MINORISH: readonly string[] = [
  "minor",
  "harmonic minor",
  "melodic minor",
  "dorian",
  "phrygian",
  "locrian",
  "minor pentatonic",
  "blues",
];
export const isMinorKey = (key: KeySpec): boolean => MINORISH.includes(key.mode);

/**
 * The cadence at the end of bar `endBar` (1-based), from the last two chords before it (exercises §3.5):
 * V → I with both in root position and the soprano on 1 is PAC, otherwise IAC; vii°(7) → I is IAC;
 * ending on V is HC; IV (or iv) → I is PC (a diminished or augmented chord on 4 is not); the chord the cadence
 * lands on must still sound in bar `endBar`; V → vi (or ♭VI) is DC; ♭VII → I is its own type. Minor keys use
 * V → i and iv → i, and a Picardy I counts as the tonic; a blues key's tonic is I(7). The soprano is the
 * melody's last note before the bar line; with no melody, the top note of a hand-voiced final chord, else
 * harmony alone decides (as `classifyCadence` does).
 */
export function cadenceAt(
  slots: readonly ChordSlot[],
  melody: readonly Note[] | null,
  key: KeySpec,
  endBar: number,
): CadenceType {
  const end = rat(endBar);
  // The chord sounding last decides: when it cannot be named (a sus chord, a cluster) there is no cadence,
  // never one read from the chord before it (Csus4 after G is not a half cadence).
  const sounding = slots.filter((s) => R.lt(s.span[0], end) && s.midis.length > 0);
  if (sounding.length > 0 && !sounding[sounding.length - 1]?.chord) return "none";
  const before = slots.filter((s) => R.lt(s.span[0], end) && s.chord);
  const last = before[before.length - 1];
  if (!last?.chord) return "none";
  // The cadence ends the bar it is asked for: the chord it lands on still sounds in bar `endBar`. A V → I two bars
  // early followed by an empty last bar is no cadence at `endBar` (C2: "bars 7–8 land on I").
  if (endBar >= 1 && R.lte(last.span[1], rat(endBar - 1))) return "none";
  let i = before.length - 2;
  while (i >= 0 && sameCore(coreOf((before[i] as ChordSlot).chord as ChordId), coreOf(last.chord))) i--;
  const prev = i >= 0 ? (before[i] as ChordSlot) : undefined;
  const semis = (c: ChordId): number => degreeOf(c.rootPc, key).semitones;
  const major = (c: ChordId): boolean => triadCore(c).quality === "maj";
  const lastSemis = semis(last.chord);
  const lastTriad = triadCore(last.chord).quality;
  // Major keys end on a major I; minor keys on i or a Picardy I; the blues on I7 (or a minor-blues i).
  const tonicQualities = key.mode === "blues" ? ["maj", "min"] : isMinorKey(key) ? ["min", "maj"] : ["maj"];
  const isTonic = lastSemis === 0 && tonicQualities.includes(lastTriad);
  const isDominant = (c: ChordId): boolean => {
    const q = c.quality;
    return semis(c) === 7 && (q === "maj" || SEVENTH_CORE[q] === "7");
  };
  const isLeadingTone = (c: ChordId): boolean => semis(c) === 11 && triadCore(c).quality === "dim";
  // Corrections gate (AS-13, AS-31): a home chord over its own 5th in the bass (I6/4) is the cadential 6/4, which
  // leans on into V; the cadence has not arrived, so V → I6/4 is no authentic cadence.
  const sixFour = isTonic && mod12(last.chord.bassPc - last.chord.rootPc) === 7;
  if (isTonic && prev?.chord && !sixFour) {
    const p = prev.chord;
    if (isDominant(p)) {
      const rootPosition = p.bassPc === p.rootPc && last.chord.bassPc === last.chord.rootPc;
      const lastNote = melody ? [...melody].reverse().find((n) => R.lt(n.onset, end)) : undefined;
      // `voicing()` output is never graded by its top note (contracts §6.7 item 1): only hand voicings count.
      const handTop =
        last.symbol === undefined && last.midis.length > 0 ? Math.max(...last.midis) : undefined;
      const soprano = lastNote?.midi ?? handTop;
      const onTonic = soprano === undefined || degreeOf(soprano, key).semitones === 0;
      return rootPosition && onTonic ? "PAC" : "IAC";
    }
    if (isLeadingTone(p)) return "IAC";
    // IV or iv only (contracts §6.6): F diminished → C shares the root but is not a plagal cadence.
    if (semis(p) === 5 && ["maj", "min"].includes(triadCore(p).quality)) return "PC";
    if (semis(p) === 10 && major(p)) return "bVII-I";
  }
  if (isDominant(last.chord)) return "HC";
  if (prev?.chord && isDominant(prev.chord)) {
    const q = lastTriad;
    if ((lastSemis === 9 && q === "min") || (lastSemis === 8 && q === "maj")) return "DC";
  }
  return "none";
}

/**
 * The two chords a cadence at the end of bar `endBar` is read from (as `cadenceAt` reads them): the last named
 * chord that starts before the bar line, and the last chord before it with another triad core. `last` is
 * `undefined` when no named chord sounds; `prev` when the piece has only one chord.
 */
export function cadenceChords(
  slots: readonly ChordSlot[],
  endBar: number,
): { last?: ChordSlot; prev?: ChordSlot } {
  const end = rat(endBar);
  const before = slots.filter((s) => R.lt(s.span[0], end) && s.chord);
  const last = before[before.length - 1];
  if (!last?.chord) return {};
  let i = before.length - 2;
  while (i >= 0 && sameCore(coreOf((before[i] as ChordSlot).chord as ChordId), coreOf(last.chord))) i--;
  return i >= 0 ? { last, prev: before[i] as ChordSlot } : { last };
}

/** Root of every bar of a 12-bar blues, in semitones above the tonic; alternatives are allowed per bar. */
const BLUES_FORMS: Record<"standard" | "quick-change" | "jazz", number[][]> = {
  standard: [[0], [0], [0], [0], [5], [5], [0], [0], [7], [5, 7], [0], [0, 7]],
  "quick-change": [[0], [5], [0], [0], [5], [5], [0], [0], [7], [5, 7], [0], [0, 7]],
  // Wave 7 Build: bar 2 may stay on I (F7 | F7 is still a jazz blues), bar 4 may move to the ii–V of IV
  // (Cm7 F7 in F, the chart @oak/theory `jazzBlues`, term.jazz-blues and J4.L02 teach).
  jazz: [[0], [5, 0], [0], [0, 7], [5], [5, 6], [0], [9, 4], [2], [7], [0], [2, 7, 0]],
};
export interface BluesForm {
  variant: "standard" | "quick-change" | "jazz" | null;
  /** Complete 12-bar choruses that follow the variant. */
  choruses: number;
  /** 1-based bars that break the closest variant. */
  wrongBars: number[];
}
function bluesBarFits(
  variant: "standard" | "quick-change" | "jazz",
  barIdx: number,
  chord: ChordId | null | undefined,
  key: KeySpec,
): boolean {
  if (!chord) return false;
  const semis = degreeOf(chord.rootPc, key).semitones;
  if (!(BLUES_FORMS[variant][barIdx] as number[]).includes(semis)) return false;
  const q = triadCore(chord).quality;
  if (variant === "jazz") {
    if (barIdx === 5) return semis === 6 ? q === "dim" : q === "maj";
    if (barIdx === 8) return q === "min";
    if (barIdx === 0 || barIdx === 4 || barIdx === 9) return q === "maj";
    return true;
  }
  return q === "maj";
}
/** Which 12-bar blues the chords follow, compared on root and chord quality per bar. */
export function bluesForm(
  slots: readonly ChordSlot[],
  key: KeySpec,
  bars: number,
  only?: readonly ("standard" | "quick-change" | "jazz")[],
): BluesForm {
  const perBar = chordPerBar(slots, bars);
  const choruses = Math.floor(bars / 12);
  let best: BluesForm = {
    variant: null,
    choruses: 0,
    wrongBars: Array.from({ length: Math.max(12, bars) }, (_, i) => i + 1),
  };
  if (choruses === 0) return best;
  // `standard` is tested last so a form that fits two variants is named by its distinguishing bar.
  for (const variant of (["jazz", "quick-change", "standard"] as const).filter(
    (v) => !only || only.includes(v),
  )) {
    const wrong: number[] = [];
    for (let b = 0; b < choruses * 12; b++) {
      if (!bluesBarFits(variant, b % 12, perBar[b], key)) wrong.push(b + 1);
    }
    if (
      wrong.length < best.wrongBars.length ||
      (wrong.length === best.wrongBars.length && best.variant === null)
    )
      best = {
        variant: wrong.length === 0 ? variant : null,
        choruses: wrong.length === 0 ? choruses : 0,
        wrongBars: wrong,
      };
    if (wrong.length === 0 && variant !== "standard") {
      // A jazz blues also fits fewer bars of the others; keep the most specific exact match.
      const alsoStandard = perBar
        .slice(0, choruses * 12)
        .every((c, b) => bluesBarFits("standard", b % 12, c, key));
      if (!alsoStandard) return best;
    }
  }
  return best;
}

export interface VoiceLeading {
  /** Sum of the semitone moves of the best pairing. */
  total: number;
  maxMove: number;
  /** [from, to] MIDI pairs. */
  mapping: [number, number][];
  commonTones: number;
  /** Parallel perfect fifths or octaves between any pair of voices. Information only. */
  parallels: ("P5" | "P8")[];
}
/**
 * The smoothest way from chord `a` to chord `b`: the smaller chord is padded by doubling its tone nearest
 * to the other chord's spare notes, then the pairing with the least total motion is taken (≤ 6 voices).
 */
export function voiceLeading(a: readonly number[], b: readonly number[]): VoiceLeading {
  const from = [...a].sort((x, y) => x - y).slice(0, 6);
  const to = [...b].sort((x, y) => x - y).slice(0, 6);
  if (from.length === 0 || to.length === 0)
    return { total: 0, maxMove: 0, mapping: [], commonTones: 0, parallels: [] };
  const pad = (small: number[], big: number[]): number[] => {
    const out = [...small];
    while (out.length < big.length) {
      const spare = big.filter((x) => !out.includes(x));
      const target = spare[0] ?? (big[out.length] as number);
      out.push(small.reduce((best, x) => (Math.abs(x - target) < Math.abs(best - target) ? x : best)));
    }
    return out;
  };
  const A = from.length < to.length ? pad(from, to) : from;
  const B = to.length < from.length ? pad(to, from) : to;
  let bestTotal = Number.POSITIVE_INFINITY;
  let bestPerm: number[] = [];
  const perm: number[] = [];
  const used = A.map(() => false);
  const search = (i: number, total: number): void => {
    if (total >= bestTotal) return;
    if (i === A.length) {
      bestTotal = total;
      bestPerm = [...perm];
      return;
    }
    for (let j = 0; j < B.length; j++) {
      if (used[j]) continue;
      used[j] = true;
      perm.push(j);
      search(i + 1, total + Math.abs((B[j] as number) - (A[i] as number)));
      perm.pop();
      used[j] = false;
    }
  };
  search(0, 0);
  const mapping = A.map((x, i): [number, number] => [x, B[bestPerm[i] as number] as number]);
  const parallels: ("P5" | "P8")[] = [];
  for (let i = 0; i < mapping.length; i++) {
    const [a1, b1] = mapping[i] as [number, number];
    const d1 = b1 - a1;
    if (d1 === 0) continue;
    for (let j = i + 1; j < mapping.length; j++) {
      const [a2, b2] = mapping[j] as [number, number];
      const d2 = b2 - a2;
      if (Math.sign(d1) !== Math.sign(d2)) continue;
      const [x1, y1, x2, y2] = a1 <= a2 ? [a1, b1, a2, b2] : [a2, b2, a1, b1];
      const ivA = x2 - x1;
      const ivB = y2 - y1;
      if (ivA <= 0 || ivB <= 0) continue;
      if (ivA % 12 === 7 && ivB % 12 === 7 && !parallels.includes("P5")) parallels.push("P5");
      if (ivA % 12 === 0 && ivB % 12 === 0 && !parallels.includes("P8")) parallels.push("P8");
    }
  }
  return {
    total: bestTotal,
    maxMove: Math.max(...mapping.map(([x, y]) => Math.abs(y - x))),
    mapping,
    commonTones: mapping.filter(([x, y]) => x === y).length,
    parallels,
  };
}

/** Voice leading across successive slots of a hand-voiced chord track. */
export function voiceLeadingOfSlots(slots: readonly ChordSlot[]): { at: Rat; vl: VoiceLeading }[] {
  const out: { at: Rat; vl: VoiceLeading }[] = [];
  for (let i = 1; i < slots.length; i++) {
    const [a, b] = [slots[i - 1] as ChordSlot, slots[i] as ChordSlot];
    if (a.midis.length > 0 && b.midis.length > 0)
      out.push({ at: b.span[0], vl: voiceLeading(a.midis, b.midis) });
  }
  return out;
}

/** Whether a pitch class is the chord's third or seventh (the sixth stands in for a missing seventh). */
export function isGuideTone(pc: number, chord: ChordId): boolean {
  const rel = mod12(pc - chord.rootPc);
  const pcs = chordPcs(chord).map((p) => mod12(p - chord.rootPc));
  const third = pcs.find((p) => p === 3 || p === 4);
  const seventh = pcs.find((p) => p === 10 || p === 11) ?? pcs.find((p) => p === 9);
  return rel === third || rel === seventh;
}
/**
 * At each chord change the line's note should be the chord's 3rd or 7th, and successive guide tones
 * should move by at most 2 semitones.
 */
export function guideToneLine(
  line: readonly Note[],
  slots: readonly ChordSlot[],
): { ratio: number; maxMove: number; n: number; misses: Rat[] } {
  let hits = 0;
  let n = 0;
  let maxMove = 0;
  let prev: number | null = null;
  const misses: Rat[] = [];
  for (const slot of slots) {
    if (!slot.chord) continue;
    const note = [...line]
      .reverse()
      .find((x) => R.lte(x.onset, slot.span[0]) && R.lt(slot.span[0], R.add(x.onset, x.dur)));
    n++;
    if (note && isGuideTone(note.midi, slot.chord)) {
      hits++;
      if (prev !== null) maxMove = Math.max(maxMove, Math.abs(note.midi - prev));
      prev = note.midi;
    } else misses.push(slot.span[0]);
  }
  return { ratio: n === 0 ? 0 : hits / n, maxMove, n, misses };
}
