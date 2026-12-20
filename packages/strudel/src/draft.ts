import type { LintDiagnostic } from "@oak/content-kit";
import * as core from "@strudel/core";
import { TRACK_KEY } from "./haps.ts";
import { ADAPTER_FEEDBACK, diagnostic, errorToDiagnostic, lineOf } from "./lint-bridge.ts";

/** Strudel rejects an empty string before its usual evaluation error handler runs. */
export function emptyDraft(code: string): LintDiagnostic {
  return diagnostic(
    ADAPTER_FEEDBACK.notAPattern,
    "error",
    "The editor is empty. Add a line of music and press Play.",
    code,
  );
}

/**
 * Mini-notation accepts any word as a pitch. A bad one only fails when the
 * audio engine tries to play it, after Studio has already saved a successful
 * take. Check the actual notes, including those in chords, before that step.
 * Only mark a literal we can trace to this draft, never a generated value or
 * a location belonging to another part of a song.
 */
export function pitchProblem(code: string, haps: readonly Strudel.Hap[]): LintDiagnostic | null {
  for (const hap of haps) {
    const note = (hap.value as { note?: unknown } | null)?.note;
    if (typeof note !== "string" || core.isNote(note) || !hap.hasOnset()) continue;
    if (hap.context.dominantTrigger || String(hap.context[TRACK_KEY]).startsWith("band.")) continue;
    const at = hap.context.locations?.find(({ start, end }) => code.slice(start, end) === note);
    if (!at) continue;
    const advice = /^(bd|sd|hh|cp|oh|rim)$/i.test(note)
      ? `For a drum sound, try s("${note}").`
      : "Use a letter from A to G and an octave number, like c4 or f#4.";
    return diagnostic(
      ADAPTER_FEEDBACK.runtime,
      "error",
      `Line ${lineOf(code, at.start)}: "${note}" isn’t a note name. ${advice}`,
      code,
      { from: at.start, to: at.end },
    );
  }
  return null;
}

/**
 * Query a newly evaluated pattern and check its emitted pitch literals before exposing or starting it.
 * Turns any query-time error or bad pitch literal into a diagnostic instead of throwing.
 */
export function inspectPattern(
  code: string,
  pattern: Pick<Strudel.Pattern, "queryArc"> | undefined,
  cycles: number,
): { ok: true; haps: Strudel.Hap[] } | { ok: false; diagnostic: LintDiagnostic } {
  let haps: Strudel.Hap[];
  try {
    haps = pattern?.queryArc(0, cycles) ?? [];
  } catch (err) {
    return { ok: false, diagnostic: errorToDiagnostic(err, code) };
  }
  const problem = pitchProblem(code, haps);
  if (problem) return { ok: false, diagnostic: problem };
  return { ok: true, haps };
}
