import type { LintContext } from "@oak/content-kit";
import { normalize } from "@oak/grader";
import { analyzeCode } from "../../lib/grader-client.ts";
import type { Recording } from "./catalog.ts";

import { type ReadingGrid as Context, grouping, toRecordingTime } from "./grouping.ts";

export function earLint(r: Recording, take: Context = r): LintContext {
  return {
    profile: "studio",
    unlocked: new Set(),
    allowPreview: true,
    meter: take.meter ?? r.meter,
    key: take.key,
    transcription: true,
  };
}

/** A change of project key or meter must not silently reinterpret the take
 * saved before self-check. Callers pass only trusted local versions. */
export async function readTake(r: Recording, signal: AbortSignal, source: string, take: Context = r) {
  const meter = take.meter ?? r.meter;
  const { bars, ratio } = grouping(r, take);
  const result = await analyzeCode(source, { mode: "lesson", bars, lint: earLint(r, take), meter }, signal);
  if (!result.ok) throw Error(result.error.message);
  return toRecordingTime(normalize(result, { meter }).all, ratio, r.bars);
}
