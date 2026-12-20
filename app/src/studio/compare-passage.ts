import type { MeterId, SketchVersion } from "@oak/api";
import { tempoOfCode } from "@oak/theory";
import { draftStamp } from "../capstone/final-listen.ts";
import { pickupStart } from "../lib/pickup.ts";
import { performanceBars } from "./b-side.ts";
import { emptyScore } from "./studio-tools.ts";

export interface StudioScore extends Pick<SketchVersion, "code" | "key" | "band"> {
  meter: MeterId;
  bpm: number;
  bars: number;
  pickupStart: number;
}

/** Stamp everything audible, including edits made outside the Strudel code. */
export function scoreStamp(s: StudioScore) {
  return draftStamp(
    JSON.stringify([
      s.code,
      s.meter,
      Math.round(s.bpm * 1000),
      s.bars,
      s.pickupStart,
      s.key?.tonic,
      s.key?.mode,
      s.band?.bandId,
      s.band?.flavour,
      s.band && [...s.band.mutes].sort(),
    ]),
  );
}

export function savedScore(v: SketchVersion, fallbackBars: number): StudioScore {
  const meter = v.meter ?? "4/4";
  return {
    code: v.code,
    key: v.key,
    band: v.band,
    meter,
    bpm: tempoOfCode(v.code, meter) ?? v.bpm ?? v.analysis?.bpm ?? 90,
    bars: v.analysis?.bars ?? performanceBars(v.code, fallbackBars),
    pickupStart: pickupStart(meter, v.analysis?.pickup),
  };
}

/** A released version can only look back. Imported code awaiting review and cut takes stay out. */
export function earlierScores(versions: readonly SketchVersion[], current: StudioScore, before = Infinity) {
  const seen = new Set([scoreStamp(current)]);
  return [...versions].reverse().flatMap((v) => {
    if (
      v.version >= before ||
      v.flags.reviewBeforeRun ||
      v.takeState === "cut" ||
      v.band?.song ||
      emptyScore(v.code) ||
      v.analysis?.entrances?.length === 0 ||
      (v.meter ?? "4/4") !== current.meter
    )
      return [];
    const score = savedScore(v, current.bars);
    const stamp = scoreStamp(score);
    if (seen.has(stamp)) return [];
    seen.add(stamp);
    return [{ version: v.version, note: v.note, score }];
  });
}

type Span = Pick<StudioScore, "bars" | "pickupStart">;

/** Compare the marked bar with up to one neighbour either side. An offline
 * buffer starts with the first sounding pickup, not the padding in cycle zero. */
export function listeningPassage(current: Span, earlier: Span, marker: number) {
  if (!Number.isInteger(marker) || marker < 0) return null;
  const lead = (s: Span) => (s.pickupStart ? 1 - s.pickupStart : 0);
  const last = (s: Span) => s.bars - Number(!!s.pickupStart);
  const end = Math.min(last(current), last(earlier), marker + 1);
  if (marker > end) return null;
  if (!marker) {
    if (!current.pickupStart || current.pickupStart !== earlier.pickupStart) return null;
    return {
      currentFrom: 0,
      earlierFrom: 0,
      bars: lead(current) + end,
      label: end ? "Pickup and bar 1" : "Pickup",
    };
  }
  const first = Math.max(1, marker - 1);
  return {
    currentFrom: first - 1 + lead(current),
    earlierFrom: first - 1 + lead(earlier),
    bars: end - first + 1,
    label: first === end ? `Bar ${first}` : `Bars ${first}–${end}`,
  };
}
