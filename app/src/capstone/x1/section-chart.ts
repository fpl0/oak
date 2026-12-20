// An eight-bar changes check edits just the notes the chosen slot of the
// learner's chords track actually plays. The form labels alone don't say
// whether a later A has a different turnaround.
import { type Identifier, type Node, parse } from "acorn";
import { chartCells, chartLine } from "../../transcribe/chart-expression.ts";
import type { FormSection } from "../../transcribe/form-map.ts";

export interface SectionChart {
  chart: string[];
  name: string | null;
  linked: number[];
  write(next: readonly string[]): string;
  separate: (() => string) | null;
}

function pattern(cells: readonly string[]) {
  const values = cells.map((cell) => {
    const pair = cell.trim().split(/\s+/);
    return pair.length > 1 ? `[${pair.join(" ")}]` : pair[0] || "~";
  });
  return `<${values.join(" ")}>`;
}

export function sectionPattern(
  code: string,
  sections: readonly FormSection[],
  index: number,
  pickup: boolean,
  track: "chords" | "mel" | "bass",
) {
  const section = sections[index];
  if (!section) return null;
  let program: ReturnType<typeof parse>;
  try {
    program = parse(code, { ecmaVersion: "latest" });
  } catch {
    return null;
  }
  const lines = program.body.filter((s) => s.type === "LabeledStatement" && s.label.name === track);
  const line = lines[0];
  if (lines.length !== 1 || line?.type !== "LabeledStatement" || line.body.type !== "ExpressionStatement")
    return null;
  const expression = line.body.expression;
  let part: Node = expression;
  let first = section.from - 1 + Number(pickup);
  let length = sections.reduce((total, s) => total + s.bars, Number(pickup));
  let linked: number[] = [];
  let name: string | null = null;
  let separate: (() => string) | null = null;
  if (
    expression.type === "CallExpression" &&
    expression.callee.type === "Identifier" &&
    expression.callee.name === "arrange"
  ) {
    const slots = expression.arguments;
    if (slots.length !== sections.length + Number(pickup)) return null;
    const refs: Identifier[] = [];
    for (const [i, slot] of slots.entries()) {
      if (slot.type !== "ArrayExpression" || slot.elements.length !== 2) return null;
      const [bars, ref] = slot.elements;
      if (bars?.type !== "Literal" || ref?.type !== "Identifier") return null;
      if (pickup && !i) {
        if (bars.value !== 1 || (ref.name !== "silence" && !(track === "mel" && ref.name === "melPickup")))
          return null;
        continue;
      }
      if (bars.value !== sections[i - Number(pickup)]?.bars) return null;
      refs.push(ref);
    }
    const target = refs[index];
    if (!target?.name.startsWith(track) || !/^[A-Z][A-Za-z0-9]*$/.test(target.name.slice(track.length)))
      return null;
    const declaration = program.body.find(
      (node) =>
        node.type === "VariableDeclaration" &&
        node.kind === "const" &&
        node.declarations.length === 1 &&
        node.declarations[0]?.id.type === "Identifier" &&
        node.declarations[0].id.name === target.name,
    );
    if (declaration?.type !== "VariableDeclaration" || declaration.end > line.start) return null;
    const init = declaration.declarations[0]?.init;
    if (!init) return null;
    name = target.name;
    part = init;
    first = 0;
    length = section.bars;
    linked = refs.flatMap((ref, i) => (ref.name === target.name && i !== index ? [i] : []));
    if (linked.some((i) => sections[i]?.bars !== section.bars)) return null;
    if (linked.length) {
      // Suffix digits preserve section identity for arrangement analysis.
      const base = target.name.replace(/\d+$/, "");
      let suffix = 2;
      while (new RegExp(`\\b${base}${suffix}\\b`).test(code)) suffix++;
      const copy = base + suffix;
      separate = () =>
        code.slice(0, declaration.start) +
        "const " +
        copy +
        " = " +
        code.slice(init.start, init.end) +
        "\n" +
        code.slice(declaration.start, target.start) +
        copy +
        code.slice(target.end);
    }
  }
  return { name, linked, separate, part, first, length, section };
}

export function sectionChart(
  code: string,
  sections: readonly FormSection[],
  index: number,
  pickup: boolean,
): SectionChart | null {
  const patternSource = sectionPattern(code, sections, index, pickup, "chords");
  if (!patternSource) return null;
  const { name, linked, separate, part, first, length, section } = patternSource;
  const body = code.slice(part.start, part.end);
  const cells = chartCells(body, length, true);
  if (!cells || (pickup && first > 0 && cells[0])) return null;
  const chart = cells.slice(first, first + section.bars);
  if (chart.length !== section.bars) return null;
  return {
    chart,
    name,
    linked,
    separate,
    write(next) {
      if (next.length !== section.bars) return code;
      const updated = [...cells];
      updated.splice(first, section.bars, ...next);
      const value = chartLine(body, pattern(updated));
      if (!chartCells(value, length, true)) return code;
      return code.slice(0, part.start) + value + code.slice(part.end);
    },
  };
}
