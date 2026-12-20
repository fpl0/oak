import type { WritingStudy } from "./types.ts";

type Voice = Pick<WritingStudy, "starter" | "lines">;
type Takes = readonly [string, string, string, ...string[]];

/** Keep the sound and groove in the blank line. The learner supplies the notes and rests. */
export function notes(label: string, sound: string, settings: string, takes: Takes): Voice {
  const line = (pattern: string) => `${label}: note("${pattern}").s("${sound}")${settings}`;
  return { starter: line("~"), lines: takes.map(line) };
}

export function drums(label: string, bank: string, gain: number, takes: Takes): Voice {
  const line = (pattern: string) => `${label}: s("${pattern}").bank("${bank}").gain(${gain})`;
  return { starter: line("~"), lines: takes.map(line) };
}
