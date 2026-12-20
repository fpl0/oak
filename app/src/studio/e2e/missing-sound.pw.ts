import { expect, test } from "@playwright/test";
import { createSketch, openSketch, unlockFirstLessons } from "./helpers.ts";

test("a missing sound in one part can be fixed and undone without touching the rest", async ({ page }) => {
  await unlockFirstLessons(page);
  const code = 'setcpm(88/4)\n// guitar\nmel: note("c4 e4").s("piano")\nbass: note("c2 g2").sound("guitar")';
  await openSketch(page, await createSketch(page, "Two instruments", code));
  const box = page.getByTestId("missing-sound");
  await expect(box).toContainText("bass");
  const source = async () => (await page.locator(".cm-content .cm-line").allTextContents()).join("\n");
  await box.getByRole("button", { name: "Use fingerbass" }).click();
  await expect(box).toHaveCount(0);
  expect(await source()).toBe(code.replace('"guitar"', '"fingerbass"'));
  await page.keyboard.press("ControlOrMeta+z");
  await expect(box).toContainText("guitar");
  expect(await source()).toBe(code);
});
