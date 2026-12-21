import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { fakeMicArgs, MIC_FILES } from "./fixtures.ts";

test.use({ launchOptions: { args: fakeMicArgs(MIC_FILES.a4) } });

type Readout = {
  micOpens: number;
  times: number[];
  levels: number[];
  cues: { time: number; label: string }[];
};
type Probe = { __oakStrudel: OakStrudel; probe: Readout };

async function open(page: Page, query = "") {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/src/answers/e2e/reading.html${query}`);
  const sing = page.getByRole("button", { name: "Sing", exact: true });
  await expect(sing).toBeVisible({ timeout: 15000 });
  await page.evaluate(() => {
    const state = globalThis as unknown as Probe;
    const oak = state.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    const probe: Readout = { micOpens: 0, times: [], levels: [], cues: [] };
    const request = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (options) => {
      probe.micOpens++;
      return request(options);
    };
    state.probe = probe;
    oak.playEvents = (plan, opts) => {
      const handle = play(plan, opts);
      for (const event of plan.events)
        if (event.value.s === "rim") probe.times.push(handle.startTime + event.at);
      return handle;
    };
    const phase = document.querySelector('[data-testid="sing-phase"]');
    window.setInterval(() => {
      if (!probe.times.length) return;
      const t = oak.ctx.currentTime;
      const label = phase?.textContent ?? "";
      if (probe.cues.at(-1)?.label !== label) probe.cues.push({ time: t, label });
      probe.times.forEach((at, i) => {
        if (t >= at && t < at + 0.18)
          probe.levels[i] = Math.max(probe.levels[i] ?? 0, oak.master.level().peak);
      });
    }, 5);
  });
  return sing;
}

for (const [query, beat] of [
  ["?cadence", 0.75],
  ["", 0.5],
] as const) {
  test(
    query
      ? "lesson cadence at 80 bpm has all four audible clicks"
      : "sight checkpoint at 120 bpm has all four audible clicks",
    async ({ page }) => {
      const sing = await open(page, query);
      let delayed = 0;
      await page.route(/rim.*\.(flac|wav|mp3|ogg)/i, async (route) => {
        delayed++;
        await new Promise((resolve) => setTimeout(resolve, 240));
        await route.continue();
      });
      await sing.press("Enter");
      await expect(page.getByTestId("sing-phase")).toContainText("Sing now", { timeout: 19000 });
      const { times, levels, cues } = await page.evaluate(() => (globalThis as unknown as Probe).probe);
      expect(delayed).toBeGreaterThan(0);
      expect(times).toHaveLength(4);
      expect(levels).toHaveLength(4);
      expect(Math.min(...levels)).toBeGreaterThan(0.2);
      expect(levels[0]).toBeGreaterThan(Math.max(...levels.slice(1)) * 1.2);
      const first = times[0] ?? 0;
      for (let i = 0; i < 4; i++) expect(times[i]).toBeCloseTo(first + beat * i, 3);
      for (const [i, label] of [
        "Count-in: 1",
        "Count-in: 2",
        "Count-in: 3",
        "Count-in: 4",
        "Sing now.",
      ].entries()) {
        const at = cues.find((c) => c.label === label)?.time ?? -1;
        expect(at - first - beat * i).toBeGreaterThanOrEqual(-0.02);
        expect(at - first - beat * i).toBeLessThan(0.14);
      }
    },
  );
}

test("failed click and failed home sounds leave the mic closed, then a retry works", async ({ page }) => {
  const sing = await open(page);
  await page.evaluate(() => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    const preload = oak.preload.bind(oak);
    const faults = ["rim", "piano"];
    oak.preload = async (spec, progress) => {
      if (spec.sounds[0]?.s === faults[0] && faults.length) {
        return { warmed: 0, synths: 0, ms: 0, missing: faults.splice(0, 1) };
      }
      return preload(spec, progress);
    };
  });
  for (const cause of ["count-in couldn’t load", "singing cue didn’t finish"]) {
    await sing.click();
    await expect(page.getByRole("alert")).toContainText(cause);
    expect(await page.evaluate(() => (globalThis as unknown as Probe).probe.micOpens)).toBe(0);
    await expect(page.locator("[data-ready]")).toHaveAttribute("data-ready", "false");
  }
  await sing.click();
  await expect(page.getByTestId("sing-phase")).toContainText("Take recorded.", { timeout: 19000 });
  await expect(page.locator("[data-ready]")).toHaveAttribute("data-ready", "true");
});

for (const mode of ["home", "count-in", "stop"] as const) {
  test(
    mode === "stop"
      ? "Stop cancels upcoming clicks and records no answer"
      : `replacing the ${mode} cancels the take`,
    async ({ page }) => {
      const sing = await open(page);
      await sing.click();
      if (mode === "home") {
        await page.waitForFunction(
          () => (globalThis as unknown as Probe).__oakStrudel.coordinator.get().kind === "plan",
        );
      } else await expect(page.getByTestId("sing-phase")).toContainText("Count-in: 1", { timeout: 15000 });
      if (mode === "stop") {
        await page.getByRole("button", { name: "Stop", exact: true }).click();
        await expect
          .poll(() => page.evaluate(() => (globalThis as unknown as Probe).probe.levels.length))
          .toBe(4);
        const levels = await page.evaluate(() => (globalThis as unknown as Probe).probe.levels);
        expect(Math.max(...levels.slice(1))).toBeLessThan(0.01);
      } else {
        await page.evaluate(() => {
          const oak = (globalThis as unknown as Probe).__oakStrudel;
          oak.playEvents({
            events: [{ at: 0, dur: 0.6, value: { s: "sine", note: 62 } }],
            durationSec: 0.6,
            preload: [],
          });
        });
        await expect(page.getByRole("alert")).toContainText("Press Sing");
        expect(await page.evaluate(() => (globalThis as unknown as Probe).probe.micOpens)).toBe(
          mode === "home" ? 0 : 1,
        );
      }
      await expect(sing).toBeEnabled();
      await expect(page.locator("[data-ready]")).toHaveAttribute("data-ready", "false");
    },
  );
}

test("the trial's 3/4 meter sets the count even with a 4/4 checkpoint default", async ({ page }) => {
  const sing = await open(page, "?triple");
  await sing.click();
  await expect(page.getByTestId("sing-phase")).toContainText("Sing now", { timeout: 15000 });
  const { times, levels, cues } = await page.evaluate(() => (globalThis as unknown as Probe).probe);
  expect(times).toHaveLength(3);
  expect(Math.min(...levels)).toBeGreaterThan(0.2);
  const elapsed = (cues.at(-1)?.time ?? 0) - (times[0] ?? 0);
  expect(elapsed).toBeGreaterThanOrEqual(1.5);
  expect(elapsed).toBeLessThan(1.65);
});

test("an opening rest gets its own wait after the count", async ({ page }) => {
  const sing = await open(page, "?rest");
  await sing.click();
  await expect(page.getByTestId("sing-phase")).toContainText("Sing now", { timeout: 15000 });
  const { cues, times } = await page.evaluate(() => (globalThis as unknown as Probe).probe);
  expect(cues.slice(-3).map((c) => c.label)).toEqual(["Count-in: 4", "Get ready…", "Sing now."]);
  const first = times[0] ?? 0;
  const elapsed = (cues.at(-1)?.time ?? 0) - first;
  expect(elapsed).toBeGreaterThanOrEqual(2.5);
  expect(elapsed).toBeLessThan(2.65);
});
