import { expect, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

const headers = { "X-Oak": "1", Origin: stack.baseURL };

test.afterEach(async ({ page }) => {
  await page.goto("about:blank");
  const reset = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "fresh" },
  });
  expect(reset.ok()).toBe(true);
});

test("a contrast keeps all six answers and waits for confirmation before announcing recovery", async ({
  page,
}) => {
  const id = "fam.deg.fet-major";
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers,
    data: { point: "after U03.L07", practice: false },
  });
  expect(seed.ok()).toBe(true);
  await page.routeWebSocket(/.*/, () => {});
  const begin = await page.request.post(`${stack.apiURL}/api/practice/leeches/${id}/action`, {
    headers,
    data: { action: "start-rehab" },
  });
  expect(begin.ok()).toBe(true);
  const { drillSession } = await begin.json();
  const url = `${stack.apiURL}/api/drills/sessions/${drillSession.id}`;
  // Use one known order for the 1 vs 3 contrast. Persistence and scoring stay on the test server.
  await page.route(`**/api/drills/sessions/${drillSession.id}`, async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.session.setId = "rehab:six";
    await route.fulfill({ response, json: data });
  });
  const trials = "**/api/drills/sessions/*/trials";
  let blocked = true;
  await page.route(trials, (route) =>
    blocked && route.request().postDataJSON().trials[0].idx === 2 ? route.abort() : route.continue(),
  );
  await page.goto(`/practice/${id}?level=1&rehab=true&a=deg.1&b=deg.3&drillId=${drillSession.id}`);
  await page.getByTestId("rehab-begin").click({ timeout: 90000 });
  for (const degree of [1, 3, 1, 3, 3, 1]) {
    await page.locator(`[data-choice="deg.${degree}"]`).click({ timeout: 5000 });
    await expect(page.getByTestId("rehab-runner")).toContainText("Matched");
    await page.getByTestId("rehab-next").click();
  }
  const runner = page.getByTestId("rehab-runner");
  await expect(runner).toHaveAttribute("data-stage", "summary");
  await expect(runner).not.toContainText("Back in regular rotation");
  const read = async () => (await page.request.get(url, { headers })).json();
  const pending = await read();
  expect(pending.session.finishedAt).toBeNull();
  expect(pending.trials.map((t: { idx: number }) => t.idx)).toEqual([0, 1, 3, 4, 5]);
  // Reopening the link should ask just the missing question, preserving the later answers.
  await page.reload();
  await expect(runner).toContainText("Trial 3 of 6");
  await page.locator('[data-choice="deg.1"]').click();
  await runner.getByRole("button", { name: "See summary" }).click();
  await expect(runner).toContainText("100% across 6 trials");
  blocked = false;
  await runner.getByRole("button", { name: "Retry save" }).click();
  await expect(runner).toContainText("Back in regular rotation");
  const saved = await read();
  expect(saved.session.finishedAt).not.toBeNull();
  expect(saved.trials.map((t: { idx: number }) => t.idx)).toEqual([0, 1, 2, 3, 4, 5]);
  await page.reload();
  await expect(runner).toHaveAttribute("data-stage", "summary");
  await expect(runner).toContainText("100% across 6 trials");
  await expect(runner).toContainText("Contrast saved");
});
