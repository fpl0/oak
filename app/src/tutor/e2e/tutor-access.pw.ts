import { expect, test } from "@playwright/test";

test("Studio says what the next question includes, announces music and leads back to Tutor settings", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1366, height: 840 });
  await page.goto("/studio");
  await page.getByRole("button", { name: "New sketch" }).click();
  await page.getByLabel("Title").fill("Three light steps");
  await page.getByLabel("Meter").selectOption("3/4");
  await page.getByRole("button", { name: "Create sketch" }).click();
  await page.getByRole("button", { name: "Add three notes" }).click();
  const cm = page.locator(".cm-content").first();
  await expect(cm).toContainText('note("c4 e4 g4")');
  const panel = page.getByTestId("tutor-chat");
  if (!(await panel.isVisible())) await page.getByTestId("tutor-toggle").click();
  const chip = panel.locator('[data-chip="code"]');
  await expect(chip).toHaveAccessibleName(/Your code.*Included in your next message/);
  await chip.click();
  await expect(chip).toHaveAccessibleName(/Your code.*Left out of your next message/);
  await chip.click();
  const box = panel.getByTestId("composer");
  await box.fill("What does n do?");
  await box.press("Enter");
  await expect(panel.getByTestId("tutor-live")).toContainText("degree 1 is home", { timeout: 20000 });
  await expect(panel.getByTestId("tutor-live")).not.toContainText("[[");
  const settings = panel.getByRole("link", { name: "Tutor settings" });
  await expect(settings).toBeVisible();

  await page.setViewportSize({ width: 820, height: 800 });
  await expect(page.getByTestId("tutor-panel")).toHaveCount(0);
  if (!(await panel.isVisible())) await page.getByTestId("tutor-toggle").click();
  await settings.click();
  const provider = page.getByLabel("Tutor provider");
  await expect(provider).toBeVisible();
  await expect(panel).not.toBeVisible();
  const previous = await provider.inputValue();
  try {
    await provider.selectOption({ label: "Off" });
    await expect(page.getByTestId("settings-tutor-status")).toContainText("Off");
    await page.goBack();
    await expect(cm).toContainText('note("c4 e4 g4")');
    await expect(page.getByTestId("tutor-toggle")).toHaveAccessibleName(/off/i);
    await page.getByTestId("tutor-toggle").click();
    await expect(panel.getByTestId("composer")).toBeDisabled();
    await expect(panel).not.toContainText("Enter sends");
    await expect(panel.getByTestId("tutor-off")).toContainText("ear practice");
    await page.keyboard.press("Escape");
    await expect(panel).not.toBeVisible();
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await expect(page.getByRole("button", { name: "Stop", exact: true }).first()).toBeVisible();
  } finally {
    await page.goto("/settings/tutor");
    await provider.selectOption(previous);
    await expect(page.getByTestId("settings-tutor-status")).toContainText("Ready");
  }
});
