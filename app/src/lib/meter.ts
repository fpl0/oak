// One Strudel cycle is a bar. A tempo pulse can be three eighths, a
// quarter, or one eighth. Keep the 9/8i storage ID out of musical labels.
import { METER_GROUPINGS, type MeterId, type MeterSpec } from "@oak/content-kit";
import { METERS } from "@oak/theory";

export { atEditorTempo } from "@oak/theory";

/** Only a count that fits this meter can move its accents. A 6/8 lead-in
 * in 2+2+2 prepares a cross-rhythm, but the music still has two big beats. */
export function countedMeter(id: MeterId, grouping?: readonly number[]): MeterSpec {
  const meter = METERS[id];
  const count = grouping?.join("+");
  if (!count || meter.grouping.join("+") === count) return meter;
  const match = METER_GROUPINGS[id]?.find((choice) => choice.join("+") === count);
  return match ? { ...meter, grouping: [...match] } : meter;
}

export function timeSignature(m: MeterSpec) {
  return `${m.num}/${m.den}`;
}

export function pulseName(m: MeterSpec): string {
  return m.tempoUnit === "dottedQuarter" ? "dotted quarter" : m.tempoUnit === "eighth" ? "eighth" : "quarter";
}

/** The first click is strongest. A lighter accent marks later odd-meter groups.
 * The compound meter's grouping counts subdivisions. Each click already starts a group. */
export function pulseWeight(m: MeterSpec, index: number): "down" | "group" | "plain" {
  const pos = ((index % m.unitsPerBar) + m.unitsPerBar) % m.unitsPerBar;
  if (pos === 0) return "down";
  if (m.tempoUnit === "dottedQuarter" || m.grouping.length === m.unitsPerBar) return "plain";
  let start = 0;
  for (const size of m.grouping) {
    start += size;
    if (pos === start) return "group";
  }
  return "plain";
}

export function meterWithCount(m: MeterSpec): string {
  const signature = timeSignature(m);
  return m.grouping.length === m.num ? signature : `${signature} (${m.grouping.join("+")})`;
}

/** Absolute pulse from a zero-based bar position on the audible clock. */
export function pulseAt(position: number, id: MeterId = "4/4"): number {
  return Math.floor(Math.max(0, position) * METERS[id].unitsPerBar + 1e-9);
}

/** Short labels keep the usual four-four uncluttered while naming unfamiliar units. */
export function practiceTempo(bpm: number, id: MeterId = "4/4"): string {
  if (id === "4/4") return `${bpm} BPM`;
  const m = METERS[id];
  return `${timeSignature(m)} · ${bpm} ${pulseName(m)}s/min`;
}
