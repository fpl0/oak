import { writeFile } from "node:fs/promises";
import type { OakStrudel } from "@oak/strudel";
import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the live wave follows the envelope through attack, decay, sustain and release", async ({
  page,
}, info) => {
  await seed(page, "A1.L02 done");
  await page.setViewportSize({ width: 1152, height: 790 });
  await page.goto("/learn/A1.L03?step=S3");
  await stepIs(page, "S3");
  const scope = page.getByTestId("scope-panel");
  const wave = scope.getByTestId("scope-wave");
  const play = page.getByTestId("play-toggle");
  await expect(wave).toBeVisible();
  await play.click();
  await expect(scope).toHaveAttribute("data-heard", "1");
  await expect(wave).toHaveAccessibleName(/Wave height follows the sound level/);
  const diagram = scope.getByTestId("probe-svg");
  await expect(diagram).toHaveAccessibleName(/Attack .* decay .* sustain .* release/);
  await expect(diagram.locator("text").filter({ hasText: /^[ADSR]$/ })).toHaveText(["A", "D", "S", "R"]);
  const curve = await scope.getByTestId("probe-curve").getAttribute("d");
  const result = await page.evaluate(async () => {
    const oak = (window as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="scope-wave"]');
    const g = canvas?.getContext("2d");
    if (!canvas || !g) throw new Error("Missing scope canvas");
    const w = canvas.width,
      h = canvas.height;
    const buf = new Float32Array(oak.scope.fftSize);
    const frames = [];
    const snapshots: Record<string, string> = {};
    const origin = performance.now();
    // Measure a complete loop after playback starts. One bar at 100 BPM lasts 2400 ms.
    const next = Math.floor(Math.max(0, oak.transport.audibleCycle())) + 1;
    while (performance.now() - origin < 8500) {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const ms = Math.round((oak.transport.audibleCycle() - next) * 2400);
      if (ms < 0) continue;
      if (ms > 1700) break;
      const signal = oak.scope.wave(buf);
      const peak = Math.max(...signal.map(Math.abs));
      // Measure the actual painted green trace, excluding the neutral centre line.
      const data = g.getImageData(0, 0, w, h).data;
      let top = h,
        bottom = -1;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = 4 * (y * w + x);
          if ((data[i + 1] ?? 0) - (data[i] ?? 0) > 25) {
            top = Math.min(y, top);
            bottom = y;
            break;
          }
        }
      }
      const pixels = Math.max(0, bottom - top + 1);
      const fraction = pixels / h;
      frames.push({ ms, peak, pixels, fraction, rms: oak.master.level().rms });
      for (const t of [120, 310, 550, 800, 1100, 1450]) {
        if (ms >= t && !snapshots[t]) snapshots[t] = canvas.toDataURL("image/png");
      }
    }
    return { frames, snapshots };
  });
  const { frames, snapshots } = result;
  for (const [t, png] of Object.entries(snapshots))
    await writeFile(info.outputPath(`${t}.png`), Buffer.from(png.split(",")[1] ?? "", "base64"));
  await writeFile(info.outputPath("frames.json"), JSON.stringify(frames));
  await scope.screenshot({ path: info.outputPath("panel.png") });
  await noOverflow(page);
  await play.click();
  await expect(scope).toHaveAttribute("data-heard", "0");
  await expect(scope.getByTestId("probe-curve")).toHaveAttribute("d", curve ?? "");
  const maximum = (from: number, to: number, field: "fraction" | "peak" | "rms" = "fraction") =>
    Math.max(...frames.filter((f) => f.ms >= from && f.ms < to).map((f) => f[field]));
  const crest = maximum(240, 390);
  const held = maximum(520, 600);
  expect(crest).toBeGreaterThan(0.45);
  expect(crest).toBeLessThan(0.95);
  expect(maximum(70, 145)).toBeLessThan(0.75 * crest);
  expect(held / crest).toBeGreaterThan(0.35);
  expect(held / crest).toBeLessThan(0.7);
  for (const field of ["peak", "rms"] as const) {
    const relative = maximum(520, 600, field) / maximum(240, 390, field);
    expect(Math.abs(relative - held / crest)).toBeLessThan(0.15);
  }
  const tail = maximum(960, 1150);
  expect(tail).toBeGreaterThan(0);
  expect(tail).toBeLessThan(0.8 * held);
  expect(maximum(1500, 1650)).toBe(0);
  await page.setViewportSize({ width: 760, height: 720 });
  await noOverflow(page);
  await scope.screenshot({ path: info.outputPath("stopped-760.png") });
});
