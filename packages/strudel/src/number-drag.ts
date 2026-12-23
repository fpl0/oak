import { isolateHistory } from "@codemirror/commands";
import { syntaxTree } from "@codemirror/language";
import { type EditorState, type Extension, Prec, type Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { labelledLines, lineAt } from "@oak/content-kit";
import { editableField } from "./extensions.ts";
import { trackNameOf } from "./mutes.ts";

interface Dial {
  key: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}
const controls = new Map<string, Dial>();
function register(names: string, min: number, max: number, step: number, unit = "") {
  const keys = names.split(" ");
  for (const name of keys) controls.set(name, { key: keys[0] as string, min, max, step, unit });
}
register("gain", 0, 2, 0.01);
register("velocity vel", 0, 1, 0.01);
register("pan", 0, 1, 0.01);
register("cutoff lpf lp ctf", 20, 20000, 10, " Hz");
register("hcutoff hpf hp", 20, 20000, 10, " Hz");
register("resonance lpq", 0, 30, 0.1);
register("attack att", 0, 5, 0.01, " s");
register("release rel", 0, 8, 0.01, " s");
register("decay dec", 0, 5, 0.01, " s");
register("sustain sus", 0, 1, 0.01);
register("delay", 0, 1, 0.01);
register("delaytime delayt", 0, 2, 0.01, " s");
register("room", 0, 1, 0.01);
register("roomsize size", 0, 8, 0.1);
register("clip legato", 0.01, 4, 0.01);
register("shape", 0, 1, 0.01);
register("setcpm setCpm", 10, 320, 1);
register("setcps setCps", 0.05, 4, 0.01);

export interface NumberTarget extends Dial {
  from: number;
  to: number;
  initial: number;
  name: string;
  divisor: number;
}

export function dialAt(state: EditorState, pos: number): NumberTarget | null {
  if (state.readOnly) return null;
  let n = syntaxTree(state).resolveInner(pos, 1);
  if (n.name !== "Number") n = syntaxTree(state).resolveInner(pos, -1);
  if (n.name !== "Number") return null;
  const { from, to } = n;
  const lock = state.field(editableField, false);
  if (
    lock &&
    (lock.kind === "none" ||
      (lock.kind === "ranges" && !lock.ranges.some((r) => from >= r.from && to <= r.to)))
  )
    return null;
  const before = state.sliceDoc(Math.max(0, from - 48), from);
  const name = /\b([\w$]+)\s*\(\s*$/.exec(before)?.[1];
  if (!name) return null;
  const dial = controls.get(name);
  if (!dial) return null;
  const literal = state.sliceDoc(from, to);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(literal)) return null;
  const tail = state.sliceDoc(to, to + 28);
  const end = /^\s*(?:\/\s*(\d+)\s*)?\)/.exec(tail);
  if (!end || (end[1] && dial.key !== "setcpm")) return null;
  const divisor = Number(end[1] ?? 1);
  if (divisor < 1 || divisor > 32) return null;
  const initial = Number(literal);
  if (initial < dial.min || initial > dial.max) return null;
  return { ...dial, from, to, name, initial, divisor };
}

export function dialValue(dial: NumberTarget, steps: number, fine = false) {
  const quantum = fine ? dial.step / 10 : dial.step;
  // Cutoff sweeps cover octaves in equal distances. Keyboard steps and
  // fine movements are linear near an exact target.
  const value =
    dial.unit === " Hz" && !fine && Math.abs(steps) > 1
      ? Math.round(dial.initial * 2 ** (steps / 42))
      : dial.initial + steps * quantum;
  return Math.max(dial.min, Math.min(dial.max, Math.round(value * 10000) / 10000));
}

export function sourceTrack(code: string, at: number) {
  const line = lineAt(code, at);
  if (!line) return "main";
  const count = labelledLines(code).filter(
    (l) => l.from < line.from && !l.muted && l.label.includes("$"),
  ).length;
  return trackNameOf(line.label, count).track;
}

export interface DialEvents {
  preview(dial: NumberTarget, value: number, track: string | null): void;
  finish(before: string, after: string): void;
  cancel(): void;
}

function decorated(view: EditorView): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  if (!view.state.readOnly)
    for (const { from, to } of view.visibleRanges) {
      syntaxTree(view.state).iterate({
        from,
        to,
        enter(node) {
          if (node.name !== "Number") return;
          const d = dialAt(view.state, node.from);
          if (!d) return;
          const title =
            "Alt + drag to adjust " +
            d.name +
            ". Hold Shift for fine steps. Alt ↑ ↓ works from the keyboard.";
          ranges.push(Decoration.mark({ class: "oak-dial", attributes: { title } }).range(d.from, d.to));
        },
      });
    }
  return Decoration.set(ranges, true);
}

