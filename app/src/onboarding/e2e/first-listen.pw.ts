import { expect, test } from "@playwright/test";
import { expectStep, noHmr, partContinue, reactContinue, resetData, throughTheLoop } from "./helpers.ts";
import { stack } from "./playwright.config.ts";

test.beforeEach(async ({ request }) => resetData(request, stack.apiURL));

test("an unheard piano entrance waits for the learner to unmute and listen", async ({ page }) => {
  await noHmr(page);
  await page.goto("/onboarding/welcome");
  await page.getByRole("button", { name: "Start sound" }).click();
  await expectStep(page, "loop", 60_000);
  const piano = page.getByRole("button", { name: "Mute Piano" });
  await expect(page.locator('[data-layer="drums"]')).toHaveAttribute("data-on", "1", { timeout: 20_000 });
  await piano.click();
  const next = page.getByTestId("loop-continue");
  await expect(page.getByTestId("bar-counter")).toContainText("Bar 4", { timeout: 20_000 });
  await expect(page.getByTestId("bar-counter")).toContainText("Bar 1", { timeout: 10_000 });
  await expect(page.getByTestId("bar-counter")).toContainText("Bar 2", { timeout: 10_000 });
  await expect(next).toBeDisabled();
  await expect(page.getByText("The piano is muted")).toBeVisible();
  await piano.click();
  await expect(next).toBeEnabled({ timeout: 10_000 });
  await piano.click();
  await expect(next).toBeEnabled();
  await next.click();
  await expectStep(page, "edit");
});

test("the ear check is blind and its result belongs to one output", async ({ page }) => {
  await noHmr(page);
  await throughTheLoop(page, 3);
  await reactContinue(page).click();
  await page.getByTestId("prefs-continue").click();
  await page.getByTestId("tutor-continue").click();
  await expectStep(page, "headphones");
  const start = page.getByTestId("lr-play");
  const speakers = page.getByRole("radio", { name: "Speakers" });
  await start.click();
  const testArea = page.getByTestId("lr-test");
  await expect(testArea).toBeVisible();
  await expect(testArea).not.toContainText(/left|right/i);
  await expect(speakers).toBeDisabled();
  await page.getByTestId("lr-right").click();
  await expect(page.getByText("The first tone came from the left")).toBeVisible();
  await speakers.click();
  await expect(start).toBeVisible();
  await expect(partContinue(page)).toHaveCount(0);
  await start.click();
  await page.getByTestId("lr-left").click();
  await partContinue(page).click();
  await expectStep(page, "mic");
  await page.getByRole("button", { name: "Back: Headphones" }).click();
  await expect(page.getByTestId("lr-saved")).toBeVisible();
  await page.getByRole("radio", { name: "Wired headphones" }).click();
  await expect(start).toBeVisible();
  await expect(partContinue(page)).toHaveCount(0);
});
