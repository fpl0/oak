import type { DrillSession } from "@oak/api";
import { expect, test } from "@playwright/test";
import { inflightKey } from "../inflight.ts";
import { stack } from "./playwright.config.ts";

test("a resumed Count it set shows the pattern of initial choices, without counting practice retries", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  const headers = { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" };
  const request = async (method: string, path: string, data?: unknown) => {
    const res = await page.request.fetch(`${stack.apiURL}/api${path}`, { method, headers, data });
    expect(res.ok(), `${method} ${path} returned ${res.status()}`).toBe(true);
    return res.json();
  };
  await request("POST", "/dev/seed", { point: "fresh" });
  const { day, now } = await request("PUT", "/dev/clock", { reset: true });
  const familyId = "fam.rhy.count";
  const familyIds = [familyId];
  const item = { purpose: "srs", familyIds, warmupItemId: `${day}:w:0` };
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: item.warmupItemId,
            kind: "family-set",
            familyId,
            members: [],
            cardIds: familyIds,
            level: 1,
            trials: 8,
            estSec: 48,
            mic: false,
            rated: true,
          },
        ],
        budgetSec: 300,
        plannedSec: 48,
        label: "Today's review",
        moreAvailable: false,
      },
    }),
  );
  const session: DrillSession = await request("POST", "/drills/sessions", { ...item, sessionId: null });
  const trials = [
    ["1", "1&"],
    ["1&", "2"],
    ["2", "2"],
    ["3", "3&"],
    ["2&", "2&"],
    ["3", "4"],
    ["4", "4"],
    ["2", "2&"],
  ].map(([heard, picked], idx) => ({
    idx,
    familyId,
    seed: 200 + idx,
    level: 1,
    category: "eighths",
    params: { meter: "4/4" },
    response: { answer: { choice: [picked] }, taps: null, sung: null, skipped: false },
    credit: Number(heard === picked),
    correct: heard === picked,
    rtMs: 1200,
    replays: 0,
    retries: heard === picked ? 0 : 1,
    confusion: heard === picked ? null : [heard, picked],
    centsError: null,
    at: now,
  }));
  await request("POST", `/drills/sessions/${session.id}/trials`, { trials });
  await page.addInitScript(
    ({ key, session }) => {
      localStorage.setItem(
        "oak.drills.inflight.v1",
        JSON.stringify({
          [key]: { savedAt: Date.now(), state: { session, outcomes: [], records: [] } },
        }),
      );
    },
    { key: inflightKey(item), session },
  );
  await page.goto("/practice/review");
  const summary = page.getByTestId("set-summary");
  await expect(summary).toBeVisible({ timeout: 60_000 });
  await expect(summary).toContainText("3 of 8 right on the first try");
  await expect(summary).toContainText("4 of 5 misses");
  await expect(summary).toContainText("one tick later in the bar");
  await expect(summary).toContainText("1 and 2 and");
  await expect(summary).not.toContainText("when it was");
  const { categoryStats } = await request("GET", `/drills/difficulty/${familyId}`);
  expect(categoryStats.eighths).toMatchObject({ hits: 3, n: 8 });
});
