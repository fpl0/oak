// The starter's editable regions made visible and reachable (ux §3.6: "change the highlighted part"). While the
// code is still the starter, each `⟪…⟫` region gets the editor's dashed target box, and a keyboard learner who
// Tabs into the editor lands inside the first region instead of on a locked line where typing does nothing.
// The Workbench resets the editor's marks after every check, so the box is put back while the code is pristine.
import type { CodeRange } from "@oak/api";
import type { EditorHandle } from "@oak/strudel";
import { editorId } from "@oak/strudel";
import { useEffect } from "react";
import { useWorkbenchServices } from "../workbench/services.tsx";

/** The live editor of a Workbench `id` (its `n` is whatever the Workbench chose). */
export function editorOf(editors: ReadonlyMap<string, EditorHandle>, wbId: string): EditorHandle | null {
  const exact = editors.get(editorId(wbId, 0));
  if (exact && !exact.disposed) return exact;
  const prefix = editorId(wbId, 0).replace(/0_$/, "");
  for (const [id, ed] of editors) if (id.startsWith(prefix) && !ed.disposed) return ed;
  return null;
}

/** True when `pos` falls inside one of `ranges` (ends included: typing at either end edits the region). */
export function insideAny(ranges: readonly CodeRange[], pos: number): boolean {
  return ranges.some((r) => pos >= r.from && pos <= r.to);
}

/**
 * Locate each `⟪…⟫` region inside `draft` using the unchanged text around them, for soft-highlighted
 * exercises that keep the rest of the editor unlocked. Returns `null` if the surrounding text was altered.
 */
export function softDraftRanges(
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
      const intact = (ends[i + 1] as number) - right.length - gap.length;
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

/**
 * Marks `regions` as targets while `pristine`, and (while pristine) moves a keyboard focus that lands outside
 * every region to the end of the first one. `key` re-applies the marks (pass what makes the Workbench reset them: the check result).
 */
export function useTargetMarks(
  wbId: string,
  regions: readonly CodeRange[] | null,
  pristine: boolean,
  key: unknown,
) {
  const { oak } = useWorkbenchServices();
  const has = (regions?.length ?? 0) > 0;
  useEffect(() => {
    if (!has || !pristine || !regions) return;
    let ed: EditorHandle | null = null;
    const mark = () => {
      ed = editorOf(oak.editors, wbId);
      if (!ed) return false;
      ed.setMarks(regions.map((range) => ({ range, kind: "target" as const })));
      return true;
    };
    // After the Workbench's own marks effect (it runs when the editor mounts and after each check).
    const first = window.setTimeout(() => {
      if (mark()) return;
      const t = window.setInterval(() => {
        if (mark()) window.clearInterval(t);
      }, 150);
      stop = () => window.clearInterval(t);
    }, 0);
    let stop = () => {};
    return () => {
      window.clearTimeout(first);
      stop();
    };
  }, [oak, wbId, has, pristine, key]);

  // Keyboard focus into a region-locked editor: the caret goes where typing works (the starter's regions are
  // where they were written only while the code is untouched; after an edit the caret stays the learner's).
  useEffect(() => {
    if (!has || !regions || !pristine) return;
    let pointer = 0;
    const down = () => {
      pointer = performance.now();
    };
    const focus = (e: FocusEvent) => {
      const ed = editorOf(oak.editors, wbId);
      if (!ed || !(e.target instanceof Node) || !ed.view.contentDOM.contains(e.target)) return;
      if (performance.now() - pointer < 400) return;
      const live = ed.view.state;
      const head = live.selection.main.head;
      const firstRegion = regions[0];
      if (!firstRegion || insideAny(regions, head) || firstRegion.to > live.doc.length) return;
      ed.view.dispatch({ selection: { anchor: firstRegion.to }, scrollIntoView: true });
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("focusin", focus);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("focusin", focus);
    };
  }, [oak, wbId, has, regions, pristine]);
}
