import { expect, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

test("Practice separates upcoming listening reviews from the same due count on Today", async ({ page }) => {
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "after U13.CP" },
  });
  expect(seed.ok()).toBe(true);
  await page.routeWebSocket(/.*/, () => {});
  let due = 4;
  await page.route("**/api/listening/recall", (route) =>
    route.fulfill({
      json: {
        items: ["U01", "U02", "U03", "U04", "U05", "U06", "U07", "U08"].map((unit, i) => ({
          unit,
          result: "independent",
          lastDay: "2025-01-01",
          level: 1,
          nextDay: i < due ? "2025-01-02" : "2099-01-02",
        })),
      },
    }),
  );
  const more = page.getByTestId("more-listening");
  const summary = more.locator("summary");
  for (due of [4, 3]) {
    await page.goto("/");
    await expect(summary).toHaveText(`${due - 1} more due today`, { timeout: 20000 });
    await page.goto("/practice");
    await expect(summary).toHaveText(`${due - 1} more due today · ${8 - due} upcoming`, { timeout: 3000 });
    await summary.click();
    await expect(more.getByRole("listitem").getByText(/Due today/)).toHaveCount(due - 1);
    await expect(more.getByRole("button", { name: /^Practise early/ })).toHaveCount(8 - due);
  }
  due = 0;
  await page.goto("/");
  await expect(page.getByTestId("today-card")).toBeVisible();
  await expect(more).toHaveCount(0);
  await page.goto("/practice");
  await expect(summary).toHaveText("7 more upcoming");
});
