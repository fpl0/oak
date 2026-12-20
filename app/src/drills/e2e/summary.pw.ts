import type { DrillSession } from "@oak/api";
import { expect, test } from "@playwright/test";
import { inflightKey } from "../inflight.ts";
import { stack } from "./playwright.config.ts";

// Resume two synthetic five-trial sets just before finishing. The real finish invalidates
// families.list and the runner must keep the baseline it had before that refresh.
test("Match the note compares first-try credit with earlier sets after a refresh", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  const headers = { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" };
  const url = `${stack.apiURL}/api`;
  const familyId = "fam.pit.match";
  const familyIds = [familyId];
  const request = async (method: string, path: string, data?: unknown) => {
    const res = await page.request.fetch(url + path, { method, headers, data });
    expect(res.ok(), `${method} ${path} returned ${res.status()}`).toBe(true);
    return res.json();
  };
  await request("PUT", "/dev/clock", { reset: true });
  await request("POST", "/dev/seed", { point: "fresh" });
  await request("PUT", "/profile", { inputKind: "builtin" });
  let warmupItemId = "";
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        items: [
          {
            id: warmupItemId,
            kind: "family-set",
            familyId,
            members: [],
            cardIds: familyIds,
            level: 1,
            trials: 5,
            estSec: 40,
            mic: true,
            rated: true,
          },
        ],
        budgetSec: 300,
        plannedSec: 40,
        label: "Today's review",
        moreAvailable: false,
      },
    }),
  );
  const summary = page.getByTestId("set-summary");
  try {
    for (const dayIndex of [0, 1]) {
      const { day, now } = await request(
        "PUT",
        "/dev/clock",
        dayIndex ? { advanceDays: 1 } : { reset: true },
      );
      warmupItemId = `${day}:w:0`;
      const item = { purpose: "srs", familyIds, warmupItemId };
      const session: DrillSession = await request("POST", "/drills/sessions", { ...item, sessionId: null });
      const path = `/drills/sessions/${session.id}/trials`;
      const trials = (dayIndex ? [1, 1, 1, 1, 1] : [1, 0, 1, 0, 1]).map((credit, idx) => ({
        idx,
        familyId,
        seed: 100 + idx,
        level: 1,
        category: "match",
        params: {},
        response: { answer: null, taps: null, sung: null, skipped: false },
        credit,
        correct: credit === 1,
        rtMs: 2000,
        replays: 0,
        confusion: null,
        centsError: null,
        at: now,
      }));
      await request("POST", path, { trials });
      if (!dayIndex) {
        const retries = trials
          .filter((t) => !t.correct)
          .map((t) => ({ ...t, credit: 1, correct: true, retries: 1 }));
        await request("POST", path, { trials: retries });
      }
      await page.addInitScript(
        ({ key, session }) => {
          const storage = "oak.drills.inflight.v1";
          localStorage.setItem(
            storage,
            JSON.stringify({
              ...JSON.parse(localStorage.getItem(storage) ?? "{}"),
              [key]: { savedAt: Date.now(), state: { session, outcomes: [], records: [] } },
            }),
          );
        },
        { key: inflightKey(item), session },
      );
      const refreshed = page.waitForResponse(
        async (res) => {
          if (!res.url().endsWith("/api/drills/families")) return false;
          const { families } = await res.json();
          return families.some(
            (f: { familyId: string; categoryStats: Record<string, { n: number }> }) =>
              f.familyId === familyId && f.categoryStats.match?.n === (dayIndex ? 10 : 5),
          );
        },
        { timeout: 70_000 },
      );
      await page.goto("/practice/review");
      await expect(summary).toBeVisible({ timeout: 60_000 });
      await refreshed;
      const stats = await request("GET", `/drills/difficulty/${familyId}`);
      expect(stats.categoryStats.match).toMatchObject(dayIndex ? { n: 10, hits: 8 } : { n: 5, hits: 3 });
      await expect(summary).toContainText(`${dayIndex ? 5 : 3} of 5 right on the first try`);
      if (dayIndex) {
        await expect(summary).toContainText(
          "Matching the note · First-try credit rose from an earlier average of 60% to 100% this set.",
        );
        await expect(summary).not.toContainText("80%");
      } else {
        await expect(summary).not.toContainText("earlier average");
      }
    }
  } finally {
    await request("PUT", "/dev/clock", { reset: true });
  }
});
