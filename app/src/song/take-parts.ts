// A take claims whole rows in a section, including rows it leaves silent. The saved labels say which
// lines actually played. Drum lines can share rows, and a clap or rim can stand in for a snare.
// Read only the saved lines and their own constants, without ever executing a learner's sketch.
import {
  type CellKey,
  cellKey,
  drumPartsOfSound,
  labelledLines,
  type SongPartId,
  type SongSectionId,
  scrapCode,
  type UnitSongDef,
  type UnitSongTake,
} from "@oak/api";
import { chainLinks, constDecls } from "@oak/content-kit";
import { parseMini } from "@oak/drills";
import { arrangeCalls, playedSpans, sourceSectionsOf, stripComments } from "@oak/strudel/song-compose";

type SavedLines = Pick<UnitSongTake, "labels" | "code">;

export interface TakeParts {
  /** The part(s) each saved line belongs to. A null entry is an unresolved shared line. */
  lines: Map<string, Set<SongPartId> | null>;
  /** Unknown for unanalysed takes or an unresolved shared line. */
  played: Set<SongPartId> | null;
  /** Rows that play elsewhere but explicitly sit this section out. */
  rests: ReadonlySet<CellKey>;
  /** Plain names for drum sounds in the snare row, in the order they appear in the code. */
  sounds: Map<SongPartId, string[]>;
}

const snareSounds = new Map([
  ["sd", "snare"],
  ["cp", "clap"],
  ["rim", "rim"],
]);

// Ask the playback composer which slot of an arrange() actually fills each song section.
// In particular, three written choruses can include just one named Chorus2 (the final lift).
function placementOf(def: UnitSongDef, code: string) {
  const sections = sourceSectionsOf(code);
  if (!sections) return null;
  const slots = new Map<SongSectionId, { index: number; from: number; to: number }>();
  for (const { id } of def.sections) {
    const span = playedSpans(def, new Set([id]), sections)[0];
    if (!span) continue;
    const [from, to] = span;
    const index = sections.findIndex((s) => s.startBar === from);
    if (index >= 0) slots.set(id, { index, from, to });
  }
  return { sections, slots };
}

/** For a saved sketch, start where its own arrangement plays. A numbered return
 * (such as the lifted chorus of U17.L02) can be far beyond the first passage. */
export function listeningSections(def: UnitSongDef, ids: SongSectionId[], code: string) {
  const placement = placementOf(def, code);
  if (!placement) return ids;
  const filled = ids.filter((id) => placement.slots.has(id));
  const variation = filled.find((id) => {
    const index = placement.slots.get(id)?.index;
    return index !== undefined && (placement.sections[index]?.variant ?? 0) > 1;
  });
  return variation ? [variation] : filled;
}

const keepsRests = new Set([
  "scale",
  "s",
  "sound",
  "gain",
  "velocity",
  "pan",
  "room",
  "lpf",
  "hpf",
  "bank",
  "transpose",
  "voicing",
  "mask",
]);

/** Some players use a single alternating pattern alongside the arrange() lines.
 * The outer < > counts bars of the source. A stack is quiet only when all its
 * notes rest. Limit repetition and skip computed, layered or retimed patterns. */
