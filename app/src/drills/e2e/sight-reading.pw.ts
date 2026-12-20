import { expect, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

for (const level of [1, 2]) {
  test(`sight practice level ${level} respects the written degree support before feedback`, async ({
    page,
  }) => {
    const headers = { "X-Oak": "1", Origin: stack.baseURL };
    const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
      headers,
      data: { point: "fresh" },
    });
    expect(seed.ok()).toBe(true);
    const profile = await page.request.put(`${stack.apiURL}/api/profile`, {
      headers,
      data: { inputKind: "builtin", outputKind: "wired", noiseFloorDb: -60, quiet: false },
    });
    expect(profile.ok()).toBe(true);
    await page.routeWebSocket(/.*/, () => {});
    await page.addInitScript(() => Object.assign(window, { __oakDrillOpenAll: true }));
    await page.goto("/practice/fam.mel.sight");
    await page.getByRole("spinbutton", { name: "Start at level" }).fill(String(level), { timeout: 30000 });
    await page.getByTestId("start-set").click();
    const start = page.getByTestId("drill-start");
    await expect(start).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("stage-text")).toContainText(/four-click count-in.*\d+ BPM/);
    const staff = page.getByTestId("trial-staff");
    await expect(staff.locator("svg").first()).toBeVisible();
    const lane = page.getByTestId("sing-needle");
    if (level === 1) {
      await expect(lane).toContainText("Target");
      return;
    }
    await expect(lane).not.toContainText("Target", { timeout: 800 });
    await expect(lane).toContainText(/staff/i);
    await start.click();
    await expect(page.getByTestId("stage-text")).toContainText(/sing now/i, { timeout: 15000 });
    await expect(lane).not.toContainText("Target");
    await expect(page.getByTestId("trial-feedback")).toBeVisible({ timeout: 19000 });
    await expect(lane).toContainText("Target");
  });
}
