// `runMatcher`: dispatches a content `Matcher` to its implementation. `all` requires every member and
// scores their weighted mean; `rubric` runs rubric rules on the answer (the reference is not used).
import type { Matcher } from "@oak/content-kit";
import type { RubricContext } from "../rubric/context.ts";
import { rubricMatch } from "../rubric/index.ts";
import type { MatchResult, NormalizeContext, Normalized } from "../types.ts";
import { clampScore } from "./common.ts";
import { controlsMatch } from "./controls.ts";
import { eventsMatch } from "./events.ts";
import { harmonyMatch, pcsetMatch } from "./harmony.ts";
import { melodyMatch } from "./melody.ts";
import { rhythmMatch } from "./rhythm.ts";

type Overlay = NonNullable<MatchResult["overlay"]>;

/** A correct attack cannot erase a wrong pitch or length on the same note.
 * A missing note shared by two checks still needs just one guide on the roll. */
function mergeOverlays(parts: Overlay[]): Overlay | undefined {
  if (parts.length <= 1) return parts[0];
  const marks = new Map<string, boolean>();
  const missing = new Map<string, Overlay["missing"][number]>();
  for (const part of parts) {
    for (const { id, ok } of part.answer) marks.set(id, ok && marks.get(id) !== false);
    for (const note of part.missing) missing.set(note.id, note);
  }
  return { answer: [...marks].map(([id, ok]) => ({ id, ok })), missing: [...missing.values()] };
}

/** Runs a content `Matcher` on reference and answer events. `ctx` may carry the rubric context. */
export function runMatcher(
  matcher: Matcher,
  reference: Normalized,
  answer: Normalized,
  ctx: NormalizeContext & Partial<RubricContext>,
): MatchResult {
  switch (matcher.m) {
    case "events":
      return eventsMatch(reference, answer, matcher, ctx);
    case "rhythm":
      return rhythmMatch(reference, answer, matcher, ctx);
    case "melody":
      return melodyMatch(reference, answer, matcher, ctx);
    case "harmony":
      return harmonyMatch(reference, answer, matcher, ctx);
    case "pcset":
      return pcsetMatch(reference, answer, matcher, ctx);
    case "controls":
      return controlsMatch(reference, answer, matcher, ctx);
    case "rubric": {
      const { rows, ...res } = rubricMatch(matcher.rules, answer, { code: "", params: {}, ...ctx });
      return { ...res, rubric: rows };
    }
    case "all": {
      const parts = matcher.of.map((m) => runMatcher(m, reference, answer, ctx));
      const weights = matcher.of.map((_, i) => matcher.weights?.[i] ?? 1);
      const wSum = weights.reduce((a, b) => a + b, 0) || 1;
      let score = parts.reduce((a, p, i) => a + p.score * (weights[i] as number), 0) / wSum;
      // Every member must pass: a failing member keeps the whole below a perfect score.
      if (parts.some((p) => p.score < 1 - 1e-9)) score = Math.min(score, 0.999);
      const dims: MatchResult["dims"] = {};
      for (const p of parts)
        for (const [k, d] of Object.entries(p.dims) as [
          keyof MatchResult["dims"],
          NonNullable<MatchResult["dims"][keyof MatchResult["dims"]]>,
        ][]) {
          const prev = dims[k];
          dims[k] = prev
            ? {
                score: Math.min(prev.score, d.score),
                weight: Math.max(prev.weight, d.weight),
                ...(d.n !== undefined ? { n: d.n } : {}),
              }
            : d;
        }
      const overlay = mergeOverlays(parts.map((p) => p.overlay).filter((o) => o !== undefined));
      const floor = Math.min(...parts.map((p) => p.floor ?? p.score));
      return {
        score: clampScore(score),
        ...(parts.some((p) => p.closeSound) ? { closeSound: true } : {}),
        floor: clampScore(floor),
        dims,
        diagnostics: parts.flatMap((p) => p.diagnostics),
        ...(overlay ? { overlay } : {}),
      };
    }
  }
}

export { compareSlots, qualityCredit } from "./harmony.ts";
export { bestTransposition, needlemanWunsch } from "./melody.ts";
export { bestDisplacement, matchOnsets } from "./rhythm.ts";
