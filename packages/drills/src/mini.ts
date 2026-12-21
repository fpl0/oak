// A parser for the mini-notation subset the drills ask learners to write (rhythm dictation in code,
// "Read it", the mini-notation drill): atoms, `~`, `[ ]`, `< >`, `,`, `@n`, `_`, `*n`, `!n`, Euclidean
// rhythms `x(k,n,r)` and polymeter `{a b c}%n`. It builds the same pattern model the generators print
// (Euclid and polymeter are expanded into sequences and alternations), so a learner's string and the
// trial's events are compared on one semantics.
import type { KeySpec, ScaleMode } from "@oak/content-kit";
import { SCALE_MODES } from "@oak/content-kit";
import { noteMidi, stepToMidi } from "./kernel.ts";
import { alt, atom, type Node, query, rest, seq, stack } from "./pat.ts";

/**
 * Strudel's Euclidean rhythm (`bjork` in @strudel/core 1.2.6): `k` onsets spread over `n` steps, then
 * every onset moved `r` steps later (wrapping round the bar), as `x(k,n,r)` plays. `true` = onset.
 */
export function euclid(k: number, n: number, r = 0): boolean[] {
  if (n <= 0) return [];
  const ons = Math.max(0, Math.min(k, n));
  // Bjorklund by repeated pairing of the remainder groups.
  let a: boolean[][] = Array.from({ length: ons }, () => [true]);
  let b: boolean[][] = Array.from({ length: n - ons }, () => [false]);
  while (b.length > 1 && a.length > 0) {
    const pairs = Math.min(a.length, b.length);
    const joined = Array.from({ length: pairs }, (_, i) => [...(a[i] as boolean[]), ...(b[i] as boolean[])]);
    const restA = a.slice(pairs);
    const restB = b.slice(pairs);
    a = joined;
    b = restA.length > 0 ? restA : restB;
  }
  const flat = [...a.flat(), ...b.flat()];
  const rot = ((r % n) + n) % n;
  return flat.map((_, i) => flat[(i - rot + n) % n] as boolean);
}
/** `{a b c}%steps` as cycles: an alternation of sequences that continues the items across bars. */
function polymeterNode(items: readonly Node[], steps: number): Node {
  const len = items.length;
  const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
  const cycles = len / gcd(len, steps);
  const bars = Array.from({ length: cycles }, (_, c) =>
    seq(Array.from({ length: steps }, (_, i) => items[(c * steps + i) % len] as Node)),
  );
  return bars.length === 1 ? (bars[0] as Node) : alt(bars);
}

export class MiniParseError extends Error {}

