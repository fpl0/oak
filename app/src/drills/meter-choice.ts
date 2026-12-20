import type { Answer, MeterId, Trial } from "@oak/api";
import type { AudioPlan } from "@oak/drills";
import { METERS } from "@oak/theory";
import { meterWithCount, timeSignature } from "../lib/meter.ts";
import { keySounds } from "../listen/reference-sound.ts";

function isMeter(id: unknown): id is MeterId {
  return typeof id === "string" && Object.hasOwn(METERS, id);
}

export function meterChoice(id: string) {
  if (!isMeter(id)) return id;
  const spec = METERS[id];
  return spec.den === 8 ? meterWithCount(spec) : timeSignature(spec);
}

// The generator marks every quarter in the simple meters (including 5/4).
// In eighth meters only the head of each group is accented.
function groups(id: MeterId) {
  const meter = METERS[id];
  return meter.den === 8 ? meter.grouping : Array<number>(meter.num).fill(2);
}

function countWords(id: MeterId) {
  return groups(id).map((n, i) =>
    n === 3 && METERS[id].tempoUnit === "dottedQuarter"
      ? [String(i + 1), "la", "li"]
      : n === 2 && METERS[id].den === 4
        ? [String(i + 1), "&"]
        : n === 2
          ? ["1", "2"]
          : ["1", "2", "3"],
  );
}

export function meterFeedback(trial: Trial<unknown>) {
  const id = trial.params.meter;
  if (!isMeter(id)) return null;
  const beats = countWords(id).map((group) => group.join(" "));
  const cue =
    trial.level === 1 && (id === "3/4" || id === "4/4")
      ? "Start on the kick and tap every other hi-hat, even if a snare is hard to hear."
      : "Tap once at the start of each group.";
  return `${timeSignature(METERS[id])} · ${cue} Count ${beats.join(" · ")}.`;
}

export const GROUP_TRACKS = ["mel", "kick", "snare"];
export function meterInstruments(trial: Trial<unknown>, alone: boolean) {
  const sounds = new Set<string>();
  const drums: Record<string, string> = { kick: "Kick", snare: "Snare", hats: "Hi-hat" };
  for (const e of trial.events) {
    if (alone && !GROUP_TRACKS.includes(e.track ?? "")) continue;
    const sound = drums[e.track ?? ""] ?? (e.s && keySounds[e.s as keyof typeof keySounds]);
    if (sound) sounds.add(sound);
  }
  return [...sounds];
}

export interface MeterCount {
  label: string;
  ticks: { at: number; word: string; accent: boolean }[];
  returnAt: number;
}

/** Times are the scheduled drum attacks, including the last kick that closes each bar. */
export function meterPosition(counts: MeterCount[], seconds: number) {
  const index = counts.findLastIndex((c) => (c.ticks[0]?.at ?? Infinity) <= seconds);
  const count = counts[index];
  if (!count) return null;
  const tick =
    seconds >= count.returnAt ? count.ticks.length : count.ticks.findLastIndex((t) => t.at <= seconds);
  return { index, tick };
}

/** A drum reduction of the two answers. Keep one tick length from the
 * actual recording. A return to the low drum closes each count. */
export function compareMeters(trial: Trial<unknown>, guess: Answer | null) {
  const id = trial.params.meter;
  if (!isMeter(id) || !(trial.cps > 0)) return null;
  const options = Array.isArray(trial.params.options) ? trial.params.options.filter(isMeter) : [];
  const other = guess?.choice?.[0];
  const foil =
    isMeter(other) && other !== id && options.includes(other)
      ? other
      : ((id === "9/8" || id === "9/8i" ? options.find((m) => m !== id && METERS[m].num === 9) : undefined) ??
        (id === "3/4" || id === "6/8"
          ? options.find((m) => m !== id && (m === "3/4" || m === "6/8"))
          : undefined) ??
        options.find((m) => m !== id));
  if (!foil) return null;
  const tick = 1 / (trial.cps * groups(id).reduce((a, b) => a + b, 0));
  const events: AudioPlan["events"] = [];
  const counts: MeterCount[] = [];
  let at = 0;
  const hit = (s: string, gain: number) => events.push({ at, dur: Math.min(tick, 0.18), value: { s, gain } });
  for (const meter of [id, foil]) {
    const ticks: MeterCount["ticks"] = [];
    for (const [i, words] of countWords(meter).entries()) {
      hit(i === 0 ? "bd" : "rim", i === 0 ? 0.85 : 0.7);
      for (const [j, word] of words.entries()) {
        ticks.push({ at, word, accent: j === 0 });
        hit("hh", 0.35);
        at += tick;
      }
    }
    counts.push({ label: meterChoice(meter), ticks, returnAt: at });
    hit("bd", 0.85);
    at += 2 * tick;
  }
  return {
    label: `Count ${meterChoice(id)} then ${meterChoice(foil)}`,
    counts,
    plan: { events, durationSec: at, preload: ["bd", "rim", "hh"] },
  };
}
