// The first sound after Welcome, rendered with the same editor and offline samples as the lessons.
import { expect, test } from "@playwright/test";
import { ENTRANCES, LOOP_BPM, ONBOARDING_LOOP, withEdit } from "../../../app/src/onboarding/loop.ts";
import type { createHarness } from "../src/audibility/harness.ts";
import type * as metrics from "../src/audibility/quality.ts";
import type { EditorHandle, EditorOptions } from "../src/types.ts";
import { openPage } from "./helpers.ts";

type W = Window & {
  __oak: {
    mountImperative(id: string, code: string, options: Partial<EditorOptions>): EditorHandle;
    createHarness: typeof createHarness;
    analysis: typeof metrics;
  };
};

test("the first attack of every layer lands on its bar, even when scheduled in advance", async ({ page }) => {
  const errors = await openPage(page);
  const output = await page.evaluate(
    async ({ code, bpm, entrances }) => {
      const { mountImperative } = (window as unknown as W).__oak;
      const h = mountImperative("oak_opening_0_", code, {
        lessonCtx: { key: null, meter: "4/4", defaultBpm: bpm, loopBars: 4 },
      });
      try {
        h.setMutes({ muted: new Set(), solo: null, enterAt: new Map(entrances) });
        const outcome = await h.play();
        const onsetByLayer = () => {
          const events = h.queryHaps(0, 8);
          return Object.fromEntries(
            entrances.map(([name]) => [
              name,
              Math.min(...events.filter((e) => e.track === name).map((e) => e.begin)),
            ]),
          );
        };
        const first = onsetByLayer();
        h.setMutes({ muted: new Set(), solo: null });
        return { playing: outcome.ok && h.playing, first, after: onsetByLayer() };
      } finally {
        h.dispose();
      }
    },
    { code: ONBOARDING_LOOP, bpm: LOOP_BPM, entrances: Array.from(ENTRANCES) },
  );
  expect(output.playing).toBe(true);
  expect(output.first).toEqual({ drums: 0, bass: 1, chords: 2, mel: 4 });
  expect(output.after).toEqual({ drums: 0, bass: 0, chords: 0, mel: 0 });
  expect(errors).toEqual([]);
});

test("the four parts are in balance and each of the eight endings leaves headroom", async ({ page }) => {
  const errors = await openPage(page);
  const linesOf = (code: string) =>
    code
      .split("\n")
      .filter((l) => /^\w+: /.test(l))
      .map((l) => l.replace(/^\w+: /, ""));
  const result = await page.evaluate(
    async ({ lines, mixes, bpm }) => {
      const { analysis, createHarness } = (window as unknown as W).__oak;
      const cps = bpm / 240;
      const sampleRate = 44100;
      const harness = createHarness({ sampleRate, seconds: 4 / cps + 0.5 });
      const layers = [];
      const peaks = [];
      for (const line of lines) {
        const rendered = await harness.renderInFrame(line, 4, cps);
        layers.push(analysis.loudness(rendered, sampleRate));
      }
      for (const mix of mixes) {
        const rendered = await harness.renderInFrame(mix, 4, cps);
        peaks.push(analysis.peakDb(rendered));
      }
      return { layers, peaks };
    },
    {
      lines: linesOf(ONBOARDING_LOOP),
      mixes: Array.from(
        { length: 8 },
        (_, n) => `stack(${linesOf(withEdit(ONBOARDING_LOOP, n)).join(", ")})`,
      ),
      bpm: LOOP_BPM,
    },
  );
  expect(result.layers).toHaveLength(4);
  expect(Math.min(...result.layers)).toBeGreaterThan(-27);
  expect(Math.max(...result.layers) - Math.min(...result.layers)).toBeLessThan(3);
  expect(Math.max(...result.peaks)).toBeLessThan(-1);
  expect(errors).toEqual([]);
});
