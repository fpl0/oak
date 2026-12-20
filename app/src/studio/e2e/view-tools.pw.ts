import { expect, test } from "@playwright/test";
import { ONBOARDING_LOOP } from "../../onboarding/loop.ts";
import { api, createSketch, openSketch, WB } from "./helpers.ts";

test.use({ viewport: { width: 1280, height: 800 } });
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
});

test("All tools reveals the lead sheet, keeps Both, and routes overlays back to Roll", async ({
  page,
}, info) => {
  const sketch = await createSketch(page, "Sketch 001", ONBOARDING_LOOP.replace("[4 ~ ~ ~]", "[2 ~ 0 ~]"), {
    bpm: 92,
    originKind: "lesson-make",
    originId: "U00.L01",
    key: { tonic: "C", mode: "major" },
  });
  await page.goto(`/studio/${sketch}`);
  await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
  await expect(page.locator(`${WB}[data-analysis=ready]`)).toBeVisible({ timeout: 60000 });
  const tab = (id: string) => page.getByTestId(`tab-${id}`);
  const lens = (id: string) => page.getByTestId(`lens-${id}`);
  await expect(tab("roll")).toHaveAttribute("aria-selected", "true");
  await lens("function").click();
  await lens("chord-tones").click();
  await expect(page.getByTestId("chord-tone-pct")).toBeVisible();
  await lens("lead").click();
  await expect(tab("staff")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-lead", "1");
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-status", "ready");
  await expect(page.getByTestId("staff-view").locator("svg").first()).toBeInViewport();
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-chord-symbols", "C Am F G");
  await expect(page.getByTestId("lead-note")).toContainText("mel with chord names");
  await expect(page.getByTestId("lead-save")).toBeInViewport();
  await expect(page.getByTestId("play-toggle")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("lead.png") });
  await lens("jazzGlyphs").click();
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-chord-symbols", "C A– F G");
  await lens("jazzGlyphs").click();
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-chord-symbols", "C Am F G");
  await lens("range").click();
  await expect(tab("roll")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("range-facts")).toBeVisible();
  await lens("lead").click();
  await expect(tab("roll")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Shift+l");
  await expect(tab("staff")).toHaveAttribute("aria-selected", "true");
  await tab("both").click();
  await lens("lead").click();
  await lens("lead").click();
  await expect(tab("both")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("lead-save")).toBeVisible();
  await lens("chart").click();
  await expect(page.getByTestId("chart-panel")).toBeInViewport();
  await expect(page.locator(".cm-content")).toContainText("[2 ~ 0 ~]");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
});

test("a drum sketch explains what is missing and reflects a new melody without touching the switches", async ({
  page,
}, info) => {
  const sketch = await createSketch(page, "One line");
  await openSketch(page, sketch);
  await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
  await page.getByTestId("lens-lead").click();
  await expect(page.getByTestId("lead-note")).toContainText("Add a melody line");
  await expect(page.getByTestId("lead-save")).toHaveCount(0);
  await page.getByTestId("lens-bassRoles").click();
  await expect(page.getByTestId("tab-roll")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("lens-notice")).toContainText("bass line under a chord");
  await page.screenshot({ path: info.outputPath("bass.png") });
  await page.getByTestId("tab-staff").click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(
    'setcpm(90/4)\nbass: note("c2 g2").s("ebass")\nmel: note("c4 d4 e4 g4").s("piano")',
  );
  await expect(page.getByTestId("lead-note")).toContainText("Showing mel. Add chords");
  await expect(page.getByTestId("lead-save")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('\nchords: chord("C").voicing().s("piano")');
  await expect(page.getByTestId("lead-note")).toContainText("mel with chord names");
  await expect(page.getByTestId("lens-notice")).toHaveCount(0);
});

test("fixed Roll labels leave the keyboard switch effective on Staff in a compact sketch", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  expect((await api(page, "PUT", "/settings/rollLabels", { value: "note" })).status).toBe(200);
  const sketch = await createSketch(
    page,
    "Name each note",
    'setcpm(90/4)\nmel: note("c4 d4 e4 g4").s("piano")',
    { key: { tonic: "C", mode: "major" } },
  );
  await openSketch(page, sketch);
  await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
  await page.getByTestId("lens-degrees").focus();
  await page.keyboard.press("d");
  await expect(page.getByTestId("tab-staff")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-annotations", "degree");
  await expect(page.getByTestId("lens-notice")).toContainText("Settings → Learning → Roll labels");
  await page.setViewportSize({ width: 1440, height: 1100 });
  await expect(page.getByTestId("tab-roll")).toBeHidden();
  await page.getByTestId("lens-lead").click();
  await expect(page.getByTestId("lead-save")).toBeVisible();
  await expect(page.getByTestId("piano-roll")).toBeVisible();
  await expect(page.getByTestId("lens-notice")).toHaveCount(0);
});
