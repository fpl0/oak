import type { OakStrudel } from "@oak/strudel";
import { expect, stepIs, test } from "./support.ts";
import { noOverflow } from "./w3support.ts";

type Probe = { __oakStrudel: OakStrudel; plays: number; interrupted: () => boolean };

test("the opening is heard and illustrated once before all twelve named pairs", async ({ page }) => {
  await page.goto("/learn/U04.L04?preview=true&step=S1");
  await stepIs(page, "S1");
  const play = page.getByTestId("passive-play");
  const now = page.getByTestId("passive-progress");
  const names = page.getByTestId("passive-names").getByRole("listitem");
  const roll = page.getByTestId("piano-roll");
  const opening = page.getByTestId("passive-opening");
  await expect(page.getByTestId("passive")).toHaveAttribute("data-items", "12");
  await expect(play).toHaveAccessibleName("Start listening");
  await expect(opening).toHaveCount(1, { timeout: 5000 });
  await expect(opening.locator("[data-roll-labels]")).toHaveAttribute("data-roll-labels", "degree+solfege");
  await expect(roll.getByTestId("roll-canvas")).toHaveAttribute("data-notes", "8");
  await expect(roll.getByRole("list", { name: "Melody degrees" }).getByRole("listitem")).toHaveCount(8);
  await expect(page.getByTestId("continue")).toBeEnabled();
  await expect(page.getByTestId("check")).toHaveCount(0);
  for (const width of [760, 1376]) {
    await page.setViewportSize({ width, height: 900 });
    await noOverflow(page);
  }
  await expect(roll).toBeInViewport({ ratio: 0.95 });
  await page.evaluate(async () => {
    const path = "/src/lib/oak.ts";
    const { getOak }: typeof import("../../lib/oak.ts") = await import(path);
    const oak = await getOak();
    const probe = globalThis as unknown as Probe;
    probe.plays = 0;
    const playEvents = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      probe.plays++;
      const handle = playEvents(plan, opts);
      probe.interrupted = () => handle.interrupted === true;
      return handle;
    };
  });
  const plays = () => page.evaluate(() => (globalThis as unknown as Probe).plays);
  const rms = () => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms);
  expect(await plays()).toBe(0);
  await play.press("Enter");
  await expect(now).toContainText("Opening");
  await expect.poll(rms, { intervals: [20] }).toBeGreaterThan(0.001);
  await expect.poll(() => roll.getAttribute("data-active")).toBeTruthy();
  await expect(names).toHaveCount(0);
  await play.press("Space");
  await expect(play).toHaveAccessibleName("Start again");
  await expect.poll(rms).toBeLessThan(0.0001);
  expect(await page.evaluate(() => (globalThis as unknown as Probe).interrupted())).toBe(true);
  expect(await plays()).toBe(1);
  await play.press("Enter");
  await expect(now).toContainText("Opening");
  await expect(now).toContainText("Setting the key", { timeout: 20000 });
  await expect(names).toHaveCount(0);
  await expect(now).toContainText("1 of 12");
  await expect(names).toHaveCount(1);
  await expect(page.getByTestId("passive-done")).toBeVisible({ timeout: 115000 });
  await expect(names).toHaveCount(12);
  await expect(play).toHaveAccessibleName("Play it again");
  expect(await plays()).toBe(2);
});

test("a failed opening can retry and a global stop while loading cannot start it later", async ({ page }) => {
  await page.setViewportSize({ width: 425, height: 760 });
  await page.goto("/learn/U04.L04?preview=true&step=S1");
  await stepIs(page, "S1");
  const play = page.getByTestId("passive-play");
  const roll = page.getByTestId("piano-roll");
  await expect(roll).toBeVisible();
  await page.evaluate(async () => {
    const path = "/src/lib/oak.ts";
    const { getOak }: typeof import("../../lib/oak.ts") = await import(path);
    const oak = await getOak();
    const probe = globalThis as unknown as Probe & { unblock?: () => void };
    probe.plays = 0;
    const playEvents = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      probe.plays++;
      return playEvents(plan, opts);
    };
    let failed = false;
    const load = oak.preload.bind(oak);
    oak.preload = async (spec) => {
      if (!failed) {
        failed = true;
        throw new Error("Missing sample");
      }
      oak.preload = load;
      await new Promise<void>((resolve) => {
        probe.unblock = resolve;
      });
      return load(spec);
    };
  });
  await play.click();
  await expect(page.getByText("Playback stopped.", { exact: false })).toBeVisible();
  await expect(play).toHaveAccessibleName("Start again");
  await play.press("Enter");
  await page.waitForFunction(() => !!(globalThis as unknown as { unblock?: () => void }).unblock);
  await page.evaluate(async () => {
    const path = "/src/lib/oak.ts";
    const { stopAllAudio }: typeof import("../../lib/oak.ts") = await import(path);
    stopAllAudio();
    (globalThis as unknown as { unblock: () => void }).unblock();
  });
  await expect(play).toHaveAccessibleName("Start again");
  await expect(page.getByText("Playback stopped.", { exact: false })).toHaveCount(0);
  await expect(page.getByTestId("passive-done")).toHaveCount(0);
  await play.press("Enter");
  await expect.poll(() => roll.getAttribute("data-active")).toBeTruthy();
  await expect(roll).toBeInViewport({ ratio: 0.95 });
  await noOverflow(page);
  expect(await page.evaluate(() => (globalThis as unknown as Probe).plays)).toBe(1);
  await page.getByTestId("continue").click();
  await stepIs(page, "S2");
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms))
    .toBeLessThan(0.0001);
});

test("no opening, delayed names and an interrupted owner never mark a finished block", async ({ page }) => {
  await page.goto("/learn/U04.L04?preview=true&step=S3");
  await stepIs(page, "S3");
  await expect(page.getByTestId("passive-opening")).toHaveCount(0);
  const play = page.getByTestId("passive-play");
  const now = page.getByTestId("passive-progress");
  const names = page.getByTestId("passive-names").getByRole("listitem");
  await play.press("Enter");
  await expect(now).toContainText("Setting the key");
  await expect(names).toHaveCount(0);
  await expect(now).toContainText("1 of 8");
  await expect(names).toHaveCount(0);
  await expect(names).toHaveCount(1);
  await page.evaluate(() => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    oak.playEvents({ events: [], preload: [], durationSec: 0.2 });
  });
  await expect(play).toHaveAccessibleName("Start again");
  await expect(now).toContainText("Stopped");
  await expect(page.getByTestId("passive-done")).toHaveCount(0);
  await expect(page.getByTestId("continue")).toBeEnabled();
});
