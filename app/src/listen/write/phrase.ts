import { chainLinks, type KeySpec, labelledLines } from "@oak/content-kit";
import { stripComments } from "@oak/grader/song";
import { tempoLine } from "@oak/theory";
import type { StarterSong } from "../../studio/templates.ts";
import type { Rebuild } from "../rebuild/types.ts";
import type { WritingStudy } from "./types.ts";

/** The same musical context for a listening puzzle and a solo tutor example. */
export type WritingBand = Pick<Rebuild, "bpm" | "meter" | "key" | "band" | "bars">;
export function studyKey(band: WritingBand): KeySpec {
  return band.key ?? { tonic: "C", mode: "major" };
}

/** A learner may write a bare expression or give it a label. Keep the assigned player
 * in the mix, so a label such as bass: can never replace somebody else's part. */
export function readExpression(line: string) {
  // A semicolon before a comment still ends a statement. Remove only
  // that terminator so the pattern can be chained or nested in arrange().
  // Preserve the text offsets for feedback in the learner's editor.
  const visible = stripComments(line);
  const part = labelledLines(visible)[0];
  const label = part && part.from === visible.search(/\S/) ? visible.indexOf(":") + 1 : 0;
  const from = visible.length - visible.slice(label).trimStart().length;
  const end = visible.trimEnd().length;
  const body =
    visible[end - 1] === ";"
      ? `${line.slice(from, end - 1)} ${line.slice(end)}`.trimEnd()
      : line.slice(from).trimEnd();
  const chain = chainLinks(body);
  if (!chain?.length || part?.muted || /^setcp[ms]$/i.test(chain[0]?.name ?? ""))
    throw Error(
      "Write one sounding pattern here. The other parts and the tempo are already set. Check the quotes and closing brackets.",
    );
  return { body, from };
}

export function expression(line: string) {
  return readExpression(line).body;
}

export function writingSong(
  p: WritingBand,
  study: WritingStudy,
  line: string,
  options: {
    reply?: string;
    replyBars?: number;
    spaceBetween?: boolean;
    solo?: boolean;
    slow?: boolean;
  } = {},
): StarterSong {
  const bpm = options.slow ? Math.round(p.bpm * 0.75) : p.bpm;
  const label = labelledLines(study.starter)[0]?.label;
  if (!label) throw Error("This part needs an instrument.");
  const main = expression(line);
  const two = options.reply !== undefined;
  const replyBars = options.replyBars ?? p.bars;
  const gap = two && options.solo && options.spaceBetween;
  if (two && (!Number.isInteger(replyBars) || replyBars < 1 || replyBars > 8))
    throw Error("Choose a reply between one and eight bars.");
  // Named phrases keep the Studio form ribbon and its loop controls meaningful.
  const part =
    options.reply === undefined
      ? [`${label}: ${main}`]
      : [
          `const ${label}Call = ${main}`,
          `const ${label}Reply = ${expression(options.reply)}`,
          "",
          `${label}: arrange([${p.bars}, ${label}Call], ${gap ? '[1, s("~")], ' : ""}[${replyBars}, ${label}Reply])`,
        ];
  return {
    id: `write-${study.unit}`,
    name: two ? `${study.name} · My answer` : study.name,
    meter: p.meter ?? "4/4",
    bpm,
    bars: two ? p.bars + replyBars + (gap ? 1 : 0) : p.bars,
    key: studyKey(p),
    about: study.cue,
    hint: two
      ? "Play both halves. Which change makes the reply sound like yours? Try a different ending and compare."
      : study.reply,
    code: [tempoLine(bpm, p.meter ?? "4/4"), "", ...part, ...(options.solo ? [] : ["", ...p.band])].join(
      "\n",
    ),
  };
}

/** One pass of the missed bar with the instrument alone. Shift the whole phrase,
 * including its articulations and automation, rather than splitting a mini string. */
export function barSong(
  p: WritingBand,
  s: WritingStudy,
  line: string,
  bar: number,
  slow = false,
  withBacking = false,
): StarterSong {
  const song = writingSong(p, s, line, { solo: true, slow });
  if (!Number.isInteger(bar) || bar < 0 || bar >= p.bars) throw Error("Choose a bar in this phrase.");
  // Shift each line independently. Appending .early() to a whole score
  // would shift only its last track, leaving the bass on the wrong bar.
  const shift = (source: string) => (bar === 0 ? source : `${source}\n  .early(${bar})`);
  const code = [shift(song.code), ...(withBacking ? p.band.map(shift) : [])].join("\n");
  return { ...song, bars: 1, code };
}

/** A short aural memory task. Hear a single bar, leave a whole bar for the
 * learner to echo it, then repeat it. Or alternate that bar with the draft.
 * Shift each complete part before sequencing, including patterned controls. */
export function rehearseBar(
  p: WritingBand,
  s: WritingStudy,
  source: string,
  bar: number,
  slow: boolean,
  draft?: string,
): StarterSong {
  const song = barSong(p, s, source, bar, slow);
  const label = labelledLines(s.starter)[0]?.label;
  const slice = (line: string) => `(${expression(line)}
).early(${bar})`;
  const bars = draft === undefined ? 3 : 2;
  const middle = draft === undefined ? '[1, s("~")], [1, voice]' : `[1, ${slice(draft)}]`;
  // The sampled piano's natural tail obscures the start of the learner's turn.
  // Keep the original articulation on the repeat and on comparisons with a draft.
  const links = chainLinks(expression(source)) ?? [];
  const shorten =
    draft === undefined &&
    links.some(({ name, args }) => (name === "s" || name === "sound") && /^(['"`])piano\1$/.test(args)) &&
    !links.some(({ name }) => name === "release" || name === "rel" || name === "adsr");
  const code = [
    tempoLine(song.bpm, song.meter),
    `const voice = ${slice(source)}`,
    `${label}: arrange([1, ${shorten ? "voice.release(.055)" : "voice"}], ${middle})`,
  ].join("\n");
  return { ...song, bars, code };
}
