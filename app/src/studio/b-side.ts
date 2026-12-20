// An independent sketch has no capstone, song or assessment attached. Freeze its own meter
// and chosen performance length, even when the shortest pattern repeats sooner.
import type { AlbumTrack, KeySpec, MeterId, PickupSpec } from "@oak/api";
import { clickPlan } from "@oak/drills";
import { sectionsFromAst } from "@oak/grader";
import { METERS } from "@oak/theory";
import { MAX_CAPSTONE_BARS } from "../capstone/piece.ts";
import { countedMeter, meterWithCount, pulseName } from "../lib/meter.ts";
import { leadClicks, phraseLength } from "../lib/pickup.ts";
import { countGains } from "../listen/count-in.ts";
import { keyPlanBars } from "../workbench/colour.ts";
import { barBeat } from "../workbench/transport-math.ts";
import { readPiece } from "./piece-read.ts";

export function performanceBars(code: string, length: number): number {
  try {
    const form = sectionsFromAst(code);
    if (form) {
      const arranged = "totalBars" in form ? form.totalBars : form.arrangedBars;
      if (arranged) return arranged;
    }
  } catch {
    // Syntax errors belong to Run and the preview, not to typing.
  }
  return Math.max(length, keyPlanBars(code));
}

/** Both the Shelf and the album freeze the exact performance the student edited. */
export async function readPerformance(
  code: string,
  context: {
    length: number;
    meter: MeterId;
    key: KeySpec | null;
    pickup: PickupSpec | null;
    defaultBpm: number;
  },
) {
  const { meter, key, pickup, defaultBpm } = context;
  const bars = performanceBars(code, context.length);
  if (bars > MAX_CAPSTONE_BARS) return { error: `Choose up to ${MAX_CAPSTONE_BARS} bars to fit one track.` };
  const reading = await readPiece(code, {
    meter,
    key,
    bars,
    defaultBpm,
    keepLength: true,
    ...(pickup && { pickup }),
  });
  if (!reading) {
    return {
      error: "Oak couldn’t read the music. Run the sketch in Studio and check the messages below your code.",
    };
  }
  if (!reading.view.n.all.some((event) => event.gain > 0 && !event.track.startsWith("band."))) {
    return { error: "These bars are silent. Check the sounds, rests and volume of your parts." };
  }
  return { analysis: reading.analysis };
}

export function performanceLabel(
  meter: MeterId,
  bars: number,
  bpm: number | null,
  grouping?: readonly number[],
  start = 0,
): string {
  const m = countedMeter(meter, grouping);
  const timing = bpm
    ? ` · ${Math.round(bpm * 10) / 10} ${pulseName(m)}s/min · ${Math.round(((bars - start) * m.unitsPerBar * 600) / bpm) / 10} s`
    : "";
  return `${meterWithCount(m)} · ${phraseLength(bars, start > 0)}${timing}`;
}

export function previewCount(meter: MeterId, selection: string, cps: number, start = 0) {
  const gains = countGains(meter, selection);
  if (!gains.length) return null;
  const plan = clickPlan(1, cps, gains.length);
  for (const [i, event] of plan.events.entries()) event.value.gain = gains[i] as number;
  // Count up to the pickup, then let the learner play into the downbeat.
  if (start > 0) {
    plan.durationSec = start / cps;
    plan.events = plan.events.slice(0, leadClicks(meter, start));
    for (const e of plan.events) e.dur = Math.min(e.dur, plan.durationSec - e.at);
  }
  return plan;
}

export function previewPosition(position: number, meter: MeterId, bars: number, pickup: boolean) {
  if (position < 0) return { text: "Counting in", pulse: null };
  if (position >= bars) return { text: "Last sound", pulse: null };
  const b = barBeat(position, METERS[meter], bars, pickup);
  const title = b.bar === 0 ? "Pickup" : `Bar ${b.bar} of ${pickup ? bars - 1 : bars}`;
  return { text: `${title} · beat ${b.beat}`, pulse: b.beat - 1 };
}

export function previousBside(
  tracks: readonly AlbumTrack[],
  songs: Pick<ReadonlyMap<string, unknown>, "has">,
  sketchId: string,
) {
  return tracks.find(
    (t) => t.side === "Bside" && !t.capstoneId && !t.shelved && t.sketchId === sketchId && !songs.has(t.id),
  );
}

export function bsideVersion(sketchId: string, sketchVersion: number) {
  return { sketchId, sketchVersion, linerNotesMd: "", theoryTags: [], attribution: null };
}

export function bsideTrack(title: string, sketchId: string, version: number) {
  return {
    ...bsideVersion(sketchId, version),
    title: title.trim(),
    capstoneId: null,
    side: "Bside" as const,
    flavour: null,
  };
}

export function rhythmCue(meter: MeterId): string | null {
  switch (meter) {
    case "5/4":
      return "Tap five steady beats. Try a 3+2 count, then 2+3. Which one makes the next downbeat easier to find?";
    case "5/8":
      return "Tap five short pulses. Try the long group first, then last. Which count matches your accents?";
    case "7/8":
      return "Tap seven short pulses. Try the long group at the end, then at the start. Where do the drums land?";
    case "9/8i":
      return "Count three pairs and a group of three. Move the three and listen for the next downbeat.";
    case "9/8":
      return "Feel three big beats. Count three eighths inside each one, then let the tune carry the pulse.";
    case "12/8":
      return "Rock on four big beats. The lead-in clicks three eighths inside each one.";
    case "6/8":
      return "Rock on two big beats. Count 3+3, then 2+2+2. Can you keep the same sway when the accents move?";
    default:
      return null;
  }
}
