import type { CodeRange } from "@oak/content-kit";
import type { EditorOptions } from "./types.ts";

type Lock = EditorOptions["readOnly"];

/** Repeated renders of a controlled editor must leave its live, mapped boxes alone. */
export function sameStarter(a: Lock, b: Lock): boolean {
  return (
    typeof a === "object" &&
    a.starter !== undefined &&
    typeof b === "object" &&
    a.starter === b.starter &&
    a.editable.length === b.editable.length &&
    a.editable.every(({ from, to }, i) => from === b.editable[i]?.from && to === b.editable[i]?.to)
  );
}

/**
 * Restore boxes in a saved draft using the unchanged text around them. Only used
 * when loading a whole document. Single edits use CodeMirror's exact position map.
 * A draft that has lost its locked text cannot safely inherit the old offsets.
 */
export function draftRanges(
  starter: string,
  ranges: readonly CodeRange[],
  draft: string,
): CodeRange[] | null {
  const first = ranges[0];
  const last = ranges.at(-1);
  if (!first || !last || draft === starter) return ranges.map((r) => ({ ...r }));
  const prefix = starter.slice(0, first.from);
  const suffix = starter.slice(last.to);
  if (!draft.startsWith(prefix) || !draft.endsWith(suffix)) return null;

  // Reserve space from the right so a repeated separator cannot consume a later box.
  const ends = Array<number>(ranges.length);
  let end = draft.length - suffix.length;
  ends[ranges.length - 1] = end;
  for (let i = ranges.length - 2; i >= 0; i--) {
    const gap = starter.slice(ranges[i]?.to, ranges[i + 1]?.from);
    if (end < gap.length) return null;
    end = draft.lastIndexOf(gap, end - gap.length);
    if (end < first.from) return null;
    ends[i] = end;
  }
  const result: CodeRange[] = [];
  let from = first.from;
  for (const [i, source] of ranges.entries()) {
    const next = ranges[i + 1];
    const latest = ends[i] as number;
    if (from > latest) return null;
    if (!next) {
      result.push({ from, to: latest });
      break;
    }
    const gap = starter.slice(source.to, next.from);
    const left = starter.slice(source.from, source.to);
    const right = starter.slice(next.from, next.to);
    let to = Math.min(latest, from + left.length);
    if (gap && !draft.startsWith(left + gap, from)) {
      // Some chart boxes are separated by a single space, which can also
      // occur inside either box. Prefer an untouched neighbour, otherwise
      // keep the same number of separators within the left box when possible.
      const intact = (ends[i + 1] as number) - right.length - gap.length;
      // A rest between two complete bracketed bars is distinct from a rest within a bar.
      const bar = left.endsWith("]") && right.startsWith("[") ? draft.indexOf(`]${gap}[`, from) + 1 : 0;
      if (intact >= from && intact <= latest && draft.startsWith(gap + right, intact)) to = intact;
      else if (bar > from && bar <= latest) to = bar;
      else {
        to = draft.indexOf(gap, from);
        for (let j = left.indexOf(gap); j >= 0 && to < latest; j = left.indexOf(gap, j + gap.length)) {
          const pos = draft.indexOf(gap, to + gap.length);
          if (pos < 0 || pos > latest) break;
          to = pos;
        }
      }
    }
    result.push({ from, to });
    from = to + gap.length;
  }
  return result;
}
