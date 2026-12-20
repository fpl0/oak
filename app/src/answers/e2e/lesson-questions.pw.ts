import { expect, type Page, test } from "@playwright/test";

async function promptCount(page: Page, prompt: string) {
  return (await page.getByRole("main").allInnerTexts()).join("\n").split(prompt).length - 1;
}

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

test("one investigation question, one copy, and a digit picks the numbered option", async ({ page }) => {
  await page.goto("/src/answers/e2e/lesson-questions.html?single");
  await expect(page.getByTestId("step-title")).toBeFocused();
  const prompt = "How did the volume change?";
  const group = page.getByRole("radiogroup", { name: prompt });
  await expect(group).toBeVisible();
  await expect(page.getByRole("group", { name: "Answer to question 1" })).toBeVisible();
  expect(await promptCount(page, prompt)).toBe(1);
  await expect(page.getByRole("group", { name: prompt })).toHaveCount(0);
  const choices = group.getByRole("radio");
  await expect(choices).toHaveCount(3);
  await page.keyboard.press("2");
  await expect(choices.nth(1)).toBeChecked();
  await expect(choices.nth(1)).toBeFocused();
  await page.keyboard.press("Control+ArrowLeft");
  await expect(choices.nth(1)).toBeChecked();
  await choices.nth(1).press("ArrowRight");
  await expect(choices.nth(2)).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("checks")).toHaveText("1");
});

test("multiple questions scope digits to the focused question and leave editing keys alone", async ({
  page,
}) => {
  await page.goto("/src/answers/e2e/lesson-questions.html?many");
  await expect(page.getByTestId("step-title")).toBeFocused();
  await page.keyboard.press("1");
  const editor = page.getByRole("textbox");
  await editor.press("2");
  await expect(page.getByTestId("question-progress")).toContainText("0 of 2 answered");
  await page.getByRole("button", { name: "Go to question 1" }).click();
  const radio = page.getByRole("radio");
  await page.keyboard.press("3");
  await expect(radio.nth(2)).toBeChecked();
  await page.keyboard.press("Enter");
  await expect(radio.nth(3)).toBeFocused();
  await expect(page.getByTestId("checks")).toHaveText("0");
  await page.keyboard.press("2");
  await expect(radio.nth(4)).toBeChecked();
  await expect(page.getByTestId("question-progress")).toContainText("2 of 2 answered");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("checks")).toHaveText("1");
});

test("Ear choices name the question once and holding a digit does not undo the pick", async ({ page }) => {
  await page.goto("/src/answers/e2e/lesson-questions.html?ear");
  const play = page.getByTestId("play-stimulus");
  await play.focus();
  const question = "Pick the changes you hear.";
  expect(await promptCount(page, question)).toBe(1);
  await expect(page.getByRole("group", { name: new RegExp(question) })).toHaveCount(1);
  const first = page.getByRole("checkbox").first();
  await page.keyboard.down("1");
  await expect(first).toBeChecked();
  await page.keyboard.down("1");
  await page.keyboard.up("1");
  await expect(first).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("checkbox").nth(1)).toBeFocused();
  await expect(page.getByRole("checkbox").nth(1)).not.toBeChecked();
});

test("a change in density keeps its directional labels and arrow keys", async ({ page }) => {
  await page.goto("/src/answers/e2e/lesson-questions.html?compare");
  const cards = page.getByRole("radio");
  await expect(cards.first()).toBeVisible();
  expect(await promptCount(page, "How did the rhythm change?")).toBe(1);
  await expect(cards.first()).toHaveAccessibleName("1. Busier");
  await cards.first().press("ArrowRight");
  await expect(cards.nth(1)).toBeChecked();
});

test("a continuous filter change asks about bar 2 and sends the selected direction", async ({ page }) => {
  await page.goto("/src/answers/e2e/lesson-questions.html?filters");
  await expect(page.getByTestId("step-title")).toBeFocused();
  await expect(page.getByText("Which is brighter?", { exact: true })).toHaveCount(0);
  expect(await promptCount(page, "What changed in bar 2?")).toBe(1);
  const cards = page.getByRole("radio");
  await expect(cards.first()).toHaveAccessibleName("1. Brighter (filter opened)");
  await expect(cards.nth(1)).toHaveAccessibleName("2. Darker (filter closed)");
  await page.keyboard.press("2");
  await expect(cards.nth(1)).toBeChecked();
  await expect(page.getByTestId("choice")).toHaveText('["darker"]');
  await page.getByTestId("play-stimulus").press("1");
  await expect(cards.first()).toBeChecked();
  await expect(cards.first()).toBeFocused();
  await expect(page.getByTestId("choice")).toHaveText('["brighter"]');
});
