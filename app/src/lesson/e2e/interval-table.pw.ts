import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an interval lookup keeps each distance, name and code on a readable row", async ({ page }) => {
  await seed(page, "ladder L5");
  await page.goto("/learn/U04.L02?step=S3");
  await stepIs(page, "S3");
  const prose = page.locator(".oak-lesson-prose");
  await expect(prose).not.toContainText("|---|");
  const table = prose.getByRole("table");
  await expect(table.getByRole("columnheader")).toHaveText(["Half steps", "Name", "In code"]);
  const rows = table.getByRole("row");
  await expect(rows).toHaveCount(8);
  await expect(rows.nth(2).locator("code")).toHaveText(['"3m"', '"3M"']);
  for (const width of [1440, 1280, 960]) {
    await page.setViewportSize({ width, height: 800 });
    await noOverflow(page);
    await expect(table).toBeVisible();
    expect(await table.evaluate((el) => el.scrollWidth <= (el.parentElement?.clientWidth ?? 0))).toBe(true);
  }
});
