// Match saved parts to their starting versions without running any sketch on the server.
import {
  type CodeLine,
  chainLinks,
  labelledLines,
  R,
  roleOfLabel,
  scrapCode,
  studioStarter,
} from "@oak/content-kit";
import { sectionsFromAst } from "@oak/grader";
import { METERS } from "@oak/theory";
import type { HabitDefaults, HabitItem } from "./habits-core.ts";

/** Read literal contents only; a const or computed argument is never executed. */
function literal(args: string): string | null {
  const match = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')$/s.exec(args.trim());
  const contents = match?.[1] ?? match?.[2];
  if (contents === undefined) return null;
  return contents.replace(/\\(u\{[\da-f]+\}|u[\da-f]{4}|x[\da-f]{2}|\r\n|[\s\S])/gi, (_, escaped: string) => {
    if (escaped.startsWith("u{") || /^u[\da-f]{4}$/i.test(escaped) || /^x[\da-f]{2}$/i.test(escaped)) {
      const hex = escaped.startsWith("u{") ? escaped.slice(2, -1) : escaped.slice(1);
      const point = Number.parseInt(hex, 16);
      return point <= 0x10ffff ? String.fromCodePoint(point) : `\\${escaped}`;
    }
    const escapes: Record<string, string> = {
      n: "\n",
      r: "\r",
      t: "\t",
      b: "\b",
      f: "\f",
      v: "\v",
      "0": "\0",
      "\n": "",
      "\r": "",
      "\r\n": "",
    };
    return escapes[escaped] ?? escaped;
  });
}

function part(code: string, line: CodeLine) {
  const expr = line.text.slice(line.text.indexOf(":") + 1).trim();
  const links = chainLinks(expr)?.map(({ name, args }) => ({
    name: name === "sound" ? "s" : name,
    // Keep literal and computed arguments distinct, including s("beat") vs s(beat).
    raw: literal(args)?.trim().replace(/\s+/g, " ") ?? null,
    args,
  }));
  const silent = links?.some(
    ({ name, raw, args }, index) =>
      (name === "gain" && Number(args) === 0) ||
      ((index === 0 || name === "note" || name === "n" || name === "struct") &&
        raw !== null &&
        /^[~\s]+$/.test(raw)),
  );
  const signature = JSON.stringify(
    links?.map(({ name, args, raw }) => [
      name,
      raw,
      raw !== null ? null : /^\d*\.\d+$/.test(args) ? Number(args) : args,
    ]) ?? expr,
  );
  return { label: line.label, role: roleOfLabel(line.label), silent, links, signature, code, line };
}
type Part = ReturnType<typeof part>;
const parts = (code: string) => labelledLines(code).map((line) => part(code, line));
const starters = Object.values(METERS).flatMap((spec) => {
  const { melody, beat } = studioStarter(spec);
  return parts(`${melody}\n${beat}`);
});

// A const edit can change the music while the labelled line stays identical.
function dependencies(p: Part) {
  if (!p.code.includes("const")) return "";
  return scrapCode(p.code, p.line)?.slice(0, -p.line.text.length) ?? "";
}

function formOf(score: readonly Part[]) {
  // Parse only sounding statements. A silent arranged layer, a comment
  // or an unused const cannot make a one-part loop into sections.
  const arranged = sectionsFromAst(score.map((p) => p.line.text).join("\n"));
  if (!arranged) return "loop";
  if ("sections" in arranged && arranged.sections.length > 1) return "sections";
  return null;
}

// A blank can acquire the guided lines after v1. The last-note exercise
// leaves the rest of the piano phrase intact. A gain or bank edit by
// itself also leaves Oak's supplied drum rhythm in place.
function guidedBase(p: Part, item: HabitItem) {
  const head = p.links?.[0];
  const plan = studioStarter(METERS[item.meter ?? "4/4"]);
  if (p.label === "drums" && head?.name === "s" && head.raw && p.links?.some((l) => l.name === "gain"))
    return starters.find(
      (s) => s.label === "drums" && s.links?.[0]?.raw === head.raw && s.line.text === plan.beat,
    );
  if (p.label !== "mel" || head?.name !== "note") return;
  const phrase = head.raw?.split(" ");
  const notes = plan.notes.split(" ");
  if (
    head.raw === plan.notes ||
    (phrase?.length === notes.length &&
      notes.slice(0, -1).every((n, i) => n === phrase[i]) &&
      p.links?.some((l) => l.name === "s" && l.raw === "piano"))
  )
    return starters.find((s) => s.line.text === plan.melody);
}

export function habitParts(item: HabitItem, defaults: HabitDefaults) {
  const { start } = item;
  const supplied = [...starters, ...parts(defaults.lines.join("\n"))];
  const known = (p: Part) => supplied.find((s) => p.signature === s.signature);
  const original = start ? parts(start.code).filter((p) => start.supplied || !!known(p)) : [];
  const entrances = item.analysis?.entrances;
  const heard = entrances && new Set(entrances.map((e) => e.track));
  const audible = parts(item.code).filter((p) => !p.line.muted && (heard ? heard.has(p.label) : !p.silent));
  const current = audible.map((p) => {
    const exact =
      known(p) ?? original.find((s) => p.signature === s.signature && dependencies(p) === dependencies(s));
    const baseline = exact ?? original.find((s) => s.label === p.label) ?? guidedBase(p, item);
    return { ...p, changed: !exact, baseline };
  });
  const choices = current.filter((p) => p.changed);
  const inherited = current.some((p) => p.baseline && !p.baseline.silent);
  const pitchedSeed = current.some((p) => p.role !== "drums" && p.baseline && !p.baseline.silent);
  const seed = start && (start.supplied || original.some((p) => !p.silent)) ? start : undefined;

  // A list of labels is not a timeline. If the save has no measured onsets,
  // keep only an unambiguous single part. A tie across roles has no leader.
  let first = null;
  let opening = current.length === 1 ? current : [];
  if (entrances?.length) {
    const at = entrances.reduce((a, b) => (R.cmp(a.onset, b.onset) <= 0 ? a : b)).onset;
    const tracks = entrances.filter((e) => R.cmp(e.onset, at) === 0);
    opening = current.filter((p) => tracks.some((t) => p.label === t.track));
    if (tracks.length !== opening.length) opening = [];
  }
  const role = opening[0]?.role;
  if (role && role !== "other" && opening.every((p) => p.role === role && (!p.baseline || p.baseline.silent)))
    first = role;
  const form = choices.length ? formOf(current) : null;
  const priorForm = seed
    ? formOf(original.filter((p) => !p.line.muted && !p.silent))
    : inherited
      ? "loop"
      : null;
  return { choices, first, form: form === priorForm ? null : form, pitchedSeed, seed };
}
