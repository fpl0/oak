import type { CodeRange, NEvent } from "@oak/content-kit";
import type { EditorHandle } from "@oak/strudel";
import { primaryRanges } from "./code-roles.ts";

export interface DraftSpot {
  range: CodeRange;
  repeated: boolean;
  nearby: boolean;
  includesRest?: true;
}

export function selectionLabel(spot: DraftSpot) {
  if (spot.nearby) return "Find nearby in draft";
  return spot.includesRest ? "Select note and rest" : "Select in draft";
}

/** Find the learner's own atom in the evaluated code. A silence has no sounding
 * event. In that case point *beside* a nearby note without selecting it. */
export function draftSpot(
  code: string,
  notes: readonly NEvent[],
  diff: { at: number; draftId?: string; issue?: string; extendHold?: true },
): DraftSpot | null {
  const sounding = notes.filter((e) => e.gain > 0 && (e.clipDur ?? e.dur)[0] > 0);
  const start = (e: NEvent) => e.onset[0] / e.onset[1];
  const target = diff.draftId ? sounding.find((e) => e.id === diff.draftId) : undefined;
  const nearest =
    target ?? sounding.sort((a, b) => Math.abs(start(a) - diff.at) - Math.abs(start(b) - diff.at))[0];
  if (!nearest) return null;
  const ranges = primaryRanges(code, nearest.locs, nearest.midi !== null);
  const range = ranges[0];
  if (!range || range.from < 0 || range.to > code.length || range.to <= range.from) return null;
  if (!target || ranges.length !== 1) {
    const pos = start(nearest) < diff.at ? range.to : range.from;
    return { range: { from: pos, to: pos }, nearby: true, repeated: false };
  }
  const repeated = sounding.some(
    (e) => e.id !== target.id && e.locs.some((r) => r.from === range.from && r.to === range.to),
  );
  if (diff.issue === "length") {
    // Keep pitch-only changes clear of weights. A duration correction,
    // however, should let the learner rewrite b4@3 as b4@2 ~ in one edit.
    const weight = code.slice(range.to).match(/^@\d+(?:\.\d+)?(?=[\s\]>,)"']|$)/)?.[0];
    const end = range.to + (weight?.length ?? 0);
    // [g4 ~@2 d4] → [g4@3 d4] keeps d4 in place. Never reach across
    // alternatives, a group boundary, a voice separator or a modifier.
    if (diff.extendHold) {
      const rest = code.slice(end).match(/^(?:[ \t]+~(?:@\d+(?:\.\d+)?)?(?=[\s\]>,)"']|$))+/)?.[0];
      if (rest)
        return { range: { ...range, to: end + rest.length }, repeated, nearby: false, includesRest: true };
    }
    if (weight) return { range: { ...range, to: end }, repeated, nearby: false };
  }
  return { range, repeated, nearby: false };
}

/** Never move a learner's selection for a stale check. */
export function focusDraftSpot(editor: EditorHandle | null, code: string, spot: DraftSpot) {
  if (!editor || editor.disposed || editor.getCode() !== code) return;
  editor.focusRanges([spot.range]);
  editor.view.focus();
}
