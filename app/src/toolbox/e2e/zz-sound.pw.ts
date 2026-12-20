import { expect, test } from "@playwright/test";
import { rms } from "../../studio/e2e/helpers.ts";
import { stack } from "./playwright.config.ts";

test("the Band plays through the gaps between claps and the Arrange reference reaches the chorus", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { origin: stack.baseURL, "x-oak": "1" },
    data: { point: "after X2 (U12.L02 next)" },
  });
  expect(seed.status()).toBe(200);
  await page.goto("/toolbox/tb.feature.band");
  await page.getByRole("button", { name: "Replay the unlock moment" }).click();
  const moment = page.getByTestId("unlock-moment");
  await expect(moment.getByRole("button", { name: "Stop", exact: true })).toBeVisible({ timeout: 20000 });
  // The clap line has no new attacks between 0 and 1.875 s.
  await page.waitForTimeout(720);
  expect(await rms(page, 830)).toBeGreaterThan(0.002);
  await page.keyboard.press("Escape");
  await page.goto("/toolbox/tb.arrange");
  const example = page.getByTestId("tool-example");
  await example.getByRole("button", { name: "Try from memory" }).click();
  await example.getByRole("button", { name: "Hear original" }).click();
  const stop = example.getByRole("button", { name: "Stop original" });
  await expect(stop).toBeVisible({ timeout: 20000 });
  // At 100 bpm the chorus starts 4.8 s after the start of the verse.
  await page.waitForTimeout(5450);
  await expect(stop).toBeVisible();
  expect(await rms(page, 900)).toBeGreaterThan(0.002);
  await stop.click();
});
