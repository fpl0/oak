import { expect, stepIs, submit, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("Investigate reserves the authored correction for Hint 3 and shows each answer only on reveal", async ({
  page,
}) => {
  await seed(page, "after U03.L10");
  await page.goto("/learn/U03.L11?step=S2");
  await stepIs(page, "S2");
  const choice = page.locator('[data-question="1"]');
  const number = page.locator('[data-question="2"]');
  const result = page.getByTestId("step-feedback");
  const answer = choice.getByRole("radio", { name: /\(the answer\)/ });
  const reveal = page.getByTestId("reveal-button");
  const hint = page.getByTestId("hint");
  const check = page.getByTestId("check");
  const checkQuestions = async () => {
    const saved = page.waitForRequest(
      (r) => r.method() === "POST" && r.url().endsWith("/U03.L11/steps/S2/attempts"),
    );
    await check.click();
    const grade = (await saved).postDataJSON().result;
    await expect(result).toHaveAttribute("data-status", "fail");
    return grade.messages.find((m: { id: string }) => m.id === "investigate.wrong")?.text as string;
  };

  await choice.getByRole("radio", { name: /bar 6/i }).click();
  await number.locator("input").fill("971");
  const correction = await checkQuestions();
  expect(typeof correction).toBe("string");
  expect(correction === "Not quite. Listen again and compare.").toBe(false);
  const words = (s: string) =>
    s
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
      .toLowerCase();
  const corrected = async () => words((await result.textContent()) ?? "").includes(words(correction));
  await expect(result).toContainText("Questions 1 and 2");
  await expect(choice.locator('[aria-checked="true"]')).toHaveClass(/ring-issue/);
  await expect(choice).toContainText("not this one");
  await expect(reveal).toHaveCount(0);
  expect(await corrected()).toBe(false);
  for (const rung of [1, 2, 3]) {
    await hint.click();
    await expect(page.getByTestId("hint-texts").locator(`[data-rung="${rung}"]`)).toBeVisible();
    await expect.poll(corrected).toBe(rung === 3);
    await expect(answer).toHaveCount(0);
    await expect(number.getByText("Answer:", { exact: true })).toHaveCount(0);
  }
  await page.getByTestId("result-retry").click();
  await number.locator("input").fill("970");
  await checkQuestions();
  await reveal.click();
  await expect(page.getByTestId("hint-dots")).toHaveAttribute("aria-label", "Hints used: 4 of 4");
  await expect(answer).toHaveCount(1, { timeout: 2500 });
  await expect(number.getByText("Answer:", { exact: true })).toBeVisible();
  await expect(number.locator("input")).toHaveAttribute("aria-invalid", "true");
  await expect(number.locator("input")).toHaveValue("970");
  await noOverflow(page);
  await page.reload();
  await stepIs(page, "S2");
  await expect(answer).toHaveCount(1, { timeout: 3500 });
  await expect(number.getByText("Answer:", { exact: true })).toBeVisible();
  await expect(number.locator("input")).toHaveValue("970");
  await expect(choice.getByRole("radio", { name: /bar 6/i })).toHaveAttribute("aria-checked", "true");
  await expect(choice.locator('[aria-checked="true"]')).toHaveClass(/ring-issue/, { timeout: 1500 });
  await expect(number.locator("input")).toHaveAttribute("aria-invalid", "true");
});

for (const [view, prior, lesson, step] of [
  ["roll", "U01.L03", "U01.L04", "S4"],
  ["staff", "U02.L03", "U02.L04", "S3"],
] as const) {
  test(`after two missed points on the ${view}, reveal gives a location from the same keyboard list`, async ({
    page,
  }) => {
    await seed(page, `after ${prior}`);
    await page.goto(`/learn/${lesson}?step=${step}`);
    await stepIs(page, step);
    const menu = page.getByRole("combobox", { name: /select a note by keyboard/i });
    await expect(menu).toBeEnabled();
    const point = page.getByTestId("revealed-point");
    for (const id of ["synthetic-a", "synthetic-b"]) {
      expect((await submit(page, { parts: [{ click: id }] }))?.status).toBe("fail");
      await expect(point).toHaveCount(0);
      if (id === "synthetic-a") await page.getByTestId("result-retry").click();
    }
    await page.getByTestId("reveal-button").click({ timeout: 4000 });
    await expect(point).toBeVisible({ timeout: 4000 });
    const options = await menu.locator("option").allTextContents();
    expect(options.slice(1).includes((await point.textContent()) ?? "")).toBe(true);
    await page.reload();
    await stepIs(page, step);
    await expect(point).toBeVisible({ timeout: 4000 });
  });
}
