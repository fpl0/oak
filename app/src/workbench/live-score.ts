// The little score under Studio uses the same event locations and harmony
// as the roll. Never offer an edit against the previous draft's offsets.
import { type CodeRange, type KeySpec, labelledLines, lineAt } from "@oak/content-kit";
import { stripComments } from "@oak/strudel/sounds-in";
import { keyFromScaleCtx, noteToMidi, parseScaleName, scalePcs, spellMidi, stepToMidi } from "@oak/theory";
import { callOf, overlaps } from "./code-roles.ts";
import { keyAtCycle, type ViewEvent, type WorkbenchModel } from "./model.ts";
import { chordToneOf } from "./music.ts";

export function cursorPart(
  code: string,
  range: CodeRange,
  model: WorkbenchModel | null,
  bar?: number | null,
) {
  const valid = model?.code === code ? model : null;
  const line = lineAt(code, range.from);
  const matches = (e: ViewEvent) => !e.band && e.primary.some((r) => overlaps(r, range));
  const event =
    (bar != null && valid?.events.find((e) => Math.floor(e.onset) === bar && matches(e))) ||
    valid?.events.find(matches);
  const label = line?.label;
  const anon = label?.includes("$")
    ? labelledLines(code).filter((l) => l.label.includes("$") && !l.muted && l.from < (line?.from ?? 0))
        .length
    : null;
  const track =
    event?.track ??
    (anon !== null ? label + String(anon) : label) ??
    valid?.events.find((e) => !e.band)?.track;
  const events = valid?.events.filter((e) => !e.band && e.track === track) ?? [];
  const hit = event ?? events.find((e) => e.locs.some((r) => overlaps(r, range)));
  return { line, track, events, hit, bar: Math.max(0, Math.floor(hit?.onset ?? 0)) };
}

// Limit edits to one named pitch, scale step, sound, or rest. A partial
// text selection is for listening and normal text editing.
export function atomAt(code: string, range: CodeRange) {
  const pos = range.from;
  const fn = callOf(stripComments(code), pos);
  if (!fn || !["note", "n", "s", "sound"].includes(fn)) return null;
  let from = pos,
    to = pos;
  while (from > 0 && /[\w#~-]/.test(code[from - 1] ?? "")) from--;
  while (to < code.length && /[\w#~-]/.test(code[to] ?? "")) to++;
  if (!/[\s"'`[<,]/.test(code[from - 1] ?? "") || !/[\s"'`\]>,*@!?/]/.test(code[to] ?? "")) return null;
  if (range.to > pos && (pos !== from || range.to !== to)) return null;
  return { from, to, fn, text: code.slice(from, to) };
}

export function pitchChoices(
  code: string,
  range: CodeRange,
  model: WorkbenchModel | null,
  defaultKey: KeySpec | null,
  part = cursorPart(code, range, model),
) {
  const atom = atomAt(code, range);
  if (!atom || (atom.fn !== "note" && atom.fn !== "n")) return null;
  const { line, hit } = part;
  const score = model?.code === code ? model : null;
  const cycle = hit?.onset ?? 0;
  const rawScale =
    hit?.nScale ??
    /\.scale\(\s*["'`]([^"'`]+)["'`]/.exec(
      line?.text ?? code.split("\n").find((l) => l.includes(".scale(")) ?? "",
    )?.[1];
  const scale = rawScale ? parseScaleName(rawScale.trim().replaceAll(" ", ":")) : null;
  const key =
    (rawScale ? keyFromScaleCtx(rawScale) : null) ??
    (score && keyAtCycle(score.keySpans, cycle)) ??
    score?.key ??
    defaultKey;
  const steps = atom.fn === "n";
  if (!key || (steps && !scale)) return null;
  const chord = score?.harmony?.regions.find((r) => r.from <= cycle && cycle < r.to)?.symbol;
  const pcs = scalePcs(key);
  const ref = noteToMidi(atom.text) ?? hit?.midi ?? 60;
  const tonic = pcs[0] ?? 0;
  const low = tonic + 12 * Math.floor((ref - tonic) / 12);
  const index = /^-?\d+$/.test(atom.text) ? Number(atom.text) : 0;
  const base = Math.floor(index / pcs.length) * pcs.length;
  const options = pcs.flatMap((pc, i) => {
    const midi = steps && scale ? stepToMidi(base + i, scale) : low + ((pc - tonic + 12) % 12);
    if (midi < 0 || midi > 127 || !Number.isFinite(midi)) return [];
    const name = spellMidi(midi, { key }).name;
    const label = steps ? String(base + i) : /^[A-G]/.test(atom.text) ? name : name.toLowerCase();
    const tone = chord ? chordToneOf(midi, chord) : null;
    const detail = [steps ? name : null, tone ? `${chord} · ${tone}` : `${key.tonic} ${key.mode}`]
      .filter(Boolean)
      .join("  ");
    const info = tone
      ? `${name} belongs to the ${chord} chord here.`
      : `${name} is in ${key.tonic} ${key.mode}.`;
    return [{ label, name, detail, info, boost: tone ? 10 : 0 }];
  });
  return { range: { from: atom.from, to: atom.to }, key, chord, options };
}

export function rhythmChoices(
  code: string,
  range: CodeRange,
  unlocked: ReadonlySet<string>,
  hit?: ViewEvent,
) {
  const atom = atomAt(code, range);
  if (!atom?.text || atom.text === "~" || /[*@!?/]/.test(code[atom.to] ?? "")) return [];
  const x = atom.text;
  const edits = [];
  if (unlocked.has("tb.mini.repeat") && (!hit || hit.end - hit.onset >= 1 / 16))
    edits.push({ name: "Double", text: `${x}*2` });
  if (unlocked.has("tb.mini.rest")) {
    if (unlocked.has("tb.mini.sub") && (!hit || hit.end - hit.onset >= 1 / 8))
      edits.push({ name: "Offbeat", text: `[~ ${x}]` });
    if (unlocked.has("tb.mini.alt")) edits.push({ name: "Alternate", text: `<${x} ~>` });
    edits.push({ name: "Rest", text: "~" });
  }
  return edits;
}

/** One control per simultaneous attack (a chord is a single click). */
export function barHits(events: ViewEvent[], bar: number) {
  const grouped = new Map<number, ViewEvent[]>();
  for (const e of events) {
    if (e.onset < bar || e.onset >= bar + 1) continue;
    const group = grouped.get(e.onset) ?? [];
    group.push(e);
    grouped.set(e.onset, group);
  }
  const attacks = [...grouped.keys()].sort((a, b) => a - b);
  return attacks.map((at, i) => {
    const group = grouped.get(at) as ViewEvent[];
    const e = group[0] as ViewEvent;
    const end = Math.min(attacks[i + 1] ?? bar + 1, Math.max(...group.map((n) => n.end)));
    return { start: at - bar, span: end - at, e, group };
  });
}

/** Source order can differ from play order. Keep the span inside one literal. */
export function barPhrase(code: string, hits: ReturnType<typeof barHits>): CodeRange | null {
  const locations = hits.flatMap((h) => h.group.flatMap((e) => (e.midi === null ? [] : e.primary)));
  if (locations.length < 2) return null;
  const first = locations.reduce((a, b) => (a.from < b.from ? a : b));
  const last = locations.reduce((a, b) => (a.to > b.to ? a : b));
  if (first.from === last.from || /["'`]/.test(code.slice(first.from, last.to))) return null;
  const role = callOf(code, first.from);
  return role === "note" || role === "n" ? { from: first.from, to: last.to } : null;
}
