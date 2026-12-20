import { expect, test } from "@playwright/test";
import { blockHmr, seed } from "./support.ts";
import { codaOfLastDay } from "./w6-helpers.ts";

const familyId = "fam.int.in-key";
const practice = `/practice/${familyId}`;

test("Coda makes one optional suggestion, opening editable Practice at that level without starting a set", async ({
  page,
  request,
}) => {
  await blockHmr(page);
  await page.route(/\/api\/session\/[^/]+\/summary$/, async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      response,
      json: { ...data, earPractice: { familyId, level: 3, answered: 6, firstCorrect: 0 } },
    });
  });
  await codaOfLastDay(page, request, "after U04.L04");
  const offer = page.getByTestId("ear-practice");
  await expect(offer).toContainText("0 of 6");
  await expect(offer).not.toContainText(familyId);
  await offer.getByRole("link", { name: /optional/i }).press("Enter");
  const start = page.getByRole("spinbutton", { name: "Start at level" });
  await expect(start).toHaveValue("3", { timeout: 30000 });
  await start.fill("4");
  await expect(start).toHaveValue("4");
  await expect(page.getByTestId("trial-counter")).toHaveCount(0);
});

test("an offer never replaces an unfinished set, even on reload before the first answer", async ({
  page,
  request,
}) => {
  await blockHmr(page);
  await seed(request, "after U04.L04");
  let starts = 0;
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().endsWith("/api/drills/sessions")) starts++;
  });
  await page.goto(`${practice}?level=99`);
  const start = page.getByRole("spinbutton", { name: "Start at level" });
  await expect(start).toBeVisible({ timeout: 30000 });
  await expect(start).toHaveValue("2");
  await start.fill("4");
  await page.getByTestId("start-set").click();
  const firstTrial = async () => {
    await expect(page.getByTestId("trial-counter")).toContainText("Trial 1 of ", { timeout: 30000 });
    await expect(page.getByText(/^Level 4 of /)).toBeVisible();
    expect(starts).toBe(1);
  };
  await firstTrial();
  await page.reload();
  await firstTrial();
  await page.goto(`${practice}?level=3`);
  await firstTrial();
  await expect(page.getByTestId("ear-practice-resume")).toContainText("level 3");
  const pad = page.getByRole("group", { name: "Your answer: the degrees, in order" });
  const ready = page.getByTestId("drill-start");
  for (let i = 1; i <= 8; i++) {
    await expect(page.getByTestId("trial-counter")).toHaveText(`Trial ${i} of 8`);
    await expect(ready.or(pad).first()).toBeVisible({ timeout: 15000 });
    if (await ready.isVisible()) await ready.click();
    await expect(pad).toBeVisible({ timeout: 15000 });
    await page.keyboard.press("2");
    await page.keyboard.press("2");
    await expect(page.getByTestId("trial-feedback")).toBeVisible();
    await page.getByTestId("next-trial").click();
  }
  await page.getByRole("button", { name: /Start at level 3/ }).click({ timeout: 15000 });
  await expect(page.getByTestId("trial-counter")).toHaveText("Trial 1 of 8", { timeout: 30000 });
  await expect(page.getByText(/^Level 3 of /)).toBeVisible();
  expect(starts).toBe(2);
});
