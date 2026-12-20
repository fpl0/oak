import { expect, test } from "@playwright/test";

test("the degree drill shows Strudel as code and keeps the punctuation outside it", async ({ page }) => {
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.deg.index");
  await page.getByTestId("start-set").click({ timeout: 40_000 });
  const prompt = page.getByTestId("trial-prompt");
  await expect(prompt).toContainText(".scale(");
  await expect(prompt).not.toContainText(String.fromCharCode(96));
  await expect(prompt.locator("code").last()).toContainText(".scale(");
  await expect(prompt.locator("code").last()).not.toContainText("?");
  await expect(prompt).toHaveText(/\?$/);
});

test("Which code made this shows the sounded expression as code in feedback", async ({ page }) => {
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.code.functions");
  await page.getByTestId("start-set").click({ timeout: 40000 });
  await expect(page.getByTestId("stage-text")).toHaveText("Your turn.", { timeout: 25000 });
  await page.keyboard.press("1");
  const feedback = page.getByTestId("trial-feedback");
  await expect(feedback).toContainText(".scale(");
  await expect(feedback).not.toContainText(String.fromCharCode(96), { timeout: 1600 });
  await expect(feedback.locator("code").first()).toHaveText(/^n\(.+\)\.scale\(.+\)$/);
});
