import type { FamilyId, FamilyState, SrsCard } from "@oak/api";
import { expect, test } from "@playwright/test";
import { fixtureBootstrap } from "../../session/fixtures.ts";

test.use({ timezoneId: "America/Los_Angeles" });

test("Practice explains the plan and shows a drill's due date in the learner's zone", async ({ page }) => {
  // An isolated family in the browser. No review, session or profile writes.
  const familyId = "fam.rhy.pulse" as FamilyId;
  const family: FamilyState = {
    familyId,
    level: 1,
    maxOpenLevel: 1,
    promoDay: null,
    categoryStats: {},
    confusion: {},
    blockedRemaining: 0,
    compositeId: null,
    graduatedAt: null,
    openCategories: [],
  };
  const card: SrsCard = {
    cardId: familyId,
    kind: "family",
    status: "active",
    dueAt: "2027-03-07T20:00:00.000Z", // Monday at the 04:00 rollover in Singapore
    lastReviewAt: "2027-03-06T10:00:00.000Z",
    scheduledDays: 2,
    desiredRetention: 0.85,
    state: 2,
    stability: 1,
    difficulty: 4,
    reps: 2,
    lapses: 1,
    model: "fixture",
    retrievability: 0.89,
    introducedBy: null,
    releasedAt: null,
  };
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/api/profile", (route) =>
    route.fulfill({ json: { ...fixtureBootstrap().profile, timezone: "Asia/Singapore" } }),
  );
  await page.route("**/api/drills/families", (route) =>
    route.fulfill({ json: { families: [family], cards: [card] } }),
  );
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        items: [],
        budgetSec: 300,
        plannedSec: 0,
        label: "No review planned right now",
        moreAvailable: false,
      },
    }),
  );
  await page.goto("/practice");
  await expect(page.getByText("No review planned right now")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/only when it’s already due.*Card practice.*dates unchanged/)).toBeVisible();
  await page
    .locator('[data-family="fam.rhy.pulse"]')
    .getByRole("link", { name: /^Practise/ })
    .click({ timeout: 15_000 });
  await expect(page.getByTestId("start-set")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Due for review from Mon 8 Mar.*04:00/)).toBeVisible();
  await expect(page.getByText(/a set can count as its review/)).toBeVisible();
});
