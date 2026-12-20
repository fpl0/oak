import { expect, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

test("play two unrecorded Studio cuts from Album, interrupt, then listen through both", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
  await unlockFirstLessons(page);
  for (const [title, code] of [
    ["Slow wheel", 'note("d4 e4").s("sine")'],
    ["Fast wheel", 'note("f5 e5").s("triangle")'],
  ] as const) {
    const id = await createSketch(page, title, code, { meter: "3/4", bpm: 120 });
    await openSketch(page, id);
    await allStudioTools(page);
    await page.getByRole("combobox", { name: "Length", exact: true }).selectOption("2");
    await page.getByRole("button", { name: "Make a B-side" }).click();
    const dialog = page.getByRole("dialog", { name: "Make a B-side" });
    await dialog.getByRole("button", { name: "Save as B-side" }).click();
    await expect(page.getByRole("link", { name: "Open the track" })).toBeVisible({ timeout: 20000 });
  }
  await page.goto("/album");
  const rows = page.locator("section[data-side=Bside] li[data-track]");
  await expect(rows).toHaveCount(2, { timeout: 20000 });
  for (const row of await rows.all()) await expect(row).toContainText("Plays from code");
  await rows
    .first()
    .getByRole("button", { name: /^Play / })
    .click();
  await expect(rows.first().getByRole("button", { name: /^Stop / })).toBeVisible();
  await expect.poll(() => rms(page, 250), { timeout: 10000 }).toBeGreaterThan(0.001);
  await rows
    .first()
    .getByRole("button", { name: /^Stop / })
    .click();
  await expect.poll(() => rms(page, 250)).toBeLessThan(0.001);
  const album = page.getByRole("button", { name: "Play all", exact: true });
  await album.click();
  await expect(rows.first().getByRole("button", { name: /^Stop / })).toBeVisible();
  await expect.poll(() => rms(page, 250)).toBeGreaterThan(0.001);
  await expect(rows.last().getByRole("button", { name: /^Stop / })).toBeVisible({ timeout: 7500 });
  await expect.poll(() => rms(page, 250)).toBeGreaterThan(0.001);
  await expect(album).toBeVisible({ timeout: 7500 });
  await expect.poll(() => rms(page, 250)).toBeLessThan(0.001);
});
