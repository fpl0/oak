import { type CodeLine, chainLinks, constDecls, identifierOffsets, labelledLines } from "@oak/content-kit";
import { entriesOf } from "./finish-anyway.ts";

/** A small first arrangement. Only the opening returns by reference. In
 * the chosen part, the reply and ending are independently editable copies.
 * Other parts stay linked until the learner decides to change or mute them. */
const names = ["Call", "Reply", "Ending"] as const;
const order = ["Call", "Reply", "Call", "Ending"] as const;

const head = /^[a-zA-Z_$][\w$]*\s*:\s*/;
const expression = (line: CodeLine) => line.text.replace(head, "");
const simple = /^(?:note|n|s|sound|chord)\s*\(\s*(["'])([^"'\n]+)\1\s*\)/;

export function eightBarSources(code: string) {
  const active = labelledLines(code).filter((l) => !l.muted);
  if (!active.length || [...active, ...constDecls(code)].some((l) => /\barrange\s*\(/.test(l.text)))
    return [];
  return active.flatMap((line, index) => {
    const part = expression(line);
    if (!simple.test(part) || !chainLinks(part)) return [];
    const repeated = active.filter((l) => l.label === line.label).length > 1;
    return [
      {
        index,
        name:
          line.label === "$" ? `Part ${index + 1}` : line.label + (repeated ? ` (line ${index + 1})` : ""),
      },
    ];
  });
}

/** Select a single note, even in a bracket or alternate. Never select
 * the number after a duration, repeat or sample selector as a pitch. */
export function phraseSlots(text: string, origin: number) {
  const literal = simple.exec(text);
  const mini = literal?.[2];
  if (!literal || !mini) return null;
  const start = origin + literal[0].indexOf(literal[1] ?? '"') + 1;
  const slots = [...mini.matchAll(/(?:^|[\s[<,])([a-zA-Z0-9#_-]+)(?=$|[\s\]>,@*!?:/])/g)];
  const choices = slots.flatMap((target) => {
    const token = target[1];
    if (!token || token === "_") return [];
    const from = start + target.index + target[0].length - token.length;
    return [{ from, to: from + token.length }];
  });
  return { choices, literal: { from: start, to: start + mini.length } };
}
function mark(text: string, origin: number) {
  const tokens = phraseSlots(text, origin);
  return tokens ? (tokens.choices.at(-1) ?? tokens.literal) : null;
}

function readPhrase(decls: ReturnType<typeof constDecls>) {
  return (name: string) => {
    const decl = decls.find((d) => d.name === name);
    if (!decl) return null;
    const expr = decl.text.replace(/^const\s+\w+\s*=\s*/, "");
    const range = mark(expr, decl.to - expr.length);
    return range ? { ...range, name, expr, decl } : null;
  };
}

/** An opening of four full bars needs a second four, with no mid-phrase cut. */
export function fourBarPart(code: string, callName?: string) {
  if (!code.includes("arrange")) return null;
  const read = readPhrase(constDecls(code));
  for (const line of labelledLines(code)) {
    if (line.muted) continue;
    const entries = entriesOf(line);
    if (entries?.length !== 2 || entries.some((e) => e.bars !== 4)) continue;
    const a = entries[0],
      b = entries[1];
    if (!a || !b || !/^[a-z][a-z0-9]*Call$/.test(a.expr) || b.expr !== a.expr.replace(/Call$/, "Reply"))
      continue;
    if (callName && a.expr !== callName) continue;
    const call = read(a.expr),
      reply = read(b.expr);
    if (call && reply) return { call, reply, length: 4 as const };
  }
  return null;
}

/** The learner may indent or wrap the arrangement, or write a new return.
 * Read its actual sections rather than matching the text Oak printed. */
export function phrasePart(code: string, callName?: string) {
  if (!code.includes("arrange")) return null;
  const decls = constDecls(code);
  const tracks = labelledLines(code)
    .filter((line) => !line.muted)
    .map(entriesOf);
  for (const sections of tracks) {
    if (sections?.length !== 4 || sections.some((s) => s.bars !== 2)) continue;
    const [opening, response, again, finish] = sections;
    if (!opening || !response || !again || !finish) continue;
    if (callName && opening.expr !== callName) continue;
    const stem = /^([a-z][a-z0-9]*)Call$/.exec(opening.expr)?.[1];
    if (!stem || response.expr !== `${stem}Reply` || finish.expr !== `${stem}Ending`) continue;
    const read = readPhrase(decls);
    const call = read(opening.expr),
      reply = read(response.expr),
      ending = read(finish.expr);
    if (!call || !reply || !ending) continue;
    const returning = again.expr === call.name ? call : read(again.expr);
    const shared = again.expr === call.name;
    let variation = `${call.name}2`;
    for (let i = 3; decls.some((d) => d.name === variation); i++) variation = call.name + i;
    const otherCall = tracks.some(
      (t) => t !== sections && /^[a-z][a-z0-9]*Call\d*$/.test(t?.[2]?.expr ?? ""),
    );
    const conflict = otherCall && returning && !shared && !/^[a-z][a-z0-9]*Call\d+$/.test(returning.name);
    return { length: 2 as const, call, reply, ending, returning, shared, again, variation, conflict };
  }
  return null;
}

/** Give just this part its own editable return. A numbered Call keeps
 * the section name consistent with the band. The original still opens it. */
export function varyReturn(code: string, callName?: string) {
  const piece = phrasePart(code, callName);
  if (!piece?.shared) return null;
  const { call, variation, again, ending } = piece;
  const before = ending.decl.from;
  if (call.decl.to > before || before >= again.from) return null;
  const next = `${code.slice(0, before)}const ${variation} = ${call.expr}\n${code.slice(before, again.from)}${variation}${code.slice(again.to)}`;
  const selection = phrasePart(next, call.name)?.returning;
  return selection ? { code: next, selection } : null;
}

/** Other players in a grown piece start with aliases to their opening
 * pattern. Offer only the direct aliases Oak understands. An extra use,
 * a custom transformation or a shared definition is left to the author. */
export function arrangedParts(code: string, bars: 2 | 4) {
  if (!code.includes("arrange")) return [];
  const decls = constDecls(code);
  const read = readPhrase(decls);
  const uses = identifierOffsets(code);
  const lines = labelledLines(code).filter((line) => !line.muted);
  return lines.flatMap((line, index) => {
    const sections = entriesOf(line);
    if (sections?.length !== 8 / bars || sections.some((s) => s.bars !== bars)) return [];
    const call = read(sections[0]?.expr ?? "");
    if (!call || !/^[a-z][a-z0-9]*Call$/.test(call.name)) return [];
    const links = [];
    for (const pos of bars === 4 ? [1] : [1, 3]) {
      const expected = call.name.replace(/Call$/, pos === 1 ? "Reply" : "Ending");
      const entry = sections[pos];
      if (!entry || entry.expr !== expected) return [];
      if (read(expected)) continue;
      const decl = decls.find((d) => d.name === expected);
      if (!decl || decl.text.replace(/^const\s+\w+\s*=\s*/, "") !== call.name) return [];
      if (uses.get(expected)?.length !== 2) return [];
      links.push({ name: expected, from: decl.to - call.name.length, to: decl.to });
    }
    const repeated = lines.filter((l) => l.label === line.label).length > 1;
    const name =
      line.label === "$" ? `Part ${index + 1}` : line.label + (repeated ? ` (line ${index + 1})` : "");
    return [{ name, call, links }];
  });
}

/** Detach just the linked reply/ending of one player, in a single undo.
 * Keep any notes the author has already written in the other sections. */
export function separatePart(code: string, bars: 2 | 4, callName: string) {
  const part = arrangedParts(code, bars).find((p) => p.call.name === callName);
  if (!part?.links.length) return null;
  let next = code;
  for (const link of [...part.links].sort((a, b) => b.from - a.from))
    next = next.slice(0, link.from) + part.call.expr + next.slice(link.to);
  const edit = bars === 4 ? fourBarPart(next, callName) : phrasePart(next, callName);
  if (!edit) return null;
  const target = part.links.some((link) => link.name === edit.reply.name) ? "reply" : "ending";
  return { code: next, edit, target } as const;
}

function arrange(code: string, index: number, bars: 2 | 4) {
  if (!eightBarSources(code).some((o) => o.index === index)) return null;
  const active = labelledLines(code).filter((l) => !l.muted);
  const taken = new Set(constDecls(code).map((d) => d.name));
  const parts = active.map((line, i) => {
    const clean = line.label.toLowerCase().replace(/[^a-z0-9]/g, "");
    const base = /^[a-z]/.test(clean) ? clean : "part";
    let stem = base;
    for (let n = 2; names.some((name) => taken.has(stem + name)); n++) stem = base + n;
    for (const name of names) taken.add(stem + name);
    const expr = expression(line);
    const alias = `${stem}Call`;
    // Keep an end-of-line comment with the opening it describes.
    const comment = /^[ \t]*;?[ \t]*\/\/[^\n]*/.exec(code.slice(line.to))?.[0] ?? "";
    const declarations = names
      .filter((name) => bars === 2 || name !== "Ending")
      .map(
        (name) =>
          `const ${stem}${name} = ${name === "Call" || i === index ? expr : alias}${name === "Call" ? comment : ""}`,
      )
      .join("\n");
    const sequence = bars === 2 ? order : order.slice(0, 2);
    const track = `${line.label}: arrange(${sequence.map((name) => `[${bars}, ${stem}${name}]`).join(", ")})`;
    return { line: { ...line, to: line.to + comment.length }, declarations, track };
  });
  let draft = code;
  for (const { line, declarations } of [...parts].reverse())
    draft = draft.slice(0, line.from) + declarations + draft.slice(line.to);
  const next = `${draft.trimEnd()}\n\n${parts.map((p) => p.track).join("\n")}\n`;
  return next;
}
export function fourBarAnswer(code: string, index: number) {
  const next = arrange(code, index, 4);
  if (!next) return null;
  const edit = fourBarPart(next);
  return edit ? { code: next, edit, target: "reply" as const } : null;
}
export function eightBars(code: string, index: number) {
  const next = arrange(code, index, 2);
  if (!next) return null;
  const edit = phrasePart(next);
  return edit ? { code: next, edit, target: "reply" as const } : null;
}
