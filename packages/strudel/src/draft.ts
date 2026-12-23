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

// queryArc catches errors and returns [], and stack catches each layer independently.
// The pinned REPL emits "[eval] code updated" immediately before editPattern, so
// even consecutive evaluations of the same error break the logger's deduplication.
// Listen only during this synchronous read. Never attribute a scheduler tick, a
// different editor's evaluation, or a sampler warning to the draft.
export function checkedQuery<T>(read: () => T): T {
  if (typeof document === "undefined") return read();
  let fault: string | undefined;
  const onLog = (event: Event) => {
    const message = (event as CustomEvent).detail?.message;
    if (typeof message === "string") fault ??= /^\[(?:query|cyclist|tonal)\] error: (.+)/.exec(message)?.[1];
  };
  document.addEventListener("strudel.log", onLog);
  try {
    const result = read();
    if (fault) throw new Error(fault);
    return result;
  } finally {
    document.removeEventListener("strudel.log", onLog);
  }
}

/** Leave the REPL's previous active code, pattern, and highlights intact on a bad edit. */
export class DraftProblem extends Error {
  constructor(readonly diagnostic: LintDiagnostic) {
    super(diagnostic.message);
  }
}

/** Check the newly evaluated pattern before exposing or starting it. */
export function inspectPattern(
  code: string,
  pattern: Pick<Strudel.Pattern, "queryArc"> | undefined,
  cycles: number,
  cps?: number,
): { ok: true; haps: Strudel.Hap[] } | { ok: false; diagnostic: LintDiagnostic } {
  let haps: Strudel.Hap[];
  try {
    haps = checkedQuery(() => pattern?.queryArc(0, cycles, cps ? { _cps: cps } : {}) ?? []);
  } catch (err) {
    return { ok: false, diagnostic: errorToDiagnostic(err, code) };
  }
  const problem = pitchProblem(code, haps);
  if (problem) return { ok: false, diagnostic: problem };
  return { ok: true, haps };
}