function quietBars(arg: string, mask = false): boolean[] | null {
  const text = /^(["'`])(<[\w\s#.:,~!@[\]-]+>)\1$/.exec(arg)?.[2];
  if (!text || text.length > 1024 || /[!@]\d{4}|[!@]\d*[.!@]|\]!/.test(text)) return null;
  // A zero in n() is a pitch. Only a binary mask uses it to switch a part off.
  if (mask ? !/^<[!@\s\d]+>$/.test(text) : !text.includes("~")) return null;
  const silent = (node: ReturnType<typeof parseMini>): boolean =>
    node.t === "rest" ||
    (mask && node.t === "atom" && node.v === "0") ||
    ((node.t === "seq" || node.t === "stack") && node.items.every(silent));
  try {
    const pattern = parseMini(text);
    const bars = pattern.t === "seq" && pattern.items.length === 1 ? pattern.items[0] : null;
    if (bars?.t !== "alt" || bars.items.length > 256) return null;
    const rests: boolean[] = [];
    for (const [i, node] of bars.items.entries()) {
      if (mask && (node.t !== "atom" || (node.v !== "1" && node.v !== "0"))) return null;
      const count = bars.w?.[i] ?? 1;
      if (rests.length + count > 256) return null;
      const rest = silent(node);
      for (let b = 0; b < count; b++) rests.push(rest);
    }
    return rests.length ? rests : null;
  } catch {
    return null;
  }
}

/** Only infer a rest when every line on this row sits out the whole span the
 * composer uses. A four-bar passage can play twice in an eight-bar chorus. */
function arrangedRests(def: UnitSongDef, code: string, lines: TakeParts["lines"]) {
  const rests = new Set<CellKey>();
  if (!code.includes("silence") && !code.includes("~") && !code.includes(".mask")) return rests;
  const placement = placementOf(def, code);
  if (!placement) return rests;
  const constants = new Map(
    constDecls(code).map(({ name, text }) => [
      name,
      stripComments(text)
        .replace(/^\s*const\s+[\w$]+\s*=\s*/, "")
        .replace(/;\s*$/, "")
        .trim(),
    ]),
  );
  const quiet = new Map<string, Set<SongSectionId>>();
  let anonymous = 0;
  for (const line of labelledLines(code)) {
    if (line.muted) continue;
    const label = line.label.includes("$") ? `${line.label}${anonymous++}` : line.label;
    const text = stripComments(line.text).replace(/^\s*[\w$]+\s*:\s*/, "");
    const chain = chainLinks(text);
    const head = chain?.[0];
    if (!chain || !head || chain.slice(1).some((link) => !keepsRests.has(link.name))) continue;
    const out = new Set<SongSectionId>();
    const patterns: boolean[][] = [];
    if (head.name === "arrange") {
      const slots = arrangeCalls(text)[0]?.sections;
      for (const [id, { index }] of placement.slots) if (slots?.[index]?.ident === "silence") out.add(id);
    } else if (["note", "n", "s", "sound", "chord"].includes(head.name)) {
      const pattern = quietBars(constants.get(head.args) ?? head.args);
      if (pattern) patterns.push(pattern);
    }
    for (const link of chain.slice(1)) {
      if (link.name !== "mask") continue;
      const gate = quietBars(constants.get(link.args) ?? link.args, true);
      if (gate) patterns.push(gate);
    }
    if (patterns.length) {
      for (const [id, { from, to }] of placement.slots) {
        if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || to <= from || to - from > 256)
          continue;
        let b = from;
        while (b < to && patterns.some((pattern) => pattern[b % pattern.length])) b++;
        if (b === to) out.add(id);
      }
    }
    quiet.set(label, out);
  }
  for (const part of def.parts) {
    const labels = [...lines].filter(([, ids]) => ids?.has(part.id));
    if (!labels.length) continue;
    for (const section of placement.slots.keys())
      if (labels.every(([label]) => quiet.get(label)?.has(section))) rests.add(cellKey(part.id, section));
  }
  return rests;
}

// The same immutable takes feed the grids, the written recap and the mute/solo controls.
const cache = new WeakMap<SavedLines, { def: UnitSongDef; value: TakeParts }>();

export function takeParts(def: UnitSongDef, take: SavedLines): TakeParts {
  const prior = cache.get(take);
  if (prior?.def === def) return prior.value;
  const lines = new Map<string, Set<SongPartId> | null>();
  const sounds = new Map<SongPartId, string[]>();
  const drums = new Set(def.parts.filter((p) => p.role === "drums").map((p) => p.id));
  const saved = Object.entries(take.labels);
  for (const [label, part] of saved) lines.set(label, part ? new Set([part as SongPartId]) : null);

  // The composer routes individual hits by sound, even on a track named "kick" or "snare".
  if (saved.some(([, part]) => !part || drums.has(part as SongPartId))) {
    let anonymous = 0;
    for (const line of labelledLines(take.code)) {
      if (line.muted) continue;
      const label = line.label.includes("$") ? `${line.label}${anonymous++}` : line.label;
      const row = lines.get(label);
      if (row === undefined || (row && ![...row].some((id) => drums.has(id)))) continue;
      const code = stripComments(scrapCode(take.code, line) ?? line.text);
      const hits = new Set<SongPartId>();
      for (const [, , quoted] of code.matchAll(/(["'`])((?:(?!\1)[^\\]|\\.)*)\1/g)) {
        for (const token of (quoted ?? "").split(/[^A-Za-z0-9_:]+/)) {
          if (!token) continue;
          for (const part of drumPartsOfSound(def, token)) {
            hits.add(part);
            const bare = token.split(":")[0]?.split("_").at(-1) ?? "";
            const name = snareSounds.get(bare);
            if (!name) continue;
            const names = sounds.get(part) ?? [];
            if (!names.includes(name)) names.push(name);
            sounds.set(part, names);
          }
        }
      }
      if (hits.size > 0) lines.set(label, hits);
    }
  }
  // A plain snare needs no alias. Keep "snare" only in a row that also plays clap or rim.
  for (const [part, names] of sounds) if (names.length === 1 && names[0] === "snare") sounds.delete(part);
  const known = lines.size > 0 && ![...lines.values()].includes(null);
  const played = known ? new Set([...lines.values()].flatMap((ids) => [...(ids ?? [])])) : null;
  const rests = known ? arrangedRests(def, take.code, lines) : new Set<CellKey>();
  const value = { lines, played, sounds, rests };
  cache.set(take, { def, value });
  return value;
}
