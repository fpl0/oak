// Drawn tap steps and checkpoints share one clock. The pad's bar 1 follows the count-in;
// echo targets start after the call, while reading and playing along start on bar 1.
import type { MeterId, TapEx, Trial } from "@oak/api";
import { type AudioPlan, trialAudio } from "@oak/drills";
import { METERS } from "@oak/theory";
import { countPlan } from "./cue-plan.ts";

// Drawn echoes use one percussion sound. Keep the same guide from count-in through reply.
// The rim accent is about three times louder than a hat on Oak's master bus, so tuck it
// further under a hat pattern. A rim pattern needs an entirely different guide.
function echoVoice(trial: Trial) {
  const sound = trial.events[0]?.s;
  if (!sound || trial.events.some((e) => e.s !== sound)) return null;
  switch (sound) {
    case "hh":
      return { label: "hi-hat", guide: "rim", underCall: 0.12 };
    case "cp":
      return { label: "handclap", guide: "rim", underCall: 0.6 };
    case "rim":
      return { label: "rimshot", guide: "hh", underCall: 1 };
    default:
      return null;
  }
}

export function tapClock(trial: Trial) {
  const m = trial.params.meter;
  const meter = typeof m === "string" && Object.hasOwn(METERS, m) ? (m as MeterId) : "4/4";
  const responseAt = Number(trial.params.responseAt ?? 0);
  const mode: TapEx["mode"] = trial.params.playFirst === false ? "read" : responseAt > 0 ? "echo" : "along";
  // A fast final sixteenth has its own tolerance on the pad. It never needs a whole extra bar.
  const delayBars = Math.round(responseAt * trial.cps);
  const bars = Number(trial.params.bars ?? 1) + delayBars;
  // Pulse and three-against-two use bar 1 to establish the pattern. Echoes have a separate response window.
  const listenBars = mode === "along" ? 1 : delayBars;
  const bpm =
    typeof trial.params.bpm === "number" ? trial.params.bpm : 60 * trial.cps * METERS[meter].unitsPerBar;
  const voice = mode === "echo" ? echoVoice(trial) : null;
  return { mode, meter, bars, bpm, listenBars, echoSound: voice?.label };
}

/** A read hears the click alone. An echo hears the call once and the click continues through the reply. */
export function tapPlan(trial: Trial, countInBars: number, click: boolean) {
  const { mode, meter, bars } = tapClock(trial);
  const cue = countPlan(Math.max(1, countInBars), trial.cps, meter, true);
  const music = mode === "read" ? null : trialAudio(trial).stimulus;
  const pulse = click || !music ? countPlan(bars, trial.cps, meter, true) : null;
  const voice = mode === "echo" ? echoVoice(trial) : null;
  if (voice) {
    // Both guides are fresh local plans. Leave the call itself and its target timings untouched.
    for (const guide of [cue, pulse]) {
      if (!guide) continue;
      guide.preload = [voice.guide];
      for (const e of guide.events) {
        e.value.s = voice.guide;
        if (guide === pulse && e.at < Number(trial.params.responseAt) - 1e-6)
          e.value.gain = (e.value.gain ?? 1) * voice.underCall;
      }
    }
  }
  const plan: AudioPlan = {
    events: [...(music?.events ?? []), ...(pulse?.events ?? [])].sort((a, b) => a.at - b.at),
    preload: [...new Set([...(music?.preload ?? []), ...(pulse?.preload ?? [])])],
    durationSec: bars / trial.cps,
  };
  return { plan, cue, cps: trial.cps };
}
