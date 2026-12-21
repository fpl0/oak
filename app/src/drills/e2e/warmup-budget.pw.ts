import type { DueBatch, FamilyId, Session } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { DAY, fixtureBootstrap, fixturePlan, fixtureSession, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

// Three sets, each with a listening preview. Budget tests can move on from the preview without grading.
const start = Date.parse(`${DAY}T12:00:00Z`);
const batch: DueBatch = {
  label: "Today’s review",
  budgetSec: 60,
  plannedSec: 60,
  moreAvailable: false,
  items: ["fam.pit.compare", "fam.pit.steps", "fam.deg.fet-major"].map((id, i) =>
    warmItem(`${DAY}:w:${i}`, {
      kind: "blocked-intro",
      familyId: id as FamilyId,
      cardIds: [id],
      estSec: 20,
    }),
  ),
};

async function openReview(page: Page) {
  await page.routeWebSocket(/.*/, () => {});
  await page.clock.setFixedTime(start);
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: batch }));
  await page.goto("/practice/review");
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · 1 of 3", { timeout: 60_000 });
}

const skip = (page: Page) => page.getByRole("button", { name: "Skip this one" }).click();

test("after a completed set an over-budget final break is labelled and never deferred as a set", async ({
  page,
}) => {
  const familyId = "fam.pit.compare" as FamilyId;
  const plan = {
    ...batch,
    items: [
      warmItem(`${DAY}:w:0`, { kind: "anchor", familyId, rated: false, trials: 4 }),
      warmItem(`${DAY}:w:1`, { kind: "listen", familyId, rated: false, trials: 0 }),
    ],
  };
  await page.routeWebSocket(/.*/, () => {});
  await page.clock.setFixedTime(start);
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: plan }));
  await page.goto("/practice/review");
  await expect(page.getByTestId("trial-counter")).toBeVisible({ timeout: 60_000 });
  await expect.soft(page.getByTestId("warmup-position")).toHaveText("Warm-up · 1 of 1", { timeout: 350 });
  for (let i = 0; i < 4; i++) {
    await page.getByRole("radio").first().click();
    await page.getByTestId("next-trial").click();
  }
  await expect(page.getByTestId("set-summary")).toBeVisible();
  await page.clock.setFixedTime(start + 80_000);
  await expect
    .soft(page.getByRole("button", { name: /^Continue to listening break/ }))
    .toBeFocused({ timeout: 350 });
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("listen-block")).toBeVisible({ timeout: 2000 });
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · Listening break");
  await expect(page.getByTestId("warmup-budget")).toHaveCount(0);
  await page.getByRole("button", { name: /^Finish the review/ }).click();
  await expect(page.getByTestId("review-done")).toContainText("Review done");
});

test("only sets count in a budget offer that includes a listening break", async ({ page }) => {
  const plan = {
    ...batch,
    items: [
      ...batch.items,
      warmItem(`${DAY}:w:3`, {
        kind: "listen",
        familyId: "fam.deg.tonic" as FamilyId,
        rated: false,
        trials: 0,
        estSec: 18,
      }),
    ],
  };
  await page.routeWebSocket(/.*/, () => {});
  await page.clock.setFixedTime(start);
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: plan }));
  await page.goto("/practice/review");
  await expect(page.getByTestId("listen-block")).toBeVisible({ timeout: 60_000 });
  await page.clock.setFixedTime(start + 90_000);
  await skip(page);
  const heading = page.getByTestId("warmup-budget").getByRole("heading");
  await expect(heading).toContainText("2 sets left", { timeout: 1200 });
  await expect(heading).toHaveAccessibleDescription(/1 listening break/);
});

test("finishing the last due set keeps its summary when the server refreshes to empty", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  const familyId = "fam.pit.compare" as FamilyId;
  const only = warmItem(`${DAY}:w:0`, { kind: "anchor", familyId, rated: false, trials: 4 });
  let finished = false;
  let refreshed = false;
  page.on("request", (req) => {
    if (/drills\/sessions\/[^/]+\/finish/.test(req.url())) finished = true;
  });
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => {
    if (finished) refreshed = true;
    return route.fulfill({ json: { ...batch, items: finished ? [] : [only] } });
  });
  await page.goto("/practice/review");
  await expect(page.getByTestId("trial-counter")).toBeVisible({ timeout: 60_000 });
  for (let i = 0; i < 4; i++) {
    await page.getByRole("radio").first().click();
    await page.getByTestId("next-trial").click();
  }
  await expect.poll(() => refreshed).toBe(true);
  await expect(page.getByTestId("set-summary")).toBeVisible();
  await page.getByRole("button", { name: /^Finish the review/ }).click();
  await expect(page.getByTestId("review-done")).toBeVisible();
});
const doneKeys = (page: Page) =>
  page.evaluate(
    () => (JSON.parse(localStorage.getItem("oak.drills.done.v1") ?? "{}").keys ?? []) as string[],
  );

