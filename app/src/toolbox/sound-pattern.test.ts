import { expect, test } from "bun:test";
import { lintOak } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { toolbox } from "../../../content/toolbox.ts";
import { previewContext } from "../lib/preview-context.ts";
import { studioLint } from "../studio/model.ts";
import { barsClip, patternClip, soundPattern } from "./sound-pattern.ts";

test("the comparison is only present for sound controls with a listening experiment", () => {
  expect(
    toolbox
      .filter((t) => soundPattern(t.id))
      .map((t) => t.id)
      .sort(),
  ).toEqual(["tb.gain", "tb.lpf", "tb.room"]);
});

for (const [tool, field] of [
  ["tb.lpf", "cutoff"],
  ["tb.gain", "gain"],
  ["tb.room", "room"],
] as const) {
  test(`${tool} · four equal notes change only ${field}, with one quoted value per beat`, async () => {
    const pattern = soundPattern(tool);
    if (!pattern) throw Error(tool);
    const one = patternClip(pattern, false);
    const four = patternClip(pattern, true);
    expect(four.suffix).toBe(`.${pattern.method}("${pattern.values.join(" ")}")`);
    expect(four.code.replace(four.suffix, one.suffix)).toBe(one.code);
    const data = await Promise.all(
      [one, four].map(async (clip) => {
        const { lint, cps } = previewContext(clip);
        expect(lintOak(clip.code, lint, toolbox).ok).toBe(true);
        expect(lintOak(clip.code, studioLint(new Set(), clip.meter, null), toolbox).locked).toContain(tool);
        const played = await evalHeadless(clip.code, clip.bars);
        expect(played.cps).toBeCloseTo(cps);
        expect(played.events.map((e) => e.onset)).toEqual([0, 0.25, 0.5, 0.75]);
        expect(new Set(played.events.map((e) => e.midi)).size).toBe(1);
        expect(played.events[0]?.midi).not.toBeNull();
        return played.events.map((e) => e.value);
      }),
    );
    const [steady, changing] = data;
    if (!steady || !changing) throw Error(tool);
    expect(steady.map((v) => v[field])).toEqual(Array(4).fill(pattern.values[0]));
    expect(changing.map((v) => v[field])).toEqual(pattern.values);
    expect(new Set(pattern.values).size).toBe(4);
    const bars = barsClip(pattern);
    const two = await evalHeadless(bars.code, bars.bars);
    expect(two.events.map((e) => e.value[field])).toEqual(bars.values.flatMap((v) => Array(4).fill(v)));
    expect(changing.map((v) => ({ ...v, [field]: pattern.values[0] }))).toEqual(steady);
  });
}
