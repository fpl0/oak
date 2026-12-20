import type { Session, SrsReviewRequest } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { DAY, fixtureBootstrap, fixturePlan, fixtureSession, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

const notes = "CDEFGAB".split("");
const cards = notes.map((note) => `fact.staff.treble.${note}4`);
const item = warmItem(`${DAY}:w:3`, { kind: "fact-set", cardIds: cards, trials: 7 });

async function host(page: Page) {
  const plan = fixturePlan();
  plan.warmup.items = [item];
  let open: Session | null = null;
  await page.routeWebSocket(/.*/, () => {});
  await page.clock.setFixedTime(Date.parse(`${DAY}T12:00:00Z`));
  await page.route("**/api/bootstrap", (route) =>
    route.fulfill({ json: fixtureBootstrap({ openSession: open }) }),
  );
  await page.route(/\/api\/session\/today(\?.*)?$/, (route) => route.fulfill({ json: plan }));
  await page.route("**/api/session/start", (route) => {
    open = fixtureSession({ id: "ses_cards", tabId: route.request().postDataJSON().tabId });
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
  await page.route("**/api/session/ses_cards/heartbeat", (route) => route.fulfill({ json: { ok: true } }));
  const posts = await reviewReplies(page);
  await page.goto("/");
  await page.getByTestId("start-session").click({ timeout: 60000 });
  await expect(page.getByTestId("fact-card")).toBeVisible({ timeout: 30000 });
  return posts;
}

async function reviewReplies(page: Page) {
  const posts: SrsReviewRequest[] = [];
  await page.route("**/api/srs/review", (route) => {
    const body = route.request().postDataJSON() as SrsReviewRequest;
    posts.push(body);
    return route.fulfill({
      json: {
        cardId: body.cardId,
        rating: body.outcome.meanCredit ? "Good" : "Again",
        dueAt: `${DAY}T12:10:00Z`,
        scheduledDays: 1,
        status: "active",
        familyState: null,
        levelChange: null,
        graduated: false,
      },
    });
  });
  return posts;
}

async function answer(page: Page, note: string) {
  const field = page.getByLabel("Your answer", { exact: true });
  await field.fill(note);
  await field.press("Enter");
  await expect(page.getByTestId("result-continue")).toBeFocused();
}

test("Facts done survives two reloads, reports seven first answers and advances only on request", async ({
  page,
}) => {
  const posts = await host(page);
  for (const note of notes) {
    await answer(page, note);
    await page.keyboard.press("Enter");
  }
  const summary = page.getByTestId("fact-summary");
  await expect(summary).toContainText("7/7");
  const go = summary.getByRole("button", { name: /On to the lesson/ });
  for (let reload = 0; reload < 2; reload++) {
    await page.reload();
    await expect(summary).toContainText("7/7", { timeout: 20000 });
    await expect(go).toBeFocused();
    await expect(page.getByTestId("fact-card")).toHaveCount(0);
    expect(posts.map((p) => p.cardId)).toEqual(cards);
  }
  await go.click();
  await expect(summary).toHaveCount(0);
  const active = await page.evaluate(
    () => JSON.parse(localStorage.getItem("oak.session.active.v1") ?? "{}").state,
  );
  expect(active.reports).toEqual([expect.objectContaining({ warmupItemId: item.id, meanCredit: 1 })]);
  expect(posts).toHaveLength(7);
});

test("a flip, an ungraded retry, the next unanswered card and the last verdict survive reload", async ({
  page,
}) => {
  const posts = await host(page);
  const result = page.getByTestId("result-continue");
  await page.getByRole("button", { name: "Flip the card" }).click();
  await expect(result).toBeFocused();
  const verdict = page.getByTestId("fact-verdict");
  const flipped = (await verdict.textContent()) ?? "";
  expect(flipped).not.toBe("");
  await page.reload();
  await expect(verdict).toHaveText(flipped, { timeout: 30000 });
  await expect(result).toBeFocused();
  await page.getByTestId("result-retry").click();
  await page.reload();
  await expect(page.getByLabel("Your answer", { exact: true })).toBeFocused({ timeout: 30000 });
  await expect(page.getByTestId("fact-card")).toContainText("Practice try.");
  await answer(page, "C");
  await expect(verdict).toContainText("That's it");
  await page.reload();
  await expect(verdict).toContainText("That's it", { timeout: 30000 });
  await result.click();
  await page.reload();
  await expect(page.getByTestId("fact-card")).toContainText("card 2 of 7", { timeout: 30000 });
  for (const note of notes.slice(1)) {
    await answer(page, note);
    if (note !== notes.at(-1)) await result.click();
  }
  await page.reload();
  await expect(result).toContainText("Finish", { timeout: 30000 });
  await result.click();
  await expect(page.getByTestId("fact-summary")).toContainText("6/7");
  expect(posts.map((p) => p.cardId)).toEqual(cards);
  expect(posts[0]?.outcome).toMatchObject({ meanCredit: 0, revealed: true });
});

test("independent review retains answered cards across a smaller replan, then expires on the next learner day", async ({
  page,
}) => {
  let day = DAY;
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/api/bootstrap", (route) => route.fulfill({ json: fixtureBootstrap({ day }) }));
  const posts = await reviewReplies(page);
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => {
    const remaining = day === DAY ? cards.slice(posts.length, 2) : [];
    const items = remaining.length
      ? [warmItem(`${day}:w:0`, { kind: "fact-set", cardIds: remaining, trials: remaining.length })]
      : [];
    return route.fulfill({ json: { ...fixturePlan().warmup, items } });
  });
  await page.goto("/practice/review");
  await expect(page.getByTestId("fact-card")).toBeVisible({ timeout: 60000 });
  await answer(page, "C");
  await page.getByTestId("result-continue").click();
  const savedSet = () =>
    page.evaluate(() => JSON.parse(sessionStorage.getItem("oak.facts.review.v1") ?? "null")?.cardIds);
  expect(await savedSet()).toEqual(cards.slice(0, 2));
  await page.reload();
  await expect(page.getByTestId("fact-card")).toBeVisible({ timeout: 30000 });
  expect(await savedSet()).toEqual(cards.slice(0, 2));
  await expect(page.getByTestId("fact-card")).toContainText("card 2 of 2", { timeout: 20000 });
  await answer(page, "D");
  await page.getByTestId("result-continue").click();
  await page.reload();
  const summary = page.getByTestId("fact-summary");
  await expect(summary).toContainText("2/2", { timeout: 20000 });
  await expect(summary.getByRole("button", { name: /Finish the review/ })).toBeFocused();
  day = "2026-11-12";
  await page.reload();
  await expect(page.getByText("No review planned right now")).toBeVisible({ timeout: 20000 });
  await expect(summary).toHaveCount(0);
  expect(posts).toHaveLength(2);
});

test("ungraded deck practice retains the shuffled round, counts a flip once and starts fresh on a new visit", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  expect(
    (
      await page.request.post(`${stack.apiURL}/api/dev/seed`, { headers, data: { point: "after U03.L02" } })
    ).ok(),
  ).toBe(true);
  const posts = await reviewReplies(page);
  const url = "/practice?deck=deck.pit.staff-names";
  await page.goto(url);
  const card = page.getByTestId("fact-card");
  await expect(card).toBeVisible({ timeout: 60000 });
  const flip = card.getByRole("button", { name: "Flip the card" });
  const next = card.getByTestId("result-continue");
  await flip.click();
  const verdict = (await page.getByTestId("fact-verdict").textContent()) ?? "";
  expect(verdict).not.toBe("");
  await page.reload();
  await expect(page.getByTestId("fact-verdict")).toHaveText(verdict, { timeout: 20000 });
  await next.click();
  for (let i = 1; i < 5; i++) {
    await flip.click();
    await next.click();
  }
  await page.reload();
  const summary = page.getByTestId("fact-summary");
  await expect(summary).toContainText("0/5", { timeout: 20000 });
  await summary.getByRole("button", { name: /Next set/ }).click();
  await flip.click();
  await next.click();
  await page.reload();
  await expect(card).toContainText("card 2 of 5", { timeout: 20000 });
  await page.goto("/practice");
  await page.goto(url);
  await expect(card).toContainText("card 1 of 5", { timeout: 20000 });
  await expect(flip).toBeVisible();
  expect(posts).toEqual([]);
});
