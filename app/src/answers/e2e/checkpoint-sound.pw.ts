import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

import { fakeMicArgs, MIC_FILES } from "./fixtures.ts";

test.use({ launchOptions: { args: fakeMicArgs(MIC_FILES.a4) } });

type Measurement = {
  starts: number[];
  plans: { at: number; dur: number; n: number }[][];
  ready: number;
  opened: number[];
  peaks: number[];
};
type Probe = { __oakStrudel: OakStrudel; probe: Measurement };

test("Stop all cancels a card even before its player has loaded", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/e2e/reading.html");
  await expect(page.getByTestId("sing-phase")).toBeVisible({ timeout: 25_000 });
  const active = await page.evaluate(async () => {
    const cards = "/src/lib/audition.ts";
    const bus = "/src/lib/oak.ts";
    const { auditionCode } = (await import(cards)) as typeof import("../../lib/audition.ts");
    const { stopAllAudio } = (await import(bus)) as typeof import("../../lib/oak.ts");
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    await oak.unlock();
    const stop = auditionCode('setcpm(30)\nmel: note("eb4").s("sine")', 1);
    stopAllAudio();
    await new Promise((resolve) => setTimeout(resolve, 450));
    const who = oak.coordinator.get().kind;
    stop();
    return who;
  });
  expect(active).toBeNull();
});

test("a finished checkpoint card may ring, but only until another card starts", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/e2e/reading.html");
  await expect(page.getByTestId("sing-phase")).toBeVisible({ timeout: 25_000 });
  const read = await page.evaluate(async () => {
    const path = "/src/lib/audition.ts";
    const { auditionCode } = (await import(path)) as typeof import("../../lib/audition.ts");
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    await oak.unlock();
    await oak.preload({ sounds: [{ s: "piano", notes: [63, 69] }] });
    const first = 'setcpm(100)\nmel: note("eb4").s("piano")';
    const second = 'setcpm(60)\nmel: note("~ a4").s("piano")';
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const play = (code: string) => new Promise<boolean>((resolve) => auditionCode(code, 1, resolve));
    const ok = await play(first);
    const ring = oak.master.level().peak;
    const stop = auditionCode(second, 1);
    const until = performance.now() + 5000;
    while (oak.coordinator.get().kind !== "pattern-player" && performance.now() < until) await delay(8);
    // The second excerpt begins with half a bar of silence. Any sound here belongs to the first.
    await delay(135);
    let tail = 0;
    for (let i = 0; i < 20; i++) {
      tail = Math.max(tail, oak.master.level().peak);
      await delay(10);
    }
    let heard = 0;
    for (let i = 0; i < 48; i++) {
      heard = Math.max(heard, oak.master.level().peak);
      await delay(10);
    }
    stop();
    await delay(150);
    return { ok, ring, tail, heard, stopped: oak.master.level().peak };
  });
  expect(read.ok).toBe(true);
  expect(read.ring).toBeGreaterThan(0.005);
  expect(read.heard).toBeGreaterThan(0.01);
  expect(read.stopped).toBeLessThan(0.001);
  expect(read.tail, JSON.stringify(read)).toBeLessThan(0.001);
});

