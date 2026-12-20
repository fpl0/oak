import { expect, type Page, test } from "@playwright/test";

async function open(page: Page, scenario: string) {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/settings/voice");
  await expect(page.getByTestId("rerun-mic")).toBeVisible({ timeout: 25_000 });
  await page.evaluate(async (scenario) => {
    const source = "/src/answers/e2e/sing-loading.tsx";
    await (await import(source)).mount(scenario);
  }, scenario);
  await expect(page.getByRole("region", { name: "Call 1" })).toBeVisible({ timeout: 6000 });
}
const release = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("release-analysis")));

test("two parts share analysis, while each part follows its selected line", async ({ page }) => {
  await open(page, "slow");
  await expect
    .soft(page.getByRole("status").filter({ hasText: /preparing.*notes/i }))
    .toHaveCount(2, { timeout: 600 });
  await expect.soft(page.locator("html")).toHaveAttribute("data-analyses", "1", { timeout: 300 });
  await release(page);
  const phases = page.getByTestId("sing-phase");
  await expect(phases).toHaveText([/^2 notes/, /^One note/], { timeout: 8000 });
  await page.getByRole("button", { name: "Swap lines" }).press("Enter");
  await expect(phases).toHaveText([/^One note/, /^2 notes/], { timeout: 800 });
  await expect(page.locator("html")).toHaveAttribute("data-analyses", "1");
});
for (const scenario of ["failed", "empty", "reject"]) {
  test(`both controls recover with one retry when analysis returns ${scenario}`, async ({ page }) => {
    await open(page, scenario);
    await release(page);
    const retry = page.getByRole("button", { name: "Retry loading notes" });
    await expect(retry).toHaveCount(2, { timeout: 6000 });
    const message = scenario === "empty" ? /no notes|find any notes/i : /prepare.*notes/i;
    await expect(page.getByRole("alert").filter({ hasText: message })).toHaveCount(2);
    await expect(page.locator("body")).not.toContainText("QA internal failure");
    await expect(page.getByRole("button", { name: "Sing", exact: true })).toHaveCount(0);
    await retry.last().press("Enter");
    await expect(retry).toHaveCount(0);
    await expect(page.getByTestId(scenario === "reject" ? "sing-quiet" : "sing-phase")).toHaveCount(2);
    await expect(page.locator("html")).toHaveAttribute("data-analyses", "2");
    const recovered = page.getByRole("region", { name: "Call 2" });
    await expect(
      recovered.getByRole("button", { name: scenario === "reject" ? "Play it" : "Sing", exact: true }),
    ).toBeFocused();
  });
}
test("a generated trial already has timed notes and never starts a second analysis", async ({ page }) => {
  await open(page, "drawn");
  await expect(page.getByTestId("sing-phase")).toHaveCount(2);
  await expect(page.locator("html")).toHaveAttribute("data-analyses", "0", { timeout: 500 });
});

test("retrying a missing line leaves its ready neighbour available, even after another failure", async ({
  page,
}) => {
  await open(page, "partial");
  await release(page);
  const ready = page.getByRole("region", { name: "Call 1" });
  const waiting = page.getByRole("region", { name: "Call 2" });
  const retry = waiting.getByRole("button", { name: "Retry loading notes" });
  await expect(retry).toBeVisible({ timeout: 8000 });
  await expect(ready.getByTestId("sing-phase")).toContainText("2 notes");
  await retry.press("Enter");
  await expect(waiting.getByText("Preparing the notes…")).toBeVisible();
  await expect.soft(ready.getByTestId("sing-phase")).toBeVisible({ timeout: 500 });
  await release(page);
  await expect(retry).toBeVisible();
  await expect.soft(retry).toBeFocused({ timeout: 500 });
  await expect.soft(ready.getByTestId("sing-phase")).toBeVisible({ timeout: 500 });
  await retry.press("Enter");
  await expect(page.getByTestId("sing-phase")).toHaveCount(2);
  await expect(page.locator("html")).toHaveAttribute("data-analyses", "3");
});

test("Quiet mode waits for the pitch comparison instead of offering a different exercise", async ({
  page,
}) => {
  await open(page, "quiet-pitch");
  await expect(page.getByRole("status").filter({ hasText: /preparing.*notes/i })).toBeVisible();
  await expect(page.getByTestId("sing-quiet")).toHaveCount(0);
  await release(page);
  await page.getByRole("button", { name: "Retry loading notes" }).press("Enter", { timeout: 8000 });
  await expect(page.getByRole("button", { name: "Play the pair" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sing", exact: true })).toHaveCount(0);
});
