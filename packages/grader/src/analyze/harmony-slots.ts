import { type NEvent, R } from "@oak/content-kit";
import type { Normalized } from "../types.ts";
import { type ChordSlot, chordSlots } from "./chords.ts";
import { mod12, pitched } from "./events.ts";
import { tracksOfRole } from "./tracks.ts";

const CHORD_INSTRUMENT_TRACK = /^(?:keys|gtr|guitar|piano|rhodes|organ|comp|clav|epiano)[1-4]?$/i;

function hasSimultaneousStack(events: readonly NEvent[]): boolean {
  const byOnset = new Map<string, Set<number>>();
  for (const e of events) {
    if (e.midi === null) continue;
    const k = `${e.onset[0]}/${e.onset[1]}`;
    const set = byOnset.get(k) ?? new Set<number>();
    set.add(mod12(e.midi));
    if (set.size >= 2) return true;
    byOnset.set(k, set);
  }
  return false;
}

/** Chord slots of a piece: chord symbols when the events carry them, else the chord-role tracks; the bass is the lowest pitched learner note. */
export function harmonySlots(n: Normalized): ChordSlot[] {
  const symbolic = heardSymbols(n.all);
  const chordTracks = new Set(tracksOfRole(n, "chords"));
  for (const track of Object.keys(n.byTrack)) {
    if (track.startsWith("band.") || chordTracks.has(track)) continue;
    if (CHORD_INSTRUMENT_TRACK.test(track) && hasSimultaneousStack(n.byTrack[track] ?? [])) {
      chordTracks.add(track);
    }
  }
  const byHand = [...chordTracks]
    .flatMap((t) => n.byTrack[t] ?? [])
    .filter((e) => e.chordSymbol === undefined);
  const chords = [...symbolic, ...byHand];
  return chordSlots(chords, { bass: pitched(n.all) });
}
/**
 * The events whose chord symbol is heard as a chord (Wave 7 Build): a symbol counts where at least two of its
 * pitch classes sound in that line during the bar, so `chord(changes).rootNotes(2)` under a muted chords line
 * is a bass line, not the chords (a chord heard only as its root is not that chord). Unvoiced symbols (no
 * pitch) and broken chords (`.arp()`, several pitch classes over the bar) keep their symbol.
 */
export function heardSymbols(events: readonly NEvent[]): NEvent[] {
  const symbolic = events.filter((e) => e.chordSymbol !== undefined);
  const pcs = new Map<string, Set<number>>();
  const keyOf = (e: NEvent) => `${e.track}|${e.chordSymbol}|${R.floor(e.onset)}`;
  for (const e of symbolic)
    if (e.midi !== null) pcs.set(keyOf(e), (pcs.get(keyOf(e)) ?? new Set()).add(mod12(e.midi)));
  return symbolic.filter((e) => e.midi === null || (pcs.get(keyOf(e))?.size ?? 0) >= 2);
}
