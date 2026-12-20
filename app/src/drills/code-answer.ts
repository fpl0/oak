// Practice and checkpoints ask for attacks in the bars of the answer, starting at bar 1.
// Read exactly what Strudel plays in that window. Parsing note() arguments misses
// reversals, transpositions, stretches, rests and even fully muted answers.
import type { LintContext, MeterId, Trial } from "@oak/api";
import type { TrialResponse } from "@oak/drills";
import { type EvalOptions, type EvalResult, normalize } from "@oak/grader";
import { friendlyEvalError } from "@oak/strudel";
import { METERS } from "@oak/theory";
import { keyOfTrial, type MineNote } from "./plans.ts";

export type CodeReading =
  | { ok: true; performed: NonNullable<TrialResponse["performed"]>; notes: MineNote[] }
  | { ok: false; detail: string };

type Analyze = (code: string, opts: EvalOptions, signal?: AbortSignal) => Promise<EvalResult>;

export async function readCodeAnswer(
  trial: Trial<unknown>,
  source: string,
  analyze: Analyze,
  lint?: LintContext,
  signal?: AbortSignal,
): Promise<CodeReading> {
  const meterId = trial.params.meter as MeterId;
  const meter = lint?.meter ?? (METERS[meterId] ? meterId : "4/4");
  const key = lint?.key ?? keyOfTrial(trial) ?? null;
  const pitched = trial.params.answerTrack === "bass" || trial.params.answerTrack === "mel";
  // A mini-notation exercise also accepts the contents of s("…") on their own.
  // Quote as data before linting. Never interpolate a student's text as a program.
  const text = source.trim();
  const bare = !pitched && !/[()]/.test(text.replace(/\(\s*\d+\s*,\s*\d+(?:\s*,\s*-?\d+)?\s*\)/g, ""));
  const code = bare ? `s(${JSON.stringify(text.replace(/^"([^"]*)"$/, "$1"))})` : text;
  const bars = Number(trial.params.answerBars ?? 1);
  try {
    const evaluation = await analyze(
      code,
      {
        mode: "lesson",
        bars,
        meter,
        lint: lint ?? { profile: "studio", unlocked: new Set(), allowPreview: true, meter, key },
      },
      signal,
    );
    if (!evaluation.ok) {
      const error = evaluation.error;
      return {
        ok: false,
        detail:
          error.kind === "lint" ? error.message : friendlyEvalError(error.message, code, error.pos).message,
      };
    }
    const normalized = normalize(evaluation, key ? { meter, key } : { meter });
    const performed: NonNullable<TrialResponse["performed"]> = [];
    const notes: MineNote[] = [];
    for (const e of normalized.all) {
      const span = e.clipDur ?? e.dur;
      if (e.gain <= 0 || span[0] <= 0) continue;
      const t = e.onset[0] / e.onset[1];
      if (t < 0 || t >= bars) continue;
      performed.push({ t, midi: e.midi, v: e.s ?? "" });
      if (e.midi !== null) notes.push({ t, midi: e.midi, dur: Math.min(bars - t, span[0] / span[1]) });
    }
    if (pitched && performed.length && !notes.length) {
      return {
        ok: false,
        detail: "I hear no pitches. Use note() with note names and octaves, or keep .scale() after n().",
      };
    }
    return { ok: true, performed, notes };
  } catch {
    return { ok: false, detail: "The music didn’t load. Try checking again." };
  }
}
