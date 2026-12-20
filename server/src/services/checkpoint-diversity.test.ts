import { afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import type { CheckpointItemSpec } from "@oak/api";
import { bindFamily, DEFAULT_PROFILE, generateTrial } from "@oak/drills";
import { realCourse } from "../testing/course.ts";
import { type Harness, harness } from "../testing/harness.ts";
import { COUNT_SEED_RANGE, checkpointSampler } from "./checkpoint-sampling.ts";

let real: Awaited<ReturnType<typeof realCourse>>;
let h: Harness;
beforeAll(async () => {
  real = await realCourse();
});
beforeEach(async () => {
  h = await harness({ content: real });
  const { content, services, repos } = h.server.deps;
  for (const { meta, unit } of content.allLessons()) {
    if (unit.id === "U00" || unit.id === "U01")
      repos.lessons.saveProgress({ ...services.gates.lessonProgress(meta.id), status: "completed" });
  }
});
afterEach(async () => {
  await h.close();
});

type Source = Extract<CheckpointItemSpec["source"], { kind: "family" }>;
function draw(n: number) {
  return h.server.deps.services.gates.composeCheckpoint("U01.CP", (n % 3) + 1, {
    quiet: n % 2 === 0,
    salt: `sampling-${n}`,
  });
}

function forSkill(items: CheckpointItemSpec[], skill: string, family: string) {
  return items.flatMap((i) =>
    i.skillId === skill && i.source.kind === "family" && i.source.familyId === family ? [i.source] : [],
  );
}

// Check the sounding bar-two clap. Neither the order of the choices nor the grading key is evidence.
function clap(source: Source) {
  const family = h.server.deps.content.family(source.familyId);
  if (!family || !source.category || !source.openCategories) throw new Error("Missing draw");
  const trial = generateTrial(
    bindFamily(family),
    { index: 0, family: family.id, ...source, category: source.category },
    DEFAULT_PROFILE,
    source.openCategories,
  );
  const event = trial.events.find((e) => e.s === "cp");
  if (!event) throw new Error("Missing clap");
  return Math.round((event.onset[0] / event.onset[1] - 1) * 16);
}

test("the bounded fallback covers every clap position on each count grid", () => {
  const family = h.server.deps.content.family("fam.rhy.count");
  if (!family) throw new Error("Missing count family");
  const runtime = bindFamily(family);
  for (const [category, size] of Object.entries({ eighths: 8, sixteenths: 16, triplets: 12, compound: 6 })) {
    const level = family.levels.findIndex((l) => l.categories.includes(category)) + 1;
    const slots = new Set<number>();
    for (let seed = 0; seed < COUNT_SEED_RANGE; seed++) {
      const trial = generateTrial(
        runtime,
        { index: 0, family: family.id, category, level, seed },
        DEFAULT_PROFILE,
        [category],
      );
      const hit = trial.events.find((e) => e.s === "cp");
      if (!hit) throw new Error("Missing clap");
      const [n, d] = hit.onset;
      slots.add(Math.round((n / d - 1) * size));
    }
    expect([...slots].sort((a, b) => a - b)).toEqual(Array.from({ length: size }, (_, i) => i));
  }
});

test("a triple-meter checkpoint hears triple and a different open simple meter, in either order", () => {
  let absent = 0;
  let duplicate = 0;
  const order = new Set<boolean>();
  const contrasts = new Set<string>();
  for (let i = 0; i < 64; i++) {
    const meters = forSkill(draw(i), "R08", "fam.rhy.meter").map((s) => s.category);
    expect(meters.length).toBeGreaterThanOrEqual(2);
    if (!meters.includes("3/4")) absent++;
    if (new Set(meters).size < Math.min(meters.length, 3)) duplicate++;
    order.add(meters[0] === "3/4");
    for (const meter of meters) if (meter && meter !== "3/4") contrasts.add(meter);
  }
  expect({ absent, duplicate }).toEqual({ absent: 0, duplicate: 0 });
  expect(order.size).toBe(2);
  expect([...contrasts].sort()).toEqual(["2/4", "4/4"]);
});

for (const [skill, unit] of [
  ["R05", 2],
  ["R07", 1],
] as const) {
  test(`${skill} counts include a true subdivision and contrast on different beats`, () => {
    let absent = 0;
    let noContrast = 0;
    let repeatedBeats = 0;
    const heard = new Set<number>();
    for (let i = 0; i < 64; i++) {
      const slots = forSkill(draw(i), skill, "fam.rhy.count").map(clap);
      expect(slots.length).toBeGreaterThanOrEqual(1);
      const subdivided = slots.filter((s) => s % (unit * 2) === unit);
      if (!subdivided.length) absent++;
      if (slots.length > 1 && subdivided.length === slots.length) noContrast++;
      const beats = new Set(slots.map((slot) => Math.floor(slot / 4)));
      if (beats.size < Math.min(slots.length, 4)) repeatedBeats++;
      for (const slot of slots) heard.add(slot);
    }
    expect({ absent, noContrast, repeatedBeats }).toEqual({ absent: 0, noContrast: 0, repeatedBeats: 0 });
    // The eighths recipe pairs its one generated item with an authored task.
    // Its four offbeats and all sixteen places for the sixteenths pair occur.
    expect(heard.size).toBe(skill === "R05" ? 4 : 16);
  });
}

test("the first four count draws cover all the beat positions and both sixteenth syllables", () => {
  const family = h.server.deps.content.family("fam.rhy.count");
  if (!family) throw new Error("Missing count family");
  const openCategories = ["eighths", "sixteenths"];
  for (let n = 0; n < 32; n++) {
    const sample = checkpointSampler(family, 2, "R07", ["sixteenths"], openCategories);
    const slots = Array.from({ length: 4 }, (_, i) =>
      clap({ kind: "family", familyId: family.id, level: 2, openCategories, ...sample(n * 4 + i) }),
    );
    expect(new Set(slots.map((s) => Math.floor(s / 4))).size).toBe(4);
    expect(new Set(slots.map((s) => s % 4)).size).toBe(4);
  }
});

test("all categories are heard before a repeat and only open targets are used", () => {
  const family = h.server.deps.content.family("fam.rhy.read");
  if (!family) throw new Error("Missing reading family");
  const categories = ["quarters", "rests", "sixteenths"];
  const sample = checkpointSampler(family, 3, "N01", categories, categories);
  for (let n = 0; n < 3; n++) {
    const draws = Array.from({ length: 3 }, () => sample(8).category);
    expect(draws.sort()).toEqual([...categories].sort());
  }
});

test("a new draw is deterministic, and an older pending draw keeps its stored categories and seeds", () => {
  const { services, repos } = h.server.deps;
  const old = draw(3);
  expect(draw(3)).toEqual(old);
  for (const item of forSkill(old, "R08", "fam.rhy.meter")) item.category = "4/4";
  for (const item of forSkill(old, "R07", "fam.rhy.count")) item.seed = 7;
  const at = h.clock.now().toISOString();
  repos.checkpoints.start("U01.CP", 1, at, old);
  expect(services.course.checkpointStart("U01.CP").items).toEqual(old);
  h.clock.advanceDays(4);
  const restarted = services.course.checkpointStart("U01.CP");
  expect(restarted.startedAt).not.toBe(at);
  expect(forSkill(restarted.items, "R08", "fam.rhy.meter").some((s) => s.category === "3/4")).toBe(true);
  expect(services.course.checkpointStart("U01.CP")).toEqual(restarted);
});
