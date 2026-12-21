import type { CourseProgress, Session, SessionPlan } from "@oak/api";
import { type APIRequestContext, expect, test } from "@playwright/test";
import { api, blockHmr, expectNoOverflow, seed } from "./support.ts";
import { openToday } from "./w5-helpers.ts";

test.beforeEach(async ({ page }) => {
  await blockHmr(page);
});
const course = (request: APIRequestContext) => api<CourseProgress>(request, "GET", "/api/lessons/progress");
const trackA = (progress: CourseProgress) => progress.tracks?.find((t) => t.trackId === "A");

test("two optional lessons count in Sound Design and leave the core at the same lesson", async ({
  page,
  request,
}) => {
  await seed(request, "side lesson offered");
  const before = await course(request);
  expect(before.sideLessons).toEqual({ done: 0, total: 4 });
  await seed(request, "A1.L02 done");
  const progress = await course(request);
  expect(progress.sideLessons).toEqual({ done: 2, total: 4 });
  expect(progress.next).toBe(before.next);
  expect(progress.mapDone).toBe(before.mapDone + 2);
  expect(trackA(progress)?.sessionsDone).toBe(2);
  expect(trackA(before)?.sessionsDone).toBe(0);
  await openToday(page);
  await expect(page.getByTestId("side-offer")).toHaveAttribute("data-lesson", "A1.L03");
  const link = page.getByRole("link", { name: "Sound side lessons · 2 taken" });
  await link.focus({ timeout: 10000 });
  await page.keyboard.press("Enter");
  const unit = page.locator("#unit-A1");
  await expect(unit).toBeInViewport();
  await expect(unit).toBeFocused();
  await expect(unit.getByRole("heading")).toContainText("2 of 7 done");
  await expect(unit).toContainText("2 side lessons taken");
  await expect(unit).toContainText("0 of 3 later lessons done");
  await expect(unit.getByRole("listitem")).toHaveCount(7);
  await expect(unit.locator('a[href^="/learn/"]')).toHaveCount(3);
  await expect(unit.getByRole("link", { name: "Waves & Harmonics" })).toBeVisible();
  await expect(unit.getByRole("link", { name: "Envelopes", exact: true })).toBeVisible();
  await expect(unit.getByRole("link", { name: "Grit" })).toHaveCount(0);
  await page.setViewportSize({ width: 440, height: 820 });
  await expectNoOverflow(page);
  await page.reload();
  await expect(unit).toBeInViewport();
  await expect(unit).toBeFocused();
});

test("the first sound lesson also counts when returning to the track after the core", async ({
  page,
  request,
}) => {
  await seed(request, "after A1.L01");
  await openToday(page);
  await expect(page.getByTestId("track-session")).toHaveText("Arrangement & Sound · session 2 of 23");
  await page.getByRole("link", { name: "Sound side lessons · 1 taken" }).click();
  const sound = page.locator("#unit-A1");
  await expect(sound.getByRole("heading")).toContainText("1 of 7 done");
  await expect(sound).toContainText("1 side lesson taken");
  await expect(sound.locator('a[href^="/learn/"]')).toHaveCount(3);
});

test("after the core a completed day still offers the skipped side lesson once and links the other tracks", async ({
  page,
  request,
}) => {
  await seed(request, "core complete, tracks untouched");
  const session = await api<Session>(request, "POST", "/api/session/start", {
    kind: "review",
    mapItemId: null,
    targetMinutes: 20,
  });
  await api(request, "POST", `/api/session/${session.id}/end`, {
    wrappedEarly: false,
    phaseMs: { warmup: 10000, main: 60000, make: 0, coda: 0 },
  });
  const plan = await api<SessionPlan>(request, "GET", "/api/session/today");
  expect(plan.trackOffers?.find((o) => o.trackId === "A")?.next.mapItemId).toBe("A1.L01");
  expect(plan.sideLesson?.lessonId).toBe("A1.L01");
  await openToday(page);
  await expect(page.getByTestId("today-done")).toBeVisible();
  await expect(page.getByTestId("side-offer-start")).toHaveCount(1);
  await expect(page.getByTestId("open-to-you").locator('[data-open="side-lesson"]')).toHaveCount(0);
  await expect(page.getByTestId("open-to-you").locator('[data-open="track"] a')).toHaveCount(3);
});

test("completed branches keep their counts and replay links", async ({ page, request }) => {
  await seed(request, "whole course complete");
  await page.goto("/oak?view=course");
  const sound = page.locator("#unit-A1");
  await expect(sound.getByRole("heading")).toContainText("7 of 7 done", { timeout: 20000 });
  await expect(sound.locator('a[href^="/learn/"]')).toHaveCount(7);
  await expect(page.locator("#unit-J2").getByRole("heading")).toContainText("4 of 4 done");
});
