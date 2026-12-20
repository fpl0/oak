import { expect, stepIs, test, tryAgainIfShown } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an edit is an experiment, not an answer to a question about the original", async ({ page }) => {
  await seed(page, "after U01.L09");
  await page.goto("/learn/U02.L01?step=S4");
  await stepIs(page, "S4");
  const check = page.getByTestId("check");
  const next = page.getByTestId("continue");
  const code = page.getByTestId("editor-root").locator(".cm-content");
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  await expect(next).toHaveText("Skip");
  await expect(check).toBeDisabled();
  await code.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(96/4)\nmel: note("c4 c4 c5 c4").s("piano")');
  await page.getByRole("button", { name: "Restore starter" }).click();
  await expect(code).toContainText("c3 c4 c5 c4");
  await page.locator('[data-option="bigger"]').click();
  const number = page.locator('[data-question="2"] input');
  await expect(number).toHaveAttribute("placeholder", "Your number");
  await number.fill("2");
  await check.click();
  await expect(page.getByTestId("result-retry")).toBeVisible();
  await expect(page.locator('[data-question="2"]')).toContainText("Listen again");
  await tryAgainIfShown(page);
  await number.fill("3");
  await check.click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
  await next.click();
  await stepIs(page, "S5");
  const target = page.getByTestId("target-roll");
  await target.getByRole("button", { name: "Notes table" }).click();
  await expect(target.getByTestId("notes-table")).toContainText("C3");
  await expect(target.getByTestId("notes-table")).not.toContainText("Degree");
  await page.getByRole("button", { name: "Edit outlined code" }).click();
  await page.keyboard.insertText("c ~ c3 c4");
  await check.click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
  await expect(page.getByText(/Did you mean "c4"/i)).toHaveCount(0);
  await noOverflow(page);
});

test("point at E4 in the real roll and retry a wrong answer selected by keyboard", async ({ page }) => {
  await seed(page, "after U02.L01");
  await page.goto("/learn/U02.L02?step=S2");
  await stepIs(page, "S2");
  const check = page.getByTestId("check");
  const select = page.getByRole("combobox", { name: /select a note by keyboard/i });
  await expect(check).toBeDisabled();
  await expect(select.locator("option")).toHaveCount(5);
  await select.focus();
  await select.selectOption({ index: 1 });
  await expect(select.locator("option:checked")).toContainText("C4");
  await check.click();
  await expect(page.getByTestId("result-retry")).toBeVisible();
  await tryAgainIfShown(page);
  const roll = page.getByTestId("roll-canvas");
  await roll.scrollIntoViewIfNeeded();
  const box = await roll.boundingBox();
  if (!box) throw new Error("Missing roll");
  const x = box.x + 44 + (box.width - 44) * 0.36;
  for (let y = 1; y < box.height; y += 4) {
    await page.mouse.move(x, box.y + y);
    if (await page.getByTestId("roll-tooltip").filter({ hasText: "E4" }).isVisible()) {
      await page.mouse.click(x, box.y + y);
      break;
    }
  }
  await expect(select.locator("option:checked")).toContainText("E4");
  await check.click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
  await noOverflow(page);
});

test("point to a printed note after undoing a staff experiment", async ({ page }) => {
  await seed(page, "after U02.L03");
  await page.goto("/learn/U02.L04?step=S3");
  await stepIs(page, "S3");
  const code = page.getByTestId("editor-root").locator(".cm-content");
  await code.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(96/4)\nmel: note("e4 a4 b4 d5").s("piano")');
  await expect(page.getByTestId("lesson-step")).toContainText("then point to the note");
  await page.getByRole("button", { name: "Restore starter" }).click();
  await expect(
    page
      .getByRole("combobox", { name: /select a note by keyboard/i })
      .locator("option")
      .nth(2),
  ).toContainText("G4");
  await page
    .getByTestId("workbench")
    .locator(".abcjs-note")
    .nth(1)
    .locator("path")
    .first()
    .click({ timeout: 8000 });
  await page.getByTestId("check").click();
  await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
  await noOverflow(page);
});

for (const [lesson, step, from, beat] of [
  ["04", "S4", "03", "1/8"],
  ["06", "S3", "05", "9/16"],
] as const) {
  test(`find the subdivision on the drum roll in U01.L${lesson}`, async ({ page }) => {
    await seed(page, `after U01.L${from}`);
    await page.goto(`/learn/U01.L${lesson}?step=${step}`);
    await stepIs(page, step);
    const select = page.getByRole("combobox", { name: /select a note by keyboard/i });
    const id = await select.locator(`option[value*="|${beat}|hh|"]`).first().getAttribute("value");
    if (!id) throw new Error("Missing hat");
    await select.selectOption(id);
    await page.getByTestId("check").click();
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
    await noOverflow(page);
  });
}

test("returning to treble reading starts with one staff and keeps the previous explanation folded", async ({
  page,
}) => {
  await seed(page, "after U02.L08");
  await page.goto("/learn/U02.L04?step=S4");
  await stepIs(page, "S4");
  await expect(page.getByTestId("staff-view")).toHaveCount(1);
  await expect(page.getByTestId("on-pass")).not.toBeVisible();
  await expect(page.getByText("Review the explanation")).toBeVisible();
  await expect(page.getByText("Type 3 note names", { exact: false })).toBeVisible();
  await page.getByTestId("lesson-step").getByRole("textbox").fill("g e c");
  await page.getByTestId("check").click();
  await expect(page.getByTestId("on-pass")).toContainText("g, e, c");
  await noOverflow(page);
});