for (const [query, label, notes] of [
  ["degree", "Hear the key", 0],
  ["resolve", "Hear the key and first note", 1],
  ["repeat", "Hear it", 3],
] as const) {
  test(`generated ${query} gives the same single cadence on replay and on Sing`, async ({ page }) => {
    await page.routeWebSocket(/.*/, () => {});
    await page.goto(`/src/answers/e2e/reading.html?${query}`);
    const sing = page.getByRole("button", { name: "Sing", exact: true });
    await expect(sing).toBeVisible({ timeout: 20000 });
    await page.evaluate(() => {
      const state = globalThis as unknown as Probe;
      const oak = state.__oakStrudel;
      const probe: Measurement = { starts: [], plans: [], opened: [], ready: 0, peaks: [] };
      state.probe = probe;
      const play = oak.playEvents.bind(oak);
      oak.playEvents = (plan, opts) => {
        const h = play(plan, opts);
        probe.starts.push(h.startTime);
        probe.plans.push(plan.events.map((e) => ({ at: e.at, dur: e.dur, n: Number(e.value.note) })));
        return h;
      };
      const mic = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = (opts) => {
        probe.opened.push(oak.ctx.currentTime);
        return mic(opts);
      };
      window.setInterval(() => {
        const phase = document.querySelector('[data-testid="sing-phase"]');
        const elapsed = oak.ctx.currentTime - (probe.starts[0] ?? Infinity);
        const times = [...new Set(probe.plans[0]?.map((e) => e.at))];
        times.forEach((at, i) => {
          if (elapsed > at && elapsed < at + 0.23)
            probe.peaks[i] = Math.max(probe.peaks[i] ?? 0, oak.master.level().peak);
        });
        if (phase?.textContent === "Sing now." && !probe.ready) probe.ready = oak.ctx.currentTime;
      }, 10);
    });
    const read = () => page.evaluate(() => (globalThis as unknown as Probe).probe);
    const hear = page.getByRole("button", { name: label, exact: true });
    await expect(hear).toBeVisible();
    await expect(page.getByTestId("play-stimulus")).toHaveCount(0);
    await expect(page.getByTestId("sing-how")).toContainText(
      query === "resolve" ? "first note" : "hear the key",
    );
    await expect(page.getByTestId("sing-how")).toContainText("Sing now");
    await hear.press("Enter");
    await expect(hear).toBeVisible({ timeout: 24000 });
    const first = await read();
    expect(first.plans).toHaveLength(1);
    expect(first.opened).toHaveLength(0);
    const events = first.plans[0] ?? [];
    const times = [...new Set(events.map((e) => e.at))];
    expect(times.length).toBe(4 + notes);
    expect(times.slice(0, 4).every((at) => events.filter((e) => e.at === at).length >= 3)).toBe(true);
    expect(events.filter((e) => e.at > (times[3] ?? 0))).toHaveLength(notes);
    expect(first.peaks).toHaveLength(times.length);
    expect(Math.min(...first.peaks)).toBeGreaterThan(0.005);
    await page.getByRole("button", { name: "Can't sing now" }).press("Enter");
    const quiet = page.getByTestId("quiet-play");
    if (query !== "repeat") await expect(quiet).toHaveAccessibleName(label);
    await quiet.press("Enter");
    await expect.poll(async () => (await read()).plans.length).toBe(2);
    await page.getByRole("button", { name: "Sing it after all" }).press("Enter");
    await sing.press("Enter");
    await expect.poll(async () => (await read()).ready, { timeout: 17000 }).toBeGreaterThan(0);
    const result = await read();
    expect(result.plans).toHaveLength(3);
    expect(result.plans.every((plan) => JSON.stringify(plan) === JSON.stringify(events))).toBe(true);
    const start = result.starts[2] ?? 0;
    expect(result.opened).toHaveLength(1);
    const beat = times[1] ?? 0;
    const end = Math.max(...events.map((e) => e.at + e.dur));
    expect((result.opened[0] ?? 0) - start).toBeGreaterThanOrEqual(end - 0.01);
    expect(result.ready - start).toBeGreaterThanOrEqual(end + beat - 0.07);
    expect(result.ready - start).toBeLessThan(end + beat + 0.65);
    await expect(page.getByRole("button", { name: /Try again/ })).toBeVisible({ timeout: 7500 });
    await expect(hear).toBeVisible();
    if (query !== "repeat") {
      await hear.press("Enter");
      await expect.poll(async () => (await read()).plans.length).toBe(4);
      expect(JSON.stringify((await read()).plans[3]) === JSON.stringify(events)).toBe(true);
      await page.getByRole("button", { name: "Stop", exact: true }).press("Enter");
    }
  });
}
