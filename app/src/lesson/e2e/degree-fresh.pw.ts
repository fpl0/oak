import type { Page } from "@playwright/test";
import { expect, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

const line = (page: Page) => page.getByRole("list", { name: "Your degrees" });
const pad = (page: Page, degree: number) => page.locator(`[data-degree="${degree}"]`).first();

async function freshLine(page: Page) {
  const slots = line(page).getByRole("listitem");
  await expect(slots.first()).toBeVisible();
  const length = await slots.count();
  expect(length).toBeGreaterThan(1);
  await expect(line(page).getByRole("listitem", { name: /: empty$/ })).toHaveCount(length);
  await expect(line(page).getByRole("button", { name: /^Change note/ })).toHaveCount(0);
  return length;
}

async function editAndCheck(page: Page, check: string) {
  const length = await freshLine(page);
  for (let i = 0; i < length; i++) await pad(page, 1).click();
  await line(page)
    .getByRole("button", { name: /^Change note 2/ })
    .click();
  await page.keyboard.press("2");
  await expect(line(page).getByRole("button", { name: /^Change note 2, degree 2/ })).toBeVisible();
  await page.getByTestId(check).click();
}

async function replaceFromStart(page: Page, check: string) {
  const length = await freshLine(page);
  await pad(page, 2).click();
  await expect(line(page).getByRole("button", { name: /^Change note 1, degree 2/ })).toBeVisible();
  await expect(line(page).getByRole("listitem", { name: /: empty$/ })).toHaveCount(length - 1);
  await expect(page.getByTestId(check)).toBeDisabled();
}

test("the next lesson question starts empty after editing a multi-note answer", async ({ page }) => {
  await seed(page, "after U03.L09");
  await page.goto("/learn/U03.L10?step=S2");
  await stepIs(page, "S2");
  const play = page.getByTestId("play-stimulus");
  await play.click();
  await expect(play).toHaveText("Play again");
  await editAndCheck(page, "check");
  await page.getByTestId("ear-next").click();
  await expect(page.getByTestId("ear-progress")).toHaveAttribute("data-number", "2");
  await freshLine(page);
  await play.click();
  await expect(play).toHaveText("Play again");
  await replaceFromStart(page, "check");
});

test("the next practice trial starts empty after editing a multi-note answer", async ({ page }) => {
  await seed(page, "after U03.L10");
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.mel.dictation");
  // A missed trial may step down one level. Both 2 and 3 use a multi-note pad.
  const up = page.getByRole("button", { name: /Increase|\+/ }).first();
  await up.click();
  await up.click();
  await expect(page.getByText(/^Level 3: /)).toBeVisible();
  await page.getByTestId("start-set").click();
  await expect(page.getByTestId("check-answer")).toBeVisible();
  await editAndCheck(page, "check-answer");
  await page.getByTestId("next-trial").click();
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 2");
  await expect(page.getByTestId("check-answer")).toBeVisible();
  await replaceFromStart(page, "check-answer");
});
