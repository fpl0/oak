import { labelledLines, METER_GROUPINGS, type MeterId } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import type { StarterSong } from "../studio/templates.ts";

/** Count the same quarters or eighths in contrasting groups, without
 * changing the playback speed. An empty selection means no lead-in. */
export function counts(meter: MeterId): readonly (readonly number[])[] {
  const m = METERS[meter];
  // In 3/4 the grid has a boundary at every quarter. Say 1 2 3 once,
  // not three isolated ones with a fresh accent at each boundary.
  if (m.grouping.length === m.num) return [[m.num]];
  return (
    METER_GROUPINGS[meter] ??
    (meter === "6/8"
      ? [
          [3, 3],
          [2, 2, 2],
        ]
      : [m.grouping])
  );
}

/** Zero-based written unit inside the one lead-in bar. Count all six
 * eighths before 6/8 switches to two dotted-quarter beats in the music. */
export function countInUnit(position: number, meter: MeterId = "4/4"): number | null {
  return position >= 0 && position < 1 ? Math.floor(position * METERS[meter].num) : null;
}

/** In compound time the syllables name the same ticks as the lesson,
 * tap pad and writing feedback. Alternate groupings keep their own count. */
export function countNames(meter: MeterId, groups: readonly number[]) {
  const triple = METERS[meter].tempoUnit === "dottedQuarter" && groups.every((size) => size === 3);
  return groups.map((size, g) =>
    triple ? [String(g + 1), "la", "li"] : Array.from({ length: size }, (_, i) => String(i + 1)),
  );
}

/** One click per written subdivision. Studio uses this same count ahead of the finished audio. */
export function countGains(meter: MeterId, selection: string): number[] {
  const groups = counts(meter).find((g) => g.join("+") === selection);
  // Plain beats sit between the downbeat and a grouped eighth's softer subdivisions.
  const inside = groups?.length === 1 ? 0.5 : 0.21;
  return (groups ?? []).flatMap((size, group) =>
    Array.from({ length: size }, (_, i) => (i ? inside : group ? 0.62 : 0.82)),
  );
}

/** One lead-in bar, shifted along with every part on the same player clock.
 * This temporary score never goes into the editor, grader or saved sketch. */
export function countIn<T extends Pick<StarterSong, "code" | "meter" | "bars">>(
  song: T,
  selection: string,
): T {
  const hits = countGains(song.meter, selection);
  if (!hits.length) return song;
  let code = song.code;
  const lines = labelledLines(song.code);
  for (const line of lines.reverse()) {
    const expr = line.text
      .slice(line.text.indexOf(":") + 1)
      .trim()
      .replace(/;\s*$/, "");
    const shifted = `${line.label}: arrange([1, s("~")], [${song.bars}, ${expr}])`;
    code = code.slice(0, line.from) + shifted + code.slice(line.to);
  }
  // Strudel replaces a part when the same label appears twice. In particular
  // the band may already be using the percussion label for its own rhythm.
  const labels = new Set(lines.map(({ label }) => label));
  let click = "perc";
  for (let n = 2; labels.has(click); n++) click = `perc${n}`;
  const cue = `${click}: arrange([1, s("rim*${hits.length}").gain("${hits.join(" ")}")], [${song.bars},s("~")])`;
  return { ...song, bars: song.bars + 1, code: `${code}\n${cue}` };
}
