import type { AudioPlan } from "@oak/drills";
import { questionPlan } from "./stimulus-timing.ts";

type Event = AudioPlan["events"][number];
const motion = (n: number) => {
  if (!n) return "stays on the same note";
  const steps = Math.abs(n);
  return `${n < 0 ? "falls" : "rises"} ${steps} half step${steps === 1 ? "" : "s"}`;
};

/** Once degrees match, isolate the first interval with a different size or
 * direction. Give both readings the source's timing, instrument and dynamics.
 * A consistent octave shift needs no correction. */
export function bassMotion(source: AudioPlan, mine: AudioPlan, bars: number) {
  const a = source.events;
  const b = mine.events;
  if (a.length !== b.length || a.length < 2 || !bars || !source.durationSec || !mine.durationSec) return null;
  const pitches: { at: number; source: number; mine: number }[] = [];
  for (const [i, e] of a.entries()) {
    const other = b[i];
    if (!other || typeof e.value.note !== "number" || typeof other.value.note !== "number") return null;
    // Never call mismatched pitches, chords or unequal rhythms a register change.
    if (
      (e.value.note - other.value.note) % 12 !== 0 ||
      Math.abs(e.at / source.durationSec - other.at / mine.durationSec) > 1e-5 ||
      (i > 0 && (a[i - 1]?.at ?? 0) >= e.at)
    )
      return null;
    pitches.push({ at: e.at, source: e.value.note, mine: other.value.note });
  }
  for (const [i, to] of pitches.entries()) {
    const from = pitches[i - 1];
    if (!from) continue;
    const original = to.source - from.source;
    const written = to.mine - from.mine;
    if (original === written) continue;
    const bar = (seconds: number) => 1 + Math.floor((seconds * bars) / source.durationSec + 1e-6);
    const where = bar(from.at) === bar(to.at) ? `Bar ${bar(to.at)}` : `Bars ${bar(from.at)}–${bar(to.at)}`;
    const pair = a.slice(i - 1, i + 1);
    const durationSec = to.at - from.at + Math.min(1.25, pair[1]?.dur ?? 1);
    const excerpt = (side: "source" | "mine"): AudioPlan => ({
      preload: source.preload,
      durationSec,
      events: pair.map((e, j): Event => {
        const at = e.at - from.at;
        return {
          at,
          dur: Math.min(durationSec - at, e.dur),
          value: { ...e.value, note: (j ? to : from)[side] },
        };
      }),
    });
    const split = durationSec + 0.4;
    return {
      detail: `${where} · Your bass ${motion(written)}. The recording ${motion(original)}.`,
      plan: questionPlan(excerpt("source"), { ...excerpt("mine"), durationSec: split }, null),
      split,
    };
  }
  return null;
}
