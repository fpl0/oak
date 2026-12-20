import type { OakStrudel } from "@oak/strudel";
import { expect, stepIs, test } from "./support.ts";

type Probe = { __oakStrudel: OakStrudel };

test("Show Strudel follows the full comparison through all four bars", async ({ page }) => {
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U05.L02?preview=true&step=S1");
  await stepIs(page, "S1");
  const loops = page.getByRole("group", { name: "Loops" }).getByRole("button");
  const progress = page.getByTestId("listen-progress");
  await expect(page.getByTestId("piano-roll")).toBeHidden();
  await expect(loops.first()).toHaveAccessibleName("Play Loop 1, 4 bars");
  await loops.first().press("Enter");
  await expect(progress).toHaveText("1 of 2 heard");
  await loops.last().press("Enter");
  await expect(loops.last()).toHaveAttribute("aria-pressed", "true");
  const bars = await page.evaluate(async () => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 8192;
    oak.master.analyser.connect(meter);
    const time = new Float32Array(meter.fftSize);
    const level = (midi: number) => {
      const step = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / oak.ctx.sampleRate;
      let a = 0;
      let b = 0;
      for (let i = 0; i < time.length; i++) {
        const x = (time[i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / time.length));
        a += x * Math.cos(i * step);
        b += x * Math.sin(i * step);
      }
      return (4 * Math.hypot(a, b)) / time.length;
    };
    const rows = [];
    const timeout = performance.now() + 14000;
    try {
      for (let i = 0; i < 4; i++) {
        while (oak.transport.audibleCycle() < i + 0.16) {
          if (performance.now() > timeout) throw new Error("Comparison did not advance");
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        meter.getFloatTimeDomainData(time);
        rows.push({
          counter: document.querySelector('[data-testid="bar-counter"]')?.textContent,
          before: level(60),
          after: level(61),
        });
      }
    } finally {
      oak.master.analyser.disconnect(meter);
    }
    return rows;
  });
  await expect(progress).toContainText("Both heard");
  await page.getByRole("button", { name: "Show Strudel" }).press("Enter");
  const bench = page.getByTestId("workbench");
  await expect(bench).toHaveAttribute("data-analysis", "ready");
  const roll = page.getByTestId("roll-canvas");
  await expect(roll).toBeVisible();
  const toggle = page.getByTestId("loop-toggle");
  // Sample the changing middle voice in the actual solo mix. Neither a stuck
  // two-bar loop nor a counter that wraps early should pass.
  for (const [i, bar] of bars.entries()) {
    expect(bar.counter).toMatch(new RegExp(`^${i + 1}\\.[1-4] / 4$`));
    const sounding = i < 2 ? bar.before : bar.after;
    expect(sounding).toBeGreaterThan(0.001);
    expect(sounding).toBeGreaterThan(2 * (i < 2 ? bar.after : bar.before));
  }
  await bench.screenshot({ path: test.info().outputPath("loop2.png") });
  await expect(bench).toHaveAttribute("data-piece-bars", "4");
  await expect(roll).toHaveAccessibleName("Piano roll, 12 notes in 4 bars");
  await expect(roll).toHaveAttribute("data-window", "0-4");
  await expect(roll).toHaveAttribute("data-notes", "12");
  await expect(page.getByTestId("roll-stale")).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(toggle).toHaveAccessibleDescription(/All 4 bars/);
  await expect(toggle).toContainText("Off");
  await expect(page.getByTestId("transport-key")).toHaveText("Lesson key · C major");
  await page.getByRole("button", { name: "Notes table" }).press("Enter");
  const notes = page.getByRole("table", { name: "Piano roll notes" });
  for (const bar of [1, 2, 3, 4]) {
    const chord = notes.getByRole("button", { name: new RegExp(`on chords, bar ${bar},`) });
    await expect(chord).toHaveCount(3);
    await expect(chord).toHaveText(bar <= 2 ? ["A3", "C4", "E4"] : ["A3", /C[♯#]4/, "E4"]);
  }
  await page.getByRole("button", { name: "Notes table" }).press("Enter");
  await page.setViewportSize({ width: 760, height: 720 });
  const transport = page.getByTestId("transport");
  await transport.screenshot({ path: test.info().outputPath("narrow.png") });
  expect(await transport.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Listen without looking" }).press("Enter");
  await expect(roll).toBeHidden();
  await expect(page.getByTestId("transport-key")).toBeHidden();
  await expect(loops.last()).toHaveAttribute("aria-pressed", "true");
});

test("choosing another comparison starts its full span after a short practice region", async ({ page }) => {
  await page.goto("/learn/U05.L02?preview=true&step=S1");
  await stepIs(page, "S1");
  await page.getByRole("button", { name: "Show Strudel" }).click();
  const loops = page.getByRole("group", { name: "Loops" }).getByRole("button");
  const toggle = page.getByTestId("loop-toggle");
  await toggle.press("Enter");
  const later = page.getByRole("button", { name: "Move the loop one bar later" });
  await later.press("Enter");
  await later.press("Enter");
  await expect(toggle).toContainText("bars 3–4");
  await loops.first().press("Enter");
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-looping", "1");
  await expect(page.getByTestId("listen-progress")).toContainText("Turn off Loop");
  await expect(loops.first()).toHaveAccessibleName(/bars 3–4 of 4/);
  await expect(page.getByTestId("roll-canvas")).toHaveAttribute("data-loop", "2:2");
  await expect(page.getByTestId("bar-counter")).toHaveText(/^3\./);
  await loops.last().press("Enter");
  await expect(loops.last()).toHaveAttribute("aria-pressed", "true");
  await expect(loops.last()).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-looping", "0");
  await expect(page.getByTestId("listen-progress")).toHaveText("0 of 2 heard");
  await expect(toggle).toHaveAccessibleName("Loop bars 1–2");
  await expect(page.getByTestId("bar-counter")).toHaveText(/^1\./);
  await expect(page.getByTestId("roll-canvas")).toHaveAttribute("data-notes", "12");
  await expect(page.getByTestId("listen-progress")).toHaveText("1 of 2 heard");
});
