// Oak's CodeMirror 6 extensions, appended to every mirror with `StateEffect.appendConfig` (spike S2 GOAL 3):
// toolbox-aware completion (only unlocked tools, with their catalog docs), the lint bridge, read-only
// regions, persistent marks, transient flashes (roll and staff → code), cursor and token-click reporting.
// Strudel's own autocompletion stays off (`isAutoCompletionEnabled: false` in the settings), otherwise
// `appendConfig` throws "Config merge conflict for field override" and nothing of this installs.

import {
  acceptCompletion,
  autocompletion,
  type Completion,
  CompletionContext,
  type CompletionResult,
  completionStatus,
  pickedCompletion,
} from "@codemirror/autocomplete";
import { isolateHistory } from "@codemirror/commands";
import { forceLinting, linter } from "@codemirror/lint";
import {
  Annotation,
  type Compartment,
  EditorSelection,
  EditorState,
  type Extension,
  Prec,
  type Range,
  RangeSet,
  StateEffect,
  StateField,
  type Transaction,
} from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap, showPanel, WidgetType } from "@codemirror/view";
import type { CodeRange, LintDiagnostic, UnlockableId } from "@oak/content-kit";
import {
  type CompletionKind,
  completionCall,
  completionSiteAt,
  completionsFor,
  type Vocabulary,
} from "./completion.ts";
import { draftRanges } from "./editable-draft.ts";
import { oakEditorTheme } from "./editor-theme.ts";
import { toCmDiagnostics } from "./lint-bridge.ts";
import { insertedTail, leaveCompletion, miniEditing } from "./mini-editing.ts";
import { musicEditing } from "./music-editing.ts";
import type { EditorHooks, EditorOptions, LintFloor } from "./types.ts";

export type MarkKind = "hint" | "error" | "target" | "ok";

/** Changes the adapter makes itself (setCode, a hint patch): they pass the read-only filter. */
export const programmatic = Annotation.define<boolean>();

// --- read-only regions ---------------------------------------------------------------------------

/** `all`: everything editable; `none`: nothing; otherwise only these ranges. */
export type EditableState =
  | { kind: "all" }
  | { kind: "none" }
  | {
      kind: "ranges";
      ranges: CodeRange[];
      lock?: EditorOptions["readOnly"];
      incompatible?: boolean;
    };

export const setEditableEffect = StateEffect.define<EditableState>();

export function editableOf(readOnly: EditorOptions["readOnly"], code?: string): EditableState {
  if (readOnly === undefined) return { kind: "all" };
  if (readOnly === true) return { kind: "none" };
  if (readOnly.starter !== undefined && code !== undefined) {
    const ranges = draftRanges(readOnly.starter, readOnly.editable, code);
    return ranges
      ? { kind: "ranges", ranges, lock: readOnly }
      : { kind: "ranges", ranges: [], lock: readOnly, incompatible: true };
  }
  return { kind: "ranges", ranges: readOnly.editable.map((r) => ({ from: r.from, to: r.to })) };
}

export const editableField = StateField.define<EditableState>({
  create: () => ({ kind: "all" }),
  update(value, tr) {
    // Explicit boxes are already in the new document's coordinates.
    for (const e of tr.effects) if (e.is(setEditableEffect)) return e.value;
    if (value.kind !== "ranges" || !tr.docChanged) return value;
    // CodeMirror bypasses filters for Undo and Redo. A whole-document history
    // change would otherwise map every box onto the entire document.
    if (value.lock && !changeAllowed(value, tr)) return editableOf(value.lock, tr.newDoc.toString());
    // Insertions at a boundary belong to the region: the start maps left, the end maps right.
    return {
      ...value,
      ranges: value.ranges.map((r) => ({
        from: tr.changes.mapPos(r.from, -1),
        to: tr.changes.mapPos(r.to, 1),
      })),
    };
  },
});

/** True when every change of `tr` falls inside an editable range. */
export function changeAllowed(state: EditableState, tr: Transaction): boolean {
  if (state.kind === "all") return true;
  if (state.kind === "none") return false;
  let ok = true;
  tr.changes.iterChangedRanges((fromA, toA) => {
    if (!state.ranges.some((r) => fromA >= r.from && toA <= r.to)) ok = false;
  });
  return ok;
}

