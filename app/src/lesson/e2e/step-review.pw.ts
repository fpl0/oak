import type { Page } from "@playwright/test";
import { completeLessons, expect, resetLessons, setCode, stepIs, test } from "./support.ts";
import { api, noOverflow, reseedFresh, seed } from "./w3support.ts";

const back = (page: Page) => page.getByRole("button", { name: "Previous step", exact: true });
const forward = (page: Page) => page.getByRole("button", { name: "Next step", exact: true });
test.beforeEach(async ({ page }) => {
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
});
test.afterAll(async ({ request }) => reseedFresh(request));

test("review by mouse and keyboard preserves a completed lesson's Make and focus", async ({ page }) => {
  await seed(page, "after U01.L01");
  await page.setViewportSize({ width: 1280, height: 720 });
  // Reopening a completed lesson starts at step 1 while keeping every step (and the Make) reachable.
  await page.goto("/learn/U01.L01");
  await stepIs(page, "S1");
  await page.goto("/learn/U01.L01?step=S8");
  await stepIs(page, "S8");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(editor).toBeVisible();
  const title = page.getByTestId("sketch-title");
  await title.fill("Synthetic review sketch");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText("// synthetic draft");
  await expect(editor).toContainText("synthetic draft");
  const sent: string[] = [];
  page.on("request", (r) => {
    if (/\/(attempts|complete|position)$/.test(r.url()) && r.method() !== "GET") sent.push(r.url());
  });
  await expect(back(page)).toBeVisible({ timeout: 3000 });
  await expect(forward(page)).toHaveCount(0);
  await back(page).click();
  await stepIs(page, "S7");
  await expect(page.getByTestId("step-title")).toBeFocused();
  await expect(page.getByTestId("wrap-up")).toHaveCount(0);
  await page.keyboard.press("Shift+Tab");
  await expect(forward(page)).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(back(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await stepIs(page, "S6");
  await noOverflow(page);
  await page.keyboard.press("Shift+Tab");
  await expect(forward(page)).toBeFocused();
  await page.keyboard.press("Space");
  await stepIs(page, "S7");
  await forward(page).click();
  await stepIs(page, "S8");
  await expect(editor).toContainText("synthetic draft");
  await expect(title).toHaveValue("Synthetic review sketch");
  for (let i = 7; i >= 1; i--) {
    await back(page).click();
    await stepIs(page, `S${i}`);
    await expect(forward(page)).toBeInViewport();
    const layout = await forward(page).evaluate((button) => {
      const bounds = button.getBoundingClientRect();
      const label = button.closest("p")?.firstElementChild?.getBoundingClientRect();
      return {
        height: bounds.height,
        offset: label ? Math.abs((bounds.top + bounds.bottom - label.top - label.bottom) / 2) : Infinity,
      };
    });
    expect(layout.height).toBeGreaterThanOrEqual(24);
    expect(layout.offset).toBeLessThan(3);
  }
  await expect(back(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Back to step 8", exact: true }).click();
  await stepIs(page, "S8");
  await back(page).click();
  await stepIs(page, "S7");
  await page.reload();
  await stepIs(page, "S8");
  await expect(editor).toContainText("synthetic draft");
  await expect(title).toHaveValue("Synthetic review sketch", { timeout: 2000 });
  expect(sent).toEqual([]);
  await page.goto("/learn/U01.L01?step=S6");
  await stepIs(page, "S6");
  await page.getByRole("button", { name: "Back to step 8", exact: true }).click();
  await stepIs(page, "S8");
  await expect(editor).toContainText("synthetic draft", { timeout: 2000 });
  await expect(title).toHaveValue("Synthetic review sketch", { timeout: 2000 });
});

test("looking back keeps unchecked answers isolated to their step", async ({ page }) => {
  await seed(page, "after U02.L03");
  await page.goto("/learn/U02.L04?step=S4");
  await stepIs(page, "S4");
  const field = page.getByTestId("lesson-step").locator("[data-answer] input").first();
  await field.fill("synthetic");
  await back(page).click();
  await stepIs(page, "S3");
  await forward(page).click();
  await stepIs(page, "S4");
  await expect(field).toHaveValue("synthetic", { timeout: 2000 });
  await expect(forward(page)).toHaveCount(0);
});

test("review leaves included plays spent on the current question", async ({ page }) => {
  await page.goto("/learn/U03.L10?preview=true&step=S2");
  await stepIs(page, "S2");
  await expect(page.getByText("4 plays included")).toBeVisible();
  await page.getByTestId("play-stimulus").click();
  await expect(page.getByText("3 plays included")).toBeVisible();
  await back(page).click();
  await stepIs(page, "S1");
  await forward(page).click();
  await stepIs(page, "S2");
  await expect(page.getByText("3 plays included")).toBeVisible();
});

test("the first pending graded step stays put while a verdict is being saved and after a retry", async ({
  page,
}) => {
  resetLessons(["U01.L01"]);
  completeLessons(["U00.L01", "U00.L02"]);
  await page.goto("/learn/U01.L01?step=S6");
  await stepIs(page, "S6");
  await expect(back(page)).toBeVisible({ timeout: 3000 });
  await expect(forward(page)).toHaveCount(0);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/steps/S6/attempts", async (route) => {
    await pending;
    await route.continue();
  });
  await setCode(page, 's("~")');
  const saving = page.waitForRequest("**/steps/S6/attempts");
  await page.getByTestId("check").click();
  await saving;
  try {
    await expect(back(page)).toBeDisabled();
    await page.keyboard.press("Alt+ArrowLeft");
    await stepIs(page, "S6");
  } finally {
    release();
  }
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "fail");
  await back(page).click();
  await stepIs(page, "S5");
  await forward(page).click();
  await stepIs(page, "S6");
  await expect(page.getByTestId("step-title")).toBeFocused();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "fail");
  await page.getByTestId("result-retry").click();
  await expect(forward(page)).toHaveCount(0);
  await page.keyboard.press("Alt+ArrowRight");
  await stepIs(page, "S6");
  const result = await api<{ attempts: number; passed: boolean }>(page, "GET", "/lessons/U01.L01/steps/S6");
  expect(result.body).toMatchObject({ attempts: 1, passed: false });
});
