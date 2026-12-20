import { expect, test } from "@playwright/test";
import { api, rms, WB } from "./helpers.ts";

test("the C2 unlock opens an editable, audible eight-bar kit and keeps it on reload", async ({ page }) => {
  const seed = await api(page, "POST", "/dev/seed", { point: "C2 released" });
  expect(seed.status).toBe(200);
  const open = async () => {
    await page.goto("/studio?try=tb.template.four-chord-pop");
    await expect(page.locator(`${WB}[data-analysis=ready]`)).toBeVisible({ timeout: 60_000 });
    await expect(page.locator(".cm-content")).toContainText('chord("<G D Em C>")');
    await expect(page.locator(".cm-content")).toContainText('scale("G4:major")');
  };
  await open();
  await expect(page.getByTestId("sketch-title")).toHaveText("Four-chord pop");
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "1");
  expect(await rms(page)).toBeGreaterThan(0.001);
  await page.keyboard.press("ControlOrMeta+.");
  const sketchId = new URL(page.url()).pathname.split("/").at(-1);
  const saved = await api<{ versions: unknown[] }>(page, "GET", `/sketches/${sketchId}`);
  expect(saved.body.versions[0]).toMatchObject({
    bpm: 100,
    meter: "4/4",
    key: { tonic: "G", mode: "major" },
    analysis: { bars: 8 },
  });
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText("Your tune");
  await open();
  await expect(page.getByTestId("sketch-title")).toHaveText("Four-chord pop 2");
  await page.goto("/studio?try=tb.feature.album");
  await expect(page).toHaveURL(/\/album\/?$/);
});
