import type { MeterId } from "@oak/content-kit";
import { type GridFeel, gridTicks } from "./grid.ts";
import { type CountSpan, countPlan } from "./recording-count.ts";

export function tapPlan(
  span: CountSpan,
  meter: MeterId,
  feel: GridFeel,
  rate: number,
  compare: boolean,
  grouping?: readonly number[],
) {
  const count = countPlan({ ...span, bars: 1 }, meter, feel, rate, false, 0, grouping);
  const number = span.bar + 1;
  const ticks = count.frames[0]?.ticks ?? [];
  return {
    ...count,
    repeat: true,
    frames: [
      { label: "Count in", ticks },
      { label: `Listen · bar ${number}`, ticks },
      { label: compare ? "Recording and taps" : "Tap it back", ticks },
    ],
  };
}

/** The first start may fall just ahead of the downbeat. Keep that
 * anticipation, but don't fold the next downbeat into the last step. */
export function nearestTap(ticks: readonly { at: number }[], position: number): number | null {
  const last = ticks.at(-1)?.at;
  if (last == null || !Number.isFinite(position)) return null;
  const margin = (1 - last) / 2;
  if (position < -margin || position >= 1 - margin) return null;
  return ticks.reduce(
    (choice, tick, i) =>
      Math.abs(tick.at - position) < Math.abs((ticks[choice]?.at ?? 0) - position) ? i : choice,
    0,
  );
}

export type TapVoice = "bass" | "melody" | "drums";

export function tappedBar(
  meter: MeterId,
  feel: GridFeel,
  starts: readonly number[],
  voice: TapVoice,
  hold = false,
) {
  const steps = gridTicks(meter, feel);
  const short = Math.min(...steps.map(({ at }, i) => (steps[i + 1]?.at ?? 1) - at));
  const symbol = voice === "drums" ? "hh" : voice === "bass" ? "c3" : "c4";
  const cells: { sound: string; weight: number }[] = [];
  for (const [i, step] of steps.entries()) {
    const weight = Math.round(((steps[i + 1]?.at ?? 1) - step.at) / short);
    const previous = cells.at(-1);
    if (previous && hold && voice !== "drums" && !starts.includes(i)) previous.weight += weight;
    else cells.push({ sound: starts.includes(i) ? symbol : "~", weight });
  }
  return cells.map(({ sound, weight }) => sound + (weight > 1 ? `@${weight}` : "")).join(" ");
}

export function tappedLine(
  bars: ReadonlyMap<number, readonly number[]>,
  count: number,
  pickup: boolean,
  meter: MeterId,
  feel: GridFeel,
  voice: TapVoice,
  hold = false,
) {
  if (count < 1 || ![...bars.values()].some((v) => v.length)) return null;
  if ([...bars.keys()].some((bar) => bar < 0 || bar >= count)) return null;
  // Empty bars belong to the learner's timeline. Keep them so bar 3
  // still sounds at bar 3 and a pickup never shifts the first downbeat.
  const cells = Array.from({ length: count }, (_, bar) => {
    const hits = bars.get(bar);
    return hits?.length ? `[${tappedBar(meter, feel, hits, voice, hold)}]` : "~";
  });
  if (pickup) cells.unshift("~");
  // Shorten whole silent bars only. Each slot in a played bar must
  // correspond to the same token the learner can see under the tap pad.
  const chunks: string[] = [];
  let rests = 0;
  const flush = () => {
    if (rests) chunks.push(rests === 1 ? "~" : `~@${rests}`);
    rests = 0;
  };
  for (const cell of cells) {
    if (cell === "~") rests++;
    else {
      flush();
      chunks.push(cell);
    }
  }
  flush();
  const pattern = chunks.join(" ");
  return voice === "drums"
    ? `drums: s("<${pattern}>").bank("RolandTR909").gain(.45)`
    : `${voice}: note("<${pattern}>").s("${voice === "bass" ? "fingerbass" : "piano"}")`;
}

/** A student may name the pitches before tapping the next bar. Preserve
 * every played cell verbatim. Extend only the rests in our own template,
 * and only if pitch spelling is the sole edit. */
function keepNamedNotes(previous: string, actual: string, proposed: string) {
  const pitch = previous.startsWith("melody: ") ? "c4" : previous.startsWith("bass: ") ? "c3" : null;
  if (!pitch || actual.replace(/\b[a-g][#b]?[0-8]\b/gi, pitch) !== previous) return null;
  const cells = (line: string) => {
    const body = line.match(/note\("<([^>]+)>"\)/)?.[1];
    if (!body) return [];
    return [...body.matchAll(/\[[^\]]+\]|~(?:@(\d+))?/g)].flatMap(([token, count]) =>
      count ? Array<string>(Number(count)).fill("~") : [token],
    );
  };
  // Only the two generated templates can supply rest counts.
  const before = cells(previous);
  const named = cells(actual);
  const next = cells(proposed);
  if (!before.length || next.length !== before.length || named.length !== before.length) return null;
  if (before.some((cell, i) => cell !== "~" && cell !== next[i])) return null;
  if (!before.some((cell, i) => cell === "~" && cell !== next[i])) return null;
  let index = 0;
  return proposed.replace(/\[[^\]]+\]|~(?:@(\d+))?/g, (cell: string, count?: string) => {
    const i = index;
    index += Number(count ?? 1);
    return before[i] === "~" ? cell : (named[i] ?? cell);
  });
}

/** Only an untouched rhythm can be freely replaced. */
export function withTaps(
  code: string,
  line: string,
  last?: string,
  untouchedStarter?: string | null,
): string | null {
  // A new import supplies a single reference note. Keep the tempo,
  // heading and swing tip, and remove that note only while untouched.
  if (code && code === untouchedStarter && /^melody: /m.test(code)) {
    return code.replace(/^melody: .*$/m, line).replace(" · replace C4 with the first note you hear", "");
  }
  const label = line.split(":")[0];
  const lines = code.split("\n");
  const isPart = new RegExp(`^\\s*${label}\\s*:`);
  const existing = lines.filter((s) => isPart.test(s));
  if (!existing.length) return code + (code && !code.endsWith("\n") ? "\n" : "") + line;
  const actual = existing[0];
  if (existing.length !== 1 || !last || !actual) return null;
  const updated = last === actual ? line : keepNamedNotes(last, actual, line);
  return updated ? lines.map((s) => (s === actual ? updated : s)).join("\n") : null;
}
