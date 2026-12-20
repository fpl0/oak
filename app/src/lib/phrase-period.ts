import type { NEvent } from "@oak/content-kit";

/** Look through two passes, including quiet bars and changes of expression.
 * A two-bar crescendo can repeat the very same pitches and onsets. */
export const MAX_PHRASE = 8;
export function phrasePeriod(events: readonly NEvent[], minimum: number, window = 2 * MAX_PHRASE) {
  const rows = phraseBars(events, window);
  for (let n = minimum; n <= Math.min(MAX_PHRASE, window / 2); n++) {
    if (rows.slice(n).every((bar, i) => bar === rows[i])) return n;
  }
  return null;
}

export function phraseBars(events: readonly NEvent[], window: number) {
  const bars = Array.from({ length: window }, () => [] as string[]);
  for (const e of events) {
    const [n, d] = e.onset;
    const at = Math.floor(n / d);
    bars[at]?.push(
      JSON.stringify([
        n % d,
        d,
        e.dur,
        e.clipDur,
        e.midi,
        e.cents,
        e.s,
        e.bank,
        e.sampleN,
        e.gain,
        e.controls,
      ]),
    );
  }
  return bars.map((b) => b.sort().join("|"));
}
