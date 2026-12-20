import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

test("the drill piano stays audible across changes of sample without an abrupt loudness cue", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/e2e/reading.html");
  await expect(page.getByTestId("sing-phase")).toBeVisible({ timeout: 40000 });
  const result = await page.evaluate(async () => {
    const oak = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    await oak.unlock();
    const path = "/src/drills/runtime.ts";
    const { playSettled } = (await import(path)) as typeof import("../../drills/runtime.ts");
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 32768;
    oak.master.analyser.connect(meter);
    const notes = [52, 53, 55, 56, 58, 59, 60, 67, 70, 71, 72, 75, 76];
    await oak.preload({ sounds: [{ s: "piano", notes }] });
    const out: { note: number; attack: number; body: number; peak: number }[] = [];
    const x = new Float32Array(meter.fftSize);
    const band = (t0: number, t1: number, now: number) => {
      const a = x.slice(
        x.length + Math.round((t0 - now) * oak.ctx.sampleRate),
        x.length + Math.round((t1 - now) * oak.ctx.sampleRate),
      );
      return +(10 * Math.log10(a.reduce((s, n) => s + n * n, 0) / a.length)).toFixed(1);
    };
    for (const note of notes) {
      const h = playSettled(oak, {
        events: [{ at: 0, dur: 0.55, value: { s: "piano", note, gain: 0.8, release: 0.03 } }],
        durationSec: 0.61,
        preload: [],
      });
      const until = performance.now() + 2000;
      while (oak.ctx.currentTime < h.startTime + 0.495 && performance.now() < until)
        await new Promise((r) => setTimeout(r, 5));
      meter.getFloatTimeDomainData(x);
      const now = oak.ctx.currentTime - h.startTime;
      out.push({
        note,
        attack: band(0, 0.1, now),
        body: band(0.11, 0.38, now),
        peak: x.reduce((p, n) => Math.max(p, Math.abs(n)), 0),
      });
      await h.done;
    }
    return out;
  });
  for (const r of result) {
    expect(r.peak).toBeLessThan(0.95);
    expect(r.attack).toBeGreaterThan(-28);
    expect(r.body).toBeGreaterThan(-31);
  }
  for (const part of ["attack", "body"] as const) {
    const values = result.map((r) => r[part]);
    expect(Math.max(...values) - Math.min(...values)).toBeLessThan(6);
  }
});
