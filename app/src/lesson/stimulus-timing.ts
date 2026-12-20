import type { AudioPlan } from "@oak/drills";

/** Leave instrument tuning alone. A slice from a recorded groove needs
 * slower sample playback as well as a wider gap before the next beat. */
export function atListeningRate(plan: AudioPlan, rate: number): AudioPlan {
  if (!(rate > 0 && rate < 1)) return plan;
  return {
    preload: plan.preload,
    durationSec: plan.durationSec / rate,
    events: plan.events.map(({ at, dur, value }) => {
      const slice =
        typeof value.begin === "number" && typeof value.end === "number" && value.note === undefined;
      return {
        at: at / rate,
        dur: dur / rate,
        value: slice ? { ...value, speed: Number(value.speed ?? 1) * rate } : value,
      };
    }),
  };
}

/** One handle owns the whole question. A count-in finishing must not
 * release the player while the music and any metronome are still playing. */
export function questionPlan(music: AudioPlan, lead: AudioPlan | null, pulse: AudioPlan | null): AudioPlan {
  if (!lead && !pulse) return music;
  const offset = lead?.durationSec ?? 0;
  return {
    events: [
      ...(lead?.events ?? []),
      ...[...music.events, ...(pulse?.events ?? [])].map((e) => ({ ...e, at: e.at + offset })),
    ].sort((a, b) => a.at - b.at),
    durationSec: offset + Math.max(music.durationSec, pulse?.durationSec ?? 0),
    preload: [...new Set([...(lead?.preload ?? []), ...music.preload, ...(pulse?.preload ?? [])])],
  };
}

/** Read the audio clock each time, so a delayed screen update cannot
 * move the bar line. During the cue, distinguish setting home from clicks. */
export function heardBar(now: number, startAt: number, barSec: number, bars: number, countIn: number) {
  const pos = (now - startAt) / barSec;
  if (pos < -countIn - 0.001) return "Getting ready";
  if (pos < 0) return "Count-in";
  return `Bar ${Math.min(bars, Math.floor(pos) + 1)}`;
}
