import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

type Probe = { __oakStrudel: OakStrudel; tone: (f: number) => number; disconnect: () => void };

test("early listening studies keep the opening melody audible over the band", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  for (const unit of ["U02", "U03"]) {
    const balance = await page.evaluate(async (unit) => {
      const path = "/src/session/e2e/listening-mix.ts";
      const probe: typeof import("./listening-mix.ts") = await import(path);
      return probe.openingBalance(unit);
    }, unit);
    // Both compare takes start each bar with the note the learner is
    // following. Allow slightly more bass on the denser rebuild downbeat.
    for (const db of balance.compare) expect.soft(db, unit).toBeGreaterThan(-2);
    expect.soft(balance.rebuild, unit).toBeGreaterThan(-4);
    expect([...balance.compare, balance.rebuild].every(Number.isFinite)).toBe(true);
  }
});

test("a finished line can ring out, but the next reference starts on its own", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Follow a melody", exact: true }).click();
  const panel = page.getByTestId("follow-line");
  const button = (name: string) => panel.getByRole("button", { name, exact: true });
  await panel.getByLabel("Reference pitch", { exact: true }).selectOption("77");
  const editor = panel.locator(".cm-content");
  await editor.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('note("c4 c4 c4")');
  const mine = button("Play my line");
  const next = button("Hear reference");
  await next.click();
  await expect(button("Stop")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel?.master.level().rms ?? 0))
    .toBeGreaterThan(0.001);
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const oak = w.__oakStrudel;
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 4096;
    meter.smoothingTimeConstant = 0;
    oak.master.analyser.connect(meter);
    const bins = new Float32Array(meter.frequencyBinCount);
    w.tone = (hz) => {
      meter.getFloatFrequencyData(bins);
      const n = Math.round((hz * meter.fftSize) / oak.ctx.sampleRate);
      return Math.max(...bins.slice(n - 1, n + 2));
    };
    w.disconnect = () => oak.master.analyser.disconnect(meter);
  });
  const tone = (hz: number) => page.evaluate((hz) => (globalThis as unknown as Probe).tone(hz), hz);
  const sounding = (hz: number) =>
    expect.poll(() => tone(hz), { intervals: [30, 50, 80] }).toBeGreaterThan(-47);
  await sounding(698.5);
  const baseline = await tone(523.25);
  await button("Stop").click();
  await mine.click();
  await sounding(523.25);
  await expect.poll(() => mine.isVisible(), { intervals: [30], timeout: 8000 }).toBe(true);
  const idle = await tone(523.25);
  await next.click();
  await sounding(698.5);
  const old = await tone(523.25);
  // The earlier piano note has a strong second harmonic around 523 Hz.
  await page.evaluate(() => (globalThis as unknown as Probe).disconnect());
  expect(idle).toBeGreaterThan(-58);
  expect(old).toBeLessThan(Math.max(baseline + 7, -64));
});

test("Listening room keeps the gap free while echoing a piano bar at both speeds", async ({ page }) => {
  test.setTimeout(80000);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  await room.getByRole("radio", { name: "Write by ear" }).click();
  await room
    .getByRole("combobox", { name: "Choose a challenge" })
    .selectOption({ label: "J4 · Back before midnight" });
  await button("Practise one bar").click();
  await room.getByLabel("Bar to practise").selectOption("1");
  const stage = room.getByTestId("echo-stage").locator('[aria-current="step"]');
  for (const slow of [false, true]) {
    if (slow) await button("¾ speed").click();
    await button("Echo this bar").click();
    await expect(stage).toHaveText("Listen");
    const result = await page.evaluate(async () => {
      const oak = (globalThis as unknown as Probe).__oakStrudel;
      const cps = oak.transport.cps();
      const stage = () => document.querySelector("[data-testid=echo-stage] [aria-current=step]")?.textContent;
      const peaks = [0, 0, 0],
        cues = new Set<string>();
      while (oak.transport.audibleCycle() < 2.85 && oak.transport.get().playing) {
        const position = oak.transport.audibleCycle();
        const bar = Math.floor(position);
        if (position - bar > 0.21 && position - bar < 0.85) {
          cues.add(`${bar} ${stage()}`);
          peaks[bar] = Math.max(peaks[bar] ?? 0, oak.master.level().rms);
        }
        await new Promise((r) => setTimeout(r, 30));
      }
      return { cps, peaks, cues: [...cues] };
    });
    await expect(button("Echo this bar")).toBeVisible();
    expect(result.cps).toBeCloseTo((slow ? 102 : 136) / 240, 3);
    expect(result.cues).toEqual(["0 Listen", "1 Your turn", "2 Listen again"]);
    expect(result.peaks[0]).toBeGreaterThan(0.005);
    expect(result.peaks[2]).toBeGreaterThan(0.005);
    expect(result.peaks[1]).toBeLessThan(0.001);
  }
});

test("the melody follows two reference beats and one quiet beat, then ends", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Follow a melody", exact: true }).click();
  const panel = page.getByTestId("follow-line");
  await panel.getByLabel("Reference pitch", { exact: true }).selectOption("77");
  await panel.getByLabel(/Play .* before the melody/).check();
  const play = panel.getByRole("button", { name: /^Hear (it alone|the band)$/ });
  await play.click();
  await expect(panel).toContainText("Reference ·", { timeout: 15000 });
  const result = await panel.evaluate(async (panel) => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    const peaks = [0, 0, 0, 0, 0, 0];
    const cues = new Set<string>();
    const extra = oak.transport.haps(2, 3).length;
    while (oak.transport.audibleCycle() < 1.95 && oak.transport.get().playing) {
      const beat = oak.transport.audibleCycle() * 3;
      const i = Math.floor(beat);
      if (beat - i > 0.35 && beat - i < 0.78) {
        peaks[i] = Math.max(peaks[i] ?? 0, oak.master.level().rms);
        const stage = panel.textContent?.includes("Reference ·")
          ? "reference"
          : panel.textContent?.includes("Now follow")
            ? "melody"
            : "unknown";
        cues.add(`${Math.floor(i / 3)} ${stage}`);
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    return { extra, peaks, cues: [...cues] };
  });
  expect(result.extra).toBe(0);
  expect(result.cues).toEqual(["0 reference", "1 melody"]);
  expect(result.peaks.map((level) => level > 0.001)).toEqual([true, true, false, true, true, true]);
  await expect(play).toBeVisible();
  expect(
    await page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.transport.get().playing),
  ).toBe(false);
});
