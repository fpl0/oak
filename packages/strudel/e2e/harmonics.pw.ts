import { expect, test } from "@playwright/test";
import type { createHarness } from "../src/audibility/harness.ts";
import { harmonicsOf } from "../src/probes.ts";
import { openPage } from "./helpers.ts";

test("the harmonic probe matches the relative levels in Superdough's audio", async ({ page }) => {
  const errors = await openPage(page);
  const cases: { s: string; partials?: number | number[]; n?: number }[] = [
    { s: "square", partials: [1, 1, 1, 1] },
    { s: "triangle", partials: [1, 1, 1, 1] },
    { s: "sawtooth", partials: [0, 1, 1, 1] },
    { s: "user", partials: [0.25, 1, 0, 0.5] },
    { s: "sine", partials: [0, 1, 1, 1] },
    { s: "square", partials: [0, 1, 0, 1] },
    { s: "sawtooth", partials: 2 },
    { s: "tri", partials: [1, 0, 3, 0] },
    { s: "sawtooth", partials: [] },
    { s: "user", partials: [0, 0, 0, 0] },
    { s: "user", partials: [] },
    { s: "user" },
    { s: "user", partials: 0 },
    { s: "saw", n: 2 },
  ];
  const measured = await page.evaluate(async (cases) => {
    const { harness } = (window as unknown as { __oak: { harness: ReturnType<typeof createHarness> } }).__oak;
    const results: number[][] = [];
    for (const { s, partials, n } of cases) {
      const source = n === undefined ? s : `${s}:${n}`;
      const filter = partials === undefined ? "" : `.partials(${JSON.stringify(partials)})`;
      const code = `note("a3").s("${source}")${filter}.gain(.1)`;
      const { left } = await harness.renderInFrame(code);
      // Measure exactly 55 periods of the sustained A3 so nearby harmonics cancel.
      const length = harness.sampleRate / 4;
      const amps = [1, 2, 3, 4].map((n) => {
        let re = 0;
        let im = 0;
        for (let i = 0; i < length; i++) {
          const angle = (2 * Math.PI * 55 * n * i) / length;
          const sample = left[length + i] as number;
          re += sample * Math.cos(angle);
          im += sample * Math.sin(angle);
        }
        return (2 * Math.hypot(re, im)) / length;
      });
      const peak = Math.max(...amps);
      results.push(amps.map((amp) => (peak < 1e-7 ? 0 : amp / peak)));
    }
    return results;
  }, cases);
  expect(errors).toEqual([]);
  expect(measured).toHaveLength(cases.length);
  for (const [i, value] of cases.entries()) {
    const shown = harmonicsOf(value, 4)?.amplitudes;
    expect(shown).toBeDefined();
    for (const [k, heard] of (measured[i] as number[]).entries()) {
      expect.soft(shown?.[k] ?? 0, `${JSON.stringify(value)}, harmonic ${k + 1}`).toBeCloseTo(heard, 2);
    }
  }
});
