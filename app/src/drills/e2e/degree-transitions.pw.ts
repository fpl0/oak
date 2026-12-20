import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { waitForDegreeTarget } from "../../../../e2e/support/degree.ts";
import { stack } from "./playwright.config.ts";

type Probe = {
  __oakStrudel: OakStrudel;
  plays: { start: number; last: number; lead: number }[];
  peak: (at: number, until: number) => number;
};

test("the degree follows a clean cadence and rapid Next does not start a fragment of feedback", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL },
    data: { point: "after U03.L07", mic: true, practice: false },
  });
  expect(seed.ok()).toBe(true);
  // Keep the first response a miss with an automatic comparison, never a sung follow-up.
  await page.addInitScript(() => {
    Object.assign(window, { __oakDrillForce: { 0: { category: "deg.5", level: 1, sung: false } } });
  });
  await page.goto("/practice/fam.deg.fet-major");
  await page.getByRole("spinbutton", { name: "Start at level" }).fill("1", { timeout: 30000 });
  await page.evaluate(async () => {
    const path = "/src/lib/oak.ts";
    const { getOak }: typeof import("../../lib/oak.ts") = await import(path);
    const oak = await getOak();
    const probe = globalThis as unknown as Probe;
    const play = oak.playEvents.bind(oak);
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 32768;
    oak.master.analyser.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    probe.plays = [];
    oak.playEvents = (plan, opts) => {
      const handle = play(plan, opts);
      probe.plays.push({
        start: handle.startTime,
        last: handle.startTime + (plan.events.at(-1)?.at ?? 0),
        lead: handle.startTime - oak.ctx.currentTime,
      });
      return handle;
    };
    probe.peak = (at, until) => {
      meter.getFloatTimeDomainData(samples);
      const now = oak.ctx.currentTime;
      const index = (s: number) => samples.length + Math.round((s - now) * oak.ctx.sampleRate);
      if (index(at) < 0 || until > now || until <= at) throw new Error("Missing audio window");
      return samples.subarray(index(at), index(until)).reduce((peak, v) => Math.max(peak, Math.abs(v)), 0);
    };
  });
  await page.getByTestId("start-set").click();
  const options = page.locator('[data-answer="degree-pad"]').getByRole("radio");
  await expect(options.first()).toBeFocused({ timeout: 30000 });
  await expect(options).toHaveCount(3);
  const stage = page.getByTestId("stage-text");
  await expect.poll(() => page.evaluate(() => (globalThis as unknown as Probe).plays.length)).toBe(1);
  await page.keyboard.press("ArrowRight");
  await expect(options.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("trial-feedback")).toHaveCount(0);
  await expect(options.nth(1)).toHaveAttribute("aria-checked", "false");
  await expect(stage).toContainText("Wait for your note");
  await page.evaluate(() => {
    const probe = globalThis as unknown as Probe;
    probe.__oakStrudel.stopAll();
    probe.plays = [];
  });
  await expect(stage).toContainText("Press R to retry");
  await page.keyboard.press("1");
  await expect(page.getByTestId("trial-feedback")).toHaveCount(0);
  await page.keyboard.press("r");
  await waitForDegreeTarget(page);
  await options.first().press("Enter");
  await expect(page.getByTestId("trial-feedback")).toHaveAttribute("data-correct", "false");
  await expect(page.getByTestId("next-trial")).toBeEnabled();
  const signal = await page.evaluate(async () => {
    const probe = globalThis as unknown as Probe;
    const clock = probe.__oakStrudel.ctx;
    const wait = async (ready: () => boolean) => {
      const end = performance.now() + 10000;
      while (!ready()) {
        if (performance.now() > end) throw new Error("The trial did not play");
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    };
    await wait(() => probe.plays.length >= 2);
    const feedback = probe.plays[1];
    if (!feedback) throw new Error("No automatic comparison");
    const requested = feedback.start - feedback.lead;
    await wait(() => clock.currentTime >= requested + 0.26);
    const press = clock.currentTime;
    document.querySelector<HTMLButtonElement>('[data-testid="next-trial"]')?.click();
    await wait(() => probe.plays.length >= 3);
    const next = probe.plays[2];
    if (!next) throw new Error("No new trial");
    await wait(() => clock.currentTime >= next.start + 0.1);
    const fragment = probe.peak(press - 0.09, next.start - 0.02);
    const first = probe.peak(next.start + 0.02, next.start + 0.09);
    await wait(() => clock.currentTime >= next.last + 0.125);
    return {
      fragment,
      first,
      chord: probe.peak(next.last - 0.35, next.last - 0.25),
      breath: probe.peak(next.last - 0.055, next.last - 0.005),
      target: probe.peak(next.last + 0.025, next.last + 0.115),
    };
  });
  expect.soft(signal.fragment).toBeLessThan(0.001);
  expect(signal.first).toBeGreaterThan(0.005);
  expect(signal.chord).toBeGreaterThan(0.005);
  expect(signal.breath).toBeLessThan(0.001);
  expect(signal.target).toBeGreaterThan(0.005);
});
