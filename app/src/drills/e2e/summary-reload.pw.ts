import type { FamilyId, Session } from "@oak/api";
import { expect, test } from "@playwright/test";
import { DAY, fixtureBootstrap, fixturePlan, fixtureSession, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

for (const scenario of ["finished", "lost", "silent"]) {
  const lostReply = scenario === "lost";
  const silent = scenario === "silent";
  test(
    silent
      ? "silent singing shows missing first tries across summary reloads without changing the grade"
      : lostReply
        ? "reloading after a lost finish response finds the completed repair"
        : "a finished repair waits at its summary across reloads, then advances once",
    async ({ page }) => {
      const trials = silent ? 2 : 4;
      const familyId = (silent ? "fam.deg.resolve" : "fam.pit.compare") as FamilyId;
      if (silent) {
        const headers = { "X-Oak": "1", Origin: stack.baseURL };
        const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
          headers,
          data: { point: "fresh" },
        });
        expect(seed.ok()).toBe(true);
        const profile = await page.request.put(`${stack.apiURL}/api/profile`, {
          headers,
          data: { inputKind: "builtin", outputKind: "wired", noiseFloorDb: -60, quiet: false },
        });
        expect(profile.ok()).toBe(true);
        await page.addInitScript(() => {
          Object.assign(window, { __oakDrillOpenAll: true });
          navigator.mediaDevices.getUserMedia = async () => {
            const ctx = new AudioContext();
            const input = ctx.createMediaStreamDestination();
            const silence = ctx.createConstantSource();
            silence.offset.value = 0;
            silence.connect(input);
            silence.start();
            silence.stop(ctx.currentTime + 24);
            silence.onended = () => void ctx.close();
            return input.stream;
          };
        });
      }
      const plan = fixturePlan();
      plan.warmup.items = [
        warmItem(`${DAY}:w:0`, { kind: "repair", familyId, trials, mic: silent }),
        warmItem(`${DAY}:w:1`, { kind: "listen", familyId: "fam.pit.steps" as FamilyId }),
      ];
      let open: Session | null = null;
      await page.routeWebSocket(/.*/, () => {});
      await page.clock.setFixedTime(Date.parse(`${DAY}T12:00:00Z`));
      await page.route("**/api/bootstrap", (route) =>
        route.fulfill({ json: fixtureBootstrap({ openSession: open }) }),
      );
      await page.route(/\/api\/session\/today(\?.*)?$/, (route) => route.fulfill({ json: plan }));
      await page.route("**/api/session/start", (route) => {
        open = fixtureSession({ id: "ses_summary", tabId: route.request().postDataJSON().tabId });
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
      await page.route("**/api/session/ses_summary/heartbeat", (route) =>
        route.fulfill({ json: { ok: true } }),
      );
      // The host is synthetic. The throwaway server records and grades this drill independently.
      const posts: string[] = [];
      let drillId = "";
      let credit = -1;
      page.on("request", (r) => {
        if (r.method() === "POST" && r.url().includes("/api/drills/sessions")) posts.push(r.url());
      });
      await page.route("**/api/drills/sessions", async (route) => {
        const response = await route.fetch({
          postData: { ...route.request().postDataJSON(), sessionId: null },
        });
        const data = await response.json();
        return route.fulfill({
          response,
          json: { ...data, sessionId: "ses_summary", trialsPlanned: trials },
        });
      });
      await page.route(/\/api\/drills\/sessions\/[^/]+(?:\/finish)?$/, async (route) => {
        const response = await route.fetch();
        const data = await response.json();
        if (route.request().url().endsWith("/finish")) {
          drillId = data.session.id;
          credit = data.meanCredit;
          if (lostReply) return route.abort("connectionreset");
          // A promotion comes only in the finish response. Inject that notice
          // independently of the real credits and answers saved by this test.
          if (!silent)
            data.reviews = [
              {
                cardId: "fam.pit.compare",
                dueAt: data.session.finishedAt,
                scheduledDays: 0,
                rating: null,
                status: "active",
                graduated: true,
                levelChange: "promoted",
                familyState: {
                  familyId: "fam.pit.compare",
                  level: 3,
                  maxOpenLevel: 3,
                  promoDay: DAY,
                  categoryStats: {},
                  confusion: {},
                  blockedRemaining: 0,
                  compositeId: null,
                  graduatedAt: data.session.finishedAt,
                  openCategories: [],
                },
              },
            ];
        }
        return route.fulfill({
          response,
          json: {
            ...data,
            session: { ...data.session, sessionId: "ses_summary", trialsPlanned: trials },
          },
        });
      });
      await page.goto("/");
      await page.getByTestId("start-session").click({ timeout: 60_000 });
      await expect(page.getByTestId("trial-counter")).toBeVisible({ timeout: 60_000 });
      for (let i = 0; i < trials; i++) {
        if (silent) {
          await page.getByTestId("drill-start").click();
          await expect(page.getByTestId("next-trial")).toBeVisible({ timeout: 25_000 });
        } else await page.getByRole("radio").first().click();
        await page.getByTestId("next-trial").click();
      }
      const summary = page.getByTestId("set-summary");
      if (lostReply) await expect(page.getByText(/Your answers are kept/)).toBeVisible();
      else if (silent) {
        await expect(summary).toContainText("Oak couldn’t detect a steady pitch on 2 first tries.");
        await expect(summary).toContainText("0/2");
        expect(credit).toBe(0);
      } else {
        await expect(summary).toContainText(/level 3 of/i);
        await expect(summary).toContainText("Next heard in");
        await expect(summary).not.toContainText("detect a steady pitch");
      }
      const saved = lostReply ? null : await summary.textContent();
      const sent = [...posts];
      expect(posts.filter((p) => p.endsWith("/finish"))).toHaveLength(1);
      for (let i = 0; i < 2; i++) {
        await page.reload();
        await expect(summary.or(page.getByTestId("trial-counter"))).toBeVisible({ timeout: 25_000 });
        expect(posts).toEqual(sent);
        if (saved) await expect(summary).toHaveText(saved);
        await expect(summary).toContainText(`of ${trials} right on the first try`);
        await expect(page.getByRole("button", { name: /^Continue to listening break/ })).toBeFocused();
        await expect(page.getByTestId("session-block")).toContainText("Set 1 of 1");
      }
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("listen-block")).toBeVisible();
      await expect(page.getByTestId("session-block")).toContainText("Listening break");
      const active = await page.evaluate(
        () => JSON.parse(localStorage.getItem("oak.session.active.v1") ?? "{}").state,
      );
      expect(active.warmupIndex).toBe(1);
      expect(await page.evaluate(() => localStorage.getItem("oak.drills.warmup-summary.v1"))).toBeNull();
      expect(active.reports).toEqual([
        expect.objectContaining({
          drillSessionId: drillId,
          warmupItemId: plan.warmup.items[0]?.id,
          meanCredit: credit,
        }),
      ]);
      await page.reload();
      await expect(page.getByTestId("listen-block")).toBeVisible({ timeout: 25_000 });
      expect(posts).toEqual(sent);
    },
  );
}
