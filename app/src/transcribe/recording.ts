// The learner marks the beats. The waveform never guesses them from the audio.
import type { TranscriptionDetail } from "@oak/api";
import type { MeterId } from "@oak/content-kit";
import { scaleName } from "@oak/pitch";
import { METERS, swingByArgs, tempoLine } from "@oak/theory";
import { formatKey } from "../lib/format.ts";
import { MAX_PIECE_BARS } from "../workbench/lines.ts";
import {
  type BarGrid,
  BPM_MAX,
  BPM_MIN,
  barAt,
  bpmFromTaps,
  downbeatFromTaps,
  type Loop,
  loopOfBars,
  timeOfBar,
} from "./grid.ts";
import type { TranscribeTransport } from "./transport.ts";

/** The length of the code preview, independent of temporary A–B loops.
 * Before the first downbeat is known we offer a four-bar scratchpad. */
export function recordingSpan(fullBars: number, selected?: number | null) {
  const follow = fullBars > 0 ? Math.min(fullBars, MAX_PIECE_BARS) : 4;
  return selected && Number.isInteger(selected) && selected > 0 && selected <= MAX_PIECE_BARS
    ? selected
    : follow;
}

/** Transport settings round to milliseconds when saved. */
export const sameLoop = (a: Loop | null, b: Loop | null): boolean =>
  !!a && !!b && Math.abs(a.startS - b.startS) < 0.001 && Math.abs(a.endS - b.endS) < 0.001;

/** Reset the two sides together and cue the recording at the first beat of the new span. */
export async function auditionRecording(
  transport: TranscribeTransport,
  loop: Loop | null,
  fromS: number,
  play: boolean,
) {
  transport.pause();
  transport.setSide("source");
  transport.setLoop(loop);
  transport.seek(loop?.startS ?? fromS);
  if (play) await transport.play();
}

/** Once a downbeat is marked, a run of taps anywhere in the take sets only the tempo. */
export function tappedGrid(taps: readonly number[], marked: number | null) {
  const bpm = bpmFromTaps(taps);
  const downbeatS = marked ?? downbeatFromTaps(taps);
  return bpm === null || downbeatS === null ? null : { bpm, downbeatS };
}

/** A short first phrase to repeat. A partial bar at the end cannot be a full-bar loop. */
export function openingPhrase(grid: BarGrid, durationS: number): Loop | null {
  const bars = Math.min(2, Math.floor(barAt(grid, durationS) + 1e-6));
  return bars < 1 ? null : loopOfBars(grid, 0, bars);
}

/**
 * Check the last downbeat of up to eight full bars. Play the bar leading into it as well,
 * so a learner can count across the line. All times are source seconds at any playback rate.
 */
export function driftCheck(grid: BarGrid, durationS: number) {
  const bars = Math.min(8, Math.floor(barAt(grid, durationS) + 1e-6));
  if (bars < 2) return null;
  return {
    bar: bars,
    expectedS: timeOfBar(grid, bars - 1),
    loop: loopOfBars(grid, bars - 2, 2),
  };
}
export type DownbeatCheck = NonNullable<ReturnType<typeof driftCheck>>;

/** Fit a constant tempo between two marked downbeats, refusing a mark closer to a neighbouring bar. */
export function tempoAtMark(grid: BarGrid, meter: MeterId | null, check: DownbeatCheck, timeS: number) {
  const delta = timeS - check.expectedS;
  if (Math.abs(delta) >= grid.barSec / 2) return null;
  const beats = (check.bar - 1) * METERS[meter ?? "4/4"].unitsPerBar;
  const bpm = Math.round((600 * beats) / (timeS - grid.downbeatS)) / 10;
  if (!(bpm >= BPM_MIN && bpm <= BPM_MAX)) return null;
  return { bpm, offsetMs: Math.round(delta * 1000) };
}

/** A reference pitch for an undecided key, or the tonic of the learner's chosen scale. */
export function ownAudioStarter(
  p: Pick<TranscriptionDetail, "title" | "bpm" | "meter" | "key">,
  swing: 8 | 16 | null,
): string {
  const meter = p.meter ?? "4/4";
  const groups = swing && swingByArgs(meter, swing);
  const feel = groups ? `\n// Swing ${swing}ths with .swingBy(1/3, ${groups})` : "";
  const key = p.key ? formatKey(p.key) : "Key open · replace C4 with the first note you hear";
  const melody = p.key ? `n("0").scale("${scaleName(p.key, 4)}")` : 'note("c4")';
  const title = p.title.replace(/[\r\n\u2028\u2029]/g, " ");
  return `${tempoLine(p.bpm ?? 90, meter)}\n// ${title} · ${key}${feel}\n\nmelody: ${melody}.s("piano")\n`;
}
