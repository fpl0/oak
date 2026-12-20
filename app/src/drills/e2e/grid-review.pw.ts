import { expect, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

test("the rhythm warm-up follows repeated counts through a successful retry", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL },
    data: { point: "after U02.L02", practice: false },
  });
  expect(seed.ok()).toBe(true);
  const { warmup } = fixturePlan();
  const familyId = "fam.rhy.dictation";
  warmup.items = [warmItem(`${DAY}:w:0`, { familyId, cardIds: [familyId], trials: 4 })];
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  await page.goto("/practice/review");
  const cells = page.locator("[data-answer] button[data-cell]");
  const feedback = page.getByTestId("trial-feedback");
  const check = page.getByTestId("check-answer");
  async function mark(want: Set<string>) {
    await expect(cells).toHaveCount(8, { timeout: 30000 });
    await expect(cells.first()).toBeEnabled({ timeout: 15000 });
    const current = await cells.evaluateAll((items) =>
      items.map((el) => el.getAttribute("aria-pressed") === "true"),
    );
    for (const [index, on] of current.entries())
      if (on !== want.has(String(index))) await cells.nth(index).click();
    await check.click();
  }
  let missing = 0;
  for (let trial = 1; trial <= 4; trial++) {
    await expect(page.getByTestId("trial-counter")).toContainText(`Trial ${trial} of 4`, { timeout: 30000 });
    await expect(cells.first()).toBeEnabled({ timeout: 15000 });
    const heard = await page.evaluate(
      () =>
        (globalThis as unknown as { __oakDrillTrial: { expected: { choice: string[] } } }).__oakDrillTrial
          .expected.choice,
    );
    const wrong = new Set(heard);
    if (wrong.delete("7")) missing++;
    else wrong.add("7");
    if (trial === 2 && !wrong.delete("4")) wrong.add("4");
    if (!wrong.size) wrong.add("1");
    await mark(wrong);
    await expect(feedback).toHaveAttribute("data-correct", "false");
    await expect(feedback).toContainText(/(?:missed|added).*the & of 4/i);
    if (trial === 2) {
      await expect(feedback).toContainText(/(?:missed|added).*beat 3/i);
      await expect(feedback).toContainText("3 and 4 and");
      await page.keyboard.press("Alt+r");
      await expect(feedback).toHaveCount(0);
      await mark(new Set(heard));
      await expect(feedback).toHaveAttribute("data-practice", "true");
      await expect(feedback).toHaveAttribute("data-correct", "true");
      await expect(feedback).not.toContainText(/missed|added/);
    }
    await page.getByTestId("next-trial").click();
  }
  const recap = page.getByTestId("set-summary");
  await expect(recap).toContainText("0/4", { timeout: 15000 });
  const n = Math.max(missing, 4 - missing);
  await expect(recap).toContainText(new RegExp(`the & of 4.*${n} of your first`));
  await expect(recap).toContainText("4 and");
});
