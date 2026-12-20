import { expect, test } from "@playwright/test";
import { api, createSketch, openSketch, rms, typeAtEnd } from "./helpers.ts";

test("a listening project can find and play a fifth without losing an unfinished edit", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "U04.CP due" })).status).toBe(200);
  const id = await createSketch(
    page,
    "Piano",
    'setcpm(90/4)\nlow: note("g1 c2")\nmel: note("d4 a4 ~ a4").s("piano")',
    {
      key: { tonic: "C", mode: "major" },
    },
  );
  await openSketch(page, id);
  const keys = page.getByTestId("keyboard");
  const toggle = page.getByRole("button", { name: "Piano keyboard" });
  await expect(keys).toHaveCount(0);
  await typeAtEnd(page, " // draft");
  await toggle.click({ timeout: 3500 });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(keys).toBeInViewport();
  await expect(keys.getByRole("button", { name: /^B4/ })).toHaveCount(1);
  const e = keys.getByRole("button", { name: /^E4/ });
  await e.click();
  await expect(e).toBeFocused();
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowRight");
  await expect(keys.getByRole("button", { name: /^B4/ })).toBeFocused();
  await page.keyboard.press("Space");
  expect(await rms(page, 600)).toBeGreaterThan(0.001);
  await toggle.click();
  await expect(keys).toHaveCount(0);
  await expect(page.locator(".cm-content").first()).toContainText("// draft");
});
