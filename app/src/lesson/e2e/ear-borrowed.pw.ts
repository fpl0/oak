import { expect, playEarTarget, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the borrowed-chord set mixes locating a bar with naming a chord and restores its current question", async ({
  page,
}) => {
  await seed(page, "after U16.L04");
  await page.setViewportSize({ width: 1152, height: 720 });
  await page.goto("/learn/U16.L05?step=S5");
  await stepIs(page, "S5");
  const prompt = page.getByTestId("trial-prompt");
  const next = page.getByTestId("ear-next");
  const options = page.locator('[role="radio"][data-option]');
  let names = 0;
  for (let n = 1; n <= 5; n++) {
    await expect(page.getByTestId("ear-progress")).toHaveAttribute("data-number", String(n));
    await expect(prompt).toBeVisible();
    const text = (await prompt.textContent()) ?? "";
    const named = /Which chord is it/.test(text);
    if (named) names++;
    await expect(options).toHaveCount(3);
    const choices = await options.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    expect(choices.every((s) => !!s && /Bar \d/.test(s) === !named)).toBe(true);
    await expect(page.getByTestId("count-in-label")).toBeVisible();
    if (n === 1) {
      await page.getByTestId("play-stimulus").click();
      await expect(page.getByTestId("count-in-label")).toContainText(/Bar 1/i);
      await page.getByTestId("play-stimulus").click();
    }
    await playEarTarget(page);
    await options.first().press("Space");
    await page.getByTestId("check").click();
    if (n === 5) break;
    await expect(next).toBeEnabled();
    if (n === 2) {
      await page.reload();
      await stepIs(page, "S5");
      await expect(prompt).toHaveText(text);
      await expect(options).toHaveCount(3);
      expect(await options.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")))).toEqual(
        choices,
      );
    }
    await next.press("Enter");
  }
  await expect(page.getByTestId("ear-progress")).toContainText("Set complete");
  expect([2, 3]).toContain(names);
  await noOverflow(page);
});
