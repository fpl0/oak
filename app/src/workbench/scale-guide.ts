// The roll labels are degrees, relative to major. n() counts places in this
// particular scale. Keep both readings tied to the same event in the code.
import { degreeOf, labelPitch, parseScaleName, scaleDefOf, stepToMidi } from "@oak/theory";
import { callOf } from "./code-roles.ts";
import { keyName } from "./key-tools.ts";
import type { ViewEvent } from "./model.ts";

export interface ScaleStep {
  event: ViewEvent;
  token: string;
  degree: string;
  note: string;
  key: string;
}

type Scale = NonNullable<ReturnType<typeof parseScaleName>>;

/**
 * An n("0 .. 7") range carries the locations of both endpoints on
 * every note. Recover just the number that sounds in this octave.
 */
function rangeStep(code: string, e: ViewEvent, scale: Scale): string | null {
  const [a, b] = e.primary;
  if (e.primary.length !== 2 || !a || !b || e.midi === null) return null;
  const slot = degreeOf(e.midi, scale).step;
  if (typeof slot !== "number") return null;
  const source = code.slice(Math.min(a.from, b.from), Math.max(a.to, b.to));
  const pair = /^(-?\d+)\s+\.\.\s+(-?\d+)$/.exec(source);
  if (!pair) return null;
  const lo = Number(pair[1]),
    hi = Number(pair[2]);
  const octaves = (e.midi - stepToMidi(slot, scale)) / 12;
  const index = slot + octaves * scaleDefOf(scale.mode).degrees.length;
  return Number.isInteger(octaves) && index >= Math.min(lo, hi) && index <= Math.max(lo, hi)
    ? String(index)
    : null;
}

function readStep(code: string, e: ViewEvent): ScaleStep | null {
  const { label, midi, nScale, primary } = e;
  const first = primary[0];
  if (e.band || !nScale || midi === null || !label?.degree || !first || callOf(code, first.from) !== "n")
    return null;
  const scale = parseScaleName(nScale.trim().toLowerCase().replace(/\s+/g, ":"));
  if (!scale) return null;
  const token = primary.length === 1 ? code.slice(first.from, first.to) : rangeStep(code, e, scale);
  // Skip transformations and ambiguous pitch sources. A step after .transpose()
  // can have the same degree in a different octave and still mislead a learner.
  if (!token || !/^-?\d+[#b]?$/.test(token) || stepToMidi(token, scale) !== midi) return null;
  const pitch = labelPitch(midi, scale, { direction: token.endsWith("b") ? -1 : 1 });
  if (pitch.name !== label.name || pitch.degree !== label.degree.raw) return null;
  return { event: e, token, degree: label.degree.label, note: label.display, key: keyName(scale) };
}

/** Only notes the learner can read in the current draft. No Band or reference events. */
export function scaleSteps(code: string, events: readonly ViewEvent[]): Map<string, ScaleStep> {
  const out = new Map<string, ScaleStep>();
  for (const e of events) {
    const step = readStep(code, e);
    if (step) out.set(e.id, step);
  }
  return out;
}
