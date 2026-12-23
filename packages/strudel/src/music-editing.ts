import { completionStatus } from "@codemirror/autocomplete";
import { isolateHistory } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import { EditorSelection, type EditorState, type Extension, Prec } from "@codemirror/state";
import { EditorView, hoverTooltip, keymap } from "@codemirror/view";
import {
  midiToFreq,
  normalizeNoteName,
  noteToMidi,
  parseScaleName,
  spellMidi,
  stepToMidi,
} from "@oak/theory";
import { completionSiteAt } from "./completion.ts";
import type { CompletionDeps } from "./extensions.ts";
import { type PitchBody, phraseVariations, pitchEdits } from "./phrase.ts";

// Use the JS parser for context. Text that looks like note("c4") in a
// comment, sound name, scale, or another string must never be transposed.
function pitchBody(state: EditorState, from: number, to: number): PitchBody | null {
  const node = syntaxTree(state).resolveInner(from, 1);
  if (node.name !== "String" && node.name !== "TemplateString") return null;
  if (from <= node.from || to >= node.to) return null;
  const member = node.parent?.name === "MemberExpression";
  let call = node.parent?.parent;
  if (call?.name !== "CallExpression") return null;
  const raw = (n: { from: number; to: number } | null | undefined) => (n ? state.sliceDoc(n.from, n.to) : "");
  const callee = call.firstChild;
  const kind = raw(callee?.name === "MemberExpression" ? callee.lastChild : callee);
  if (kind !== "note" && kind !== "n") return null;
  if (member && !/^\(\s*\)$/.test(raw(call.lastChild))) return null;
  if (!member && node.prevSibling?.name !== "(") return null;
  const body = state.sliceDoc(node.from + 1, node.to - 1);
  if (
    body.includes("${") ||
    body.includes("\\") ||
    state.sliceDoc(node.from, node.from + 1) !== state.sliceDoc(node.to - 1, node.to)
  )
    return null;
  // Follow this expression's receiver chain only. A neighbouring drum
  // selector must never pick up the melody's scale, even inside stack().
  let scale = null;
  if (kind === "n") {
    while (call.parent?.name === "MemberExpression" && call.parent.parent?.name === "CallExpression") {
      const property = raw(call.parent.lastChild);
      call = call.parent.parent;
      if (property !== "scale") continue;
      const name = /^\(\s*["'`]([^"'`]+)["'`]\s*\)$/.exec(raw(call.lastChild))?.[1];
      if (name) scale = parseScaleName(name.trim().replaceAll(" ", ":"));
      break;
    }
  }
  return { body, start: node.from + 1, kind, scale };
}

export function selectedPhrase(state: EditorState) {
  const { from, to } = state.selection.main;
  if (from === to || state.readOnly || state.selection.ranges.length !== 1) return null;
  const part = pitchBody(state, from, to);
  if (!part) return null;
  return phraseVariations(part, from - part.start, to - part.start);
}

export function applyPhrase(
  view: EditorView,
  phrase: NonNullable<ReturnType<typeof selectedPhrase>>,
  text: string,
) {
  const { from, to, anchor } = view.state.selection.main;
  if (
    view.composing ||
    view.state.readOnly ||
    view.state.selection.ranges.length !== 1 ||
    from !== phrase.from ||
    to !== phrase.to ||
    view.state.sliceDoc(from, to) !== phrase.original ||
    !phrase.variants.some((v) => v.text === text)
  )
    return;
  const end = from + text.length;
  view.dispatch({
    changes: { from, to, insert: text },
    selection: anchor === from ? { anchor: from, head: end } : { anchor: end, head: from },
    scrollIntoView: true,
    annotations: isolateHistory.of("full"),
    userEvent: "input.apply",
    effects: EditorView.announce.of(`Changed ${phrase.count} pitches. Undo restores the original.`),
  });
  view.focus();
}

function shiftPitch(steps: number) {
  return (view: EditorView): boolean => {
    const { state } = view;
    if (state.readOnly || view.composing || state.selection.ranges.length !== 1) return false;
    const { from, to, anchor, head } = state.selection.main;
    const part = pitchBody(state, from, to);
    if (!part) return false;
    const { start } = part;
    const edits = pitchEdits(part, from - start, to - start, steps);
    // Don't fall through to CodeMirror's move/copy-line in the middle of
    // a phrase if a selection clips a pitch or contains only a rest.
    if (!edits.length) {
      view.dispatch({
        effects: EditorView.announce.of(
          part.kind === "n"
            ? "Select whole steps in an n pattern with a named scale."
            : "Place the cursor on a note like c4, or select whole notes.",
        ),
      });
      return true;
    }
    const changes = state.changes(
      edits.map((e) => ({ from: start + e.from, to: start + e.to, insert: e.insert })),
    );
    const selection =
      from === to
        ? EditorSelection.cursor(changes.mapPos(start + (edits[0]?.to ?? 0), 1))
        : EditorSelection.range(changes.mapPos(anchor), changes.mapPos(head));
    view.dispatch({
      changes,
      selection,
      scrollIntoView: true,
      annotations: isolateHistory.of("full"),
      userEvent: "input.transpose",
      effects: EditorView.announce.of(
        edits.length === 1
          ? String(edits[0]?.insert)
          : `Moved ${edits.length} notes ${steps > 0 ? "up" : "down"} one ${Math.abs(steps) === 12 ? "octave" : part.kind === "n" ? "scale step" : "semitone"}.`,
      ),
    });
    return true;
  };
}

function tip(from: number, to: number, signature: string, text: string) {
  return {
    pos: from,
    end: to,
    above: true,
    create(view: EditorView) {
      const doc = view.dom.ownerDocument;
      const dom = doc.createElement("div");
      dom.className = "oak-code-help";
      const code = doc.createElement("code");
      code.textContent = signature;
      dom.append(code, doc.createTextNode(text));
      return { dom };
    },
  };
}

export function musicEditing(deps: CompletionDeps): Extension {
  return [
    Prec.highest(
      keymap.of([
        { key: "Alt-ArrowUp", run: shiftPitch(1), shift: shiftPitch(12) },
        { key: "Alt-ArrowDown", run: shiftPitch(-1), shift: shiftPitch(-12) },
      ]),
    ),
    hoverTooltip(
      (view, pos, side) => {
        const { state } = view;
        if (completionStatus(state) || view.composing) return null;
        const part = pitchBody(state, pos, pos);
        if (part) {
          const at = pos - part.start;
          const note = pitchEdits(part, at, at, 0)[0];
          if (!note || (side < 0 ? at === note.from : at === note.to)) return null;
          const midi = part.scale ? stepToMidi(note.insert, part.scale) : noteToMidi(note.insert);
          if (midi === null) return null;
          const name = part.scale
            ? `Step ${note.insert}  ·  ${spellMidi(midi, { key: part.scale }).name}`
            : normalizeNoteName(note.insert);
          return tip(
            part.start + note.from,
            part.start + note.to,
            `${name}  ·  MIDI ${midi}  ·  ${midiToFreq(midi).toFixed(1)} Hz`,
            state.readOnly
              ? ""
              : `Alt ↑ ↓ moves a note or selection by a ${part.scale ? "scale step" : "semitone"}. Add Shift for an octave.`,
          );
        }
        const word = state.wordAt(pos);
        if (!word) return null;
        const name = state.sliceDoc(word.from, word.to);
        const site = completionSiteAt(state.doc.toString(), word.to);
        if (site.inComment || site.inString || !/^\s*\(/.test(state.sliceDoc(word.to, word.to + 20)))
          return null;
        const item = deps
          .vocabulary()
          .items.find((i) => i.kind === "function" && i.label === name && deps.unlocked().has(i.toolId));
        return item ? tip(word.from, word.to, item.detail, item.info) : null;
      },
      { hoverTime: 450, hideOnChange: true },
    ),
  ];
}
