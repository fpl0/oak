import type { Page } from "@playwright/test";
import { expect, stepIs, test } from "./support.ts";

async function open(page: Page, lesson: string, step: string) {
  await page.goto(`/learn/${lesson}?preview=true&step=${step}`);
  await stepIs(page, step);
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-analysis", "ready");
}

async function checkStage(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  const task = page.locator('[data-keyscope="lesson-prompt"] > div').first();
  const work = page.getByRole("region", { name: "Workbench" });
  const foot = page.getByTestId("step-footer");
  const frame = page.getByTestId("lesson-step");
  await expect(work).toBeVisible();
  const stage = await work.boundingBox();
  const prompt = await task.boundingBox();
  const footer = await foot.boundingBox();
  if (!stage || !prompt || !footer) throw new Error("Missing step panel");
  if (width < 760) {
    expect(stage.width).toBeGreaterThanOrEqual(width - 20);
    expect(stage.y).toBeGreaterThanOrEqual(prompt.y + prompt.height - 1);
    expect(footer.y).toBeGreaterThanOrEqual(stage.y + stage.height - 1);
    expect(await frame.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    for (const panel of [task, work, foot, page.locator("main")]) {
      expect(await panel.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    }
    const rail = page.getByRole("list", { name: "Steps" });
    await expect(rail).toBeVisible();
    const overlaps = await rail.evaluate((el) => {
      const a = el.getBoundingClientRect();
      return [...document.querySelectorAll("header button, header a, header [data-testid=focus-time]")].some(
        (other) => {
          if (el.contains(other)) return false;
          const b = other.getBoundingClientRect();
          return b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top;
        },
      );
    });
    expect(overlaps).toBe(false);
  } else {
    expect(stage.x).toBe(352);
    expect(footer.x).toBe(prompt.x);
    expect(stage.y).toBe(prompt.y);
    expect(footer.y + footer.height).toBe(height);
    expect(await frame.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  }
  for (const panel of [work, foot, frame, page.getByTestId("transport"), page.locator("header")]) {
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
}

test("lesson controls and editor stay reachable at desktop zoom, with the original split at 760px", async ({
  page,
}) => {
  await open(page, "U01.L01", "S6");
  // Include Electron’s window control inset. CSS viewport sizes are the minimum,
  // medium and default desktop window dimensions at 200% zoom.
  await page.addStyleTag({ content: '[data-oak-chrome="focus"] { padding-left: 84px }' });
  const title = page.getByTestId("step-title");
  const editor = page.getByRole("textbox", { name: "Strudel code" });
  const edit = page.getByRole("button", { name: "Edit outlined code" });
  for (const [w, h] of [
    [1376, 900],
    [760, 550],
    [720, 460],
    [640, 400],
    [480, 320],
  ] as const) {
    await checkStage(page, w, h);
    await expect(title).toBeFocused();
    expect((await editor.boundingBox())?.width).toBeGreaterThan(300);
    if (w === 760) {
      // The desktop workbench scrolls independently, leaving the task and its
      // pinned controls in place with their existing Tab order.
      const top = await title.boundingBox();
      const stage = page.getByRole("region", { name: "Workbench" });
      expect(
        await stage.evaluate((el) => {
          el.scrollTop = 80;
          return el.scrollTop;
        }),
      ).toBeGreaterThan(0);
      expect(await title.boundingBox()).toEqual(top);
      await expect(page.getByTestId("step-footer")).toBeInViewport({ ratio: 0.99 });
      await page.keyboard.press("Tab");
      await expect(page.getByTestId("hint")).toBeFocused();
      await title.focus();
      await stage.evaluate((el) => {
        el.scrollTop = 0;
      });
    }
  }
  await expect(page.getByRole("region", { name: (await title.textContent()) ?? "" })).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(edit).toBeFocused({ timeout: 2000 });
  await expect(edit).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(editor).toBeFocused();
  await expect(editor).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("zoomed-code.png") });
  // Resize both ways while editing. Keep the same live document and keyboard focus.
  await page.keyboard.type("73");
  const source = await editor.textContent();
  expect(source).toContain("73");
  for (const [width, height] of [
    [760, 720],
    [480, 320],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(editor).toBeFocused();
    await expect(editor).toBeInViewport({ timeout: 2000 });
    expect(await editor.textContent()).toBe(source);
  }
  await title.focus();
  await page.keyboard.press("Shift+Tab");
  const back = page.getByRole("button", { name: "Previous step" });
  await expect(back).toBeFocused({ timeout: 2000 });
  await page.keyboard.press("Enter");
  await stepIs(page, "S5");
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Next step" })).toBeFocused();
  await page.keyboard.press("Enter");
  await stepIs(page, "S6");
  await expect(title).toBeFocused();
  await expect(title).toBeInViewport();
});

test.describe("touch", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 760 } });
  test("a narrow listening step can show the code, play, and reach the footer", async ({ page }) => {
    await open(page, "U05.L02", "S1");
    const show = page.getByRole("button", { name: "Show Strudel" });
    await show.tap();
    await checkStage(page, 375, 760);
    await page.getByTestId("play-toggle").tap();
    await expect(page.getByTestId("play-toggle")).toHaveAccessibleName("Stop");
    await page.getByTestId("play-toggle").tap();
    await expect(page.getByTestId("play-toggle")).toHaveAccessibleName("Play");
    await page.getByTestId("step-footer").scrollIntoViewIfNeeded();
    await expect(page.getByTestId("step-footer")).toBeInViewport({ ratio: 0.95 });
    await page.screenshot({ path: test.info().outputPath("narrow-footer.png") });
    await page.getByRole("button", { name: "Listen without looking" }).tap();
    await expect(page.getByTestId("editor-root")).toBeHidden();
    await page.getByTestId("focus-back").tap();
    await expect(page.getByTestId("lesson-step")).toHaveCount(0);
  });
});
