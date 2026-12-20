import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

type Probe = { __oakStrudel: OakStrudel; release?: () => void; preloaded: boolean; starts: number };

test("Stop all audio and normal replay cancel a loading dictation comparison", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.mel.dictation");
  await page
    .getByRole("button", { name: /Increase|\+/ })
    .first()
    .click();
  await expect(page.getByText(/^Level 2: /)).toBeVisible();
  await page.getByTestId("start-set").click();
  const tools = page.getByTestId("dictation-tools");
  await expect(tools).toBeVisible({ timeout: 30000 });
  const replay = page.getByRole("button", { name: /Hear it again/ }).first();
  await expect(replay).toBeEnabled({ timeout: 30000 });
  const budget = page.getByTestId("replay-budget");
  await expect(budget).toContainText("Replays 0 of");
  await page.keyboard.press("1");
  const compare = tools.getByRole("button", { name: /^A\/B bar 1/ });
  await expect(compare).toBeEnabled();
  const holdNextLoad = () =>
    page.evaluate(() => {
      const w = globalThis as unknown as Probe;
      const oak = w.__oakStrudel;
      const preload = oak.preload.bind(oak);
      delete w.release;
      w.preloaded = false;
      oak.preload = async (spec) => {
        oak.preload = preload;
        await new Promise<void>((resolve) => {
          w.release = resolve;
        });
        const report = await preload(spec);
        w.preloaded = true;
        return report;
      };
    });
  const release = async () => {
    await page.evaluate(() => (globalThis as unknown as Probe).release?.());
    await page.waitForFunction(() => (globalThis as unknown as Probe).preloaded);
  };
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const oak = w.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    w.starts = 0;
    oak.playEvents = (plan, opts) => {
      w.starts++;
      return play(plan, opts);
    };
  });
  await holdNextLoad();
  await compare.click();
  await page.waitForFunction(() => !!(globalThis as unknown as Probe).release);
  await page.keyboard.press("Control+.");
  await release();
  expect(await page.evaluate(() => (globalThis as unknown as Probe).starts)).toBe(0);
  await expect(budget).toContainText("Replays 0 of");
  await compare.click();
  const level = () => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms);
  await expect.poll(level).toBeGreaterThan(0.001);
  await expect(budget).toContainText("Replays 1 of");
  await tools.getByRole("button", { name: /^Stop A\/B/ }).click();
  await tools.getByTestId("play-mine").click();
  await expect.poll(level).toBeGreaterThan(0.001);
  await expect(budget).toContainText("Replays 1 of");
  await expect(tools.getByTestId("play-mine")).toContainText("Play mine");
  await holdNextLoad();
  await compare.click();
  await page.waitForFunction(() => !!(globalThis as unknown as Probe).release);
  await replay.click();
  await expect(replay).toBeHidden({ timeout: 1500 });
  await expect.poll(level).toBeGreaterThan(0.001);
  await expect(compare).toBeDisabled();
  await release();
  await expect(replay).toBeEnabled({ timeout: 30000 });
  await expect(budget).toContainText("Replays 2 of", { timeout: 2000 });
});
