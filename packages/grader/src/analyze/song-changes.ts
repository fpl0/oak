import { R, type SongDef } from "@oak/content-kit";
import { type ChordId, parseChordSymbol, triadCore } from "@oak/theory";
import { type ChordSlot, seventhFamily } from "./chords.ts";

/** Lead-sheet changes in beat order. Hold the last chord through an empty bar. */
export function songChangesOf(song: Pick<SongDef, "answerKey">): string[][] {
  const chart = song.answerKey.chords ?? [];
  let last = chart[0]?.symbol;
  return Array.from({ length: song.answerKey.bars }, (_, i) => {
    const changes = chart
      .filter((c) => c.bar === i + 1)
      .sort((a, b) => a.beat - b.beat)
      .map((c) => c.symbol);
    if (!changes.length) return last ? [last] : [];
    last = changes.at(-1);
    return changes;
  });
}

// Revoicing or repeating a chord does not change the harmony. Keep the triad and seventh family.
function sameChord(a: ChordId | undefined, b: ChordId): boolean {
  return (
    !!a &&
    a.rootPc === b.rootPc &&
    triadCore(a).quality === triadCore(b).quality &&
    seventhFamily(a) === seventhFamily(b)
  );
}

/**
 * JC4's device-count rule and the live card compare every change, including the second chord of a split bar.
 * The return value locates the first difference in a bar, or null if its changes match the original.
 */
export function compareChart(
  slots: readonly ChordSlot[],
  chart: readonly (string | readonly string[])[],
  pickup: boolean,
) {
  const original = chart.map((bar) => {
    const chords: ChordId[] = [];
    for (const symbol of typeof bar === "string" ? [bar] : bar) {
      const chord = parseChordSymbol(symbol);
      if (chord && !sameChord(chords.at(-1), chord)) chords.push(chord);
    }
    return chords;
  });
  const piece = new Map<number, ChordId[]>();
  // chordSlots merges adjacent repetitions across barlines. In "Ebm7 [Ebm7 Ab7]", the first
  // chord spans a bar and a half, so it must also occupy the first position of the second bar.
  const lastCycle = R.floor(slots.at(-1)?.span[0] ?? [0, 1]);
  for (const slot of slots) {
    if (!slot.chord) continue;
    const end = Math.min(lastCycle + 1, R.toNum(slot.span[1]));
    for (let cycle = R.floor(slot.span[0]); cycle < end; cycle++) {
      const bar = cycle + (pickup ? 0 : 1);
      const chords = piece.get(bar) ?? [];
      if (!sameChord(chords.at(-1), slot.chord)) chords.push(slot.chord);
      piece.set(bar, chords);
    }
  }
  return (bar: number) => {
    // The grader's window may loop the song. Bar 34 of a 32-bar song is its bar 2.
    const want = original.length ? (original[(bar - 1) % original.length] ?? []) : [];
    const got = piece.get(bar) ?? [];
    let i = 0;
    while (i < got.length && sameChord(want[i], got[i] as ChordId)) i++;
    if (want.length && i === want.length && i === got.length) return null;
    return { was: want[i] ?? want.at(-1) ?? null, now: got[i] ?? got.at(-1) ?? null };
  };
}
