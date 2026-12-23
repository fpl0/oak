// Settings in real Chromium tabs against this stack's disposable profile.
import { expect, type Page, test } from "@playwright/test";
import { api } from "./support.ts";

async function appearance(page: Page) {
  await page.goto("/settings/appearance");
  await expect(page.getByRole("combobox", { name: "Theme" })).toBeVisible({ timeout: 25_000 });
}

test.beforeEach(async ({ request }) => {
  await api(request, "POST", "/api/dev/seed", { point: "after U01.L01" });
});

test("keyboard preferences follow the OS and survive changes in a second tab", async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await appearance(page);
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-motion", "reduced");
  await expect(root).toHaveAttribute("data-theme", "bark");
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  await expect(root).toHaveAttribute("data-motion", "full");
  await expect(root).toHaveAttribute("data-theme", "paper");
  const other = await context.newPage();
  await appearance(other);
  const theme = page.getByRole("combobox", { name: "Theme" });
  await theme.press("Space");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(theme).toHaveValue("bark");
  const contrast = page.getByRole("switch", { name: "High contrast" });
  await page.keyboard.press("Tab");
  await expect(contrast).toBeFocused();
  await expect(contrast).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Space");
  const motion = page.getByRole("combobox", { name: "Reduced motion" });
  await motion.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(motion).toHaveValue("on");
  await page.getByRole("slider", { name: "UI scale" }).press("End");
  await expect(other.locator("html")).toHaveAttribute("data-motion", "reduced");
  await expect(other.locator("html")).toHaveAttribute("data-theme", "bark");
  await other.getByRole("switch", { name: "Calm highlighting" }).press("Space");
  await expect(root).toHaveAttribute("data-calm", "1");
  await other.close();
  await page.reload();
  await expect(contrast).toBeChecked();
  await expect(root).toHaveAttribute("data-motion", "reduced");
  await expect(root).toHaveAttribute("data-theme", "bark");
  await expect(page.getByRole("slider", { name: "UI scale" })).toHaveValue("125");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await motion.selectOption("off");
  await expect(root).toHaveAttribute("data-motion", "full");
  await motion.selectOption("system");
  await expect(root).toHaveAttribute("data-motion", "reduced");
  const main = page.locator("#main");
  for (const width of [740, 640]) {
    await page.setViewportSize({ width, height: 510 });
    await expect.poll(() => main.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("blocked browser storage explains which appearance changes are temporary", async ({ page }) => {
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "oak.ui.v1") throw new DOMException("Storage full", "QuotaExceededError");
      write.call(this, key, value);
    };
  });
  await appearance(page);
  await page.getByRole("switch", { name: "High contrast" }).press("Space");
  await page.getByRole("slider", { name: "UI scale" }).press("End");
  await expect(page.locator("html")).toHaveAttribute("data-contrast", "high");
  await expect(page.locator("html")).toHaveCSS("font-size", "20px");
  await expect(page.getByRole("status").filter({ hasText: "only in this tab" })).toBeVisible();
});

test("latest font size wins on slow saves, reaches open editors and survives reload", async ({
  page,
  context,
  request,
}) => {
  const { sketch } = await api<{ sketch: { id: string } }>(request, "POST", "/api/sketches", {
    title: "Font size",
    originKind: "free",
    originId: null,
    sessionId: null,
    code: "// size",
    bpm: 90,
    meter: "4/4",
    key: null,
    analysis: null,
    note: null,
    tutorAssisted: false,
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: false,
  });
  await appearance(page);
  const studio = await context.newPage();
  await studio.goto(`/studio/${sketch.id}`);
  const editor = studio.locator(".cm-content").first();
  await expect(editor).toBeVisible({ timeout: 60_000 });
  const font = page.getByRole("slider", { name: "Editor font size" });
  // Hold a slow write until the learner has already made another choice.
  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/settings/editorFontSize", async (route) => {
    if (route.request().postDataJSON().value === 20) await delayed;
    await route.continue();
  });
  const first = page.waitForRequest("**/api/settings/editorFontSize");
  await font.press("End");
  await first;
  await font.press("Home");
  release();
  await expect(editor).toHaveCSS("font-size", "13px", { timeout: 10_000 });
  await expect(font).toHaveValue("13");
  await studio.getByTestId("compose-view").click();
  await expect(studio.getByTestId("compose-view")).toHaveAttribute("aria-pressed", "true");
  await expect(editor).toHaveCSS("font-size", "13px");
  await font.press("ArrowRight");
  await font.press("ArrowRight");
  await font.press("ArrowRight");
  await expect(editor).toHaveCSS("font-size", "16px");
  await page.getByRole("slider", { name: "UI scale" }).press("End");
  await expect(studio.locator("html")).toHaveCSS("font-size", "20px");
  await expect(editor).toHaveCSS("font-size", "16px");
  await expect(studio.locator(".cm-gutters").first()).toHaveCSS("font-size", "16px");
  await studio.reload();
  await expect(editor).toHaveCSS("font-size", "16px", { timeout: 60_000 });
});

test("Learning controls remember quick changes in two tabs and recover from a failed save", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await Promise.all([page.goto("/settings/learning"), other.goto("/settings/learning")]);
  const target = (tab: Page) => tab.getByRole("combobox", { name: "Daily target" });
  const teaser = (tab: Page) => tab.getByRole("switch", { name: "Next-lesson teaser" });
  await expect(teaser(other)).toBeVisible({ timeout: 25_000 });
  await expect(page.getByRole("combobox", { name: "Roll labels" })).toHaveAccessibleDescription(
    /Lessons can choose their own labels/,
  );
  await target(page).selectOption("15");
  await expect(target(other)).toHaveValue("15");
  const before = await teaser(page).isChecked();
  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/settings/teaserOptIn",
    async (route) => {
      await delayed;
      await route.continue();
    },
    { times: 1 },
  );
  const first = page.waitForRequest("**/api/settings/teaserOptIn");
  await teaser(page).press("Space");
  await first;
  await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/settings/teaserOptIn") &&
        response.request().postDataJSON().value === before,
      { timeout: 10_000 },
    ),
    (async () => {
      try {
        await expect(teaser(page)).toBeChecked({ checked: !before });
        await teaser(page).press("Space");
      } finally {
        release();
      }
    })(),
  ]);
  await expect(teaser(other)).toBeChecked({ checked: before });
  await page.reload();
  await expect(teaser(page)).toBeChecked({ checked: before });
  await expect(target(page)).toHaveValue("15");
  await page.route("**/api/settings/teaserOptIn", (route) => route.abort(), { times: 1 });
  await teaser(page).press("Space");
  await expect(page.getByText("That setting wasn't saved")).toBeVisible();
  await expect(teaser(page)).toBeChecked({ checked: before });
  await teaser(page).press("Space");
  await expect(teaser(other)).toBeChecked({ checked: !before });
});
