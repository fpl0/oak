import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => {
  await reseedFresh(request);
});

test("the second page of the U09.L03 target marks the bridge at 9 and the returning A at 13", async ({
  page,
}, info) => {
  await seed(page, "after U09.L02");
  await page.goto("/learn/U09.L03?step=S4");
  await stepIs(page, "S4");
  const staff = page.getByTestId("staff-view").first();
  const labels = staff.locator(".abcjs-bar-number");
  await expect(staff.getByTestId("staff-pager")).toContainText("Bars 1–8 of 16");
  await expect(labels).toHaveText(["5"]);
  await staff.getByRole("button", { name: "Next bars" }).click();
  await expect(staff.getByTestId("staff-pager")).toContainText("Bars 9–16 of 16");
  await expect(labels).toHaveText(["9", "13"]);
  await expect(staff.locator("text.abcjs-part")).toHaveText(["B", "A"]);
  await expect(staff.locator('[data-oak-events][aria-label*="bar 9, beat 1"]')).toHaveCount(1);
  await expect(staff.locator('[data-oak-events][aria-label*="bar 13, beat 1"]')).toHaveCount(1);
  await staff.screenshot({ path: info.outputPath("aaba-page-two.png") });
  await staff.getByRole("button", { name: "Previous bars" }).click();
  await expect(labels).toHaveText(["5"]);
});