/** Parses a mini-notation string of the supported subset. Throws `MiniParseError`. */
export function parseMini(text: string): Node {
  let i = 0;
  const peek = (): string => text[i] ?? "";
  const skip = (): void => {
    while (/\s/.test(peek())) i++;
  };
  const number = (): number => {
    const m = /^\d+(?:\.\d+)?/.exec(text.slice(i));
    if (!m) throw new MiniParseError(`a number is expected at ${i}`);
    i += m[0].length;
    return Number(m[0]);
  };
  // sequence := step (ws step)* ; a step may be followed by @n, *n, !n, or "_" steps that lengthen it.
  const sequence = (closers: string): Node => {
    const layers: { items: Node[]; w: number[] }[] = [{ items: [], w: [] }];
    let cur = layers[0] as { items: Node[]; w: number[] };
    for (;;) {
      skip();
      const c = peek();
      if (c === "" || closers.includes(c)) break;
      if (c === ",") {
        i++;
        cur = { items: [], w: [] };
        layers.push(cur);
        continue;
      }
      if (c === "_") {
        i++;
        if (cur.items.length === 0) throw new MiniParseError("`_` needs a step before it");
        cur.w[cur.w.length - 1] = (cur.w[cur.w.length - 1] as number) + 1;
        continue;
      }
      let node = term();
      let weight = 1;
      let copies = 1;
      for (;;) {
        const m = peek();
        if (m === "@") {
          i++;
          weight = number();
        } else if (m === "*") {
          i++;
          const n = number();
          if (!Number.isInteger(n) || n < 1) throw new MiniParseError("`*` takes a whole number here");
          node =
            node.t === "atom" && !node.rep ? atom(node.v, n) : seq(Array.from({ length: n }, () => node));
        } else if (m === "!") {
          i++;
          copies += /\d/.test(peek()) ? number() - 1 : 1;
        } else break;
      }
      for (let k = 0; k < copies; k++) {
        cur.items.push(node);
        cur.w.push(weight);
      }
    }
    const toSeq = (l: { items: Node[]; w: number[] }): Node => {
      if (l.items.length === 0) throw new MiniParseError("an empty sequence");
      return l.w.every((w) => w === 1) ? seq(l.items) : seq(l.items, l.w);
    };
    return layers.length === 1
      ? toSeq(layers[0] as { items: Node[]; w: number[] })
      : stack(layers.map(toSeq));
  };
  const term = (): Node => {
    const c = peek();
    if (c === "[") {
      i++;
      const inner = sequence("]");
      if (peek() !== "]") throw new MiniParseError("a `[` is not closed");
      i++;
      return inner;
    }
    if (c === "<") {
      i++;
      const inner = sequence(">");
      if (peek() !== ">") throw new MiniParseError("a `<` is not closed");
      i++;
      // `<a b>`: one item per bar; `<[a b c]@2 d>`: the bracket lasts two bars (a note held over the bar
      // line, U13.L03). Weights are whole bars.
      if (inner.t === "seq" && !inner.w) return alt(inner.items);
      if (inner.t === "seq") {
        if (inner.w?.some((w) => !Number.isInteger(w) || w < 1))
          throw new MiniParseError("inside `< >`, `@` takes a whole number of bars");
        return alt(inner.items, inner.w);
      }
      return alt([inner]);
    }
    if (c === "{") {
      i++;
      const inner = sequence("}");
      if (peek() !== "}") throw new MiniParseError("a `{` is not closed");
      i++;
      if (inner.t !== "seq" || inner.w) throw new MiniParseError("only `{a b c}%n` is supported here");
      let steps = inner.items.length;
      if (peek() === "%") {
        i++;
        steps = number();
        if (!Number.isInteger(steps) || steps < 1) throw new MiniParseError("`%` takes a whole number");
      }
      return polymeterNode(inner.items, steps);
    }
    if (c === "~") {
      i++;
      return rest;
    }
    const m = /^-?[A-Za-z0-9#.:]+/.exec(text.slice(i));
    if (!m) throw new MiniParseError(`unexpected "${c}" at ${i}`);
    i += m[0].length;
    const word = m[0];
    if (peek() === "(") {
      // Euclid: x(k,n) or x(k,n,r).
      const close = text.indexOf(")", i);
      if (close < 0) throw new MiniParseError("a `(` is not closed");
      const args = text
        .slice(i + 1, close)
        .split(",")
        .map((x) => x.trim());
      if (args.length < 2 || args.length > 3 || args.some((x) => !/^-?\d+$/.test(x)))
        throw new MiniParseError("Euclid takes (pulses, steps) or (pulses, steps, rotation)");
      i = close + 1;
      const [k, n, r] = args.map(Number) as [number, number, number | undefined];
      if (n < 1) throw new MiniParseError("Euclid needs at least one step");
      return seq(euclid(k, n, r ?? 0).map((on) => (on ? atom(word) : rest)));
    }
    return atom(word);
  };
  const node = sequence("");
  if (i < text.length) throw new MiniParseError(`unexpected "${peek()}" at ${i}`);
  return node;
}

/** A `.scale()` argument to a key and octave: "A3:harmonic:minor" → A harmonic minor, 3. */
export function parseScaleArg(arg: string): { key: KeySpec; octave: number } | null {
  const m = /^([A-Ga-g][#b]*)(-?\d+)?:([a-z:]+)$/.exec(arg.trim());
  if (!m) return null;
  const mode = (m[3] as string).replace(/:/g, " ") as ScaleMode;
  if (!(SCALE_MODES as readonly string[]).includes(mode)) return null;
  const tonic = (m[1] as string)[0]?.toUpperCase() + (m[1] as string).slice(1);
  return { key: { tonic, mode }, octave: m[2] === undefined ? 3 : Number(m[2]) };
}

export type ParsedCode =
  | { ok: true; events: { t: number; d: number; midi: number | null; v: string }[] }
  | { ok: false; error: string };

/**
 * Reads a learner answer: either a bare mini-notation string ("x ~ x x"), or code lines with
 * `note("…")`, `n("…").scale("…")` or `s("…")`. Returns the onsets of `bars` cycles (in cycles), their
 * lengths (`d`, in cycles: the slot a step fills, so `c4@2` and `c4 _` last twice as long as `c4 ~`) and their
 * MIDI (`null` for drums and bare strings). `fallbackScale` resolves `n` without `.scale()`.
 */
export function parseMiniCode(
  text: string,
  bars: number,
  fallbackScale?: { key: KeySpec; octave: number },
): ParsedCode {
  try {
    const calls = [
      ...text.matchAll(/\b(note|n|s|sound)\(\s*(["'`])([\s\S]*?)\2\s*\)((?:\s*\.\w+\([^)]*\))*)/g),
    ];
    const out: { t: number; d: number; midi: number | null; v: string }[] = [];
    if (calls.length === 0) {
      const bare = text.trim().replace(/^(['"`])([\s\S]*)\1$/, "$2");
      for (const e of query(parseMini(bare), bars))
        out.push({ t: e.onset[0] / e.onset[1], d: e.dur[0] / e.dur[1], midi: null, v: e.v });
      return { ok: true, events: out };
    }
    for (const c of calls) {
      const fn = c[1] as string;
      let node = parseMini(c[3] as string);
      const chain = c[4] ?? "";
      const scaleArg = /\.scale\(\s*(["'`])([\s\S]*?)\1\s*\)/.exec(chain)?.[2];
      const scale = scaleArg ? parseScaleArg(scaleArg) : (fallbackScale ?? null);
      const euclidCall = /\.euclid(?:Rot)?\(\s*([^)]*)\)/.exec(chain);
      if (euclidCall) {
        const args = (euclidCall[1] ?? "").split(",").map((x) => x.trim());
        if (args.length < 2 || args.length > 3 || args.some((x) => !/^-?\d+$/.test(x)))
          throw new MiniParseError("Euclid takes (pulses, steps) or (pulses, steps, rotation)");
        const [k, n, r] = args.map(Number) as [number, number, number | undefined];
        if (n < 1) throw new MiniParseError("Euclid needs at least one step");
        node = seq(euclid(k, n, r ?? 0).map((on) => (on ? node : rest)));
      }
      for (const e of query(node, bars)) {
        let midi: number | null = null;
        if (fn === "note") {
          midi = /^-?\d+$/.test(e.v)
            ? Number(e.v)
            : noteMidi(e.v.includes("-") || /\d/.test(e.v) ? e.v : `${e.v}3`);
          if (midi === null) return { ok: false, error: `"${e.v}" is not a note` };
        } else if (fn === "n") {
          if (!scale) return { ok: false, error: "`n` needs `.scale()`" };
          midi = stepToMidi(e.v, scale.key, scale.octave);
        }
        out.push({ t: e.onset[0] / e.onset[1], d: e.dur[0] / e.dur[1], midi, v: e.v });
      }
    }
    out.sort((a, b) => a.t - b.t || (a.midi ?? -1) - (b.midi ?? -1));
    return { ok: true, events: out };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
