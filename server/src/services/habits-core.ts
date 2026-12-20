import type { Habits, KeySpec, MeterId } from "@oak/api";
import { isDescriptive, type Rat } from "@oak/content-kit";
import { SCHEMAS } from "@oak/theory";
import { habitParts } from "./habits-parts.ts";

export interface HabitItem {
  sketchId: string;
  version: number;
  code: string;
  bpm: number | null;
  meter: MeterId | null;
  key: KeySpec | null;
  start?: Pick<HabitItem, "code" | "bpm" | "meter" | "key"> & { supplied: boolean };
  analysis: {
    entrances?: readonly { track: string; onset: Rat }[];
    key: readonly { key: KeySpec }[];
    schemas: readonly { schema: string }[];
  } | null;
}

export interface HabitDefaults {
  bpm: number;
  meter: MeterId;
  key: KeySpec;
  lines: readonly string[];
}

export type HabitKind =
  | "tempo"
  | "meter"
  | "mode"
  | "key"
  | "kit"
  | "sound"
  | "drums"
  | "first"
  | "schema"
  | "form";

export interface HabitFact {
  kind: HabitKind;
  id: string;
  value: string;
}

export const HABIT_MIN_SKETCHES = 3; // Oak's call
export const HABIT_TEMPO_WINDOW = 12; // Oak's call, BPM
const HABIT_SHARE_DENOMINATOR = 2; // Oak's call: at least half of the sketches read
const HABIT_ID_MAX = 74;
export const HABIT_TERM_IDS: readonly string[] = [
  "term.tempo",
  "term.meter",
  "term.loop",
  "term.schema",
  "term.form",
  "term.major-scale",
  "term.natural-minor",
];

const KINDS: readonly HabitKind[] = [
  "tempo",
  "meter",
  "mode",
  "key",
  "kit",
  "sound",
  "drums",
  "first",
  "schema",
  "form",
];
const schemaTitles = new Map<string, string>(SCHEMAS.map(({ id, title }) => [id, title]));

const sounds = (links: readonly { name: string; raw: string | null }[] = []) =>
  links.flatMap(({ name, raw }) => (name === "s" && raw ? raw.split(/[\s[\]<>{}(),:*/!@?|%~]+/) : []));

function readHabit(item: HabitItem, defaults: HabitDefaults): HabitFact[] | null {
  if (item.start?.supplied && item.code === item.start.code) return null;
  const { choices, first, form, seed, pitchedSeed } = habitParts(item, defaults);
  if (!choices.length) return null;
  const facts: HabitFact[] = [];
  const add = (kind: HabitKind, id: string, value: string) => {
    // Long ids are dropped, never truncated: truncation could turn different patterns into one habit.
    if (id.length > HABIT_ID_MAX) return;
    // For single-valued kinds the first readable value in source order wins.
    if (facts.some((fact) => (kind === "sound" || kind === "schema" ? fact.id === id : fact.kind === kind)))
      return;
    facts.push({ kind, id, value });
  };
  if (item.bpm !== null && item.bpm !== defaults.bpm && item.bpm !== seed?.bpm) {
    // A tempo fact uses `tempo`; only the whole set determines its `tempo.<lo>-<hi>` habit id.
    add("tempo", "tempo", String(Math.round(item.bpm)));
  }
  if (item.meter !== null && item.meter !== defaults.meter && item.meter !== seed?.meter)
    add("meter", `meter.${item.meter.replace("/", "-")}`, item.meter);
  const key = item.key ?? (pitchedSeed ? null : item.analysis?.key[0]?.key);
  if (
    key &&
    (key.tonic !== defaults.key.tonic || key.mode !== defaults.key.mode) &&
    (key.tonic !== seed?.key?.tonic || key.mode !== seed?.key?.mode)
  ) {
    add("mode", `mode.${key.mode}`, key.mode);
    add("key", `key.${key.tonic}-${key.mode}`, `${key.tonic} ${key.mode}`);
  }

  if (first) add("first", `first.${first}`, first);
  for (const { role, links, baseline } of choices) {
    // Changing the notes leaves the supplied sound intact, and vice versa.
    const inherited = (name: string, raw: string) =>
      baseline?.links?.some((l) => l.name === name && l.raw === raw);
    if (role === "drums") {
      for (const { name, raw } of links ?? []) {
        if (name === "bank" && raw && !inherited(name, raw)) add("kit", `kit.${raw}`, raw);
      }
      const head = links?.[0];
      if (head?.name === "s" && head.raw && !inherited("s", head.raw)) {
        const rhythm = head.raw;
        add("drums", `drums.${rhythm.replace(/[^A-Za-z0-9*~]/g, "_")}`, rhythm);
      }
    } else if (role !== "other") {
      const inheritedSounds = new Set(sounds(baseline?.links));
      for (const name of sounds(links)) {
        if (name === "" || Number.isFinite(Number(name)) || inheritedSounds.has(name)) continue;
        add("sound", `sound.${role}.${name}`, name);
      }
    }
  }
  for (const { schema } of pitchedSeed ? [] : (item.analysis?.schemas ?? [])) {
    const title = schemaTitles.get(schema);
    if (title !== undefined) add("schema", schema, title);
  }
  if (form) add("form", `form.${form}`, form);
  return facts;
}

