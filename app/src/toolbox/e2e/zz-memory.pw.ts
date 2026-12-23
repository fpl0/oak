import { expect, test } from "@playwright/test";
import { rms, typeAtEnd } from "../../studio/e2e/helpers.ts";
import { stack } from "./playwright.config.ts";

test("the sixth bar of a slowed alternation survives a Toolbox check, Studio save and reload", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { origin: stack.baseURL, "x-oak": "1" },
    data: { point: "after X2 (U12.L02 next)" },
  });
  expect(seed.status()).toBe(200);
  await page.goto("/toolbox/tb.s");
  const example = page.getByTestId("tool-example");
  await example.getByRole("button", { name: "Try from memory" }).click();
  const line = 'drums: s("<bd sd hh>").slow(2)';
  await typeAtEnd(page, line);
  const bench = page.getByTestId("workbench");
  await expect(bench).toHaveAttribute("data-piece-bars", "6");
  const play = example.getByTestId("play-toggle");
  await play.click();
  await expect(bench).toHaveAttribute("data-playing", "1");
  await play.click();
  await example.getByText("Check a bar by ear").click();
  const check = example.getByLabel("Bar to check");
  await expect(check.locator("option")).toHaveCount(6);
  await check.selectOption("5");
  await expect(example.getByRole("button", { name: /1\s*hh$/ })).toBeVisible();
  await check.selectOption("6");
  await expect(example.getByText(/No new attacks here/)).toBeVisible();
  const post = page.waitForRequest((r) => r.method() === "POST" && r.url().endsWith("/api/sketches"));
  await example.getByTestId("open-in-studio").click();
  expect((await post).postDataJSON().analysis?.bars).toBe(6);
  await expect(page).toHaveURL(/\/studio\/sk/);
  await expect(bench).toHaveAttribute("data-piece-bars", "6");
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText(line, { timeout: 60_000 });
  await expect(bench).toHaveAttribute("data-piece-bars", "6");
});

test("write a pattern by ear and keep the selected version in Studio", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const headers = { origin: stack.baseURL, "x-oak": "1" };
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "after X2 (U12.L02 next)" },
  });
  expect(seed.status()).toBe(200);
  // Never send a test pattern to the learner's clipboard.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (code: string) => {
          document.documentElement.dataset.copied = code;
        },
      },
    });
  });
  await page.goto("/toolbox");
  await page.getByRole("searchbox", { name: "Search the toolbox" }).fill("volume");
  await page.locator('a[href="/toolbox/tb.gain"]').click();
  const example = page.getByTestId("tool-example");
  const editor = example.locator(".cm-content");
  const workbench = example.getByTestId("workbench");
  const button = (name: string) => example.getByRole("button", { name, exact: true });
  await expect(workbench).toHaveAttribute("data-analysis", "ready", { timeout: 60_000 });
  await expect(page.getByTestId("tool-lessons").locator('a[href="/learn/U01.L02"]')).toBeVisible();
  await page.getByRole("button", { name: "Replay the unlock moment" }).click();
  const moment = page.getByTestId("unlock-moment");
  await expect(moment.getByRole("button", { name: "Stop", exact: true })).toBeVisible({ timeout: 10_000 });
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  await page.keyboard.press("Escape");
  await expect(moment).toHaveCount(0);
  await typeAtEnd(page, '\nkick: s("bd*4")');
  await button("Try from memory").click();
  await expect(page.getByTestId("tool-name")).toHaveText("Write from memory");
  await expect(page.getByTestId("page-title")).toHaveText("Write from memory");
  await expect(editor).toContainText("setcpm(96/4)");
  await expect(editor).not.toContainText("gain");
  await expect(example.getByTestId("open-in-studio")).toBeDisabled();
  await expect(button("Copy pattern")).toBeDisabled();
  await button("Hear original").click();
  await expect(button("Stop original")).toBeVisible({ timeout: 20_000 });
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await page.keyboard.press("ControlOrMeta+.");
  await expect(button("Hear original")).toBeVisible();
  const line = 'drums: s("bd sd bd sd").gain(".4 .8 .4 .8")';
  await typeAtEnd(page, line);
  await button("Back to example").click();
  await expect(editor).toContainText('kick: s("bd*4")');
  await expect(editor).not.toContainText(line);
  await button("Back to my version").click();
  await expect(editor).toContainText(line);
  await expect(editor).not.toContainText("kick:");
  await button("Copy pattern").click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", `setcpm(96/4)\n\n${line}`);
  await example.getByTestId("play-toggle").click();
  await expect(workbench).toHaveAttribute("data-playing", "1");
  expect(await rms(page, 900)).toBeGreaterThan(0.001);
  await example.getByTestId("play-toggle").click();
  const check = example.getByText("Check a bar by ear");
  await check.click();
  await expect(example.getByText(/Counts 2 and 4 share the highest gain/)).toBeVisible();
  await button("Hear full bar").click();
  await expect(button("Stop bar")).toBeVisible();
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  await button("Stop bar").click();
  await typeAtEnd(page, '\nhats: s("hh*8")');
  await expect(check).toHaveCount(0);
  await example.getByTestId("play-toggle").click();
  await expect(workbench).toHaveAttribute("data-playing", "1");
  await example.getByTestId("play-toggle").click();
  await check.click();
  await example.getByLabel("Part to check").selectOption("hats");
  await expect(example.getByText("8 starts in hats.")).toBeVisible();
  await button("Hear part alone").click();
  await expect(button("Stop part")).toBeVisible();
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  await example.getByTestId("open-in-studio").click();
  await expect(page).toHaveURL(/\/studio\/sk/);
  await expect(page.locator(".cm-content")).toContainText(line, { timeout: 60_000 });
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText(line, { timeout: 60_000 });

  // One route still locked at this point. It can be heard, but cannot create or copy a sketch.
  await page.goto("/toolbox/tb.meter.odd");
  await expect(example).toHaveCount(0);
  const teaser = page.getByTestId("teaser");
  await teaser.click();
  await expect(teaser).toHaveText("Stop", { timeout: 20_000 });
  expect(await rms(page, 1000)).toBeGreaterThan(0.001);
  await page.keyboard.press("ControlOrMeta+.");
  await expect(teaser).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("tool-locked").getByRole("alert")).toHaveCount(0);
  expect(errors).toEqual([]);
});
