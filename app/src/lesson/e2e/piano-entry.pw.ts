import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the first piano shortcut works from the lesson heading without spending a hint", async ({ page }) => {
  await seed(page, "after U04.CP");
  await page.goto("/learn/U05.L01?step=S5");
  await stepIs(page, "S5");
  const piano = page.getByRole("group", { name: /^Piano,/ });
  const title = page.getByTestId("step-title");
  await title.focus();
  await page.keyboard.press("z");
  await page.keyboard.press("f");
  await page.keyboard.press("h");
  await page.keyboard.press("k");
  await expect(page.getByRole("list", { name: "Hints so far" })).toHaveCount(0, { timeout: 1000 });
  await expect(piano.locator("button[aria-pressed=true]")).toHaveCount(3);
  await expect(piano.getByRole("button", { name: "A 3, picked" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Hear the chord" })).toBeEnabled();
});
