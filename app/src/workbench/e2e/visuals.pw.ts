import { expect, type Page, test } from "@playwright/test";

async function open(page: Page, query: string) {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`/?${query}`);
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-analysis", "ready", { timeout: 35_000 });
}

test("the notes table provides one tab stop and scrolls to the note selected by keyboard", async ({
  page,
}) => {
  await open(page, "example=full-loop");
  await page.getByRole("button", { name: "Notes table" }).click();
  const table = page.getByTestId("notes-table");
  const buttons = table.getByRole("button");
  await expect(buttons).toHaveCount(await table.locator("tbody tr").count());
  await expect(table.locator('button[tabindex="0"]')).toHaveCount(1);
  await buttons.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(buttons.nth(1)).toBeFocused();
  await page.keyboard.press("End");
  await expect(buttons.last()).toBeFocused();
  await expect(buttons.last()).toBeInViewport();
  expect(await page.locator(".oak-notes-scroll").evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press("Home");
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("piano-roll")).toHaveAttribute("data-selected", /.+/);
});

test("a tooltip at the last note stays inside the roll even in a narrow tab", async ({ page }) => {
  await open(page, "example=jig&narrow=1");
  const canvas = page.getByTestId("roll-canvas");
  const tip = page.getByTestId("roll-tooltip");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Missing roll canvas");
  for (let y = 10; y < box.height && !(await tip.count()); y += 3)
    await canvas.hover({ position: { x: box.width - 22, y } });
  await expect(tip).toBeVisible();
  const rect = await tip.boundingBox();
  if (!rect) throw new Error("Missing tooltip");
  expect(rect.x).toBeGreaterThanOrEqual(box.x);
  expect(rect.x + rect.width).toBeLessThanOrEqual(box.x + box.width);
});

test("engraved notes are exposed as controls and keep keyboard focus when resized", async ({ page }) => {
  await open(page, "example=full-loop&lenses=1");
  const staff = page.getByTestId("staff-view");
  await expect(staff).toHaveAttribute("data-status", "ready");
  const heads = staff.locator("[data-oak-events]");
  await expect(heads.first()).toBeVisible();
  await expect(staff.getByRole("button", { name: /bar 1, beat 1/ }).first()).toBeVisible();
  await heads.first().focus();
  await page.keyboard.press("ArrowRight");
  const current = await page.evaluate(() => document.activeElement?.getAttribute("data-oak-events"));
  expect(current).toBeTruthy();
  await page.setViewportSize({ width: 1210, height: 1000 });
  await expect.poll(() => staff.evaluate((el) => el.clientWidth)).toBeLessThan(600);
  // Wait for the responsive engraving to replace its SVG, not only for the CSS width change.
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.activeElement?.getAttribute("data-oak-events"))).toBe(current);
  await expect(staff.locator('[data-oak-events][tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("piano-roll")).toHaveAttribute("data-selected", /.+/);
});

test("compound-time notes stay available through Roll, Staff and Both on keyboard", async ({ page }) => {
  await open(page, "example=jig&narrow=1");
  const roll = page.getByTestId("tab-roll");
  await roll.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("tab-staff")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-status", "ready");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("tab-both")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("roll-canvas")).toHaveAttribute("data-notes", "6");
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-status", "ready");
  await page.getByRole("button", { name: "Notes table" }).click();
  const beats = page.getByTestId("notes-table").locator("tbody td:nth-child(2)");
  await expect(beats).toHaveText(["1", "1la", "1li", "2", "2la", "2li"]);
  const staff = page.getByTestId("staff-view");
  await expect(staff.getByRole("button", { name: /beat 1, subdivision 2 of 3/ })).toHaveCount(1);
  await expect(staff.getByRole("button", { name: /beat 2, subdivision 3 of 3/ })).toHaveCount(1);
  await expect(staff.getByRole("button", { name: /beat \d+\.\d{5,}/ })).toHaveCount(0);
});

test("the selected bar survives a long score changing page lengths", async ({ page }) => {
  await open(page, "example=long-64");
  await page.getByRole("button", { name: "Notes table" }).click();
  const buttons = page.getByTestId("notes-table").getByRole("button");
  await buttons.first().focus();
  await page.keyboard.press("End");
  await expect(buttons.last()).toBeFocused();
  await expect(buttons.last()).toHaveAttribute("aria-label", /bar 64,/);
  await page.keyboard.press("Enter");
  const selected = page.getByTestId("staff-view").locator('.oak-selected[aria-label*="bar 64,"]').first();
  await expect(selected).toBeVisible();
  await page.setViewportSize({ width: 1160, height: 1000 });
  await expect.poll(() => page.getByTestId("staff-view").evaluate((el) => el.clientWidth)).toBeLessThan(600);
  await page.waitForTimeout(300);
  await expect(selected).toBeVisible();
  await page.setViewportSize({ width: 660, height: 760 });
  await page.getByTestId("tab-staff").click();
  await expect(selected).toBeVisible();
});

test("the keyboard can stay on a note that moves to another page on resize", async ({ page }) => {
  await open(page, "example=long-64");
  const staff = page.getByTestId("staff-view");
  await expect(staff).toHaveAttribute("data-status", "ready");
  const note = staff.locator('[data-oak-events][aria-label*="bar 6,"]').first();
  await note.focus();
  const event = await note.getAttribute("data-oak-events");
  await page.setViewportSize({ width: 1160, height: 1000 });
  await expect.poll(() => staff.evaluate((el) => el.clientWidth)).toBeLessThan(600);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.activeElement?.getAttribute("data-oak-events"))).toBe(event);
});
