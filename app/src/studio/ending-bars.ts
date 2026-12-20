import { type NEvent, R } from "@oak/content-kit";

/** Listen from an attack so a clipped excerpt never starts inside a held note.
 * Empty bars after the phrase belong to the full take. Keep a second bar for a
 * long final note, otherwise include the lead-in if it has music of its own. */
export function endingBars(
  notes: readonly Pick<NEvent, "onset" | "dur" | "clipDur">[],
  from: number,
  end: number,
) {
  const starts = new Set<number>();
  let last = -1;
  let release = -1;
  for (const note of notes) {
    const bar = Math.floor(R.toNum(note.onset));
    if (bar < from || bar >= end) continue;
    starts.add(bar);
    last = Math.max(last, bar);
    release = Math.max(release, R.toNum(R.add(note.onset, note.clipDur ?? note.dur)));
  }
  if (last < 0) return null;
  if (release > last + 1 && last + 1 < end) return { fromBar: last, bars: 2 };
  if (starts.has(last - 1)) return { fromBar: last - 1, bars: 2 };
  return { fromBar: last, bars: 1 };
}
