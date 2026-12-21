import type { Session, SessionDay, SessionSummary } from "@oak/api";
import { type APIRequestContext, expect, type Page, test } from "@playwright/test";
import { ENDED_KEY, type EndedRecord } from "../../persist.ts";
import { api, blockHmr, seed } from "./support.ts";
import { sessionState } from "./w5-helpers.ts";

const item = "U03.L02";
const route = "/session/coda";
const contentUrl = /\/content\/\.generated\/skill-graph\.json|\/assets\/skill-graph-[^/]+\.js/;
const expectSummary = (page: Page) =>
  expect(page.getByTestId("coda-today")).toContainText("learned Degrees in Code", { timeout: 20000 });

async function savedCoda(page: Page, request: APIRequestContext) {
  await blockHmr(page);
  await seed(request, "side lesson offered");
  const session = await api<Session>(request, "POST", "/api/session/start", {
    kind: "lesson",
    mapItemId: item,
    targetMinutes: 20,
  });
  const summary = await api<SessionSummary>(request, "POST", `/api/session/${session.id}/end`, {
    wrappedEarly: false,
    phaseMs: { warmup: 1000, main: 60000, make: 1000, coda: 0 },
  });
  summary.canDo = (["cd.write.scale", "cd.code.degrees"] as const).map((candoId) => ({
    candoId,
    status: "solid",
    evidenceKind: "lesson",
    evidenceId: item,
    at: session.startedAt,
  }));
  const record: EndedRecord = {
    v: 1,
    sessionId: session.id,
    day: session.day,
    mapItemId: item,
    title: "",
    summary,
    reports: [{ block: "new", source: "lesson", itemId: item, completed: true }],
    baseline: {
      levels: [],
      canDo: [
        ["cd.write.scale", "emerging"],
        ["cd.code.degrees", "emerging"],
      ],
    },
    wrappedEarly: false,
  };
  await page.addInitScript(
    ({ key, record }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(record));
    },
    { key: ENDED_KEY, record },
  );
  return session;
}

test("Coda waits for labels before announcing results or accepting Enter, then shows the optional lesson", async ({
  page,
  request,
}) => {
  await savedCoda(page, request);
  let release = () => {};
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(contentUrl, async (r) => {
    await wait;
    await r.continue();
  });
  const pending = page.waitForRequest(contentUrl, { timeout: 30000 });
  await page.goto(route, { waitUntil: "domcontentloaded" });
  await pending;
  const main = page.getByRole("main");
  try {
    await expect(main.getByRole("status", { name: "Loading your session summary" })).toBeVisible({
      timeout: 7000,
    });
    await expect(main).not.toContainText(/cd\.|U03\.L02/);
    await expect(page.getByTestId("done-for-today")).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/session\/coda$/);
  } finally {
    release();
  }
  await expectSummary(page);
  await expect(page.getByTestId("coda-cando")).toContainText("spell any major scale");
  await expect(page.getByTestId("side-offer-start")).toBeVisible();
  await expect(page.getByTestId("done-for-today")).toBeFocused();
  await expect(page.getByTestId("done-for-today")).toHaveAccessibleDescription(/learned Degrees in Code/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/$/);
});

test("a failed content import leaves accessible exit and reload actions without exposing IDs", async ({
  page,
  request,
}) => {
  await savedCoda(page, request);
  await page.route(contentUrl, (r) => r.abort());
  await page.goto(route);
  const main = page.getByRole("main");
  await expect(main.getByText("The lesson details didn’t load")).toBeVisible({ timeout: 30000 });
  await expect(main.getByRole("button", { name: "Done for today", exact: true })).toBeEnabled();
  await expect(main.getByRole("link", { name: "Keep playing in Studio" })).toBeVisible();
  await expect(main).not.toContainText(/cd\.|U03\.L02/);
  await page.unroute(contentUrl);
  await main.getByRole("button", { name: "Reload summary" }).click();
  await expectSummary(page);
});

test("reload replaces an older hearing restore with first-try credit and labels a genuine recovery", async ({
  page,
  request,
}) => {
  const session = await savedCoda(page, request);
  await page.goto(route);
  await expectSummary(page);
  await page.evaluate((key) => {
    const ended = JSON.parse(localStorage.getItem(key) ?? "null") as EndedRecord;
    if (!ended.summary) throw new Error("Missing summary");
    delete ended.summary.hearingReviews;
    ended.summary.canDo = [
      {
        candoId: "cd.hear.degrees",
        status: "solid",
        evidenceKind: "set",
        evidenceId: "old",
        at: ended.summary.session.startedAt,
      },
    ];
    ended.baseline.canDo = [["cd.hear.degrees", "fading"]];
    localStorage.setItem(key, JSON.stringify(ended));
  }, ENDED_KEY);
  await page.route(`**/api/session/${session.id}/summary`, async (r) => {
    const response = await r.fetch();
    const summary = (await response.json()) as SessionSummary;
    summary.hearingReviews = [{ candoId: "cd.hear.degrees", credit: 0.25 }];
    summary.canDo = [
      {
        candoId: "cd.hear.home",
        previous: "fading",
        status: "solid",
        evidenceKind: "set",
        evidenceId: "verified",
        at: session.startedAt,
      },
    ];
    await r.fulfill({ response, json: summary });
  });
  await page.reload();
  const card = page.getByTestId("coda-cando");
  await expect(card).toContainText("25% on first tries");
  await expect(card).toContainText("Review how to");
  await expect(card).toContainText("You showed again that you can");
  await expect(card).not.toContainText("You can now");
  await expect(card.locator("li").filter({ hasText: "25%" }).getByText("fading")).toHaveCount(1);
  await page.route(`**/api/session/${session.id}/summary`, (r) => r.abort());
  await page.reload();
  await expectSummary(page);
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId("done-for-today")).toBeEnabled();
});

test("a failed next-session query preserves the summary and keyboard exit", async ({ page, request }) => {
  await savedCoda(page, request);
  let requests = 0;
  await page.route(/\/api\/session\/today/, (r) => {
    requests++;
    return r.abort();
  });
  await page.goto(route);
  await expectSummary(page);
  await expect(page.getByText("The next session didn’t load")).toBeVisible();
  // StrictMode can start the initial read twice, followed by one post-session refresh.
  expect(requests).toBeLessThanOrEqual(3);
  await page.getByTestId("done-for-today").press("Enter");
  await expect(page).toHaveURL(/\/$/);
});

test("reopening Coda resumes this tab's active side lesson before showing the earlier summary", async ({
  page,
  request,
}) => {
  const earlier = await savedCoda(page, request);
  await page.goto(route);
  await page.getByTestId("side-offer-start").click();
  await expect(page).toHaveURL(/\/session\/?$/);
  const day = () => api<SessionDay>(request, "GET", "/api/session/day");
  const side = (await day()).open;
  expect(side?.mapItemId).toBe("A1.L01");
  expect((await day()).summarySessionId).toBe(earlier.id);
  const other = await page.context().newPage();
  await blockHmr(other);
  await other.goto(route);
  await expectSummary(other);
  await expect(other.getByTestId("side-offer-start")).toHaveCount(0);
  await other.close();
  await page.goto(route);
  await expect(page).toHaveURL(/\/session\/?$/, { timeout: 20000 });
  expect((await sessionState(page)).session?.id).toBe(side?.id);
  expect((await sessionState(page)).plan?.warmup.items).toEqual([]);
  expect((await day()).open?.id).toBe(side?.id);
  await expect(page.getByTestId("done-for-today")).toHaveCount(0);
});
