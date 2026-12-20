import type { KeySpec, Trial } from "@oak/api";
import { type AudioPlan, trialAudio } from "@oak/drills";

type Scene =
  | { kind: "opening"; at: number; index: number; barSec: number }
  | { kind: "cue" | "pair" | "gap"; at: number; index: number };

export function namedExamples(scene: Scene | null, reveal: "with" | "after") {
  if (!scene || scene.kind === "opening") return 0;
  return scene.index + Number(scene.kind === "gap" || (scene.kind === "pair" && reveal === "with"));
}

/** One playback owner for the opening, changes of key, examples and rests. Only examples are numbered. */
export function passiveProgram(
  openings: readonly { plan: AudioPlan; bars: number }[],
  trials: readonly Trial[],
  gapBeats: number,
  fallback: KeySpec | null,
) {
  const scenes: Scene[] = [];
  const events: AudioPlan["events"] = [];
  const preload = new Set<string>();
  let at = 0;
  const add = (plan: AudioPlan, opening = false) => {
    if (!plan.events.length || !(plan.durationSec > 0)) throw new Error("Missing listening example");
    for (const e of plan.events) {
      // Respect the rests between the opening notes, including with long piano samples.
      if (opening && e.value.note !== undefined && e.value.release === undefined) {
        const release = Math.min(0.06, e.dur / 4);
        events.push({ at: at + e.at, dur: e.dur - release, value: { ...e.value, release } });
      } else events.push({ ...e, at: at + e.at });
    }
    for (const sound of plan.preload) preload.add(sound);
    at += plan.durationSec;
  };
  for (const [index, { plan, bars }] of openings.entries()) {
    scenes.push({ kind: "opening", at, index, barSec: plan.durationSec / bars });
    add(plan, true);
  }
  let lastKey: string | null = null;
  for (const [index, trial] of trials.entries()) {
    const key = (trial.params.key as KeySpec | undefined) ?? fallback;
    const name = key ? `${key.tonic}:${key.mode}` : "";
    const { cue, stimulus } = trialAudio(trial, key ?? undefined);
    // Split the original score before deciding whether its cadence is needed.
    // Clearing cueBars would fold those chords into the pair itself.
    if (cue && lastKey !== name) {
      scenes.push({ kind: "cue", at, index });
      add(cue);
    }
    lastKey = name;
    scenes.push({ kind: "pair", at, index });
    add(stimulus);
    scenes.push({ kind: "gap", at, index });
    at += Math.max(0, gapBeats) / trial.cps / 4;
  }
  return { scenes, plan: { events, durationSec: at, preload: [...preload] } };
}

export type PassiveScene = Scene;
