import { expect, type Page, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

async function open(page: Page, familyId: "fam.rhy.count" | "fam.har.progression", warm = false) {
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL },
    data: { point: familyId === "fam.har.progression" ? "after U06.L10" : "after U03.L02", practice: false },
  });
  expect(seed.ok()).toBe(true);
  if (warm) {
    const { warmup } = fixturePlan();
    warmup.items = [warmItem(`${DAY}:w:0`, { familyId, cardIds: [familyId], trials: 4 })];
    await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
    await page.goto("/practice/review");
  } else {
    await page.goto(`/practice/${familyId}`);
    await expect(page.getByTestId("start-set")).toBeFocused({ timeout: 30000 });
    await page.keyboard.press("Enter");
  }
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 1 of", { timeout: 30000 });
}

for (const warm of [false, true])
  test(`Count it in ${warm ? "a warm-up" : "Practice"} has one verdict through a miss, retry, and reveal`, async ({
    page,
  }) => {
    await open(page, "fam.rhy.count", warm);
    const frame = page.locator("[data-answer]").first();
    const live = page.getByTestId("trial-live");
    const next = page.getByTestId("next-trial");
    const choices = frame.getByRole("radio");
    await expect(choices.first()).toBeFocused({ timeout: 30000 });
    await expect(live).toHaveText("");
    const handle = await live.elementHandle();
    const answer = await page.evaluate(
      () =>
        (globalThis as unknown as { __oakDrillTrial: { expected: { choice: string[] } } }).__oakDrillTrial
          .expected.choice[0],
    );
    const index = await choices.evaluateAll(
      (els, expected) => els.findIndex((el) => el.getAttribute("data-option") === expected),
      answer,
    );
    expect(index).toBeGreaterThanOrEqual(0);
    const wrong = index === 0 ? 1 : 0;
    if (wrong === 1) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(next).toBeFocused();
    await expect(frame).toHaveAttribute("data-feedback", "revealed");
    await expect(choices.nth(wrong)).toBeChecked();
    await expect(choices.nth(wrong)).toHaveAccessibleDescription("Incorrect");
    await expect(choices.nth(index)).toHaveAccessibleName(/the answer/);
    await expect(
      page
        .locator('[aria-live="polite"],[role="status"]')
        .filter({ hasText: /clap lands|answer is shown|Not quite/ }),
    ).toHaveCount(1);
    await expect(frame.getByTestId("answer-status")).toHaveCount(0);
    await expect(frame).toHaveAttribute("aria-describedby", (await live.getAttribute("id")) ?? "");
    await expect(next).toHaveAccessibleDescription(/clap lands/);
    await expect(live).toContainText("bar 2");
    expect(await handle?.evaluate((el) => el.isConnected && el.textContent?.includes("Not quite"))).toBe(
      true,
    );
    await expect(page.getByTestId("count-review")).toContainText("75%");
    await page.keyboard.press("Alt+r");
    await expect(choices.first()).toBeFocused();
    await expect(live).toHaveText("");
    const retryHandle = await live.elementHandle();
    await expect(choices.nth(wrong)).not.toBeChecked();
    await expect(frame).toHaveAttribute("data-feedback", "idle");
    await expect(frame).not.toContainText("That's it");
    await page.keyboard.press(String(index + 1));
    await expect(next).toBeFocused();
    await expect(frame).toHaveAttribute("data-feedback", "correct");
    await expect(choices.nth(index)).toHaveAccessibleDescription("Correct");
    await expect(page.getByTestId("trial-feedback")).toHaveAttribute("data-practice", "true");
    await expect(frame.getByTestId("answer-status")).toHaveCount(0);
    expect((await page.locator("body").textContent())?.match(/That's it/g)).toHaveLength(1);
    expect(await retryHandle?.evaluate((el) => el.isConnected && el.textContent?.includes("That's it"))).toBe(
      true,
    );
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("trial-counter")).toContainText("Trial 2 of");
    await expect(live).toHaveText("");
    await page.getByRole("button", { name: "Show me", exact: true }).click();
    await expect(live).toContainText("clap lands");
    await expect(frame.getByTestId("answer-status")).toHaveCount(0);
    await expect(next).toBeFocused();
  });
test("an intermediate chord check announces the specific correction once and leaves the pad editable", async ({
  page,
}) => {
  await open(page, "fam.har.progression");
  const frame = page.locator('[data-answer="degree-pad"]');
  await expect(frame).toBeVisible();
  const notes = await page.evaluate(
    () => (globalThis as unknown as { __oakDrillSteps: { bass: string[] } }).__oakDrillSteps.bass,
  );
  await frame.locator("button").first().focus();
  for (const d of notes) await page.keyboard.press(d === "7" ? "6" : "7");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("step-retry")).toContainText("bass notes right so far");
  await expect(frame.getByTestId("answer-status")).toHaveCount(0);
  await expect(frame).toHaveAccessibleDescription(/bass notes right so far/);
  await expect(page.getByTestId("check-answer")).toBeEnabled();
  await page.getByTestId("show-step").click();
  await expect(page.getByTestId("step-retry")).toHaveCount(0);
  await expect(page.getByTestId("quality-row")).toBeVisible();
  const row = page.getByTestId("quality-row");
  const qualities = await page.evaluate(
    () => (globalThis as unknown as { __oakDrillSteps: { quality: string[] } }).__oakDrillSteps.quality,
  );
  for (const [i, wanted] of qualities.entries()) {
    const slot = row.locator(`[data-quality-slot="${i}"]`);
    const buttons = slot.getByRole("radio");
    const ix = await buttons.evaluateAll(
      (els, expected) => els.findIndex((el) => el.getAttribute("data-quality") === expected),
      wanted,
    );
    expect(ix).toBeGreaterThanOrEqual(0);
    await buttons.nth(i === 0 ? ix : ix === 0 ? 1 : 0).click();
  }
  await page.getByTestId("check-answer").click();
  await expect(page.getByTestId("step-retry")).toContainText("qualities right so far");
  await expect(row.getByTestId("answer-status")).toHaveCount(0);
  const selected = row.getByRole("radio", { checked: true });
  await expect(selected.first()).toHaveAccessibleDescription("Correct");
  await expect(selected.nth(1)).toHaveAccessibleDescription("Incorrect");
  const second = row.locator('[data-quality-slot="1"]');
  await second.getByRole("radio", { checked: false }).first().click();
  await expect(selected.nth(1)).toHaveAccessibleDescription("");
  await expect(selected.first()).toHaveAccessibleDescription("Correct");
  await expect(page.getByTestId("step-retry")).toContainText("remaining marks");
});
