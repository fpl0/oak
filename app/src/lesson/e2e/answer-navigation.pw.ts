import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("Heartbeat accepts a choice from the title, leaves the editor alone and leads to the second question", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page, "after U00.L02");
  await page.goto("/learn/U01.L01?step=S3");
  await stepIs(page, "S3");
  const title = page.getByTestId("step-title");
  const check = page.getByTestId("check");
  await expect(title).toBeFocused();
  await page.keyboard.press("Alt+Digit1");
  await expect(check).toBeDisabled();
  // Both of these correct choices were first in the authored data. The
  // keyboard uses their actual displayed position, including on the keypad.
  await expect(page.locator("[data-option]").nth(1)).toHaveAttribute("data-option", "faster");
  await page.keyboard.press("2");
  const picked = page.locator('[data-option="faster"]');
  await expect(picked).toBeFocused();
  await expect(picked).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("predict-outcome")).toBeVisible();
  await title.focus();
  await page.keyboard.press("1");
  await expect(title).toBeFocused();
  await expect(picked).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("continue").click();

  await stepIs(page, "S4");
  await expect(title).toBeFocused();
  const editor = page.locator(".cm-content").first();
  await page.keyboard.press("ControlOrMeta+k");
  const search = page.getByRole("dialog", { name: "Command palette" }).locator("input");
  await expect(search).toBeFocused();
  await page.keyboard.type("132");
  await expect(search).toHaveValue("132");
  await expect(check).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(search).not.toBeVisible();
  await editor.getByText("132").dblclick();
  await page.keyboard.type("120");
  await expect(editor).toContainText("120");
  await expect(check).toBeDisabled();
  await title.focus();
  await expect(page.locator("[data-option]").nth(1)).toHaveAttribute("data-option", "bpm");
  await page.keyboard.press("Numpad2");
  await expect(page.locator('[data-option="bpm"]')).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
  await page.getByTestId("continue").click();

  await stepIs(page, "S5");
  await expect(title).toBeFocused();
  const progress = page.getByTestId("question-progress");
  const number = page.locator('[data-question="1"] input');
  const squeeze = page.locator('[data-option="squeeze"]');
  await page.keyboard.press("1");
  await expect(progress).toContainText("0 of 2 answered");
  await expect(squeeze).toHaveAttribute("aria-checked", "false");
  await expect(progress).toBeInViewport({ ratio: 1 });
  await progress.getByRole("button", { name: "Go to question 1" }).click();
  await expect(number).toBeFocused();
  await page.keyboard.type("4");
  await expect(progress).toContainText("1 of 2 answered");
  await expect(page.locator('[data-question="1"]')).toContainText("go to question 2");
  await expect(page.locator('[data-question="2"]')).not.toContainText("go to question 2");
  await expect(progress.getByRole("button", { name: "Go to question 2" })).toBeInViewport({ ratio: 1 });
  await expect(check).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(squeeze).toBeFocused();
  await expect(squeeze).toBeInViewport({ ratio: 1 });
  await expect(squeeze).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("1");
  await expect(progress).toHaveText("2 of 2 answered");
  await expect(check).toBeEnabled();
  // Edits can make an earlier answer incomplete again. Return to that gap, not the last question.
  await number.clear();
  await expect(check).toBeDisabled();
  await progress.getByRole("button", { name: "Go to question 1" }).click();
  await expect(number).toBeFocused();
  await expect(squeeze).toHaveAttribute("aria-checked", "true");
  await page.keyboard.type("4");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
  await expect(progress).toHaveCount(0);
  await noOverflow(page);
});
