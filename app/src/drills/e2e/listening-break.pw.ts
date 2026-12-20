import { expect, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

test("the same family can preview a set and then offer a separate, ungraded listening break", async ({
  page,
}) => {
  const { warmup } = fixturePlan();
  const familyId = "fam.mel.dictation";
  warmup.items = [
    warmItem(`${DAY}:w:0`, { kind: "blocked-intro", familyId, level: 4, cardIds: [familyId], trials: 4 }),
    warmItem(`${DAY}:w:1`, { kind: "listen", familyId, level: 4, rated: false, trials: 0 }),
  ];
  const grades: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && /\/api\/(drills\/sessions|srs\/review)/.test(req.url()))
      grades.push(req.url());
  });
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  await page.goto("/practice/review");
  const block = page.getByTestId("listen-block");
  await expect(block).toBeVisible({ timeout: 40_000 });
  await expect(block).toContainText("Set preview · Melodic dictation");
  await expect(block.getByRole("button", { name: /^Start the set/ })).toBeVisible();
  await page.getByRole("button", { name: "Skip this one" }).click();
  await expect(block).toContainText("Listening break · Melodic dictation");
  await expect(block.getByRole("heading")).toContainText("Listen or move on");
  await block.getByRole("button", { name: /^Finish the review/ }).press("Enter");
  await expect(page.getByTestId("review-done")).toBeVisible();
  expect(grades).toEqual([]);
});

test("a four-question dictation opener bridges from the degree pad to written answers", async ({ page }) => {
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "after U03.CP" },
  });
  expect(seed.ok()).toBe(true);
  const { warmup } = fixturePlan();
  const familyId = "fam.mel.dictation";
  warmup.items = [warmItem(`${DAY}:w:0`, { familyId, level: 4, cardIds: [familyId], trials: 4 })];
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  await page.goto("/practice/review");
  const count = page.getByTestId("trial-counter");
  await expect(count).toHaveText("Trial 1 of 4", { timeout: 40_000 });
  await expect(page.getByText("This trial reviews level 3.")).toBeVisible();
  const pad = page.locator('[data-answer="degree-pad"]');
  await expect(pad).toBeVisible();
  const submit = page.getByRole("button", { name: /^Check/ });
  await expect(page.getByRole("button", { name: "Show me" })).toBeVisible({ timeout: 30_000 });
  for (let i = 0; i < 6; i++) await page.keyboard.press("1");
  await submit.click();
  await page.getByTestId("next-trial").click();
  await expect(count).toHaveText("Trial 2 of 4");
  await expect(page.getByTestId("dictation-mode").locator('[data-mode="code"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(pad).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Your answer: the code" })).toBeVisible();
});