// Reject the whole transaction, including its proposed cursor move. Offer a
// way back to a live editable range without moving the learner on their behalf.
const lockedMessage = "That part is locked. Edit only the outlined code.";
const incompatibleMessage =
  "This draft no longer matches the locked code. Copy your work before restoring the starter.";
const showLockedEdit = StateEffect.define<boolean>();
const lockedEdit = StateField.define<boolean>({
  create: () => false,
  update(visible, tr) {
    if (tr.docChanged || tr.selection) return false;
    for (const effect of tr.effects) {
      if (effect.is(setEditableEffect)) return false;
      if (effect.is(showLockedEdit)) return effect.value;
    }
    return visible;
  },
  provide: (field) => showPanel.from(field, (visible) => (visible ? lockedEditPanel : null)),
});

function dismissLockedEdit(view: EditorView) {
  if (!view.state.field(lockedEdit)) return false;
  view.dispatch({ effects: showLockedEdit.of(false) });
  return true;
}

function lockedEditPanel(view: EditorView) {
  const doc = view.dom.ownerDocument;
  const dom = doc.createElement("div");
  dom.className = "oak-locked-edit";
  const editable = view.state.field(editableField);
  dom.textContent = editable.kind === "ranges" && editable.incompatible ? incompatibleMessage : lockedMessage;
  if (editable.kind === "ranges" && editable.ranges.length) {
    const head = view.state.selection.main.head;
    const distance = (r: CodeRange) => Math.max(r.from - head, head - r.to, 0);
    const nearest = editable.ranges.reduce((a, b) => (distance(a) <= distance(b) ? a : b));
    const select = doc.createElement("button");
    select.type = "button";
    select.textContent = editable.ranges.length === 1 ? "Select editable code" : "Select nearest gap";
    select.onclick = () => {
      focusRangesIn(view, [nearest]);
      view.focus();
    };
    select.onkeydown = (event) => {
      if (event.key === "Escape" && dismissLockedEdit(view)) {
        event.preventDefault();
        view.focus();
      }
    };
    dom.append(select);
  }
  return { dom };
}

const readOnlyFilter = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.annotation(programmatic)) return tr;
  const editable = tr.startState.field(editableField);
  if (changeAllowed(editable, tr)) return tr;
  // Announce once for a burst of keystrokes, only where there is somewhere to edit.
  if (
    editable.kind !== "ranges" ||
    (!editable.ranges.length && !editable.incompatible) ||
    tr.startState.field(lockedEdit)
  )
    return [];
  return {
    effects: [
      showLockedEdit.of(true),
      EditorView.announce.of(
        editable.incompatible ? incompatibleMessage : `${lockedMessage} Press Tab to find the editable area.`,
      ),
    ],
  };
});

// --- marks and flashes ---------------------------------------------------------------------------

export const setMarksEffect = StateEffect.define<readonly { range: CodeRange; kind: MarkKind }[]>();
export const addFlashEffect = StateEffect.define<{ id: number; ranges: readonly CodeRange[] }>();
export const removeFlashEffect = StateEffect.define<number>();

function clampedRanges(ranges: readonly CodeRange[], length: number, allowCursor = false): CodeRange[] {
  return ranges
    .filter(
      (r) =>
        (r.from < r.to && r.from < length && r.to > 0) ||
        (allowCursor && r.from === r.to && r.from >= 0 && r.from <= length),
    )
    .map((r) => ({ from: Math.max(0, Math.min(r.from, length)), to: Math.max(0, Math.min(r.to, length)) }));
}

// A starter can ask for an insertion (⟪⟫). A mark has no width there, so draw a
// clickable slot beside the caret. Never put placeholder text into the learner's code.
class InsertionSlot extends WidgetType {
  toDOM(view: EditorView) {
    const slot = view.dom.ownerDocument.createElement("span");
    slot.className = "oak-mark oak-mark-target oak-insertion-slot";
    slot.title = "Type here";
    slot.setAttribute("aria-hidden", "true");
    slot.addEventListener("mousedown", (event) => {
      event.preventDefault();
      const pos = view.posAtDOM(slot);
      view.dispatch({ selection: { anchor: pos }, scrollIntoView: true });
      view.focus();
    });
    return slot;
  }
}
const insertionSlot = Decoration.widget({ widget: new InsertionSlot(), side: 1 });