test("reaching the budget after set two keeps set three available by keyboard", async ({ page }) => {
  await openReview(page);
  await page.clock.setFixedTime(start + 74_000);
  await skip(page);
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · 2 of 3");
  await page.clock.setFixedTime(start + 75_000);
  await skip(page);
  const choice = page.getByTestId("warmup-budget");
  await expect(choice).toBeVisible();
  await expect(choice.getByRole("heading")).toBeFocused();
  await expect(choice.getByRole("heading")).toHaveAccessibleDescription(/under a minute.*stay due/);
  await expect(choice).toContainText(/1 set left/i);
  await expect(page.getByTestId("listen-block")).toHaveCount(0);
  expect(await doneKeys(page)).toHaveLength(0);
  await page.keyboard.press("Tab");
  await expect(choice.getByRole("button", { name: "Keep practising" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · 3 of 3");
  await skip(page);
  await expect(page.getByTestId("review-done")).toBeVisible();
  expect(await doneKeys(page)).toHaveLength(0);
});

test("finishing early leaves untouched sets available from Practice", async ({ page }) => {
  await openReview(page);
  await page.clock.setFixedTime(start + 77_000);
  await skip(page);
  const choice = page.getByTestId("warmup-budget");
  await expect(choice).toBeVisible();
  await expect(choice).toContainText(/2 sets left/i);
  await expect(choice).toContainText(/Practice.*Start today.s review/);
  await choice.getByRole("button", { name: "Finish for now" }).click();
  await expect(page.getByTestId("review-done")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Finished for now" })).toBeVisible();
  expect(await doneKeys(page)).toHaveLength(0);
  await page.getByRole("link", { name: "Practice", exact: true }).click();
  await page.getByRole("link", { name: "Start today's review" }).click();
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · 1 of 3");
});

test("continuing past the budget asks once for the remaining block", async ({ page }) => {
  await openReview(page);
  await page.clock.setFixedTime(start + 90_000);
  await skip(page);
  const choice = page.getByTestId("warmup-budget");
  await expect(choice).toBeVisible();
  await choice.getByRole("button", { name: "Keep practising" }).click();
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · 2 of 3");
  await skip(page);
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · 3 of 3");
  await expect(choice).toHaveCount(0);
});

test("the lesson waits for a choice and stays put during later independent practice", async ({ page }) => {
  // The host reads actual lesson progress. A previous spec may have left
  // this lesson completed and pointing at Make instead of the first step.
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, { headers, data: { point: "fresh" } });
  expect(seed.ok()).toBe(true);
  // Use the real session host with local responses, without opening a session on the server.
  const first = warmItem(`${DAY}:w:0`, {
    kind: "listen",
    familyId: "fam.pit.compare" as FamilyId,
    trials: 0,
    rated: false,
  });
  const plan = { ...batch, items: [first, ...batch.items.slice(1)] };
  let open: Session | null = null;
  await page.routeWebSocket(/.*/, () => {});
  await page.clock.setFixedTime(start);
  await page.route("**/api/bootstrap", (route) =>
    route.fulfill({ json: fixtureBootstrap({ openSession: open }) }),
  );
  await page.route(/\/api\/session\/today(\?.*)?$/, (route) =>
    route.fulfill({ json: fixturePlan({ warmup: plan }) }),
  );
  await page.route("**/api/session/start", (route) => {
    open = fixtureSession({ id: "ses_budget", tabId: route.request().postDataJSON().tabId });
    return route.fulfill({ json: open });
  });
  await page.route(/\/api\/session\/day(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        day: DAY,
        open,
        openSessions: open ? [open] : [],
        ended: [],
        doneForToday: false,
        summarySessionId: null,
      },
    }),
  );
  await page.route("**/api/session/ses_budget/heartbeat", (route) => route.fulfill({ json: { ok: true } }));
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: plan }));
  await page.goto("/");
  await page.getByTestId("start-session").click({ timeout: 60_000 });
  await expect(page.getByTestId("listen-block")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("session-block")).toContainText("Listening break");
  await page.clock.setFixedTime(start + 75_000);
  await page.getByRole("button", { name: /^Next set · Listen first/ }).click({ timeout: 2000 });
  const choice = page.getByTestId("warmup-budget");
  await expect(choice).toContainText("Finish now to start the lesson");
  expect(await doneKeys(page)).toHaveLength(1);
  await choice.getByRole("button", { name: "Finish for now" }).click();
  await expect(choice).toHaveCount(0);
  const active = await page.evaluate(
    () => JSON.parse(localStorage.getItem("oak.session.active.v1") ?? "{}").state,
  );
  expect(active.block).toBe("new");
  expect(active.warmupIndex).toBe(1);
  expect(active.reports).toEqual([expect.objectContaining({ warmupItemId: batch.items[0]?.id })]);
  expect(await doneKeys(page)).toHaveLength(1);

  // Leave the lesson open while returning for the deferred sets via Practice.
  await page.getByRole("link", { name: "Today", exact: true }).click({ timeout: 15_000 });
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: /^Practice/ })
    .click({ timeout: 15_000 });
  await page.getByRole("link", { name: "Start today's review" }).click({ timeout: 15_000 });
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · 1 of 2");
  await skip(page);
  await expect(page.getByTestId("warmup-position")).toHaveText("Warm-up · 2 of 2");
  const lesson = await page.evaluate(() => {
    const live = (
      window as unknown as { __oakSession: { state(): { block: string; warmupIndex: number } } }
    ).__oakSession.state();
    return { block: live.block, warmupIndex: live.warmupIndex };
  });
  expect(lesson).toEqual({ block: "new", warmupIndex: 1 });
  await skip(page);
  await expect(page.getByTestId("review-done")).toBeVisible();
  expect(await doneKeys(page)).toHaveLength(1);
});
