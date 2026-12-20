import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";

type Probe = { __oakStrudel: OakStrudel };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/settings/voice");
  await expect(page.getByTestId("rerun-mic")).toBeVisible({ timeout: 25_000 });
  await page.evaluate(async () => {
    const p = "/src/album/e2e/song-compare.tsx";
    await (await import(p)).mount();
  });
});

async function play(page: Page, id: string) {
  const b = page.getByTestId(id);
  await b.click();
  await expect(b).toHaveAttribute("data-state", "playing", { timeout: 4500 });
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().peak), {
      timeout: 1300,
    })
    .toBeGreaterThan(0.005);
}

const peak = (page: Page, duration: number) =>
  page.evaluate(async (duration) => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    let max = 0;
    const end = oak.ctx.currentTime + duration;
    while (oak.ctx.currentTime < end) {
      max = Math.max(max, oak.master.level().peak);
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
    return max;
  }, duration);

test("Stop releases the current section's held notes", async ({ page }) => {
  await play(page, "before");
  await page.getByTestId("before").click();
  await expect(page.getByTestId("before")).toHaveAttribute("data-state", "stopped");
  await page.waitForTimeout(170);
  expect(await peak(page, 1)).toBeLessThan(0.0001);
});

test("Switching versions sounds only the incoming part", async ({ page }) => {
  await play(page, "before");
  await play(page, "after");
  const levels = await page.evaluate(async () => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 8192;
    oak.master.analyser.connect(meter);
    await new Promise((resolve) => setTimeout(resolve, 420));
    const samples = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(samples);
    oak.master.analyser.disconnect(meter);
    return [440, 880, 311.13].map((hz) => {
      let x = 0,
        y = 0;
      for (let i = 0; i < samples.length; i++) {
        const phase = (i * 2 * Math.PI * hz) / oak.ctx.sampleRate;
        const s = (samples[i] ?? 0) * (0.5 - 0.5 * Math.cos((i * 2 * Math.PI) / samples.length));
        x += s * Math.cos(phase);
        y += s * Math.sin(phase);
      }
      return (4 * Math.hypot(x, y)) / samples.length;
    });
  });

  expect(levels[2]).toBeGreaterThan(0.005);
  expect(Math.hypot(...levels.slice(0, 2))).toBeLessThan((levels[2] ?? 0) * 0.05);
});

test("Playing a song once keeps the first attack from repeating after the final bar", async ({ page }) => {
  await play(page, "once");
  await page.waitForTimeout(1450);
  expect(await peak(page, 0.9)).toBeLessThan(0.0001);
  await expect(page.getByTestId("once")).toHaveAttribute("data-state", "stopped");
});

test("A section on repeat plays past the song length and yields to Stop all", async ({ page }) => {
  await play(page, "after");
  await page.waitForTimeout(2350);
  expect(await peak(page, 0.3)).toBeGreaterThan(0.005);
  await page.keyboard.press("Control+.");
  await expect(page.getByTestId("after")).toHaveAttribute("data-state", "stopped");
  await page.waitForTimeout(170);
  expect(await peak(page, 0.5)).toBeLessThan(0.0001);
});
