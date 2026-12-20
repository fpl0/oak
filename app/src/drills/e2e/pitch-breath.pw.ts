import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

type ReplayProbe = { __oakStrudel: OakStrudel; replay: Promise<{ peaks: number[]; moves: boolean }> };

test("a replay leaves air between the piano notes and a miss offers the other direction", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.pit.compare");
  await page.getByTestId("start-set").click({ timeout: 40_000 });
  const replay = page.getByRole("button", { name: /Hear it again/ });
  await expect(replay).toBeVisible({ timeout: 40_000 });
  await page.evaluate(() => {
    const probe = globalThis as unknown as ReplayProbe;
    const oak = probe.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 1024;
    oak.master.analyser.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const peak = () => {
      meter.getFloatTimeDomainData(samples);
      return samples.reduce((max, n) => Math.max(max, Math.abs(n)), 0);
    };
    probe.replay = new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(Error("Replay never sounded")), 5000);
      oak.playEvents = (plan, opts) => {
        oak.playEvents = play;
        const handle = play(plan, opts);
        const first = plan.events[0];
        const second = plan.events[1];
        if (!first || !second) return handle;
        const peaks: number[] = [];
        const read = () => {
          const t = oak.ctx.currentTime - handle.startTime;
          if (!peaks.length && t > first.at + 0.18) peaks.push(peak());
          if (peaks.length === 1 && t > second.at - 0.014) peaks.push(peak());
          if (t < second.at + 0.15) return setTimeout(read, 3);
          peaks.push(peak());
          clearTimeout(deadline);
          resolve({ peaks, moves: first.value.note !== second.value.note });
        };
        read();
        return handle;
      };
    });
  });
  await replay.click();
  const result = await page.evaluate(() => (globalThis as unknown as ReplayProbe).replay);
  expect(result.peaks[0]).toBeGreaterThan(0.001);
  expect(result.peaks[1]).toBeLessThan(0.001);
  expect(result.peaks[2]).toBeGreaterThan(0.001);
  await expect(replay).toBeVisible();
  await page.keyboard.press(result.moves ? "3" : "2");
  await expect(page.getByTestId("trial-feedback")).toBeVisible();
  await page.keyboard.press("p");
  await expect(page.getByTestId("stage-text")).toHaveText("Your answer first, then Oak’s answer");
});
