import type { SessionDay } from "@oak/api";
import { addDays, dayStartInstant } from "@oak/srs";
import { expect, type Page, test } from "@playwright/test";
import { ACTIVE_KEY } from "../../persist.ts";
import { api, blockHmr, expectNoOverflow, seed } from "./support.ts";
import { openToday, sessionState } from "./w5-helpers.ts";

async function begin(page: Page) {
  await page.getByTestId("start-session").click();
  await expect(page.getByTestId("session-header")).toBeVisible({ timeout: 30_000 });
  const session = (await sessionState(page)).session;
  if (!session) throw new Error("Missing session after Start");
  return session.id;
}

test("a fresh window after tab loss explains the unfinished session without assuming it is still running", async ({
  page,
  context,
  request,
}) => {
  await seed(request, "C1 released");
  await blockHmr(page);
  await openToday(page);
  const first = await begin(page);
  const tab = await page.evaluate(() => sessionStorage.getItem("oak.tab"));
  expect(tab).toBeTruthy();
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), ACTIVE_KEY)).toContain(first);
  await page.close();
  const next = await context.newPage();
  await blockHmr(next);
  await next.goto("/session");
  await expect(next.getByTestId("today-card")).toBeVisible();
  await expect(next).toHaveURL((url) => url.pathname === "/");
  const secondTab = await next.evaluate(() => sessionStorage.getItem("oak.tab"));
  expect(secondTab).toBeTruthy();
  expect(secondTab).not.toBe(tab);
  const savedSessions = () => next.evaluate((key) => localStorage.getItem(key), ACTIVE_KEY);
  expect(await savedSessions()).toContain(first);
  const note = next.getByTestId("other-tab");
  await expect(note).toContainText("unfinished session");
  await expect(note).toContainText("still open");
  await expect(note).toContainText("separate session");
  await expect(note).toContainText("day counts once");
  await expect(note).not.toContainText("has a session open");
  await expect(next.getByTestId("setlist").locator('[data-row="warmup"]')).toBeVisible();
  await expect(note).toContainText("warm-up");
  await expect(next.getByTestId("start-session")).toHaveText(/Start session/);
  await expectNoOverflow(next);
  const day = () => api<SessionDay>(request, "GET", "/api/session/day");
  expect((await day()).openSessions?.map((s) => s.id)).toEqual([first]);
  const second = await begin(next);
  expect(second).not.toBe(first);
  await expect.poll(savedSessions).toContain(second);
  expect(await savedSessions()).toContain(first);
  expect((await day()).openSessions?.map((s) => s.id).sort()).toEqual([first, second].sort());
  const observer = await context.newPage();
  await blockHmr(observer);
  await openToday(observer);
  await expect(observer.getByTestId("other-tab")).toContainText("2 unfinished sessions.");
  await expect(observer.getByTestId("start-session")).toHaveText(/Start session/);
  await observer.close();
  await next.reload();
  await expect(next.getByTestId("session-header")).toBeVisible();
  expect((await sessionState(next)).session?.id).toBe(second);
  await next.close();
});

test("a same-tab reload resumes a session during the rollover carry only while the server offers it", async ({
  page,
  request,
}) => {
  await seed(request, "C1 released");
  await blockHmr(page);
  const profile = await api<{ timezone: string; rolloverHour: number }>(request, "GET", "/api/profile");
  const day = () => api<SessionDay>(request, "GET", "/api/session/day");
  const tomorrow = addDays((await day()).day, 1);
  const rollover = dayStartInstant(tomorrow, profile.timezone, profile.rolloverHour);
  await api(request, "PUT", "/api/dev/clock", { at: new Date(+rollover - 5 * 60_000).toISOString() });
  await openToday(page);
  const id = await begin(page);
  await api(request, "PUT", "/api/dev/clock", { advanceMs: 10 * 60_000 });
  const current = await day();
  expect(current.day).toBe(tomorrow);
  expect(current.openSessions?.map((s) => s.id)).toContain(id);
  await page.reload();
  await expect(page.getByTestId("session-header").or(page.getByTestId("today-card"))).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/session");
  expect((await sessionState(page)).session?.id).toBe(id);
  await api(request, "PUT", "/api/dev/clock", { advanceMs: 4 * 3_600_000 });
  expect((await day()).openSessions?.map((s) => s.id)).not.toContain(id);
  await page.reload();
  await expect(page.getByTestId("today-card")).toBeVisible();
  await expect(page.getByTestId("other-tab")).toHaveCount(0);
  await expect(page.getByTestId("start-session")).toHaveText(/Start session/);
});
