// The JS highlighter sees "bd [hh hh]*2" as one string. Highlight its
// musical structure even mid-edit, when the full pattern may not parse.
import { syntaxTree } from "@codemirror/language";
import { EditorState, type Extension, Prec, type Range, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

const calls = /\b(?:n|note|s|sound|chord|struct|mask|arp)\s*\(\s*$/;
const methods = /^\s*\.\s*(?:note|n|s|sound|chord)\s*\(/;
const brackets = new Map([
  ["[", "]"],
  ["<", ">"],
  ["{", "}"],
  ["(", ")"],
]);
const styles = {
  rest: Decoration.mark({ class: "oak-mini-rest" }),
  op: Decoration.mark({ class: "oak-mini-op" }),
  bracket: Decoration.mark({ class: "oak-mini-bracket" }),
  pair: Decoration.mark({ class: "oak-mini-pair" }),
};

function musicalString(state: EditorState, from: number, to: number) {
  return (
    calls.test(state.sliceDoc(Math.max(0, from - 48), from)) || methods.test(state.sliceDoc(to, to + 32))
  );
}

function decorate(view: EditorView) {
  const { state } = view;
  const { head, empty } = state.selection.main;
  const ranges: Range<Decoration>[] = [];
  const seen = new Set<number>();
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter(node) {
        if (node.name !== "String" && node.name !== "TemplateString") return;
        if (seen.has(node.from) || !musicalString(state, node.from, node.to)) return;
        seen.add(node.from);
        const start = node.from + 1;
        const text = state.sliceDoc(start, node.to);
        if (text.includes("\\") || text.includes("${")) return;
        const stack: { at: number; close: string }[] = [];
        const tokens = [...text.matchAll(/[[\]{}<>()]|[*!?@/](?:\d+(?:\.\d+)?)?|[~,|]/g)];
        const pair = new Set<number>();
        for (const m of tokens) {
          const at = start + m.index;
          const close = brackets.get(m[0]);
          if (close) stack.push({ at, close });
          else if (stack.at(-1)?.close === m[0]) {
            const left = stack.pop()?.at;
            if (
              left !== undefined &&
              empty &&
              (head === left || head === left + 1 || head === at || head === at + 1)
            ) {
              pair.add(left);
              pair.add(at);
            }
          }
        }
        for (const m of tokens) {
          const at = start + m.index;
          const mark = pair.has(at)
            ? styles.pair
            : m[0] === "~"
              ? styles.rest
              : /^[[\]{}<>()]$/.test(m[0])
                ? styles.bracket
                : styles.op;
          ranges.push(mark.range(at, at + m[0].length));
        }
      },
    });
  }
  return Decoration.set(ranges, true);
}

const notation = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = decorate(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        syntaxTree(update.state) !== syntaxTree(update.startState)
      )
        this.decorations = decorate(update.view);
    }
  },
  { decorations: (v) => v.decorations },
);

// Remember only closing text inserted by an accepted suggestion. A Tab
// elsewhere still leaves the editor, including after moving the caret away.
interface Tail {
  at: number;
  text: string;
}
export const insertedTail = StateEffect.define<Tail>();
const tail = StateField.define<Tail | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) if (effect.is(insertedTail)) return effect.value;
    if (!value || (!tr.docChanged && !tr.selection)) return value;
    const at = tr.changes.mapPos(value.at, 1);
    const sel = tr.newSelection.main;
    if (
      tr.newSelection.ranges.length !== 1 ||
      !sel.empty ||
      sel.head > at + value.text.length ||
      (!tr.docChanged && (sel.head <= at || sel.head !== at + 1)) ||
      tr.newDoc.sliceString(at, at + value.text.length) !== value.text
    )
      return null;
    if (sel.head > at) {
      const text = value.text.slice(sel.head - at);
      return text ? { at: sel.head, text } : null;
    }
    return { at, text: value.text };
  },
});

export function completionTail(state: EditorState) {
  const t = state.field(tail, false);
  return t && state.selection.main.head === t.at ? t : null;
}

function advance(view: EditorView, pos: number) {
  view.dispatch({ selection: { anchor: pos }, scrollIntoView: true, userEvent: "select" });
  return true;
}

export function leaveCompletion(view: EditorView) {
  if (view.state.readOnly || view.compositionStarted) return false;
  const t = completionTail(view.state);
  return t ? advance(view, t.at + t.text.length) : false;
}

export const miniEditing: Extension = [
  notation,
  tail,
  // CodeMirror's JS defaults do not pair a subgroup before a quote.
  // Limit this to musical strings so comments and comparisons keep JS rules.
  Prec.highest(
    EditorState.languageData.of((state, pos) => {
      const node = syntaxTree(state).resolveInner(pos, -1);
      if (
        (node.name !== "String" && node.name !== "TemplateString") ||
        pos <= node.from ||
        pos >= node.to ||
        !musicalString(state, node.from, node.to)
      )
        return [];
      return [{ closeBrackets: { brackets: ["(", "[", "{", "'", '"', "<"], before: ")]}:;>\"'`" } }];
    }),
  ),
  Prec.highest(
    EditorView.inputHandler.of((view, from, to, text) => {
      if (view.state.readOnly || view.compositionStarted || from !== to || text.length !== 1) return false;
      const t = completionTail(view.state);
      if (!t || from !== t.at || !t.text.startsWith(text)) return false;
      // An escaped quote is written text, not an exit gesture.
      if (text === '"' && view.state.sliceDoc(from - 1, from) === "\\") return false;
      return advance(view, from + 1);
    }),
  ),
];