export function numberDrag(events: DialEvents): Extension {
  function commit(view: EditorView, d: NumberTarget, value: number) {
    if (d.initial === value) {
      events.cancel();
      return;
    }
    const before = view.state.doc.toString(),
      insert = String(value);
    view.dispatch({
      changes: { from: d.from, to: d.to, insert },
      selection: { anchor: d.from + insert.length },
      annotations: isolateHistory.of("full"),
      userEvent: "input.dial",
      scrollIntoView: true,
      effects: EditorView.announce.of(`${d.name} ${insert}${d.unit}`),
    });
    events.finish(before, view.state.doc.toString());
  }
  const increment =
    (steps: number, fine = false) =>
    (view: EditorView) => {
      const sel = view.state.selection;
      if (view.composing || sel.ranges.length !== 1 || !sel.main.empty) return false;
      const d = dialAt(view.state, sel.main.head);
      if (!d) return false;
      commit(view, d, dialValue(d, steps, fine));
      return true;
    };
  return [
    Prec.highest(
      keymap.of([
        { key: "Alt-ArrowUp", run: increment(1), shift: increment(1, true) },
        { key: "Alt-ArrowDown", run: increment(-1), shift: increment(-1, true) },
      ]),
    ),
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet;
        cancel: (() => void) | null = null;
        constructor(view: EditorView) {
          this.decorations = decorated(view);
        }
        update(u: ViewUpdate) {
          if (u.docChanged || u.startState.field(editableField) !== u.state.field(editableField))
            this.cancel?.();
          if (
            u.docChanged ||
            u.viewportChanged ||
            u.startState.field(editableField) !== u.state.field(editableField) ||
            syntaxTree(u.startState) !== syntaxTree(u.state)
          )
            this.decorations = decorated(u.view);
        }
        destroy() {
          this.cancel?.();
        }
      },
      {
        decorations: (plugin) => plugin.decorations,
        eventHandlers: {
          pointerdown(event, view) {
            if (!event.altKey || event.button !== 0 || view.composing || this.cancel) return false;
            const pos = view.posAtCoords(event);
            const d = pos === null ? null : dialAt(view.state, pos);
            if (!d) return false;
            event.preventDefault();
            const doc = view.dom.ownerDocument;
            const win = doc.defaultView;
            if (!win) return false;
            const box = view.coordsAtPos(d.from);
            const track = sourceTrack(view.state.doc.toString(), d.from);
            const tip = doc.createElement("div");
            tip.className = "oak-dial-tip";
            view.dom.appendChild(tip);
            const rect = view.dom.getBoundingClientRect();
            tip.style.left = `${Math.max(2, Math.min((box?.left ?? event.clientX) - rect.left - 36, rect.width - 144))}px`;
            const y = (box?.top ?? event.clientY) - rect.top;
            tip.style.top = `${y < 34 ? y + 24 : y - 34}px`;
            const eventsDuring = new AbortController();
            const options = { capture: true, signal: eventsDuring.signal };
            let value = d.initial;
            const paint = () => {
              tip.textContent = `${d.name}  ${value}${d.unit}`;
            };
            paint();
            const finish = (apply: boolean) => {
              eventsDuring.abort();
              this.cancel = null;
              tip.remove();
              if (apply) {
                commit(view, d, value);
                view.focus();
              } else events.cancel();
            };
            this.cancel = () => finish(false);
            win.addEventListener(
              "pointermove",
              (e) => {
                if (e.pointerId !== event.pointerId) return;
                e.preventDefault();
                const next = dialValue(
                  d,
                  Math.round((e.clientX - event.clientX + event.clientY - e.clientY) / 2),
                  e.shiftKey,
                );
                if (next !== value) {
                  value = next;
                  paint();
                  events.preview(d, value, track);
                }
              },
              options,
            );
            win.addEventListener(
              "pointerup",
              (e) => {
                if (e.pointerId === event.pointerId) finish(true);
              },
              options,
            );
            win.addEventListener("pointercancel", this.cancel, options);
            win.addEventListener("blur", this.cancel, options);
            win.addEventListener(
              "keydown",
              (e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  finish(false);
                }
              },
              options,
            );
            return true;
          },
        },
      },
    ),
  ];
}
