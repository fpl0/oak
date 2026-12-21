import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

type Probe = { __oakStrudel: OakStrudel; unblock?: () => void; waiting?: boolean };

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/settings/voice");
  await expect(page.getByTestId("rerun-mic")).toBeVisible({ timeout: 25_000 });
  await page.evaluate(async () => {
    const path = "/src/answers/e2e/lesson-timbre.tsx";
    await (await import(path)).mount();
  });
});

test("a completed piano may ring while idle but never under a new synth question", async ({ page }) => {
  const play = page.getByTestId("play-stimulus");
  const next = page.getByRole("button", { name: "Next example" });
  await play.click();
  await expect(play).toHaveText("Play again", { timeout: 8000 });
  const tail = await page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().peak);
  await next.click();
  await play.click();
  await expect(play).toHaveText("Stop");
  const levels = await page.evaluate(async () => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 8192;
    oak.master.analyser.connect(meter);
    await new Promise((resolve) => setTimeout(resolve, 400));
    const samples = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(samples);
    oak.master.analyser.disconnect(meter);
    return [311.13, 622.26, 440, 880].map((hz) => {
      let x = 0,
        y = 0;
      for (let i = 0; i < samples.length; i++) {
        const phase = (i * 2 * Math.PI * hz) / oak.ctx.sampleRate;
        const sample = (samples[i] ?? 0) * (0.5 - 0.5 * Math.cos((i * 2 * Math.PI) / samples.length));
        x += sample * Math.cos(phase);
        y += sample * Math.sin(phase);
      }
      return (Math.hypot(x, y) * 4) / samples.length;
    });
  });
  const old = Math.hypot(...levels.slice(0, 2));
  const now = Math.hypot(...levels.slice(2));
  expect(tail).toBeGreaterThan(0.005);
  expect(now).toBeGreaterThan(0.005);
  expect(old).toBeLessThan(now * 0.05);
});

test("Stop all audio cancels both sounding and queued notes of a lesson", async ({ page }) => {
  const play = page.getByTestId("play-stimulus");
  const next = page.getByRole("button", { name: "Next example" });
  await next.click();
  await next.click();
  await play.click();
  await expect(play).toHaveText("Stop");
  const peak = () => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().peak);
  await expect.poll(peak).toBeGreaterThan(0.005);
  await page.keyboard.press("Control+.");
  await expect(play).toHaveText("Play again", { timeout: 800 });
  await expect.poll(peak, { timeout: 600 }).toBeLessThan(0.0001);
  const worst = await page.evaluate(async () => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    let peak = 0;
    const end = oak.ctx.currentTime + 1.65;
    while (oak.ctx.currentTime < end) {
      await new Promise((resolve) => setTimeout(resolve, 20));
      peak = Math.max(peak, oak.master.level().peak);
    }
    return peak;
  });
  expect(worst).toBeLessThan(0.0001);
});

for (const [id, label] of [
  ["play-stimulus", "Play"],
  ["hear-alone", "The tune alone"],
] as const) {
  test(`Stop all while loading ${id} leaves a fresh action and no delayed notes or replay charge`, async ({
    page,
  }) => {
    const play = page.getByTestId(id);
    await expect(play).toHaveText(label, { timeout: 7500 });
    await page.evaluate(() => {
      const w = globalThis as unknown as Probe;
      const oak = w.__oakStrudel;
      const preload = oak.preload.bind(oak);
      oak.preload = async (spec) => {
        oak.preload = preload;
        w.waiting = true;
        await new Promise<void>((resolve) => {
          w.unblock = resolve;
        });
        return preload(spec);
      };
    });
    await play.click();
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Probe).waiting)).toBe(true);
    await page.keyboard.press("Control+.");
    try {
      await expect.soft(play).toHaveText(label, { timeout: 600 });
    } finally {
      await page.evaluate(() => (globalThis as unknown as Probe).unblock?.());
    }
    await page.waitForTimeout(500);
    await expect.soft(play).toHaveText(label, { timeout: 350 });
    await expect(page.getByTestId("heard-review")).toHaveText("0", { timeout: 300 });
    await expect(page.getByTestId("stimulus")).toContainText("3 plays included");
    await play.click();
    if (id === "play-stimulus") await expect(play).toHaveText("Play again");
    else await expect(page.getByTestId("heard-review")).toHaveText("1");
  });
}

test("Stop all during a passive listening block stays stopped between examples", async ({ page }) => {
  await page.getByRole("button", { name: "Use listening block" }).click();
  const play = page.getByTestId("passive-play");
  await play.click({ timeout: 4000 });
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().peak))
    .toBeGreaterThan(0.005);
  await page.keyboard.press("Control+.");
  await expect.soft(play).toHaveText("Start again", { timeout: 550 });
  await page.waitForTimeout(1100);
  await expect(page.getByTestId("passive-progress")).toHaveText("Stopped", { timeout: 500 });
  await expect(page.getByTestId("passive-names").getByRole("listitem")).toHaveCount(0);
  await expect(page.getByTestId("passive-done")).toHaveCount(0);
  // Restart, let the first example finish, then stop in the silent gap before the next example.
  await play.click();
  const names = page.getByTestId("passive-names").getByRole("listitem");
  await expect(names).toHaveCount(1, { timeout: 5000 });
  await page.keyboard.press("Control+.");
  await expect(play).toHaveText("Start again");
  await page.waitForTimeout(1100);
  await expect(page.getByTestId("passive-progress")).toHaveText("Stopped");
  await expect(names).toHaveCount(1);
});
