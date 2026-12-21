import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

const tests = [
  { mode: "read", bpm: 77, delay: 0 },
  { mode: "pulse", bpm: 113, delay: 0 },
  { mode: "pulse", bpm: 149, delay: 0 },
  { mode: "echo", bpm: 149, delay: 0 },
  { mode: "read", bpm: 77, delay: 105 },
];

for (const spec of tests) {
  test(`checkpoint ${spec.mode} at ${spec.bpm} BPM, ${spec.delay} ms late`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`/src/answers/e2e/timing.html?${spec.mode}&bpm=${spec.bpm}`);
    const start = page.getByRole("button", { name: "Start tapping" });
    await expect(start).toBeVisible({ timeout: 15_000 });
    if (spec.mode === "read")
      await expect(page.getByTestId("trial-staff").locator("svg").first()).toBeVisible();
    const rhythm =
      spec.mode === "pulse" ? Array.from({ length: 12 }, (_, i) => i) : [0, 0.25, 0.5, 1.5, 2.5, 3];
    // Follow the count-in independently of the pad's start time, through the real master bus.
    const observation = await page.evaluate(
      async ({ bpm, delay, mode, rhythm }) => {
        const oak = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
        const beat = 60 / bpm;
        const heard = () => {
          const ts = oak.ctx.getOutputTimestamp();
          return (ts.contextTime ?? 0) + (performance.now() - (ts.performanceTime ?? 0)) / 1000;
        };
        const until = async (check: () => boolean) => {
          const timeout = performance.now() + 12000;
          while (!check()) {
            if (performance.now() > timeout) throw new Error("Missing count-in or stopped clock");
            await new Promise((resolve) => setTimeout(resolve, 3));
          }
        };
        const pad = document.querySelector<HTMLElement>("[data-tap-surface]");
        if (!pad) throw new Error("Missing tap pad");
        document.querySelector<HTMLButtonElement>("[data-phase] button")?.click();
        await until(() => oak.master.level().peak > 0.005);
        const click = oak.ctx.currentTime;
        const count = mode === "read" ? 4 : 8;
        const phases: string[] = [];
        for (const point of rhythm) {
          await until(() => heard() >= click + (count + point) * beat + delay / 1000);
          phases.push(document.querySelector('[data-testid="tap-phase"]')?.textContent ?? "");
          document.activeElement?.dispatchEvent(
            new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true }),
          );
        }
        return { firstClick: click, start: Number(pad.parentElement?.dataset.startAt), phases };
      },
      { ...spec, rhythm },
    );
    await expect(page.locator('[data-phase="done"]')).toBeVisible({ timeout: 5000 });
    const result = JSON.parse((await page.locator("output").textContent()) ?? "{}");
    await test.info().attach("timing.json", {
      body: JSON.stringify({ spec, observation, result }),
      contentType: "application/json",
    });
    expect(errors).toEqual([]);
    expect(result.taps).toHaveLength(rhythm.length);
    expect(Math.abs(observation.start - observation.firstClick - 240 / spec.bpm)).toBeLessThan(0.06);
    expect(observation.phases.at(-1)).toContain("Tap now");
    if (spec.delay) {
      expect(result.credit).toBe(0);
      expect(result.stats.startShift).toBe("late");
    } else {
      expect(result.stats.matched).toBe(rhythm.length);
      expect(result.credit).toBeGreaterThan(0.7);
    }
    await page.getByRole("button", { name: /Review my answers/ }).click();
    if (!spec.delay) await page.locator('[data-review-item="1"] > button').click();
    const detail = page.getByTestId("answer-detail");
    await expect(detail).toContainText(`${result.stats.matched} of ${rhythm.length} hits matched`);
    if (spec.delay) await expect(detail).toContainText("start a little earlier");
    await detail.getByRole("button", { name: "Hear my taps, then the target" }).press("Enter");
    const stop = detail.getByRole("button", { name: "Stop" });
    await expect(stop).toBeVisible();
    await page.waitForFunction(
      () => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.master.level().peak > 0.005,
    );
    await stop.press("Enter");
    await expect(stop).toHaveCount(0);
  });
}
