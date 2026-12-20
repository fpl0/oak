import type { DrillTrialRecord, MeterSpec } from "@oak/api";
import { METERS } from "@oak/theory";
import { gridLayout } from "../answers/keys.ts";

// Early history lacks a meter label. A 9th or later slot can only belong to the compound grid.
export function gridHistory(generator: string | undefined, id: string, options: readonly string[]) {
  if (generator !== "rhythm-dictation" && generator !== "rhythm-syncopation") return null;
  const raw = id.replace(/^12\/8:/, "");
  if (raw !== "—" && !/^c?\d+(?:\+c?\d+)*$/.test(raw)) return null;
  const cells = raw === "—" ? [] : raw.split("+").map((c) => c.replace(/^c/, ""));
  const push = generator === "rhythm-syncopation";
  const compound =
    !push &&
    [id, ...options].some((opt) => opt.startsWith("12/8:") || opt.split("+").some((c) => Number(c) >= 8));
  return { cells, steps: push ? 16 : compound ? 12 : 8, meter: compound ? METERS["12/8"] : METERS["4/4"] };
}

export function gridWords(choices: readonly string[], steps: number, bars: number, meter: MeterSpec): string {
  const { counts, per } = gridLayout(steps, bars, { meter });
  const positions = choices
    .map((id) => Number(id.replace(/^c/, "")))
    .filter((id) => Number.isInteger(id) && id >= 0 && id < counts.length)
    .sort((a, b) => a - b);
  if (!positions.length) return "no hits";
  return positions
    .map((id) => {
      const bar = Math.floor(id / steps) + 1;
      const beat = Math.floor((id % steps) / per) + 1;
      const part = id % per;
      const count = counts[id];
      const label =
        part === 0
          ? `beat ${beat}`
          : count === "·"
            ? `step ${part + 1} of beat ${beat}`
            : `the ${count} of ${beat}`;
      return bars > 1 ? `bar ${bar}, ${label}` : label;
    })
    .join(", ");
}

type Difference = { steps: number; slot: number; missing: boolean; place: string };

function differences(generator: string | undefined, pair: string, compound = false): Difference[] {
  const ids = pair.split("|");
  if (ids.length !== 2) return [];
  // Older resumed records may have no meter prefix even when the saved
  // trial says the twelve-step grid was shown.
  const hints = compound ? [...ids, "12/8:"] : ids;
  const target = gridHistory(generator, ids[0] ?? "", hints);
  const mine = gridHistory(generator, ids[1] ?? "", hints);
  if (!target || !mine || [...target.cells, ...mine.cells].some((c) => Number(c) >= target.steps)) return [];
  const changes: Difference[] = [];
  for (let slot = 0; slot < target.steps; slot++) {
    const cell = String(slot);
    const missing = target.cells.includes(cell);
    if (missing === mine.cells.includes(cell)) continue;
    changes.push({
      steps: target.steps,
      slot,
      missing,
      place: gridWords([cell], target.steps, 1, target.meter),
    });
  }
  return changes;
}

const positions = new Intl.ListFormat("en", { type: "conjunction" });
function describe(changes: Difference[]) {
  const parts: string[] = [];
  for (const missing of [true, false]) {
    const cells = changes.filter((c) => c.missing === missing);
    const first = cells[0];
    if (!first) continue;
    const counts = positions.format(cells.map((c) => c.place));
    const plural = cells.length > 1;
    if (first.steps === 16) {
      // The straight kicks in Find the push really sound, but aren't offbeat kicks.
      parts.push(
        missing
          ? `missed ${plural ? "offbeat kicks" : "an offbeat kick"} on ${counts}`
          : `marked ${counts} as ${plural ? "offbeat kicks" : "an offbeat kick"}`,
      );
    } else parts.push(`${missing ? "missed" : "added"} ${plural ? "hits" : "a hit"} on ${counts}`);
  }
  return parts.join(" and ");
}

function promptFor(change: Difference, changes: Difference[]) {
  const { slot, steps, missing } = change;
  const per = steps / 4;
  const beat = Math.floor(slot / per) + 1;
  const words = per === 3 ? "la li" : per === 4 ? "e and a" : "and";
  if (steps === 16) return `Say “${beat} ${words}” and listen for kicks between beats.`;
  // Keep the last subdivision in the count even if another error came earlier.
  if (changes.length > 1 || slot === steps - 1) {
    const beats = changes.map((c) => Math.floor(c.slot / per) + 1);
    const start = Math.min(...beats);
    const end = Math.max(...beats);
    const count = Array.from({ length: end - start + 1 }, (_, i) => `${start + i} ${words}`).join(" ");
    return `Count “${count}” ${end === 4 ? "all the way to the bar line" : "aloud with the pulse"}.`;
  }
  return `Say “${beat} ${words}” and listen for ${missing ? "the hit" : "the space"} on ${change.place}.`;
}

export function gridFeedback(generator: string | undefined, pair: string) {
  const changes = differences(generator, pair);
  const first = changes.find((d) => d.missing) ?? changes[0];
  if (!first) return null;
  const words = describe(changes);
  return {
    feedback: `You ${words}. ${promptFor(first, changes)}`,
    summary: words.charAt(0).toUpperCase() + words.slice(1),
    question: `I ${words}. How can I sing the count and check it against the beat?`,
  };
}

// One vote per count on the recorded first attempt. Two different patterns
// can both lose their last offbeat, even when neither whole answer repeats.
export function gridPattern(generator: string, records: readonly DrillTrialRecord[]) {
  const family =
    generator === "rhythm-dictation"
      ? "fam.rhy.dictation"
      : generator === "rhythm-syncopation"
        ? "fam.rhy.syncopation"
        : null;
  if (!family) return null;
  const totals = new Map<string, { change: Difference; n: number }>();
  const seen = new Set<number>();
  for (const record of records) {
    if (record.familyId !== family || seen.has(record.idx)) continue;
    seen.add(record.idx);
    if (record.correct || record.revealed || record.response.skipped || !record.confusion) continue;
    const compound = record.params.meter === "12/8" || record.params.stepsPerBar === 12;
    for (const change of differences(generator, record.confusion.join("|"), compound)) {
      const key = `${change.steps}:${change.slot}:${change.missing}`;
      const prev = totals.get(key);
      if (prev) prev.n++;
      else totals.set(key, { change, n: 1 });
    }
  }
  const leaders = [...totals.values()].filter((x) => x.n >= 2).sort((a, b) => b.n - a.n);
  const first = leaders[0];
  if (!first) return null;
  const focus = leaders
    .filter(({ change, n }) => change.steps === first.change.steps && n === first.n)
    .slice(0, 2);
  const summary = focus
    .map(({ change, n }) => `You ${describe([change])} in ${n} of your first answers.`)
    .join(" ");
  const changes = focus.map((x) => x.change);
  const sameCount = changes[1]?.slot === first.change.slot;
  return {
    summary: `${summary} ${promptFor(first.change, changes)}`,
    question: `I ${describe(changes)}${sameCount ? " on different tries" : ""}. How can I sing the count and check it against the beat?`,
  };
}
