import { expect, test } from "bun:test";
import { createRegistry, DEFAULT_PROFILE, FAMILIES, listenBlock } from "./index.ts";

const echo = createRegistry(FAMILIES, []).family("fam.mel.echo");

test("echo previews model each complete phrase in the singing octave without long trailing rests", () => {
  for (const [index, level] of echo.def.levels.entries()) {
    for (const seed of [0, 3, 5, 13, 51, 61]) {
      const listen = (comfLow: number) =>
        listenBlock(echo, index + 1, seed, level.categories, 18, {
          ...DEFAULT_PROFILE,
          comfLow,
          comfHigh: comfLow + 16,
        });
      const high = listen(60);
      const low = listen(36);
      const melodies = new Set<string>();
      expect(low.length).toBeGreaterThan(0);
      for (const [i, example] of low.entries()) {
        expect(example.sightLine).toBeUndefined();
        const { plan } = example;
        const phrase = plan.events.filter((e) => e.at > 0);
        const other = high[i]?.plan.events.filter((e) => e.at > 0) ?? [];
        expect(phrase.length).toBeGreaterThanOrEqual(3);
        expect(phrase.map((e) => Number(e.value.note) + 24)).toEqual(other.map((e) => Number(e.value.note)));
        expect(phrase.map((e) => e.at)).toEqual(other.map((e) => e.at));
        const notes = phrase.map((e) => e.value.note).join();
        expect(melodies.has(notes)).toBe(false);
        melodies.add(notes);
        const last = phrase.at(-1);
        if (!last) throw new Error("Missing melody");
        expect(last.at + last.dur + Number(last.value.release)).toBeCloseTo(plan.durationSec, 5);
        for (const e of plan.events) expect(Number(e.value.release)).toBeGreaterThan(0);
      }
    }
  }
});
