import { SCHEMAS } from "@oak/theory";
import { distinctTheoryTags } from "../lib/theory-tags.ts";

const names = new Set(SCHEMAS.map((s) => s.title.replace(/\s*\(.*$/, "")));
const list = new Intl.ListFormat("en");
type Place = { tag: string; chords: string; span: string; from: number };

/** Read only the two forms produced by progressionLabel. A location can be
 * known even when a release has no chord slots or the match spans a long form. */
export function linerTags(items: readonly string[]): string[] {
  const tags = distinctTheoryTags(items);
  const groups = new Map<string, Place[]>();
  for (const tag of tags) {
    const m = /^(.+?)(?: · (\S+–\S+))? \((?:bar (\d+)|bars (\d+)–(\d+))\)$/.exec(tag);
    if (!m?.[1] || !names.has(m[1])) continue;
    const from = Number(m[3] ?? m[4]);
    if (from < 1 || (m[5] && Number(m[5]) <= from)) continue;
    const span = m[5] ? `${from}–${m[5]}` : String(from);
    const group = groups.get(m[1]) ?? [];
    group.push({ tag, chords: m[2] ?? "", span, from });
    groups.set(m[1], group);
  }

  const replacements = new Map<string, string>();
  for (const [name, places] of groups) {
    // Keep a lone match as written. Even one concrete discovery can
    // stand in for the plain skill name in the list.
    const alias = name === "Turnaround" ? "Turnarounds" : name;
    if (places.length < 2) {
      replacements.set(alias, "");
      continue;
    }
    // Rotations can sound different. Share chord symbols only between exact
    // matches, never infer them for other locations in the same family.
    const variants = new Map<string, string[]>();
    for (const { tag, chords, span } of places.sort((a, b) => a.from - b.from)) {
      const spans = variants.get(chords) ?? [];
      spans.push(span);
      variants.set(chords, spans);
      replacements.set(tag, "");
    }
    const locations = Array.from(variants, ([chords, spans]) => {
      const unit = spans.length === 1 && !spans[0]?.includes("–") ? "bar" : "bars";
      return `${unit} ${list.format(spans)}${chords ? ` with ${chords}` : ""}`;
    });
    // The earned skill can appear before its concrete examples.
    const first = tags.find((tag) => tag === alias || places.some((p) => p.tag === tag));
    if (first) replacements.set(first, `${name} (${locations.join(", ")})`);
    if (first !== alias) replacements.set(alias, "");
  }
  return tags.map((tag) => replacements.get(tag) ?? tag).filter(Boolean);
}

const prefix = "Theory used: ";

/** Display an older release without changing the saved markdown or edit field.
 * Only fold a generated list following the standard facts, and only if its
 * entries are backed by that version's own saved tags. */
export function displayLiner(text: string, saved: readonly string[]) {
  const tags = linerTags(saved);
  const blocks = text.split("\n\n");
  const index = blocks.findIndex(
    (b, i) =>
      b.startsWith(prefix) &&
      b.endsWith(".") &&
      /(?:^|: )\d+ bars? of \d+\/\d+i?(?: at \d+ BPM)?(?: in .+)?\.$/.test(blocks[i - 1] ?? ""),
  );
  const block = blocks[index];
  if (!block) return { text, additional: tags };
  const labels = block.slice(prefix.length, -1).split("; ");
  // The old generator appended tags in order, cutting from the end to
  // make room for the learner. Avoid interpreting custom prose or edits.
  if (!labels.every((tag, i) => tag === saved[i]))
    return { text, additional: tags.filter((tag) => !labels.includes(tag)) };
  const shown = linerTags(labels);
  blocks[index] = `${prefix}${shown.join("; ")}.`;
  return { text: blocks.join("\n\n"), additional: linerTags(saved.slice(labels.length)) };
}
