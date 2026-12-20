import type { DueBatch, FamilyId } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { DAY, warmItem } from "../../session/fixtures.ts";

// Each planner response has one listening-only item. No answers, writes to the
// review log or course progression are required to exercise the block controls.
function batch(index: number, plannedSec: number, moreAvailable: boolean): DueBatch {
  const family = "fam.pit.compare" as FamilyId;
  return {
    label: "Today's review",
    budgetSec: Math.min(300, plannedSec),
    plannedSec,
    moreAvailable,
    items: plannedSec
      ? [
          warmItem(`${DAY}:${index === 0 ? "w" : "m"}:${index}`, {
            kind: "listen",
            familyId: family,
            cardIds: [`listen-${index}`],
            trials: 0,
            estSec: plannedSec,
            rated: false,
          }),
        ]
      : [],
  };
}

async function open(page: Page, first: DueBatch, replies: (DueBatch | "offline")[]) {
  let requests = 0;
  await page.routeWebSocket(/.*/, () => {});
  await page.clock.setFixedTime(Date.parse(`${DAY}T12:00:00Z`));
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("more") !== "1") return route.fulfill({ json: first });
    const reply = replies[requests++];
    if (!reply || reply === "offline") return route.abort();
    return route.fulfill({ json: reply });
  });
  await page.goto("/practice/review");
  await expect(page.getByTestId("listen-block")).toBeVisible({ timeout: 60_000 });
  return () => requests;
}

async function finish(page: Page) {
  await page.getByRole("button", { name: /^Finish the review/ }).click();
  await expect(page.getByTestId("review-done")).toBeVisible();
}

const offer = (page: Page) => page.getByRole("button", { name: /^A little more/ });

test("the warm-up leaves twelve extra minutes, including a shorter final block", async ({ page }) => {
  const requests = await open(page, batch(0, 300, true), [
    batch(1, 300, true),
    batch(2, 300, true),
    batch(3, 120, false),
  ]);
  await finish(page);
  for (let i = 0; i < 3; i++) {
    expect(requests()).toBe(i);
    await expect(offer(page)).toBeVisible({ timeout: 3_000 });
    await expect(offer(page)).toHaveAccessibleName("A little more");
    await expect(page.getByTestId("review-done")).toContainText("up to 12 minutes of extra review each day");
    await offer(page).click();
    await expect(page.getByRole("heading", { name: "A little more" })).toBeVisible();
    await finish(page);
  }
  await expect(offer(page)).toHaveCount(0);
  await expect(page.getByTestId("review-done")).not.toContainText("extra review");
  expect(requests()).toBe(3);
});

test("a server stop is final even when this tab has barely started", async ({ page }) => {
  const requests = await open(page, batch(0, 20, false), []);
  await finish(page);
  await expect(offer(page)).toHaveCount(0);
  expect(requests()).toBe(0);
});

test("choosing to finish early does not invite another block", async ({ page }) => {
  const first = batch(0, 60, true);
  // The time offer protects a remaining set. A break by itself is never due.
  first.items = [
    ...batch(0, 30, true).items,
    warmItem(`${DAY}:w:1`, {
      kind: "blocked-intro",
      familyId: "fam.pit.compare" as FamilyId,
      estSec: 30,
    }),
  ];
  const requests = await open(page, first, []);
  await page.clock.setFixedTime(Date.parse(`${DAY}T12:01:20Z`));
  await page.getByRole("button", { name: /^Next set/ }).click();
  await page.getByRole("button", { name: "Finish for now" }).click();
  await expect(page.getByTestId("review-done")).toContainText("Finished for now");
  await expect(offer(page)).toHaveCount(0);
  expect(requests()).toBe(0);
});

test("an empty response withdraws an earlier offer without opening an empty block", async ({ page }) => {
  const requests = await open(page, batch(0, 300, true), [batch(1, 0, false)]);
  await finish(page);
  await offer(page).click();
  await expect(page.getByTestId("review-done")).toContainText("everything for today");
  await expect(offer(page)).toHaveCount(0);
  expect(requests()).toBe(1);
});

test("a temporary planning failure can be retried from the completed block", async ({ page }) => {
  const requests = await open(page, batch(0, 300, true), ["offline", batch(1, 60, false)]);
  await finish(page);
  await offer(page).click();
  await expect(page.getByRole("alert")).toContainText("Try again");
  await expect(offer(page)).toBeEnabled({ timeout: 3_000 });
  await offer(page).click();
  await finish(page);
  await expect(offer(page)).toHaveCount(0);
  expect(requests()).toBe(2);
});
