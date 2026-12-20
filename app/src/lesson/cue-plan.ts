// Keep the clock and click calculations independent from the browser player.
import type { Cue, KeySpec, MeterId, SingEx } from "@oak/api";
import { type AudioPlan, clickPlan } from "@oak/drills";
import { METERS } from "@oak/theory";
import { pulseWeight } from "../lib/meter.ts";
import { cadenceChords, findHomeByEar, homeMode, tonicPc } from "./rules.ts";

/** A new take or Quiet mode can cancel the call before the mic opens. */
export async function awaitCue(playing: { stop(): void; done: Promise<void> } | null, signal: AbortSignal) {
  if (!playing) return;
  if (signal.aborted) {
    playing.stop();
    return;
  }
  const stop = () => playing.stop();
  signal.addEventListener("abort", stop, { once: true });
  try {
    await playing.done;
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

/** A replaced call resolves done too, but cannot open a voice take or count as a full listen. */
export async function awaitVoiceCue(
  playing: { stop(): void; done: Promise<void>; readonly interrupted?: boolean } | null,
  signal: AbortSignal,
  runtime?: { plays: number },
) {
  await awaitCue(playing, signal);
  if (!playing || signal.aborted) return;
  if (playing.interrupted) throw new Error("The singing cue was interrupted.");
  if (runtime) runtime.plays += 1;
}

/** Match the automatic cue and the optional replay. A full major or minor
 * cadence would introduce foreign notes into a modal exercise. */
function tonicChord(key: KeySpec) {
  const pc = tonicPc(key.tonic);
  const root = 48 + (pc > 5 ? pc - 12 : pc);
  const third = homeMode(key) === "minor" ? 3 : 4;
  return [root, root + 12 + third, root + (key.mode === "locrian" ? 18 : 19), root + 24];
}

export function singingReference(ex: SingEx, key: KeySpec) {
  return {
    tonic: 60 + tonicPc(key.tonic),
    mode: homeMode(key),
    chords: ex.cue.context !== "none",
    ...(ex.cue.context === "tonic-chord" ? { tonicChord: tonicChord(key) } : {}),
    ...(findHomeByEar(ex) ? { findHome: true } : {}),
  };
}

/** One bar of ii–V–I (or the tonic chord) in the key at `cps`: the cue a code stimulus plays first. */
export function homeCuePlan(
  key: KeySpec,
  context: Cue["context"],
  cps: number,
  meter: MeterId = "4/4",
): AudioPlan | null {
  if (context === "none") return null;
  const bar = 1 / cps;
  const tonic = tonicChord(key);
  const chords =
    context === "cadence"
      ? cadenceChords(key)
      : context === "short-cadence"
        ? [tonic, cadenceChords(key)[1] as number[], tonic]
        : context === "drone"
          ? [tonic.slice(0, 1)]
          : [tonic];
  const each = chords.length === 1 ? bar : bar / chords.length;
  const events = chords.flatMap((c, i) =>
    c.map((note) => ({ at: i * each, dur: each * 0.95, value: { s: "piano", note, gain: 0.45 } })),
  );
  // A beat of silence after the chords, so the stimulus is heard on its own.
  return { events, durationSec: bar + bar / METERS[meter].unitsPerBar, preload: ["piano"] };
}

export function countPlan(bars: number, cps: number, meter: MeterId, grouped = false): AudioPlan {
  const m = METERS[meter];
  const plan = clickPlan(bars, cps, m.unitsPerBar);
  if (grouped)
    for (const [i, event] of plan.events.entries())
      if (pulseWeight(m, i) === "group") event.value.gain = 0.75;
  return plan;
}
