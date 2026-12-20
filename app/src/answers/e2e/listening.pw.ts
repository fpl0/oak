import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";

function peak(page: Page) {
  return page.evaluate(() => {
    const oak = (window as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    return Math.max(...oak.scope.wave().map(Math.abs));
  });
}

test("transcription, a counted question and dictation share the real player without stale sound or charges", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/src/answers/e2e/listening.html");
  const source = page.getByTestId("by-ear");
  const play = source.getByTestId("play-source");
  await expect(play).toBeVisible({ timeout: 20_000 });
  await expect(source).not.toContainText(/setcpm|sine|triangle/);
  expect(await source.ariaSnapshot()).not.toMatch(/setcpm|sine|triangle|a3|e4|d4/);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(320);

  await test.step("a cold load can be cancelled from the keyboard without spending a play", async () => {
    let resume: () => void = () => {};
    const hold = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await page.route(
      "**/sounds/manifest.json",
      async (route) => {
        await hold;
        await route.continue();
      },
      { times: 1 },
    );
    const good = page.locator("#good");
    const button = good.getByTestId("play-stimulus");
    try {
      await button.press("Space");
      await expect(button).toHaveText("Cancel loading");
      await expect(button).toBeFocused();
      await button.press("Space");
      await expect(button).toHaveText("Play");
      await expect(good).toContainText("2 plays included");
    } finally {
      resume();
    }
  });

  await test.step("changing the bar or isolating a part keeps keyboard focus, speed and Once", async () => {
    const last = source.getByTestId("loop-bar-3");
    const once = source.getByTestId("loop-source");
    const speed = source.getByTestId("rate-0.5");
    await speed.click();
    await once.click();
    await source.getByTestId("loop-bar-2").click();
    await play.press("Space");
    await expect(play).toHaveAttribute("data-playing", "1", { timeout: 20_000 });
    await source.getByTestId("loop-bar-2").press("ArrowRight");
    await expect(last).toBeFocused();
    await expect(play).toHaveAttribute("data-playing", "1");
    await source.getByTestId("hear-all").press("ArrowDown");
    await expect(source.getByTestId("hear-part")).toBeFocused();
    await expect(source.getByTestId("hear-part")).toHaveAttribute("aria-checked", "true");
    await expect(last).toHaveAttribute("aria-checked", "true");
    await expect(speed).toHaveAttribute("aria-pressed", "true");
    await expect(once).toHaveAttribute("aria-pressed", "false");
    await expect(play).toHaveAttribute("data-playing", "1");
    await expect.poll(() => peak(page)).toBeGreaterThan(0.01);
    await expect(play).toHaveAttribute("data-playing", "0", { timeout: 6000 });
    await expect(source.getByTestId("hear-part")).toBeFocused();
    await once.click();
    await play.click();
    await expect(play).toHaveAttribute("data-playing", "1");
    await expect.poll(() => peak(page)).toBeGreaterThan(0.01);
    await play.click();
    await expect.poll(() => peak(page), { timeout: 800 }).toBeLessThan(0.0001);
  });

  await test.step("failed sound and cancelled count-ins cost nothing, a heard target costs one", async () => {
    const broken = page.locator("#bad");
    await broken.getByTestId("play-stimulus").click();
    await expect(broken.getByRole("status").filter({ hasText: "did not start" })).toBeVisible();
    await expect(broken).toContainText("2 plays included");
    const good = page.locator("#good");
    const listen = good.getByTestId("play-stimulus");
    await listen.click();
    await expect(listen).toHaveText("Stop");
    await expect(good).toContainText("2 plays included");
    await page.getByTestId("slow-stimulus").click();
    await expect(listen).toHaveText("Play");
    await expect(good).toContainText("2 plays included");
    const stop = page.locator("#slow").getByTestId("play-stimulus");
    await expect(stop).toHaveText("Stop");
    await expect(stop).toBeFocused();
    await expect.poll(() => peak(page)).toBeGreaterThan(0.01);
    await stop.click();
    await expect.poll(() => peak(page), { timeout: 800 }).toBeLessThan(0.0001);
    // Replace a sustained note with another count-in. Listen between its clicks.
    await page.getByTestId("slow-stimulus").click();
    await expect.poll(() => peak(page)).toBeGreaterThan(0.01);
    await listen.click();
    await expect(stop).toHaveText("Play again");
    await expect.poll(() => peak(page), { timeout: 900, intervals: [60] }).toBeLessThan(0.001);
    await expect(good).toContainText("1 play included", { timeout: 5000 });
    await listen.click();
  });

  await test.step("Play mine is free, A/B stops instead of spending a second replay", async () => {
    const tools = page.getByTestId("dictation-tools");
    const heard = page.locator("#heard");
    await expect(tools.getByRole("button", { name: /Hear bar 2.*tune only/ })).toBeVisible();
    const mine = page.getByTestId("play-mine");
    await mine.click();
    await expect(mine).toContainText("Stop");
    await expect(heard).toHaveText("0");
    await tools.getByRole("button", { name: /^A\/B bar 1/ }).click();
    await expect(heard).toHaveText("1");
    await expect.poll(() => peak(page)).toBeGreaterThan(0.01);
    await tools.getByRole("button", { name: /^Stop A\/B bar 1/ }).click();
    await expect.poll(() => peak(page), { timeout: 800 }).toBeLessThan(0.0001);
    await expect(heard).toHaveText("1");
  });
  expect(errors).toEqual([]);
});
