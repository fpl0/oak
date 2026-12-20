import type { LintContext } from "@oak/content-kit";
import { analyzeCode } from "../../lib/grader-client.ts";
import { type DraftSpot, draftSpot } from "../../workbench/draft-spot.ts";
import { listenToAnswer } from "./answer.ts";
import {
  type Difference,
  matchDifference,
  phraseEvents,
  replyDifference,
  rhythmDifference,
} from "./compare.ts";
import { expression, type WritingBand, writingSong } from "./phrase.ts";
import { pitchPair } from "./pitch-pair.ts";
import { singleVoice } from "./rehearse.ts";
import type { WritingStudy } from "./types.ts";

export async function lineEvents(
  band: WritingBand,
  study: WritingStudy,
  lint: LintContext,
  signal: AbortSignal,
  line: string,
  bars = band.bars,
) {
  const meter = band.meter ?? "4/4";
  const score = writingSong(band, study, line, { solo: true }).code;
  const ev = await analyzeCode(score, { mode: "lesson", bars, lint, meter }, signal);
  if (!ev.ok) throw Error(ev.error.message);
  // The evaluator reads a tempo and a standard part label. The learner
  // sees only their own line, including their indentation and optional label.
  const body = expression(line);
  const offset = line.lastIndexOf(body) - score.lastIndexOf(body);
  return phraseEvents(ev, meter).map((note) => ({
    ...note,
    locs: note.locs.map((r) => ({ ...r, from: r.from + offset, to: r.to + offset })),
  }));
}

export type WritingDifference = Difference & {
  observation?: string;
  pair?: ReturnType<typeof pitchPair>;
  spot?: DraftSpot | null;
  draft?: string;
};

/** Compare the music both practice surfaces actually play. Nothing here
 * records an attempt, sends a question, or awards evidence. */
export async function checkPhrase(
  band: WritingBand,
  study: WritingStudy,
  lint: LintContext,
  reference: string,
  draft: string,
  mode: "match" | "reply" | "holds" | "rhythm",
  signal: AbortSignal,
  replyBars?: number,
): Promise<WritingDifference | null> {
  const meter = band.meter ?? "4/4";
  const mine = await lineEvents(band, study, lint, signal, draft, mode === "reply" ? replyBars : undefined);
  const original = await lineEvents(band, study, lint, signal, reference);
  if (mode === "reply") {
    const change = replyDifference(original, mine, study.detail, meter);
    if (!change) return null;
    const observation = listenToAnswer(band, study.unit, original, mine, replyBars ?? band.bars, change);
    return observation ? { ...change, observation } : change;
  }
  const diff =
    mode === "rhythm"
      ? rhythmDifference(original, mine, meter)
      : matchDifference(original, mine, study.detail, meter, mode === "holds");
  if (!diff || ["room", "gain", "cutoff"].includes(diff.issue)) return diff;
  return {
    ...diff,
    draft,
    spot: draftSpot(draft, mine, diff),
    ...(singleVoice(study) && diff.issue === "pitch" ? { pair: pitchPair(original, mine, diff) } : {}),
  };
}
