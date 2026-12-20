import {
  type CodeRange,
  chainLinks,
  constDecls,
  identifierOffsets,
  labelledLines,
  type MeterId,
} from "@oak/content-kit";
import { tempoLine, tempoOfCode } from "@oak/theory";
import { entriesOf } from "./arrangement-entries.ts";

export interface Passage {
  fromBar: number;
  bars: number;
}
export interface PracticeStart {
  label: string | null;
  code: string;
  range: CodeRange;
  /** One chord call has its own blank while the other parts keep reading this constant. */
  chordSource?: string;
  section?: { track: string; passages: Passage[]; period: number };
  copies?: PracticeStart[];
}

export function barNames(p: Passage) {
  return p.bars === 1 ? `bar ${p.fromBar + 1}` : `bars ${p.fromBar + 1}–${p.fromBar + p.bars}`;
}

const quoted = /^(?:"[^"\\]*"|'[^'\\]*'|`[^`$\\]*`)$/;

/** Replace just the literal inside the opening call. Keep the quotes,
 * scale, instrument, pulse and the surrounding statements. */
function notesRange(text: string, from: number, prefix: string): CodeRange | null {
  const expr = text.slice(prefix.length);
  const chain = chainLinks(expr);
  const head = chain?.[0];
  if (!chain || !head || !["s", "sound", "n", "note", "chord"].includes(head.name)) return null;
  if ((head.name === "s" || head.name === "sound") && chain.some((c) => c.name === "n" || c.name === "note"))
    return null;
  if (!quoted.test(head.args)) return null;
  const open = /^\w+\s*\(\s*/.exec(expr)?.[0].length;
  if (open === undefined || !expr.startsWith(head.args, open)) return null;
  const at = from + prefix.length + open + 1;
  return { from: at, to: at + head.args.length - 2 };
}

function rest(code: string, label: string, text: string, from: number, prefix: string): PracticeStart | null {
  const spot = notesRange(text, from, prefix);
  if (!spot || !code.slice(spot.from, spot.to).replace(/[~\s]/g, "")) return null;
  return {
    label,
    code: `${code.slice(0, spot.from)}~${code.slice(spot.to)}`,
    range: { from: spot.from, to: spot.from + 1 },
  };
}

const trackHead = /^[\w$]+\s*:\s*/;
/** After any edit the original placeholder offsets are stale. A learner
 * can still return to their part by name, even after writing the backing.
 * Never guess between duplicate labels or a renamed declaration. */
export function practiceRange(code: string, label: string, section: boolean): CodeRange | null {
  const choices = section
    ? constDecls(code).filter((line) => line.name === label)
    : labelledLines(code).filter((line) => !line.muted && line.label === label);
  const match = choices[0];
  if (!match || choices.length !== 1) return null;
  const prefix = (section ? /^const\s+[\w$]+\s*=\s*/ : trackHead).exec(match.text)?.[0];
  return prefix ? notesRange(match.text, match.from, prefix) : null;
}

const safeTails = new Set([
  "s",
  "sound",
  "lpf",
  "hpf",
  "gain",
  "scale",
  "voicing",
  "room",
  "decay",
  "sustain",
  "release",
  "pan",
  "velocity",
  "delay",
  "clip",
  "legato",
  "anchor",
]);
function staysInTime(tail: string) {
  if (!tail.trim() || tail.trim() === ";") return true;
  const chain = chainLinks(`source()${tail}`);
  return !!chain && chain.slice(1).every((link) => safeTails.has(link.name));
}

// Unlike an arrangement slot this is the whole part, so its original rhythm
// (including struct and swing) can stay on the line. Never edit the constant.
const chordTails = new Set([...safeTails, "dict", "rootNotes", "struct", "swingBy"]);
function sharedChordStarts(code: string, lines: ReturnType<typeof labelledLines>): PracticeStart[] {
  if (lines.length < 2 || !code.includes("chord")) return [];
  const decls = constDecls(code);
  if (!decls.length) return [];
  const options: PracticeStart[] = [];
  for (const line of lines) {
    if (line.muted || lines.filter((l) => l.label === line.label).length !== 1) continue;
    const prefix = trackHead.exec(line.text)?.[0];
    if (!prefix) continue;
    const expr = line.text.slice(prefix.length);
    const open = /^chord\s*\(\s*/.exec(expr)?.[0];
    if (!open) continue;
    const chain = chainLinks(expr);
    const name = chain?.[0]?.args;
    if (!chain || !name || chain.slice(1).some((link) => !chordTails.has(link.name))) continue;
    const matches = decls.filter((d) => d.name === name);
    const source = matches[0];
    if (!source || matches.length !== 1 || source.to >= line.from) continue;
    const value = source.text
      .replace(/^const\s+[\w$]+\s*=\s*/, "")
      .replace(/;$/, "")
      .trim();
    if (!quoted.test(value) || !/[a-g]/i.test(value)) continue;
    const at = line.from + prefix.length + open.length;
    options.push({
      label: line.label,
      chordSource: name,
      code: `${code.slice(0, at)}"~"${code.slice(at + name.length)}`,
      range: { from: at + 1, to: at + 2 },
    });
  }
  return options.filter((p) => options.some((q) => p !== q && p.chordSource === q.chordSource));
}

interface Use {
  name: string;
  at: number;
  passage?: Passage;
}

/** Only accept direct, named slots belonging to a single audible track.
 * Extra consumers (including another const or an effect) make a rest ambiguous. */
function sectionStarts(code: string, lines: ReturnType<typeof labelledLines>) {
  const decls = constDecls(code);
  if (!decls.length || code.includes("${")) return [];
  const offsets = identifierOffsets(code);
  const starts: PracticeStart[] = [];
  for (const line of lines) {
    if (line.muted || lines.filter((l) => l.label === line.label).length > 1) continue;
    const prefix = trackHead.exec(line.text)?.[0];
    if (!prefix) continue;
    const body = line.text.slice(prefix.length);
    const uses: Use[] = [];
    let period = 0;
    const first = /^[\w$]+/.exec(body)?.[0];
    if (first === "arrange") {
      const chain = chainLinks(body);
      if (!chain || chain.some((link, i) => i > 0 && !safeTails.has(link.name))) continue;
      let fromBar = 0;
      for (const entry of entriesOf(line) ?? []) {
        if (entry.expr !== "silence" && /^[a-zA-Z_$][\w$]*$/.test(entry.expr)) {
          uses.push({ name: entry.expr, at: entry.from, passage: { fromBar, bars: entry.bars } });
        }
        fromBar += entry.bars;
      }
      if (fromBar > 256) continue;
      period = fromBar;
    } else if (first && staysInTime(body.slice(first.length))) {
      uses.push({ name: first, at: line.from + prefix.length });
    }
    for (const name of new Set(uses.map((u) => u.name))) {
      const decl = decls.find((d) => d.name === name);
      const sites = offsets.get(name);
      const slots = uses.filter((u) => u.name === name);
      if (
        !decl ||
        decl.to >= line.from ||
        !sites ||
        sites.length !== slots.length + 1 ||
        !slots.every(({ at }) => sites.includes(at))
      )
        continue;
      const intro = /^const\s+[\w$]+\s*=\s*/.exec(decl.text)?.[0];
      if (!intro) continue;
      const draft = rest(code, name, decl.text, decl.from, intro);
      if (!draft) continue;
      const passages = slots.flatMap((s) => (s.passage ? [s.passage] : []));
      draft.section = { track: line.label, passages, period };
      // A detached occurrence gets a fresh lowercase stem, retaining the
      // section suffix (melChorus → mel2Chorus) read by Oak's form lens.
      const root = /^[a-z][a-z0-9]*(?=[A-Z])/.exec(name)?.[0];
      if (root && passages.length > 1) {
        let n = 2;
        const copyName = () => `${root}${n}${name.slice(root.length)}`;
        while (offsets.has(copyName())) n++;
        const alias = copyName();
        const bodyAt = decl.from + intro.length;
        const value = draft.code.slice(bodyAt, draft.code.length - (code.length - decl.to));
        const start = `const ${alias} = `;
        const def = `${start}${value}\n`;
        const from = decl.from + start.length + draft.range.from - bodyAt;
        draft.copies = slots.flatMap((slot) =>
          slot.passage
            ? [
                {
                  label: alias,
                  code:
                    code.slice(0, decl.from) +
                    def +
                    code.slice(decl.from, slot.at) +
                    alias +
                    code.slice(slot.at + name.length),
                  range: { from, to: from + 1 },
                  section: { track: line.label, passages: [slot.passage], period },
                },
              ]
            : [],
        );
      }
      starts.push(draft);
    }
  }
  return starts;
}
export function practiceStarts(code: string, bpm: number, meter: MeterId): PracticeStart[] {
  const starts: PracticeStart[] = [];
  const lines = labelledLines(code);
  for (const line of lines) {
    if (line.muted) continue;
    const prefix = trackHead.exec(line.text)?.[0];
    if (!prefix) continue;
    const draft = rest(code, line.label, line.text, line.from, prefix);
    if (draft) starts.push(draft);
  }
  starts.push(...sectionStarts(code, lines));
  starts.push(...sharedChordStarts(code, lines));
  const tempo = tempoLine(tempoOfCode(code, meter) ?? bpm, meter);
  const empty = `${tempo}\n\n`;
  starts.push({ label: null, code: empty, range: { from: empty.length, to: empty.length } });
  return starts;
}
