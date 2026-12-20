import { labelledLines } from "@oak/content-kit";
import { tempoLine } from "@oak/theory";
import type { StarterSong } from "../../studio/templates.ts";
import type { Rebuild } from "../rebuild/types.ts";
import type { WritingSupport } from "./draft.ts";
import { barSong, expression } from "./phrase.ts";
import type { WritingStudy } from "./types.ts";

export type Rehearsal = "echo" | "alternate" | "follow" | "rhythm" | "backing" | "revision";

export function rehearsalOf(id: string | null): Rehearsal | null {
  return id === "echo" ||
    id === "alternate" ||
    id === "follow" ||
    id === "rhythm" ||
    id === "backing" ||
    id === "revision"
    ? id
    : null;
}

export function barStages(kind: Rehearsal, composing: boolean) {
  switch (kind) {
    case "echo":
      return ["Listen", "Your turn", "Listen again"];
    case "alternate":
      return [composing ? "Original" : "Target", composing ? "Reply" : "My bar"];
    case "follow":
      return ["Band", "Solo", "Your turn", "Band again"];
    case "revision":
      return ["First draft", "Match"];
    case "backing":
      return ["Band alone", "Original", "Reply"];
    case "rhythm":
      return ["Band", "My taps", "Together"];
  }
}

/** Count only the stages reached. The count-in has already been subtracted. */
export function listeningSupports(id: string, solo: boolean, slow: boolean, bar: number): WritingSupport[] {
  // Describe help hearing the target. An isolated playback of the learner’s
  // own draft says nothing about whether they could pick it out of the mix.
  if (bar < 0 || id === "mine" || id === "mine-bar" || id === "backing" || id === "revision") return [];
  const supports: WritingSupport[] = [];
  const oneBar = rehearsalOf(id) || id.endsWith("-bar");
  if (oneBar) supports.push("bar");
  // Follow starts in the mix. Rhythm never isolates the target, even
  // when the learner has selected solo playback for the full phrase.
  const isolated = id !== "rhythm" && (id !== "follow" || bar >= 1);
  if (oneBar ? isolated : solo) supports.push("solo");
  if (slow) supports.push("slow");
  return supports;
}

/** These labels designate a single moving voice in the writing studies.
 * The music tests check every take of every unit against this list. */
export function singleVoice(s: WritingStudy) {
  const label = labelledLines(s.starter)[0]?.label;
  return label === "mel" || label === "bass" || label === "gtr";
}

/** Trace the same part into the full ensemble. With a draft, audition only
 * its pulse as rim taps, then layer the taps back over the unchanged source.
 * No comparison, target rhythm extraction, pitch detection or editor write. */
export function bandPractice(
  p: Rebuild,
  s: WritingStudy,
  source: string,
  bar: number,
  slow: boolean,
  draft?: string,
): StarterSong {
  const song = barSong(p, s, source, bar, slow);
  const silence = 's("~")';
  const slice = (line: string) => `(${expression(line)}\n).early(${bar})`;
  const taps = draft !== undefined;
  const arrange = (...parts: string[]) => `arrange(${parts.map((part) => `[1, ${part}]`).join(", ")})`;
  const voice = labelledLines(s.starter)[0]?.label;
  const band = p.band.map((line) => {
    const label = labelledLines(line)[0]?.label;
    const music = slice(line);
    return `${label}: ${taps ? arrange(music, silence, music) : arrange(music, silence, silence, music)}`;
  });
  const lead = slice(source);
  // Give the solo a short release into the learner's bar. A sampled piano
  // would otherwise ring through the whole gap. Leave the mix as recorded.
  const line = taps ? arrange(lead, silence, lead) : arrange(lead, `${lead}.release(.055)`, silence, lead);
  const code = [tempoLine(song.bpm, song.meter), ...band, `${voice}: ${line}`];
  if (draft !== undefined) {
    const hits = `s("rim").struct(${slice(draft)}).gain(.68)`;
    code.push(`taps: ${arrange(silence, hits, hits)}`);
  }
  return { ...song, bars: taps ? 3 : 4, code: code.join("\n") };
}

/** The same accompaniment for all three hearings. Shifting each pattern
 * before arranging preserves voicings, syncopations and changing controls. */
export function withBand(
  p: Rebuild,
  s: WritingStudy,
  source: string,
  draft: string,
  bar: number,
  slow: boolean,
): StarterSong {
  const song = barSong(p, s, source, bar, slow);
  const slice = (line: string) => `(${expression(line)}\n).early(${bar})`;
  const band = p.band.map((line) => {
    const name = labelledLines(line)[0]?.label;
    const music = slice(line);
    return `${name}: arrange([1, ${music}], [1, ${music}], [1, ${music}])`;
  });
  const part = labelledLines(s.starter)[0]?.label;
  const together = `${part}: arrange([1, s("~")], [1, ${slice(source)}], [1, ${slice(draft)}])`;
  return { ...song, bars: 3, code: [tempoLine(song.bpm, song.meter), ...band, together].join("\n") };
}
