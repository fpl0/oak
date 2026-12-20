import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { api, createSketch, openSketch, rms } from "./helpers.ts";

type Probe = { __oakStrudel: OakStrudel; meter: AnalyserNode; decodes: number; release?: () => void };

async function piano(page: Page) {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "U04.CP due" })).status).toBe(200);
  const id = await createSketch(page, "Audition", 'setcpm(90/4)\n\nmel: note("c4 g4").s("piano")', {
    key: { tonic: "C", mode: "major" },
  });
  await openSketch(page, id);
  await page.getByRole("button", { name: "Piano keyboard" }).click();
  await page.evaluate(() => {
    const qa = globalThis as unknown as Probe;
    const oak = qa.__oakStrudel;
    qa.meter = oak.ctx.createAnalyser();
    qa.meter.fftSize = 8192;
    qa.meter.smoothingTimeConstant = 0;
    oak.master.analyser.connect(qa.meter);
    qa.decodes = 0;
    const decode = oak.ctx.decodeAudioData.bind(oak.ctx);
    oak.ctx.decodeAudioData = async (...args) => {
      qa.decodes++;
      return decode(...args);
    };
  });
  return page.getByTestId("keyboard");
}

// Hold just the next cold sample without replacing it. The next key can still load normally.
async function holdNext(page: Page) {
  await page.evaluate(() => {
    const qa = globalThis as unknown as Probe;
    delete qa.release;
    const { ctx } = qa.__oakStrudel;
    const decode = ctx.decodeAudioData;
    ctx.decodeAudioData = async (...args) => {
      ctx.decodeAudioData = decode;
      const buffer = await decode(...args);
      await new Promise<void>((resolve) => {
        qa.release = resolve;
      });
      return buffer;
    };
  });
}

const pending = (page: Page) =>
  page.waitForFunction(() => !!(globalThis as unknown as Probe).release, null, { timeout: 5000 });
const release = (page: Page) => page.evaluate(() => (globalThis as unknown as Probe).release?.());

async function levels(page: Page) {
  return page.evaluate(async () => {
    const qa = globalThis as unknown as Probe;
    const { meter } = qa;
    const bins = new Float32Array(meter.frequencyBinCount);
    const start = performance.now();
    const peaks = [0, 0];
    do {
      meter.getFloatFrequencyData(bins);
      for (const [i, hz] of [329.63, 440].entries()) {
        const index = Math.round((hz * meter.fftSize) / meter.context.sampleRate);
        const p = 10 ** ((bins[index] ?? -Infinity) / 20);
        peaks[i] = Math.max(peaks[i] ?? 0, p);
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    } while (performance.now() - start < 750);
    return { peaks, decodes: qa.decodes };
  });
}

test("the first piano click and Space on a different key play the selected pitches", async ({ page }) => {
  const keys = await piano(page);
  await keys.getByRole("button", { name: /^E4/ }).click();
  const e = await levels(page);
  // The key lasts 0.6 s, including its release. The sample itself rings for several seconds.
  expect(await rms(page, 150)).toBeLessThan(0.0001);
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await expect(keys.getByRole("button", { name: /^A4/ })).toBeFocused();
  await page.keyboard.press("Space");
  const a = await levels(page);
  expect(e.peaks[0]).toBeGreaterThan(0.003);
  expect(a.peaks[1]).toBeGreaterThan(0.003);
  expect(e.decodes).toBe(1);
  expect(a.decodes).toBe(2);
});

test("Stop all, closing the piano and a newer key each cancel a delayed audition", async ({ page }) => {
  const keys = await piano(page);
  const toggle = page.getByRole("button", { name: "Piano keyboard" });
  await holdNext(page);
  await keys.getByRole("button", { name: /^C4/ }).click();
  await pending(page);
  await page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.stopAll());
  await release(page);
  expect(await rms(page, 400)).toBeLessThan(0.0001);

  await holdNext(page);
  await keys.getByRole("button", { name: /^G4/ }).click();
  await pending(page);
  await toggle.click();
  await expect(keys).toHaveCount(0);
  await release(page);
  expect(await rms(page, 400)).toBeLessThan(0.0001);

  await toggle.click();
  await holdNext(page);
  await keys.getByRole("button", { name: /^E4/ }).click();
  await pending(page);
  await keys.getByRole("button", { name: /^A4/ }).click();
  await release(page);
  const latest = await levels(page);
  expect(latest.peaks[1]).toBeGreaterThan(0.003);
  expect(latest.peaks[0]).toBeLessThan(0.002);
});
