import { expect, playEarTarget, stepIs, test, trialAnswer } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an ear set counts answered draws across a reload, never replays or retries", async ({ page }) => {
  await seed(page, "after U01.L03");
  await page.goto("/learn/U01.L04?step=S7");
  await stepIs(page, "S7");
  const counter = page.getByTestId("ear-progress");
  const next = page.getByTestId("ear-next");
  const play = page.getByTestId("play-stimulus");
  const check = page.getByTestId("check");
  const advance = page.getByTestId("continue");
  const respond = async (correct: boolean) => {
    const choice = (await trialAnswer(page))?.choice?.[0];
    if (!choice) throw new Error("Missing test stimulus");
    const pad = page.getByTestId("lesson-step").locator("[data-answer]");
    const options = pad.locator("[data-option]");
    const values = await options.evaluateAll((els) => els.map((e) => e.getAttribute("data-option")));
    const index = values.findIndex((v) => (v === choice) === correct);
    expect(index).toBeGreaterThanOrEqual(0);
    await options.nth(index).click();
    await check.click();
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", correct ? "pass" : "fail");
  };
  await expect(counter).toContainText("Question 1 of 6");
  await expect(advance).toBeDisabled();
  await page.getByTestId("new-series").click();
  await expect(counter).toContainText("Question 1 of 6");
  await play.click();
  await expect(play).toHaveText("Play again");
  await respond(false);
  await expect(next).toBeEnabled();
  await expect(counter).toContainText("0 of 1 right on the first try");
  await page.getByTestId("result-retry").click();
  await respond(true);
  await expect(next).toBeFocused();
  await expect(counter).toContainText("0 of 1 right on the first try");
  const first = await trialAnswer(page);
  await page.reload();
  await stepIs(page, "S7");
  await expect(advance).toBeDisabled();
  await expect(next).toBeEnabled();
  expect(await trialAnswer(page)).toEqual(first);
  await page.setViewportSize({ width: 1152, height: 720 });
  for (let n = 2; n <= 6; n++) {
    await next.press("Enter");
    await expect(counter).toHaveAttribute("data-number", String(n));
    await expect(play).toBeFocused();
    await expect(play).toHaveText("Play");
    await expect(check).toBeDisabled();
    await playEarTarget(page);
    await respond(n !== 6);
    await expect(counter).toContainText(`${Math.min(n - 1, 4)} of ${n} right on the first try`);
    if (n < 6) {
      await expect(next).toBeFocused();
      await expect(advance).toHaveCount(0);
    }
  }
  await expect(counter).toContainText("Set complete");
  await expect(advance).toBeFocused();
  await expect(counter).not.toContainText("across the set and extra practice");
  await page.getByRole("button", { name: "Try a new one" }).click();
  await expect(counter).toHaveAttribute("data-number", "7");
  await playEarTarget(page);
  await respond(true);
  await expect(counter).toContainText("5 of 7 right on the first try across the set and extra practice");
  await noOverflow(page);
  await advance.press("Enter");
  await stepIs(page, "S8");
});

test("returning through browser history reads the latest answers without reloading the app", async ({
  page,
}) => {
  await seed(page, "after U01.L03");
  await page.goto("/learn/U01.L04?step=S7");
  await stepIs(page, "S7");
  const counter = page.getByTestId("ear-progress");
  await expect(counter).toContainText("Question 1 of 6");
  await playEarTarget(page);
  await page.getByTestId("lesson-step").locator("[data-option]").first().click();
  await page.getByTestId("check").click();
  await expect(page.getByTestId("ear-next")).toBeEnabled();
  const result = (await counter.textContent()) ?? "";
  expect(result).toContain("of 1 right");
  await page.getByTestId("focus-back").click({ timeout: 3000 });
  await expect(page.getByTestId("lesson-step")).toHaveCount(0);
  await page.goBack();
  await stepIs(page, "S7");
  await expect(counter).toHaveText(result, { timeout: 2500 });
  await expect(page.getByTestId("ear-next")).toBeEnabled();
});
