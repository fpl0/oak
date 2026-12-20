import { type NEvent, R } from "@oak/content-kit";
import { layerOfTrack } from "./song.ts";
import { stimulusCode } from "./stimulus-code.ts";

/** Match tone, level and register shift, while keeping the two distinct
 * performances. Cut off any release that would cross the A/B boundary. */
export function melodyPair(
  source: readonly NEvent[],
  draft: readonly NEvent[],
  cycle: number,
  length: number,
  shift: number,
  layer: "melody" | "bass" = "melody",
) {
  function clip(events: readonly NEvent[], offset: number) {
    const notes = events.filter(
      (e) =>
        e.midi !== null &&
        layerOfTrack(e.track) === layer &&
        e.gain > 0 &&
        R.cmp(e.onset, [cycle, 1]) >= 0 &&
        R.lt(e.onset, [cycle + length, 1]),
    );
    return notes.map((e) => {
      const end = R.sub([cycle + length, 1], e.onset);
      const note: NEvent = {
        id: e.id,
        track: "line",
        midi: (e.midi ?? 0) + shift,
        onset: R.add(e.onset, [offset - cycle, 1]),
        dur: R.min(e.clipDur ?? e.dur, end),
        gain: 0.52,
        s: "triangle",
        pitchSource: e.pitchSource,
        locs: [],
      };
      return note;
    });
  }
  const a = clip(source, 0),
    b = clip(draft, length);
  if (!a.length && !b.length) return null;
  return {
    code: stimulusCode([...a, ...b], length * 2).code,
    sourceSilent: !a.length,
    draftSilent: !b.length,
  };
}
