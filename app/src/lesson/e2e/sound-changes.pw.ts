import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an envelope comparison offers only the two edges, even after filters", async ({ page }) => {
  await seed(page, "A1.L02 done");
  await page.goto("/learn/A1.L03?step=S6");
  await stepIs(page, "S6");
  const choices = page.getByRole("radio");
  await expect(choices).toHaveCount(2);
  await expect(choices.first()).toContainText("Softer start");
  await expect(choices.last()).toContainText("Longer tail");
});
