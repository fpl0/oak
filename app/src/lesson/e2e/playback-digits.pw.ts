import { expect, next, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an answer digit works from the listening button without spending another replay", async ({ page }) => {
  await seed(page, "onboarded");
  await page.goto("/learn/U00.L02");
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(page.getByTestId("continue")).toHaveText(/Continue/, { timeout: 15_000 });
  await play.click();
  await next(page);
  const listen = page.getByTestId("play-stimulus");
  const choice = page.getByRole("radio").first();
  await listen.focus();
  await page.keyboard.press("Enter");
  await expect(listen).toHaveText("Stop");
  await expect(listen).toHaveText("Play again", { timeout: 12_000 });
  await expect(listen).toBeFocused();
  await page.keyboard.press("Alt+Digit1");
  await expect(choice).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("1");
  await expect(choice).toBeFocused();
  await expect(choice).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("check")).toBeEnabled();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("step-feedback")).toBeVisible();
  await expect(listen).toHaveText("Play again");
});

test("a missed optional listening question keeps Skip deliberate and offers another try", async ({
  page,
}) => {
  await seed(page, "onboarded");
  await page.goto("/learn/U00.L02");
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(page.getByTestId("continue")).toHaveText(/Continue/, { timeout: 15_000 });
  await play.click();
  await next(page);
  const skip = page.getByTestId("continue");
  const listen = page.getByTestId("play-stimulus");
  await listen.click();
  await expect(listen).toHaveText("Play again", { timeout: 12_000 });
  await page.getByRole("radio", { name: /The first group/ }).click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "fail");
  await expect(page.getByTestId("step-feedback-summary")).toContainText("Keep the first piano note");
  await expect(page.getByTestId("step-feedback")).not.toContainText("The second group");
  await expect(skip).toHaveText("Skip", { timeout: 2000 });
  await expect(skip).toBeEnabled();
  await expect(page.getByTestId("result-retry")).toBeFocused({ timeout: 2000 });
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("check")).toBeVisible();
  await page.getByTestId("step-title").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("radio").first()).toBeVisible();
  await skip.click();
  await expect(page.getByRole("radio").first()).toHaveCount(0);
});
