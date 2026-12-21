import type { StepState } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import type { Page } from "@playwright/test";
import { expect, stepIs, test } from "./support.ts";
import { api, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

type Probe = { __oakStrudel: OakStrudel };
const why = "Press Play and listen to the question before checking.";
const choice = (page: Page) => page.getByTestId("lesson-step").locator("[data-option]").first();

test("a fresh question waits for sound by mouse and keyboard, then allows a retry of the same draw", async ({
  page,
}) => {
  await seed(page, "after U02.L02");
  await page.goto("/learn/U02.L03?step=S4");
  await stepIs(page, "S4");
  const saved = async () => {
    const { body, status } = await api<StepState>(page, "GET", "/lessons/U02.L03/steps/S4");
    if (!body) throw new Error(`Missing saved question state (HTTP ${status})`);
    return body;
  };
  const check = page.getByTestId("check");
  const play = page.getByTestId("play-stimulus");
  await choice(page).click();
  await expect(check).toBeDisabled();
  await expect(check).toHaveAccessibleDescription(why);
  await expect(play).toHaveAccessibleDescription(why);
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(page.getByTestId("step-feedback")).toHaveCount(0);
  expect((await saved()).earSet?.answered).toBe(0);

  await page.waitForFunction(() => !!(globalThis as unknown as Probe).__oakStrudel);
  await page.evaluate(() => {
    const oak = (globalThis as unknown as Probe).__oakStrudel;
    const original = oak.preload;
    oak.preload = async () => {
      oak.preload = original;
      throw new Error("Synthetic audio failure");
    };
  });
  await play.click();
  await expect(page.getByText(/The sound did not start/)).toBeVisible();
  await expect(check).toBeDisabled();
  await expect(play).toHaveText("Play");
  await expect(page.getByTestId("wrap-up")).toBeEnabled();
  await play.click();
  await expect(check).toBeEnabled();
  await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(page.getByTestId("ear-next")).toBeEnabled();
  expect((await saved()).earSet?.answered).toBe(1);
  await page.getByTestId("result-retry").click();
  await expect(check).toBeEnabled();
  await page.getByTestId("ear-next").click();
  await expect(page.getByTestId("ear-progress")).toHaveAttribute("data-number", "2");
  await choice(page).click();
  await expect(check).toBeDisabled();
  await expect(check).toHaveAccessibleDescription(why);
  await play.click();
  await expect(check).toBeEnabled();
  await check.click();
  await expect(page.getByTestId("ear-next")).toBeEnabled();
  expect((await saved()).earSet?.answered).toBe(2);
});

test("stopping during a lead-in cannot open Check, a heard question survives looking back", async ({
  page,
}) => {
  await seed(page, "after C1.S1");
  await page.goto("/learn/U03.L02?step=S7");
  await stepIs(page, "S7");
  const check = page.getByTestId("check");
  const play = page.getByTestId("play-stimulus");
  await page.getByTestId("lesson-step").locator("[data-degree]").first().click();
  await play.click();
  await expect(play).toHaveText("Stop");
  await expect(check).toBeDisabled();
  await play.click();
  await expect(play).toHaveText("Play");
  const end = await page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.ctx.currentTime + 3.3);
  await page.waitForFunction(
    (time) => (globalThis as unknown as Probe).__oakStrudel.ctx.currentTime > time,
    end,
  );
  await expect(check).toBeDisabled();
  await play.click();
  await expect(check).toBeEnabled({ timeout: 15000 });
  await page.keyboard.press("Alt+ArrowLeft");
  await stepIs(page, "S6");
  await page.keyboard.press("Alt+ArrowRight");
  await stepIs(page, "S7");
  await expect(check).toBeEnabled();
});

test("an intentionally silent question and an ungraded exercise stay open", async ({ page }) => {
  await seed(page, "fresh");
  await page.goto("/learn/U06.L03?preview=true&step=S4");
  await stepIs(page, "S4");
  await expect(page.getByTestId("play-stimulus")).toHaveCount(0);
  await choice(page).click();
  await expect(page.getByTestId("check")).toBeEnabled();
  await page.goto("/learn/U12.L04?preview=true&step=S6");
  await stepIs(page, "S6");
  await expect(page.getByTestId("continue")).toBeEnabled();
  await expect(page.getByTestId("play-stimulus")).not.toHaveAccessibleDescription(why);
});

test("optional practice in a completed lesson has no new listening gate", async ({ page }) => {
  await seed(page, "after U02.L03");
  await page.goto("/learn/U02.L03?step=S4");
  await stepIs(page, "S4");
  const next = page.getByTestId("new-series");
  await next.click();
  await choice(page).click();
  await expect(page.getByTestId("check")).toBeEnabled();
  await expect(page.getByTestId("continue")).toBeEnabled();
});