const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    let next = value.map(tr.changes);
    for (const e of tr.effects) {
      if (!e.is(setMarksEffect)) continue;
      const len = tr.state.doc.length;
      const ranges: Range<Decoration>[] = [];
      for (const m of e.value) {
        for (const r of clampedRanges([m.range], len, m.kind === "target")) {
          if (r.from === r.to) ranges.push(insertionSlot.range(r.from));
          else ranges.push(Decoration.mark({ class: `oak-mark oak-mark-${m.kind}` }).range(r.from, r.to));
        }
      }
      next = RangeSet.of(ranges, true);
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const flashField = StateField.define<{ id: number; set: DecorationSet }[]>({
  create: () => [],
  update(value, tr) {
    let next = value.map((f) => ({ id: f.id, set: f.set.map(tr.changes) }));
    for (const e of tr.effects) {
      if (e.is(addFlashEffect)) {
        const ranges = clampedRanges(e.value.ranges, tr.state.doc.length).map((r) =>
          Decoration.mark({ class: "oak-flash" }).range(r.from, r.to),
        );
        next = [...next, { id: e.value.id, set: RangeSet.of(ranges, true) }];
      } else if (e.is(removeFlashEffect)) {
        next = next.filter((f) => f.id !== e.value);
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.computeN([f], (state) => state.field(f).map((x) => x.set)),
});

const oakTheme = EditorView.baseTheme({
  ".oak-locked-edit": {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "2px 12px",
    padding: "6px 12px",
    font: "14px/1.45 var(--oak-font-ui, system-ui, sans-serif)",
    backgroundColor: "var(--oak-surface-2, #ececea)",
    color: "var(--oak-text, #1f1a14)",
  },
  ".oak-locked-edit button": {
    color: "var(--oak-link, #1d7444)",
    background: "transparent",
    border: "none",
    padding: "4px 0",
    font: "inherit",
    textDecoration: "underline",
    cursor: "pointer",
  },
  ".oak-locked-edit button:focus-visible": { outline: "2px solid currentColor", outlineOffset: "2px" },
  ".oak-mark-hint": { backgroundColor: "rgba(255, 200, 0, 0.25)" },
  ".oak-mark-error": { textDecoration: "underline wavy rgba(230, 60, 60, 0.9)" },
  ".oak-mark-target": { outline: "1px dashed rgba(120, 160, 255, 0.9)" },
  ".oak-insertion-slot": {
    display: "inline-block",
    width: "2ch",
    height: "1.1em",
    verticalAlign: "text-bottom",
    borderRadius: "2px",
    cursor: "text",
    outline: "2px dashed var(--oak-accent, #577dcb)",
    backgroundColor: "var(--oak-lane-in, rgba(120, 160, 255, 0.2))",
  },
  ".oak-mark-ok": { backgroundColor: "rgba(80, 200, 120, 0.2)" },
  ".oak-flash": { backgroundColor: "rgba(120, 160, 255, 0.35)", transition: "background-color 120ms" },
});

// --- completion ----------------------------------------------------------------------------------

const CM_TYPE: Record<CompletionKind, string> = {
  function: "function",
  sound: "constant",
  bank: "namespace",
  scale: "enum",
};

export interface CompletionDeps {
  vocabulary: () => Vocabulary;
  unlocked: () => ReadonlySet<UnlockableId>;
  hooks?: EditorHooks | undefined;
}

export function oakCompletionSource(deps: CompletionDeps) {
  return (context: CompletionContext): CompletionResult | null => {
    if (context.state.readOnly) return null;
    const text = context.state.doc.toString();
    const site = completionSiteAt(text, context.pos);
    if (site.inComment) return null;
    const editable = context.state.field(editableField, false);
    if (context.explicit && site.inString && (site.callee === "note" || site.callee === "n")) {
      const pitch = deps.hooks?.pitches?.(text, context.pos);
      if (
        pitch?.options.length &&
        (editable?.kind !== "ranges" ||
          editable.ranges.some((r) => pitch.range.from >= r.from && pitch.range.to <= r.to))
      ) {
        return {
          from: pitch.range.from,
          to: pitch.range.to,
          filter: false,
          options: pitch.options.map((item) => ({
            ...item,
            type: "constant",
            apply(view, completion, from, to) {
              view.dispatch({
                changes: { from, to, insert: item.label },
                selection: { anchor: from + item.label.length },
                annotations: [pickedCompletion.of(completion), isolateHistory.of("full")],
                userEvent: "input.complete",
                scrollIntoView: true,
              });
            },
          })),
        };
      }
    }
    if (
      editable?.kind === "ranges" &&
      !editable.ranges.some((r) => site.from >= r.from && context.pos <= r.to)
    )
      return null;
    const items = completionsFor(deps.vocabulary(), deps.unlocked(), site, context.explicit);
    const options: Completion[] = items.map((item) => ({
      label: item.label,
      // Start a chain with common musical choices, ahead of short aliases.
      boost: site.afterDot && !site.prefix ? (["gain", "scale", "s"].indexOf(item.label) + 1) * 10 : 0,
      type: CM_TYPE[item.kind],
      detail: item.detail,
      info: item.info,
      apply(view, completion, from, to) {
        if (!deps.unlocked().has(item.toolId)) return;
        const { state } = view;
        const tail = state.sliceDoc(to);
        const suffix = (site.inString ? /^[\w]*/ : /^[\w$]*/).exec(tail)?.[0] ?? "";
        const end = to + suffix.length;
        const call = completionCall(item.label, site, tail.slice(suffix.length));
        const closing = call.text.slice(call.cursor);
        view.dispatch({
          ...(closing && { effects: insertedTail.of({ at: from + call.cursor, text: closing }) }),
          changes: { from, to: end, insert: call.text },
          selection: { anchor: from + call.cursor },
          annotations: [pickedCompletion.of(completion), isolateHistory.of("full")],
          userEvent: "input.complete",
          scrollIntoView: true,
        });
      },
    }));
    const extra =
      deps.hooks?.completions?.(site.prefix, { inString: site.inString, callee: site.callee }) ?? [];
    const seen = new Set(options.map((o) => o.label));
    for (const e of extra) {
      if (seen.has(e.label)) continue;
      // Extra items must be unlocked too (contracts §3.1 rule 3): an item tied to a locked tool is dropped.
      if (e.toolId !== undefined && !deps.unlocked().has(e.toolId)) continue;
      seen.add(e.label);
      const option: Completion = { label: e.label, type: "text" };
      if (e.detail !== undefined) option.detail = e.detail;
      if (e.apply !== undefined) option.apply = e.apply;
      options.push(option);
    }
    if (options.length === 0) return null;
    // Backspace can broaden the vocabulary again. Re-resolve the prefix
    // instead of filtering the old, already narrowed set of candidates.
    return { from: site.from, options };
  };
}

// --- the lint floor (Oak 2.0 W1, jam) -------------------------------------------------------------

/**
 * The diagnostics the editor displays at a lint floor: `"error"` keeps only error-severity findings (jam hides
 * critique); `"info"` keeps everything. Display only: evaluation and its outcome read the full lint.
 */
export function aboveFloor(diagnostics: readonly LintDiagnostic[], floor: LintFloor): LintDiagnostic[] {
  return floor === "error" ? diagnostics.filter((d) => d.severity === "error") : [...diagnostics];
}

// --- the bundle ----------------------------------------------------------------------------------

export interface OakExtensionDeps extends CompletionDeps {
  /** The injected lint, with this editor's context (setUnlocked changes it). */
  lint: (code: string) => readonly LintDiagnostic[];
  /** Diagnostics pushed from outside (evaluation errors, the grader); cleared on the next edit. */
  external: () => readonly LintDiagnostic[];
  clearExternal: () => void;
  /** Oak 2.0 W1: the lowest severity displayed (`setLintFloor`), read on every lint run. Default `"info"`. */
  lintFloor?: () => LintFloor;
  readOnly: Compartment;
  initialReadOnly: EditorOptions["readOnly"];
}

export function oakExtensions(deps: OakExtensionDeps): Extension[] {
  const hooks = deps.hooks;
  const source = oakCompletionSource(deps);
  function tab(view: EditorView) {
    if (view.state.readOnly || view.compositionStarted) return false;
    if (acceptCompletion(view)) return true;
    const { state } = view;
    const { head, empty } = state.selection.main;
    // A fast Tab can beat the popup timer. Resolve the same local source
    // synchronously only for an unambiguous prefix, never after Escape.
    if (empty && state.selection.ranges.length === 1 && completionStatus(state) === "pending") {
      const result = source(new CompletionContext(state, head, false, view));
      const first = result?.options[0];
      if (
        result &&
        first &&
        typeof first.apply === "function" &&
        head - result.from >= 2 &&
        (result.options.length === 1 || first.label === state.sliceDoc(result.from, head))
      ) {
        first.apply(view, first, result.from, result.to ?? head);
        return true;
      }
    }
    return leaveCompletion(view);
  }
  return [
    miniEditing,
    autocompletion({
      override: [source],
      activateOnTypingDelay: 45,
      activateOnTyping: true,
      icons: false,
      interactionDelay: 0,
      maxRenderedOptions: 30,
      // CodeMirror's narrow-screen fallback floats docs over the next rows.
      // Keep them in the popup's flow, including at the right viewport edge.
      positionInfo: () => ({ style: "position: static" }),
    }),
    Prec.highest(keymap.of([{ key: "Tab", run: tab }])),
    musicEditing(deps),
    linter(
      (view) => {
        const code = view.state.doc.toString();
        let own: readonly LintDiagnostic[] = [];
        try {
          own = deps.lint(code);
        } catch {
          own = [];
        }
        const shown = aboveFloor([...own, ...deps.external()], deps.lintFloor?.() ?? "info");
        return toCmDiagnostics(shown, code.length);
      },
      { delay: 250 },
    ),
    editableField.init((state) => editableOf(deps.initialReadOnly, state.doc.toString())),
    deps.readOnly.of(EditorState.readOnly.of(deps.initialReadOnly === true)),
    lockedEdit,
    readOnlyFilter,
    // CodeMirror's usual Escape collapses a selection. Dismiss this message first.
    Prec.highest(keymap.of([{ key: "Escape", run: dismissLockedEdit }])),
    marksField,
    flashField,
    oakTheme,
    oakEditorTheme(),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) deps.clearExternal();
      if (hooks?.onCompletionChange) {
        const open = completionStatus(update.state) === "active";
        if (open !== (completionStatus(update.startState) === "active")) hooks.onCompletionChange(open);
      }
      if (update.selectionSet && hooks?.onCursor) {
        const main = update.state.selection.main;
        hooks.onCursor({ from: main.from, to: main.to });
      }
    }),
    EditorView.domEventHandlers({
      focus(_event, view) {
        // Returning by Tab after using a transport button can leave a
        // browser caret beside the old selection. Restore the editor's
        // range before Chromium sends the next selectionchange. A pointer
        // press can still place the cursor normally.
        if (!view.state.selection.main.empty) view.focus();
        return false;
      },
      click(event, view) {
        if (!hooks?.onTokenClick) return false;
        const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
        if (pos === null) return false;
        const word = view.state.wordAt(pos);
        hooks.onTokenClick(word ? { from: word.from, to: word.to } : { from: pos, to: pos });
        return false;
      },
    }),
  ];
}

/** Re-run the linter now (after `setUnlocked` or `setDiagnostics`). */
export function relint(view: EditorView): void {
  forceLinting(view);
}

export function focusRangesIn(view: EditorView, ranges: readonly CodeRange[]): void {
  const valid = clampedRanges(ranges, view.state.doc.length, true);
  if (valid.length === 0) return;
  view.dispatch({
    selection: EditorSelection.create(valid.map((r) => EditorSelection.range(r.from, r.to))),
    effects: EditorView.scrollIntoView(valid[0]?.from ?? 0, { y: "center" }),
  });
}
