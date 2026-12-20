import { expect, test } from "@playwright/test";

test("the keyboard warm-up names the highlighted position in the accessibility tree", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.pit.keyboard");
  await page.getByTestId("start-set").click({ timeout: 40_000 });
  const keyboard = page.getByTestId("key-highlight");
  await expect(keyboard).toBeVisible({ timeout: 30_000 });
  const tree = await keyboard.ariaSnapshot();
  expect(tree).toMatch(/(White key \d+|Black key between white keys \d+ and \d+) counting from the left/i);
  expect(tree).toMatch(/(pair|group) of (two|three) black keys/);
  expect(tree).not.toMatch(/\b[A-G](?:♯|♭|#|b|\d)?\b/);
});
