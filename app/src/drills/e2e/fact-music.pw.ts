import { expect, type Page, test } from "@playwright/test";
import { useUiPrefs } from "../../../../e2e/support/ui.ts";
import { stack } from "./playwright.config.ts";

async function meter(page: Page) {
  return page.evaluate(
    () =>
      (
        globalThis as unknown as { __oakStrudel?: { master: { level(): { rms: number } } } }
      ).__oakStrudel?.master.level().rms ?? 0,
  );
}

test("the oscillators leaf practises only its own cards with audible examples after the answer", async ({
  page,
}) => {
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "after A1.L07" },
  });
  expect(seed.ok()).toBe(true);
  await page.routeWebSocket(/.*/, () => {});
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("srs/review") && r.method() === "POST") writes.push(r.url());
  });
  await page.goto("/oak?view=tree&leaf=D02");
  await page.getByRole("region", { name: "Practise with cards" }).getByRole("link").first().click();
  const card = page.getByTestId("fact-card");
  const example = page.getByTestId("fact-example");
  for (let n = 1; n <= 4; n++) {
    await expect(card).toContainText(`card ${n} of 4`);
    await expect(example).toHaveCount(0);
    await card.getByRole("button", { name: "Flip the card" }).click();
    await example.getByRole("button", { name: "Hear the example" }).click();
    await expect.poll(() => meter(page), { timeout: 10000, intervals: [50] }).toBeGreaterThan(0.001);
    await expect.poll(() => meter(page), { timeout: 10000 }).toBeLessThan(0.001);
    await card.getByTestId("result-continue").click();
  }
  const summary = page.getByTestId("fact-summary");
  await expect(summary).toContainText("0/4");
  await summary.getByRole("button", { name: /Back to the Oak/ }).click();
  await expect(page).toHaveURL(/leaf=D02/);
  await expect(page.getByTestId("practise-this")).toBeVisible();
  expect(writes).toEqual([]);
});

test("a score to read, then the sounded and written answer, a fresh try, and two chord shapes", async ({
  page,
}) => {
  test.setTimeout(100000);
  const headers = { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" };
  const res = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "J1.L03 next" },
  });
  expect(res.ok(), await res.text()).toBe(true);
  await page.routeWebSocket(/.*/, () => {});
  await useUiPrefs(page, { theme: "paper" });
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("srs/review") && r.method() === "POST") writes.push(r.url());
  });
  await page.goto("/practice?deck=deck.rhy.divisions");
  const score = page.getByTestId("fact-staff");
  await expect(score.locator("svg")).toBeVisible({ timeout: 30000 });
  const result = page.getByTestId("fact-example");
  await expect(result).toHaveCount(0);
  await page.getByLabel("Your answer").fill("99");
  await page.getByLabel("Your answer").press("Enter");
  await expect(page.getByTestId("fact-verdict")).not.toContainText("comes back");
  await result.getByText("Show Strudel").click();
  await expect(result.locator("code")).toContainText("mel: note");
  await result.getByRole("button", { name: "Play at 70%" }).click();
  await expect.poll(() => meter(page), { timeout: 20000, intervals: [50] }).toBeGreaterThan(0.001);
  await expect(score.locator(".oak-active").first()).toBeVisible({ timeout: 3000 });
  await page.getByRole("button", { name: /Try again/ }).click();
  await expect(result).toHaveCount(0);
  await expect(page.getByLabel("Your answer")).toHaveValue("");
  // Retry releases the player immediately. A piano sample can still have
  // a natural tail, including while the browser suspends its audio graph.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (globalThis as unknown as { __oakStrudel: { transport: { activeEditorId: string | null } } })
            .__oakStrudel.transport.activeEditorId,
      ),
    )
    .toBeNull();
  await expect.poll(() => meter(page), { timeout: 10000 }).toBeLessThan(0.001);
  await page.goto("/practice?deck=deck.chd.suspensions");
  await page.getByRole("button", { name: "Flip the card" }).click();
  await result.getByRole("button", { name: "Hear both chords" }).click();
  await expect.poll(() => meter(page), { timeout: 20000, intervals: [50] }).toBeGreaterThan(0.001);
  await page.getByRole("button", { name: /Next card/ }).click();
  await expect(result).toHaveCount(0);
  expect(writes).toEqual([]);
});
