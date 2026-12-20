import type { Page, TestInfo } from "@playwright/test";
import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

async function open(page: Page, step: string) {
  await seed(page, "after U03.L04");
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto(`/learn/U03.L05?step=${step}`);
  await stepIs(page, step);
  await expect(page.getByTestId("key-ribbon")).toBeVisible();
}

async function checkWidths(page: Page, info: TestInfo, notes: number) {
  const roll = page.getByTestId("piano-roll");
  const line = roll.getByRole("list", { name: "Melody degrees" });
  const cells = line.getByRole("listitem");
  for (const [width, height] of [
    [1376, 900],
    [1024, 768],
    [760, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await noOverflow(page);
    await expect(roll.locator("canvas.oak-roll-canvas")).toHaveAccessibleName(/Rows show pitch names/);
    if (notes === 14) await expect(roll.getByTestId("key-change")).toHaveText("5 half steps lower");
    await expect(cells).toHaveCount(notes);
    await expect
      .poll(() =>
        cells.evaluateAll((items) =>
          items.every(
            (item) =>
              parseFloat(getComputedStyle(item).fontSize) >= 16 && item.scrollWidth <= item.clientWidth + 1,
          ),
        ),
      )
      .toBe(true);
    await expect
      .poll(() =>
        roll
          .locator(".oak-keyribbon-span, .oak-keyribbon-name")
          .evaluateAll((spans) => spans.every((s) => s.scrollWidth <= s.clientWidth + 1)),
      )
      .toBe(true);
    await roll.screenshot({ path: info.outputPath(`keys-${width}.png`) });
  }
}

test("the key above the roll follows the sounding home and resets on stop", async ({ page }, info) => {
  await open(page, "S1");
  const ribbon = page.getByTestId("key-ribbon");
  const key = page.getByTestId("transport-key");
  const play = page.getByTestId("play-toggle");
  await expect(key).toHaveText("C major");
  await play.click();
  await expect(page.getByTestId("bar-counter")).toHaveText(/^3\./);
  await expect(ribbon.locator('[data-current="1"]')).toHaveAttribute("data-key", "G major");
  await expect(key).toHaveText("G major", { timeout: 1000 });
  await expect(page.getByTestId("scale-guide").locator(".oak-scale-nav")).toContainText("Note 1/14 · bar 1");
  await expect(ribbon.getByTestId("key-change")).toHaveText("5 half steps lower");
  await expect(ribbon).toHaveAttribute("aria-label", /5 half steps lower/);
  await expect(ribbon.locator("li").last()).toHaveAttribute("title", /circle of fifths/);
  await page.screenshot({ path: info.outputPath("playing.png") });
  await play.click();
  await expect(key).toHaveText("C major");
  const lens = page.getByTestId("lens-keyPlan");
  await lens.click();
  await expect(ribbon).toHaveCount(0);
  await expect(key).toHaveCount(0);
  await lens.click();
  await expect(ribbon).toBeVisible();
  await expect(key).toHaveText("C major");
  await checkWidths(page, info, 14);
  await page.getByRole("button", { name: "Listen without looking" }).click();
  // The same clock continues under the listening-only view. Hide both controls from sight and readers.
  await expect(ribbon).toBeHidden();
  await expect(key).toBeHidden();
  await expect(page.getByRole("list", { name: /Key along the piece/ })).toHaveCount(0);
});

test("watching the numbers across three keys keeps the measurement for the learner", async ({
  page,
}, info) => {
  await open(page, "S3");
  const ribbon = page.getByTestId("key-ribbon");
  const key = page.getByTestId("transport-key");
  const play = page.getByTestId("play-toggle");
  await expect.soft(ribbon.getByTestId("key-change")).toHaveCount(0, { timeout: 1000 });
  await expect.soft(page.getByRole("list", { name: "Melody degrees" })).toHaveCount(1, { timeout: 1000 });
  await expect(page.getByTestId("scale-guide")).toHaveCount(0);
  await play.click();
  for (const name of ["C major", "D major", "F major"]) {
    await expect(ribbon.locator('[data-current="1"]')).toHaveAttribute("data-key", name);
    await expect(key).toHaveText(name, { timeout: 1000 });
    if (name === "D major") {
      const degrees = page.getByRole("list", { name: "Melody degrees" });
      await expect(degrees.locator('[aria-current="true"]')).toContainText("degree 3");
      await page.getByTestId("piano-roll").screenshot({ path: info.outputPath("pitch-rows.png") });
    }
  }
  await page.screenshot({ path: info.outputPath("playing.png") });
  await play.click();
  await expect(key).toHaveText("C major");
  await expect(ribbon).not.toHaveAttribute("aria-label", /half steps|step up|up a step|[+−]/);
  await expect(ribbon.locator('li[title*="step"], li[title*="fifth"]')).toHaveCount(0);
  await checkWidths(page, info, 21);
});
