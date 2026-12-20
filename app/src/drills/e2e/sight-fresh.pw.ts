import { expect, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

test("the sight introduction models distinct scores and the warm-up asks for four new ones", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL },
    data: { point: "after U03.L09", mic: true, practice: false },
  });
  expect(seed.ok()).toBe(true);
  const { warmup } = fixturePlan();
  const familyId = "fam.mel.sight";
  warmup.items = [
    warmItem(`${DAY}:w:0`, {
      kind: "blocked-intro",
      familyId,
      cardIds: [familyId],
      level: 1,
      trials: 4,
      mic: true,
    }),
  ];
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  // This deterministic set would repeat a demonstrated line on its very first trial.
  await page.route("**/api/drills/sessions", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), setId: "synthetic-sight-0" } });
  });
  await page.goto("/practice/review");
  const preview = page.getByTestId("listen-block");
  await expect(preview).toBeVisible({ timeout: 30000 });
  const count = await preview.getByRole("listitem").count();
  expect(count).toBeGreaterThanOrEqual(3);
  // Compare the actual rendered line/space readings, independent of tempo or seed.
  const scores = new Set<string>();
  const check = async () => {
    await expect(page.getByTestId("trial-staff").locator("svg").first()).toBeVisible();
    const rendered = await page
      .getByRole("figure", { name: /melody to read/ })
      .locator("figcaption")
      .textContent();
    if (!rendered) throw new Error("Missing staff description");
    expect(scores.has(rendered)).toBe(false);
    scores.add(rendered);
  };
  for (let i = 1; i <= count; i++) {
    await expect(preview.getByRole("status")).toContainText(`Example ${i} of ${count}`, { timeout: 20000 });
    await check();
  }
  await expect(preview.getByRole("status")).toContainText("Listening complete", { timeout: 15000 });
  await page.keyboard.press("Enter");
  for (let i = 1; i <= 4; i++) {
    await expect(page.getByTestId("trial-counter")).toContainText(`Trial ${i} of 4`, { timeout: 20000 });
    await expect(page.getByTestId("drill-start")).toBeFocused();
    await check();
    if (i < 4) {
      await page.keyboard.press("Shift+s");
      await expect(page.getByTestId("trial-feedback")).toContainText("Skipped");
      await page.getByTestId("next-trial").click();
    }
  }
  expect(scores.size).toBe(count + 4);
});
