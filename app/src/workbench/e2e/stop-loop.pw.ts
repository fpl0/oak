import { fileURLToPath } from "node:url";
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";

type Switch = { __oakStrudel: OakStrudel; resume?: () => void };

async function holdLoad(page: Page) {
  await page.evaluate(() => {
    const state = globalThis as unknown as Switch;
    const oak = state.__oakStrudel;
    const create = oak.createPatternPlayer.bind(oak);
    oak.createPatternPlayer = () => {
      const p = create();
      const load = p.load.bind(p);
      p.load = async (code, opts) => {
        const out = await load(code, opts);
        await new Promise<void>((resolve) => {
          state.resume = resolve;
        });
        return out;
      };
      return p;
    };
  });
}

test("Stop all cancels a region loop still loading", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/");
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-analysis", "ready", { timeout: 45000 });
  await holdLoad(page);
  await page.getByTestId("loop-toggle").click();
  await page.getByTestId("play-toggle").click();
  await page.waitForFunction(() => !!(globalThis as unknown as Switch).resume);
  await page.evaluate(
    async (bus) => {
      const { stopAllAudio } = (await import(bus)) as typeof import("../../lib/oak.ts");
      stopAllAudio();
      (globalThis as unknown as Switch).resume?.();
    },
    `/@fs${fileURLToPath(new URL("../../lib/oak.ts", import.meta.url))}`,
  );
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(() => (globalThis as unknown as Switch).__oakStrudel.coordinator.get().kind),
  ).toBeNull();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "0");
});

test("stopping A while B loads cancels the queued switch", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/?example=degrees-d&feedback=1&rung=2");
  await page.getByTestId("ab-a").click({ timeout: 30000 });
  await expect(page.getByTestId("ab-now")).toContainText("A · yours", { timeout: 15000 });
  await holdLoad(page);
  await page.getByTestId("ab-b").click();
  await page.waitForFunction(() => !!(globalThis as unknown as Switch).resume);
  await page.getByRole("button", { name: "Stop A · yours" }).click();
  await page.evaluate(() => (globalThis as unknown as Switch).resume?.());
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(() => (globalThis as unknown as Switch).__oakStrudel.coordinator.get().kind),
  ).toBeNull();
  await expect(page.getByTestId("ab-now")).toHaveCount(0);
});

test("stopping the hidden B comparison releases its audible notes", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/?example=degrees-d&feedback=1&rung=2");
  await page.getByTestId("ab-b").click({ timeout: 30000 });
  await expect(page.getByTestId("ab-now")).toContainText("B · target", { timeout: 15000 });
  const peak = () =>
    page.evaluate(
      () => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.master.level().peak,
    );
  await expect.poll(peak, { intervals: [50] }).toBeGreaterThan(0.01);
  await page.getByRole("button", { name: "Stop B · target" }).press("Enter");
  await page.waitForTimeout(140);
  expect(await peak()).toBeLessThan(0.001);
});

for (const loop of [false, true]) {
  test(`stopping ${loop ? "a region loop" : "the editor"} silences even a queued downbeat`, async ({
    page,
  }) => {
    await page.routeWebSocket(/.*/, () => {});
    await page.goto("/");
    const bench = page.getByTestId("workbench");
    await expect(bench).toHaveAttribute("data-analysis", "ready", { timeout: 45_000 });
    const code = 'setcpm(96/4)\nmel: note("<[d4 a4 g4 d4] [f4 e4 c4 ~]>").s("piano")';
    await bench.locator(".cm-content").first().click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
    if (loop) await page.getByTestId("loop-toggle").click();
    const play = page.getByTestId("play-toggle");
    await play.click();
    await expect(bench).toHaveAttribute("data-playing", "1", { timeout: 12_000 });
    const read = await page.evaluate(async () => {
      const { master, transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      let heard = 0;
      const until = performance.now() + 8000;
      while (transport.audibleCycle() < 1.97 && performance.now() < until) {
        heard = Math.max(heard, master.level().peak);
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const stopAt = transport.audibleCycle();
      document.querySelector<HTMLButtonElement>('[data-testid="play-toggle"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 130));
      let after = 0;
      for (let i = 0; i < 50; i++) {
        after = Math.max(after, master.level().peak);
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      return { heard, stopAt, after };
    });
    await expect(bench).toHaveAttribute("data-playing", "0");
    expect(read.heard).toBeGreaterThan(0.01);
    expect(read.stopAt).toBeGreaterThanOrEqual(1.97);
    expect(read.after, JSON.stringify(read)).toBeLessThan(0.001);
  });
}
