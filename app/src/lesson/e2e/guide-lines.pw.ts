import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the guide-tone answer is optional and revealed only for the current exercise", async ({ page }) => {
  test.setTimeout(150000);
  await seed(page, "after J1.L03");
  const guide = page.getByTestId("lens-guideTones");
  const line = page.getByTestId("guide-facts");
  const step = async (id: string) => {
    await page.goto(`/learn/J1.L04?step=${id}`);
    await stepIs(page, id);
  };
  await step("S2");
  await expect(guide).toHaveAttribute("aria-pressed", "false", { timeout: 30000 });
  await expect(line).toHaveCount(0);
  await guide.click();
  await expect(line).toContainText("Upper · B♭ → A → A · Lower · E♭ → E♭ → D");
  await step("S4");
  await expect(guide).toHaveAttribute("aria-pressed", "false", { timeout: 30000 });
  await expect(line).toHaveCount(0);
  await guide.click();
  await expect(line).toContainText("Lower · E♭ → E♭ → D");
  await guide.click();
  await expect(line).toHaveCount(0);
  await step("S6");
  // The explicit guide-tone editing step follows the learner's normal preference.
  await expect(guide).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
});
