import { expect, test } from "bun:test";
import { bindFamily, DEFAULT_PROFILE, FAMILIES, generateTrial, trialAudio } from "@oak/drills";
import { anchorChallenge, anchorExamples, majorPreview } from "./degree-anchor.ts";
import { passiveItems } from "./passive.ts";

const degree = FAMILIES.find((d) => d.id === "fam.deg.fet-major");
if (!degree) throw new Error("Missing practice family");
const major = bindFamily(degree);
const all = major.def.categories.map((c) => c.id);
test("the ordinary introductory listen stays in the taught key, with the same notes even with a syllable lens", () => {
  const stage = majorPreview(major.def, 1, { openCategories: all, blockedRemaining: 2 }, new Set());
  if (!stage) throw new Error("Missing first stage");
  const stream = passiveItems(
    major,
    { level: 1, items: 8, gapBeats: 2 },
    {
      seed: 11,
      openCategories: stage.categories,
      profile: DEFAULT_PROFILE,
      solfege: true,
      numbersOnly: stage.numbersOnly,
    },
  );
  expect(stream).toHaveLength(8);
  expect(new Set(stream.map((s) => s.caption))).toEqual(new Set(["1", "5"]));
  expect(stream.every((s) => s.keyName === "C major")).toBe(true);
});
test("major comparisons follow each intro stage and never infer an open degree from a higher level", () => {
  const preview = (blockedRemaining: number, level = 1, openCategories = all) =>
    majorPreview(major.def, level, { blockedRemaining, openCategories }, new Set());
  expect(preview(2)).toEqual({
    compare: true,
    third: false,
    categories: ["deg.1", "deg.5"],
    numbersOnly: true,
  });
  expect(preview(1)?.third).toBe(true);
  expect(preview(0)?.categories.filter((c) => c.startsWith("deg."))).toEqual(["deg.1", "deg.3", "deg.5"]);
  expect(preview(0, 3, ["deg.1", "deg.5"])).toEqual({
    compare: true,
    third: false,
    categories: ["deg.1", "deg.5"],
    numbersOnly: true,
  });
  expect(preview(0, 1, [])?.compare).toBe(false);
  expect(majorPreview(major.def, 1, undefined, new Set([major.def.unlock.lesson]))?.third).toBe(false);
  expect(majorPreview({ ...major.def, id: "fam.deg.fet-minor" }, 1, undefined, new Set())).toBeNull();
});
test("the model uses an actual first-level piano cadence, with both homes and the fifth in range", () => {
  const { home, pairs, all } = anchorExamples(false);
  const trial = generateTrial(
    major,
    { family: major.def.id, category: "deg.1", level: 1, index: 0, seed: 6 },
    DEFAULT_PROFILE,
    ["deg.1", "deg.5"],
  );
  const cue = trialAudio(trial).cue;
  expect(cue).toBeTruthy();
  const model = all[0]?.example;
  expect(model?.durationSec).toBeCloseTo(cue?.durationSec ?? 0, 6);
  expect(model?.events.map((e) => [e.at.toFixed(6), e.value.note, e.value.s, e.value.gain])).toEqual(
    cue?.events.map((e) => [e.at.toFixed(6), e.value.note, e.value.s, e.value.gain]),
  );
  expect(home.example.events.map((e) => e.value.note)).toEqual([60]);
  expect(pairs.map((p) => p.example.events.map((e) => e.value.note))).toEqual([
    [60, 60],
    [60, 67],
    [60, 72],
  ]);
  const later = anchorExamples(true);
  expect(later.pairs.at(-1)?.example.events.map((e) => e.value.note)).toEqual([60, 64]);
  for (const clip of later.pairs) {
    expect(
      clip.example.events.every((e) => e.value.s === "piano" && e.dur + Number(e.value.release) < 0.75),
    ).toBe(true);
  }
});

test("practice by ear holds on to home across real beginner cadences without introducing closed options", () => {
  const keys = new Set<string>();
  const targets = new Set<number>();
  for (const stage of [2, 0]) {
    const preview = majorPreview(
      major.def,
      1,
      { openCategories: stage === 2 ? ["deg.1", "deg.3", "deg.5"] : all, blockedRemaining: stage },
      new Set(),
    );
    if (!preview) throw Error("No preview");
    for (let i = 0; i < 120; i++) {
      const item = anchorChallenge(major.def, preview, i, i % 3);
      if (stage === 2) {
        expect(item.key).toBe("C major");
        expect(item.caption).toMatch(/^(1|5)$/);
      } else {
        keys.add(item.key);
        expect(item.caption).toMatch(/^(1|3|5) · (do|mi|sol)$/);
      }
      const [a, b] = item.pair.example.events.map((e) => Number(e.value.note));
      const delta = Number(b) - Number(a);
      targets.add(delta);
      const walk = item.steps.example.events.map((e) => Number(e.value.note));
      expect(walk[0]).toBe(a);
      expect(walk.at(-1)).toBe(b);
      for (let j = 1; j < walk.length; j++)
        expect([1, 2]).toContain((Number(walk[j]) - Number(walk[j - 1])) * Math.sign(delta));
      expect(((delta % 12) + 12) % 12).toBe(
        ({ 1: 0, 3: 4, 5: 7 } as Record<string, number>)[item.caption.charAt(0)],
      );
      expect(item.full[0]?.example.events[0]?.value.note).toBe(a);
      expect(item.full.at(-1)?.example.events[0]?.value.note).toBe(b);
      expect(item.full[1]?.example.events.length).toBeGreaterThan(4);
      expect(item.full.map((c) => c.label).join(" ")).not.toContain(item.caption);
    }
  }
  expect(keys.size).toBeGreaterThanOrEqual(4);
  expect([...targets].sort((a, b) => a - b)).toEqual([-8, -5, 0, 4, 7, 12]);
});
