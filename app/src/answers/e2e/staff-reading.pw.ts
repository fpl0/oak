import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/e2e/staff-reading.html");
  await expect(page.getByTestId("staff-view")).toHaveAttribute("data-status", "ready", { timeout: 40_000 });
});

test("active notes give their positions, while labelled examples still teach the pitches", async ({
  page,
}) => {
  const dialog = page.getByRole("figure", { name: "The music to read" });
  const heads = dialog.locator("[data-oak-events]");
  const choose = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await expect(heads).toHaveCount(3);
  const hidden = async () => {
    await expect(heads.first()).toHaveAccessibleName(/treble clef.*line 1 from the bottom.*bar 1, beat 1/i);
    await expect(heads.nth(1)).toHaveAccessibleName(/space 1 from the bottom.*sharp.*beat 2/);
    await expect(heads.nth(2)).toHaveAccessibleName(/space 1 from the bottom.*natural.*beat 3/);
    const tree = await dialog.ariaSnapshot();
    expect(tree).not.toMatch(/[A-G][#♯b♭]?4|degree|solfege|\b(mi|fa|fi)\b/i);
    expect(tree).toContain("quarter rest");
  };
  await hidden();
  await heads.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(heads.nth(1)).toBeFocused();
  await choose("fail");
  await hidden();
  await choose("pass");
  await expect(heads.first()).toHaveAccessibleName(/E4, bar 1/);
  await expect(heads.first()).not.toHaveAccessibleName(/degree/);
  await choose("active");
  await hidden();
  await choose("checkpoint");
  await hidden();
  await choose("teaching");
  const example = page.getByRole("figure", { name: "Example" });
  await expect(example.locator("[data-oak-events]").first()).toHaveAccessibleName(/E4, bar 1.*degree 3, mi/);
});

test("generated bass reading and lead-sheet notation have a positional transcript", async ({ page }) => {
  await page.getByRole("button", { name: "generated", exact: true }).click();
  const figure = page.getByRole("figure", { name: /melody to read/ });
  await expect(figure.locator("svg")).toBeVisible();
  const tree = await figure.ariaSnapshot();
  expect(tree).toMatch(/bass clef.*line 1 from the bottom.*space 1 from the bottom/i);
  expect(tree).not.toMatch(/G2|A2|degree/);
  await page.getByRole("button", { name: "lead", exact: true }).click();
  const lead = page.getByTestId("lead-sheet");
  await expect(lead).toHaveAttribute("data-status", "ready");
  expect(await lead.ariaSnapshot()).toMatch(/treble clef.*line 1 from the bottom.*sharp.*natural/i);
});
