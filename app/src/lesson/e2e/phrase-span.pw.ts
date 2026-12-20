import { expect, stepIs, test } from "./support.ts";

test("the keyboard can hear a block before and after placing it", async ({ page }) => {
  await page.goto("/learn/U01.L07?preview=true&step=S4");
  await stepIs(page, "S4");
  const first = page.getByRole("region", { name: "Blocks to place" }).getByRole("listitem").first();
  await expect(first).toHaveAttribute("aria-keyshortcuts", /\bP\b/, { timeout: 2000 });
  await expect(first.getByRole("button", { name: /Play/ })).toBeVisible();
  await expect(page.getByText("hear block")).toBeVisible();
  await first.press("p");
  await first.press("Alt+ArrowRight");
  const placed = page.getByRole("region", { name: "Your order" }).getByRole("listitem").first();
  await expect(placed).toHaveAttribute("aria-keyshortcuts", /\bP\b/);
  await expect(placed.getByRole("button", { name: /Take out/ })).toBeVisible();
  await placed.press("p");
  await placed.press("Backspace");
  await expect(page.getByRole("region", { name: "Blocks to place" }).getByRole("listitem")).toHaveCount(4);
  // The repeated snare can go second. Only the premature fill and the last bar need moving.
  const pool = page.getByRole("region", { name: "Blocks to place" });
  for (const name of ["[~ sd ~ sd]", "[~ sd ~ [sd sd]]", "[sd sd [ht mt] [lt lt]]", "[~ sd ~ sd]"]) {
    await pool.getByRole("listitem", { name, exact: true }).first().press("Alt+ArrowRight");
  }
  await page.getByTestId("check").click();
  const order = page.getByRole("region", { name: "Your order" });
  await expect(order.getByRole("listitem", { name: /not in place/ })).toHaveCount(2);
  await expect(order.getByRole("listitem").nth(1)).toHaveAccessibleName("2. [~ sd ~ [sd sd]]");
  await expect(page.getByRole("region", { name: "Check result" })).toContainText("Alt+↓");
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await order.getByRole("listitem").nth(2).press("Alt+ArrowDown");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("continue")).toHaveText(/Continue/);
});

test("the drum grid, roll and counter reach the fill together in Investigate", async ({ page }) => {
  await page.goto("/learn/U01.L07?preview=true&step=S3");
  await stepIs(page, "S3");
  const grid = page.getByRole("region", { name: "Drum pattern" });
  await expect(page.getByTestId("roll-canvas")).toHaveAccessibleName(/in 4 bars/);
  await expect(grid).toContainText("Bar 1 of 4");
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(page.getByTestId("bar-counter")).toHaveText(/^4\.\d+ \/ 4$/, { timeout: 15_000 });
  await expect(grid).toContainText("Bar 4 of 4");
  await expect(grid.getByRole("button", { name: /tom, bar 4/i }).first()).toBeVisible();
  await play.click();
});
