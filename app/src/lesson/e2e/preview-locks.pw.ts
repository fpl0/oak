import type { OakStrudel } from "@oak/strudel";
import { expect, next, stepIs, test } from "./support.ts";

test("the See clip can preview a locked tool without unlocking it for the next Make", async ({ page }) => {
  await page.goto("/learn/U11.L03?preview=true&step=S6");
  await stepIs(page, "S6");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(editor).toBeVisible();
  const contents = async () => (await editor.locator(".cm-line").allTextContents()).join("\n");
  const clip = await contents();
  expect(clip.length).toBeGreaterThan(0);
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText("// replace the example");
  expect(await contents()).toBe(clip);

  const play = page.getByTestId("play-toggle");
  await play.press("Enter");
  await expect(play).toHaveAccessibleName(/stop/i);
  await expect
    .poll(() =>
      page.evaluate(
        () => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.master.level().rms,
      ),
    )
    .toBeGreaterThan(0.001);
  await expect(page.getByTestId("eval-banner")).toHaveCount(0);
  await play.press("Enter");
  await next(page);
  await stepIs(page, "S7");

  // Paste the same example into the learner's own editor without submitting it.
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(clip);
  await expect.poll(contents).toBe(clip);
  await play.press("Enter");
  await expect(page.getByTestId("eval-banner")).toContainText(/unlocks in/);
  await expect(play).toHaveAccessibleName(/play/i);
});
