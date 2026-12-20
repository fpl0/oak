import { beforeAll, expect, test } from "bun:test";
import { renderFeedback } from "../feedback/catalog.ts";
import { normalize } from "../normalize/nevent.ts";
import { initRealm } from "../runtime/realm.ts";
import { run } from "../testkit/run.ts";
import { type EventsMatcher, eventsMatch } from "./events.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

const ctx = { meter: "4/4", key: { tonic: "D", mode: "minor" } } as const;
async function compare(first: string, second: string, options: Partial<EventsMatcher> = {}) {
  const firstTake = normalize(await run(first), ctx);
  const secondTake = normalize(await run(second), ctx);
  const matcher: EventsMatcher = {
    m: "events",
    pitch: "absolute",
    rhythm: "onsets",
    durations: false,
    ...options,
  };
  return eventsMatch(firstTake, secondTake, matcher, ctx);
}

test("an exact attack next to a flam keeps its own pitch and time", async () => {
  const close = 'stack(note("d4"), note("a4").late(1/256))';
  const match = await compare(close, close);
  expect(match.score).toBe(1);
  expect(match.diagnostics).toEqual([]);
});

test("reordering two unison voices keeps their individual lengths", async () => {
  const held = 'note("d4")';
  const brief = 'note("d4").clip(.25)';
  const both = `stack(${held}, ${brief})`;
  const swapped = await compare(both, `stack(${brief}, ${held})`, { durations: true });
  expect(swapped.score).toBe(1);
  expect(swapped.diagnostics).toEqual([]);
  const changed = await compare(both, `stack(${brief}, ${brief})`, { durations: true });
  expect(changed.score).toBeLessThan(1);
  expect(changed.diagnostics.map((d) => d.id)).toEqual(["rhythm.duration"]);
  expect(changed.overlay?.answer.filter((a) => !a.ok)).toHaveLength(1);
});

test("a sound mismatch is not an octave mistake", async () => {
  const melody = 'note("f4 a4").s("piano")';
  const alternative = 'note("f4 a4").s("piano vibes")';
  expect((await compare(melody, alternative)).score).toBe(1);
  const changed = await compare(melody, alternative, { sound: "s" });
  expect(changed.diagnostics.map((d) => d.id)).toEqual(["code.wrong-sound"]);
  expect(changed.diagnostics.map((d) => renderFeedback(d)).join(" ")).toMatch(/vibes.*instrument/);
  expect(changed.diagnostics[0]?.where?.beat).toBe(3);
});

test("ignoring timbre allows other instruments but cannot turn percussion into melody", async () => {
  const changed = await compare('note("a3 b3 d4")', 'note("a3 b3 d4").s("hh")');
  expect(changed.score).toBe(0);
  expect(changed.diagnostics.map((d) => d.id)).toEqual(Array(3).fill("code.wrong-sound"));
  expect(changed.diagnostics.map((d) => renderFeedback(d)).join(" ")).toMatch(/pitch/);
});
