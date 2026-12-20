import { expect, test } from "@playwright/test";

test("the two authored scores are readable and playable on question and review", async ({ page }) => {
  page.setDefaultTimeout(7500);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/settings/about");
  await expect(page.locator("#main")).toBeAttached();
  await page.evaluate(async () => {
    const host = document.createElement("section");
    host.setAttribute("data-testid", "score-example");
    host.style.cssText = "position:fixed;inset:0;z-index:60;overflow:auto;background:white;padding:16px";
    document.body.append(host);
    const path = "/src/lesson/e2e/checkpoint-scores.fixture.tsx";
    const fixture = (await import(
      /* @vite-ignore */ path
    )) as typeof import("./checkpoint-scores.fixture.tsx");
    fixture.mountScores(host);
  });
  const root = page.getByTestId("score-example");
  const peak = () =>
    page.evaluate(
      () =>
        (
          globalThis as unknown as { __oakStrudel?: { master: { level(): { peak: number } } } }
        ).__oakStrudel?.master.level().peak ?? 0,
    );
  await expect(root.getByRole("radio")).toHaveCount(2);
  const check = async () => {
    for (const [label, count] of [
      ["A", 5],
      ["B", 6],
    ] as const) {
      const score = root.getByRole("figure", { name: `Staff for ${label}` });
      await expect(score).toBeVisible({ timeout: 5000 });
      const notes = score.locator("[data-oak-events]");
      await expect(notes).toHaveCount(count);
      await expect(notes.first()).toHaveAttribute("aria-label", /line|space/);
      await expect(notes.first()).not.toHaveAttribute("aria-label", /[A-G][0-9]|degree|solfège/);
      await expect(score.locator("svg").first()).toBeVisible();
      await expect.poll(() => score.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await score.evaluate((el) => !el.closest("button,[aria-hidden=true]"))).toBe(true);
      await expect(root.getByRole("button", { name: `Play ${label}`, exact: true })).toHaveAttribute(
        "data-audio-bars",
        "2",
      );
    }
    expect(await root.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  };
  await check();
  for (const radio of await root.getByRole("radio").all()) {
    const detail = await radio.getAttribute("aria-details");
    const name = await radio.getAttribute("aria-label");
    await expect(root.locator(`#${detail} figure`)).toHaveAccessibleName(`Staff for ${name?.slice(-1)}`);
  }
  await page.setViewportSize({ width: 320, height: 640 });
  await check();
  await page.setViewportSize({ width: 375, height: 720 });
  await check();
  const [first, second] = await root
    .getByRole("radio")
    .evaluateAll((nodes) => nodes.map((el) => el.getAttribute("aria-label")?.slice(-1)));
  const active = root.locator("[data-audio-bars][aria-pressed=true]");
  await root.getByRole("radio").first().press("Shift+Digit1");
  await expect(active).toHaveAccessibleName(`Stop ${first}`);
  await expect.poll(peak, { intervals: [30] }).toBeGreaterThan(0.001);
  await page.keyboard.press("Shift+Digit2");
  await expect(active).toHaveAccessibleName(`Stop ${second}`);
  await expect(root.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(root.getByRole("radio").last()).toBeChecked();
  await root.getByRole("radio").last().press("Enter");
  await root.getByRole("button", { name: /Review my answers/ }).click();
  await expect(root.getByText(`Your answer · ${second}`)).toBeVisible();
  await check();
  await root.getByRole("button", { name: "Play A", exact: true }).click();
  await expect(root.getByRole("button", { name: "Stop A" })).toBeVisible();
  await root.getByRole("button", { name: "Play B", exact: true }).click();
  await expect(root.getByRole("button", { name: "Stop B" })).toBeVisible();
  await expect.poll(peak, { intervals: [30] }).toBeGreaterThan(0.001);
  await root.getByRole("button", { name: /Degree comparison/ }).click();
  await expect(root.getByRole("figure")).toHaveCount(0);
  await expect.poll(peak, { intervals: [30] }).toBeLessThan(0.0001);
  await expect(root.getByRole("button", { name: "Hear the music" })).toBeVisible();
  await expect(root.getByText("Your answer · 2")).toBeVisible();
  const compare = root.getByRole("button", { name: "Hear my 2, then the target 7" });
  await compare.click();
  await expect(root.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
  await expect.poll(peak, { intervals: [30] }).toBeGreaterThan(0.001);
  await root.getByRole("button", { name: "Hear the music" }).click();
  await expect(compare).toBeVisible();
  await root.getByRole("button", { name: /Close answer review/ }).click();
  await expect(root.getByTestId("answer-detail")).toHaveCount(0);
});
