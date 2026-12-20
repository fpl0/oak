import { expect, test } from "@playwright/test";
import { api } from "./w5-support.ts";

test("the C0 erase pass auditions the starter without checking, saving or changing its requirements", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await api(page, "POST", "/dev/seed", { point: "after U01.CP" });
  await page.goto("/capstone/C0");
  await page.getByRole("button", { name: "Start session 1 of 1" }).click();
  await expect(page.getByTestId("capstone-workspace")).toBeVisible({ timeout: 60_000 });
  const wb = page.getByTestId("workbench");
  await expect(wb).toHaveAttribute("data-analysis", "ready", { timeout: 60_000 });
  const met = page.getByTestId("req-count");
  await expect(met).toHaveText(/of 6 met/);
  const before = await met.textContent();
  const status = () => api<{ sketchId: string | null; lastResult: unknown }>(page, "GET", "/capstones/C0");
  const initial = await status();
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/(sketches|capstones)\b/.test(r.url())) writes.push(r.url());
  });
  await page.getByTestId("erase-open").click();
  await page.getByTestId("erase-start").click();
  await expect(wb).toHaveAttribute("data-playing", "1");
  await page.getByTestId("erase-compare").click();
  await expect(page.getByTestId("mute-kick")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("erase-close").click();
  await expect(wb).toHaveAttribute("data-playing", "0");
  await expect(page.getByTestId("mute-kick")).toHaveAttribute("aria-pressed", "false");
  expect(await met.textContent()).toEqual(before);
  const after = await status();
  expect(after.sketchId).toBe(initial.sketchId);
  expect(after.lastResult).toEqual(initial.lastResult);
  expect(writes).toEqual([]);
});
