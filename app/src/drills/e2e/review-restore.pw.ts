import { expect, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

test("restoring a backup clears the old course's same-day review receipts only after confirmation", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const headers = { origin: stack.baseURL, "x-oak": "1" };
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "after U03.L02" },
  });
  expect(seed.ok()).toBe(true);
  const response = await page.request.get(`${stack.apiURL}/api/backup/export?audio=0`, { headers });
  expect(response.ok()).toBe(true);
  const file = { name: "test.oakbackup", mimeType: "application/zip", buffer: await response.body() };
  await page.goto("/settings/data");
  await expect(page.getByRole("button", { name: /Import a backup/ })).toBeVisible({ timeout: 60000 });
  const keys = {
    local: [
      "oak.facts.sittings",
      "oak.drills.inflight.v1",
      "oak.drills.done.v1",
      "oak.drills.warmup-summary.v1",
    ],
    tab: ["oak.facts.sittings", "oak.facts.round.v1", "oak.facts.review.v1"],
  };
  await page.evaluate(({ local, tab }) => {
    for (const key of local) localStorage.setItem(key, "old");
    for (const key of tab) sessionStorage.setItem(key, "old");
    localStorage.setItem("oak.drills.preference", "keep");
    sessionStorage.setItem("oak.facts.preference", "keep");
  }, keys);
  const oldKeys = () =>
    page.evaluate(
      ({ local, tab }) => [
        ...local.filter((key) => localStorage.getItem(key) === "old"),
        ...tab.filter((key) => sessionStorage.getItem(key) === "old"),
      ],
      keys,
    );
  const input = page.locator('input[accept*="oakbackup"]');
  page.once("dialog", (dialog) => dialog.dismiss());
  await input.setInputFiles(file);
  expect(await oldKeys()).toHaveLength(keys.local.length + keys.tab.length);
  page.once("dialog", (dialog) => dialog.accept());
  await input.setInputFiles(file);
  await expect(page.getByText("Backup restored", { exact: true })).toBeVisible({ timeout: 20000 });
  expect(await oldKeys()).toEqual([]);
  expect(
    await page.evaluate(() => [
      localStorage.getItem("oak.drills.preference"),
      sessionStorage.getItem("oak.facts.preference"),
    ]),
  ).toEqual(["keep", "keep"]);
});
