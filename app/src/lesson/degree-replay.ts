import type { Degree, KeySpec } from "@oak/api";
import type { AudioPlan } from "@oak/drills";
import { degreeSemitones, pcOf } from "@oak/theory";
import { intervalAnswer } from "../drills/interval-replay.ts";
import { sequence } from "../drills/plans.ts";

/** Degree pads take no rhythm, octave or instrument. Use the actual isolated
 * audio as a template. A cadence before it, or a notional reference from a
 * different draw, must never consume a slot. */
export function degreeReplay(
  target: AudioPlan,
  key: KeySpec,
  submitted: readonly Degree[],
  options: { bass?: boolean; interval?: boolean } = {},
): { yours: AudioPlan; compare: AudioPlan; targetAt: number } | null {
  const count = submitted.length;
  if (!count || submitted.some((d) => !/^[#b]?[1-7]$/.test(d))) return null;
  if (options.interval) {
    const yours = intervalAnswer(target, key, submitted);
    if (!yours) return null;
    const gap = 0.55;
    return { yours, compare: sequence([yours, target], gap), targetAt: yours.durationSec + gap };
  }
  // The repeated-root bass in U15.L05 asks for one degree per bar. Never
  // squeeze an unrelated arpeggio or a chord into a single answer slot.
  const repeat = target.events.length / count;
  if (!Number.isInteger(repeat) || repeat < 1 || (repeat > 1 && !options.bass)) return null;
  const tonic = pcOf(key.tonic);
  const source = [...target.events].sort(
    (a, b) => a.at - b.at || Number(a.value.note) - Number(b.value.note),
  );
  const events: AudioPlan["events"] = [];
  let changed = false;
  for (const [i, event] of source.entries()) {
    const slot = Math.floor(i / repeat);
    const degree = submitted[slot];
    const pitch = event.value.note;
    if (!degree || typeof pitch !== "number" || !Number.isInteger(pitch)) return null;
    if (pitch !== source[slot * repeat]?.value.note) return null;
    const original = (((pitch - tonic) % 12) + 12) % 12;
    const offset = degreeSemitones(degree) - original;
    // Keep scale numbers in the same register as the phrase. For a bass
    // part choose the closest instance of the root to keep it in range.
    let note = pitch + offset;
    if (options.bass && offset !== 0) {
      if (offset > 6) note -= 12;
      if (offset < -6 || note < 28) note += 12;
    }
    // A simultaneous interval is entered low note first. Keep both voices
    // in order even when the pair straddles the tonic.
    const previous = events.at(-1);
    if (previous?.at === event.at && typeof previous.value.note === "number") {
      const lower = previous.value.note;
      if (note < lower) note += 12;
      if (note - lower > 12) note -= 12;
    }
    changed ||= note !== pitch;
    events.push({ ...event, value: { ...event.value, note } });
  }
  // If the answer already sounds identical, the ordinary replay does both jobs.
  if (!changed) return null;
  const yours = { ...target, events };
  const breath = 0.55;
  const compare = sequence([yours, target], breath);
  // An unshaped piano sample rings well beyond its written duration. In a
  // single-note comparison let the first sample decay before the target.
  // Keep the solo, the final note and any authored phrasing untouched.
  const first = compare.events[0];
  if (events.length === 1 && first && first.value.release === undefined) {
    first.value = { ...first.value, release: 0.06 };
  }
  return { yours, compare, targetAt: yours.durationSec + breath };
}
