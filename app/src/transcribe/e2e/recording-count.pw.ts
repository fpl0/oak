import { expect, test } from "@playwright/test";
import { api, seed } from "./support.ts";
import { makeWav } from "./wav.ts";

test("hear the same bar in twos and threes without committing a count or editing the draft", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await seed(page, "own-audio project");
  await page.goto("/transcribe");
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({
      name: "same_pulse.wav",
      mimeType: "audio/wav",
      buffer: makeWav({ bpm: 120, bars: 8, leadInSec: 0.5 }),
    });
  await expect(page).toHaveURL(/\/transcribe\/tr/, { timeout: 30_000 });
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30_000 });
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  const grid = { bpm: 120, meter: "12/8", downbeatS: 0.5 };
  expect((await api(page, "PATCH", path, grid)).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30_000 });
  const cm = page.locator(".cm-content").first();
  const code = 'hats: s("hh*12").gain(.2)';
  await cm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  const count = page.getByRole("region", { name: "Count over recording" });
  const pair = count.getByRole("button", { name: "Hear 2 then 3 per beat" });
  const status = count.getByRole("status");
  await page.getByRole("button", { name: "Hear count over recording" }).click();
  await count.getByRole("button", { name: "Later bars" }).click();
  await pair.click();
  await expect(status).toHaveText("Bar 3 · 4/4 · 2 per beat");
  await expect(count.locator('[data-count-weight="division"]')).toHaveCount(4);
  await expect(count.locator('[aria-current="step"]')).toHaveCount(1);
  await expect(status).toHaveText("Bar 3 · 12/8 · 3 per beat");
  await expect(count.locator('[data-count-weight="division"]')).toHaveCount(8);
  await count.getByRole("button", { name: "Stop count" }).click();
  await expect(status).toHaveText("bars 3–4");
  await expect(count.getByLabel("Try a count")).toHaveValue("12/8");
  await page.getByRole("button", { name: "Slow to 75%" }).click();
  await count.getByLabel("Try a count").selectOption("4/4");
  await count.getByRole("button", { name: "Try bar 4 instead" }).click();
  await expect(count).toContainText("bar 4 twice at 75%");
  await expect(status).toHaveText("Bar 4 · 4/4 · 2 per beat");
  await expect(count.getByRole("button", { name: "Try bar 3 instead" })).toBeVisible();
  await count.getByRole("button", { name: "Stop count" }).click();
  await pair.click();
  await expect(status).toHaveText("Bar 4 · 4/4 · 2 per beat");
  await expect(status).toHaveText("Bar 4 · 12/8 · 3 per beat");
  await expect(status).toHaveText("bars 3–4");
  await expect(count.getByLabel("Try a count")).toHaveValue("4/4");
  await expect(count.locator('[aria-current="step"]')).toHaveCount(0);
  expect((await api(page, "GET", path)).body).toMatchObject(grid);
  await expect(cm).toContainText(code);
  await expect(page.getByTestId("version-state")).toHaveText("Unsaved code");
  await count.getByLabel("Try a count").selectOption("9/8i");
  await expect(pair).toHaveCount(0);
  await count.getByRole("button", { name: "Close count" }).click();
});