export function habitFacts(item: HabitItem, defaults: HabitDefaults): HabitFact[] {
  return readHabit(item, defaults) ?? [];
}

type Example = Pick<HabitItem, "sketchId" | "version">;

interface CountedFact extends HabitFact {
  examples: Example[];
  count: number;
}

function ending(fact: HabitFact): string {
  const { kind, value } = fact;
  switch (kind) {
    case "tempo": {
      const [lo, hi] = value.split("-");
      return lo === hi ? ` are at ${lo} BPM.` : ` sit between ${lo} and ${hi} BPM.`;
    }
    case "meter":
      return ` are in ${value}.`;
    case "mode":
      return value === "major" || value === "minor"
        ? ` are in a ${value} key.`
        : ` are in ${value.charAt(0).toUpperCase()}${value.slice(1)}.`;
    case "key":
      return ` are in ${value}.`;
    case "kit":
      return ` use the drum kit ${value}.`;
    case "sound":
      return ` give the ${fact.id.split(".")[1]} the sound ${value}.`;
    case "drums":
      return ` share the drum line "${value}".`;
    case "first":
      return ` start with the ${value}.`;
    case "schema":
      return ` use the ${value} schema.`;
    case "form":
      return value === "loop" ? " are one loop, with no sections." : " are in sections.";
  }
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function summarizeHabits(
  items: readonly HabitItem[],
  defaults: HabitDefaults,
  includeExamples = false,
): Habits {
  const counts = new Map<string, CountedFact>();
  const observed: { bpm: number; example: Example }[] = [];
  let sketches = 0;
  for (const item of items) {
    const facts = readHabit(item, defaults);
    if (!facts) continue;
    const example = { sketchId: item.sketchId, version: item.version };
    sketches++;
    for (const fact of facts) {
      if (fact.kind === "tempo") {
        observed.push({ bpm: Number(fact.value), example });
        continue;
      }
      // Group by the actual value too: punctuation-normalised drum ids can collide.
      const group = JSON.stringify([fact.id, fact.value]);
      const previous = counts.get(group);
      if (previous) {
        previous.count++;
        if (previous.examples.length < 2) previous.examples.push(example);
      } else counts.set(group, { ...fact, count: 1, examples: [example] });
    }
  }
  const tempos = observed.map((o) => o.bpm).sort((a, b) => a - b);
  let best: CountedFact | undefined;
  let right = 0;
  for (let left = 0; left < tempos.length; left++) {
    const lo = tempos[left] as number;
    while (right < tempos.length && (tempos[right] as number) <= lo + HABIT_TEMPO_WINDOW) right++;
    const count = right - left;
    // Ascending starts and strict improvement retain the lowest window on a tie.
    if (!best || count > best.count) {
      const value = `${lo}-${tempos[right - 1]}`;
      best = { kind: "tempo", id: `tempo.${value}`, value, count, examples: [] };
    }
  }
  if (best && best.id.length <= HABIT_ID_MAX) {
    const [lo, hi] = best.value.split("-").map(Number);
    best.examples = observed
      .filter(({ bpm }) => bpm >= Number(lo) && bpm <= Number(hi))
      .slice(0, 2)
      .map((o) => o.example);
    counts.set(best.id, best);
  }
  const habits = [...counts.values()]
    .filter(({ count }) => count >= HABIT_MIN_SKETCHES && HABIT_SHARE_DENOMINATOR * count >= sketches)
    .sort(
      (a, b) =>
        b.count - a.count ||
        KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) ||
        compare(a.id, b.id) ||
        compare(a.value, b.value),
    )
    .map((fact) => ({
      id: fact.id,
      ...(includeExamples && { examples: fact.examples }),
      text: `${fact.count} of your ${sketches} sketches${ending(fact)}`,
    }))
    // A learner's own sound or kit name can contain verdict words too; never echo those as Studio advice.
    .filter(({ text }) => isDescriptive(text));
  return { sketches, habits };
}
