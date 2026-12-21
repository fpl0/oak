import { expect, test } from "@playwright/test";

test("in 3/4, four even attacks keep their timing. Long–short pairs show the swing badge", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/?w4=step&piece=pickupLong&staff=lead");
  const staff = page.getByTestId("staff-view");
  const badge = page.getByTestId("swing-mel");
  await expect(staff).toHaveAttribute("data-status", "ready", { timeout: 35_000 });
  const edit = async (old: string, next: string) => {
    const target = page.locator(".oak-mark-target").first();
    await target.click({ position: { x: 1, y: 7 } });
    await page.keyboard.press("ArrowRight");
    for (let i = 0; i < old.length; i++) await page.keyboard.press("Shift+ArrowRight");
    await page.keyboard.insertText(next);
    await expect(page.locator(".cm-content")).toContainText(`[${next}]!4`);
  };
  await edit("0 2 4", "0 2 4 2");
  const second = staff.locator('[data-oak-events][aria-label*="bar 1, beat 1.75"]');
  await expect(second).toHaveCount(2);
  await expect(second.last()).toHaveAttribute("aria-label", /tied from/);
  await second.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(staff.locator('[data-oak-events][aria-label*="bar 1, beat 2.5"]').first()).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(second.first()).toBeFocused();
  await expect(badge).toHaveCount(0);
  await expect(staff).not.toContainText("Swing");
  await edit("0 2 4 2", "[0 ~ 2]*3");
  await expect(badge).toHaveText("Swing 8ths");
  await expect(staff).toContainText("Swing 8ths");
});

test("a pickup shares page one with eight full bars. Later systems and note labels stay in time", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/?w4=step&piece=pickupLong&staff=lead");
  const staff = page.getByTestId("staff-view");
  await expect(staff).toHaveAttribute("data-status", "ready", { timeout: 35_000 });
  const labels = staff.locator(".abcjs-bar-number");
  const range = staff.getByTestId("staff-pager");
  await expect(range).toContainText("Bars 0–8 of 16");
  await expect(labels).toHaveText(["4", "7"]);
  await expect(staff.locator('[data-oak-events][aria-label*="pickup bar 0, beat 3"]')).toHaveCount(1);
  await expect(staff.locator('[data-oak-events][aria-label*="bar 8, beat 1"]')).toHaveCount(1);
  await staff.screenshot({ path: info.outputPath("pickup.png") });
  const next = staff.getByRole("button", { name: "Next bars" });
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(range).toContainText("Bars 9–16 of 16");
  await expect(next).toBeDisabled();
  await expect(labels).toHaveText(["9", "12", "15"]);
  await expect(staff).toHaveAttribute("data-chord-symbols", /^Dm7\/F G C\/E$/);
  await expect(staff.locator('[data-oak-events][aria-label*="bar 9, beat 1"]')).toHaveCount(1);
  await expect(staff.locator('[data-oak-events][aria-label*="bar 16, beat 1"]')).toHaveCount(1);
  await staff.screenshot({ path: info.outputPath("pickup-later.png") });

  // Start on page two. Playback returns to the pickup, then crosses the
  // page boundary in time with the melody instead of a measure early.
  await page.getByTestId("play-toggle").click();
  await expect(range).toContainText("Bars 0–8 of 16");
  await expect(staff.locator('.oak-playing[aria-label*="bar 8,"]').first()).toBeVisible({ timeout: 25_000 });
  await expect(range).toContainText("Bars 9–16 of 16");
  await expect(staff.locator('.oak-playing[aria-label*="bar 9,"]').first()).toBeVisible();
  await page.getByTestId("play-toggle").click();
});
