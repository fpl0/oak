import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { trialSeed } from "../../../../packages/drills/src/rng.ts";
import { stack } from "./playwright.config.ts";

type Probe = { __oakStrudel: OakStrudel; peaks: number[]; interrupted: () => boolean };

test("spelling gives a written explanation, then recognizes a retry typed in words", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  const res = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" },
    data: { point: "after U04.L02", mic: true, practice: false },
  });
  expect(res.ok(), await res.text()).toBe(true);
  // Ask for a major rather than a perfect interval, leaving the server's real set id intact.
  await page.route("**/api/drills/sessions", async (route) => {
    const response = await route.fetch();
    const offset = 1 - trialSeed("fam.int.spell", (await response.json()).setId, 0);
    await page.evaluate((seed) => {
      Object.assign(globalThis, { __oakDrillForce: { 0: { category: "above-pm", level: 1, seed } } });
    }, offset);
    await route.fulfill({ response });
  });
  await page.goto("/practice/fam.int.spell");
  await expect(page.getByTestId("start-set")).toBeFocused({ timeout: 30000 });
  await expect(page.getByRole("main")).not.toContainText("above-pm");
  await page.keyboard.press("Enter");
  const box = page.getByTestId("drill-runner").getByRole("textbox");
  const feedback = page.getByTestId("trial-feedback");
  const hear = page.getByRole("button", { name: /Hear minor then major/ });
  const stop = page.getByRole("button", { name: /Stop comparison/ });
  await expect(box).toBeFocused({ timeout: 30000 });
  await expect(feedback).toHaveCount(0);
  await expect(hear).toHaveCount(0);
  // A double sharp is outside the introductory set.
  await page.keyboard.type("C##");
  await page.keyboard.press("Enter");
  await expect(feedback).toHaveAttribute("data-correct", "false");
  await expect(hear).toHaveCount(0);
  await expect(feedback).toContainText(/Count up .* letters.*half step/);
  await expect(feedback).not.toContainText(/marked notes|Hear it|above-pm/);
  const match = /giving ([A-G])([♯♭]?)\./.exec((await feedback.textContent()) ?? "");
  if (!match?.[1]) throw new Error("Missing spelling after the first answer");
  const sign = match[2] === "♯" ? "sharp" : match[2] === "♭" ? "flat" : "natural";
  await page.getByRole("button", { name: /Try again/ }).click();
  await expect(box).toBeFocused();
  await expect(feedback).toHaveCount(0);
  await page.keyboard.type(`${match[1].toLowerCase()} ${sign}`);
  await page.keyboard.press("Enter");
  await expect(feedback).toHaveAttribute("data-correct", "true");
  await expect(feedback).toHaveAttribute("data-practice", "true");
  await expect(feedback).toContainText("half step");
  await expect(hear).toBeVisible();
  await expect(page.getByTestId("stage-text")).toContainText(/minor.*half step.*major.*half steps/);
  await page.evaluate(() => {
    const probe = globalThis as unknown as Probe;
    const oak = probe.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      const handle = play(plan, opts);
      probe.interrupted = () => handle.interrupted === true;
      probe.peaks = plan.events.map(() => 0);
      const timer = window.setInterval(() => {
        const time = oak.ctx.currentTime - handle.startTime;
        plan.events.forEach(({ at, dur }, i) => {
          if (at + 0.02 < time && time < at + dur)
            probe.peaks[i] = Math.max(probe.peaks[i] ?? 0, oak.master.level().rms);
        });
      }, 12);
      void handle.done.then(() => window.clearInterval(timer));
      return handle;
    };
  });
  let writes = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/trials")) writes++;
  });
  await page.keyboard.press("a");
  await expect(stop).toBeVisible();
  await expect(hear).toBeVisible({ timeout: 10000 });
  const peaks = await page.evaluate(() => (globalThis as unknown as Probe).peaks);
  expect(peaks).toHaveLength(4);
  expect(Math.min(...peaks)).toBeGreaterThan(0.001);
  const rms = () => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms);
  const interrupted = () => page.evaluate(() => (globalThis as unknown as Probe).interrupted());
  expect(await interrupted()).toBe(false);
  await page.keyboard.press("a");
  await expect.poll(rms, { intervals: [20] }).toBeGreaterThan(0.001);
  await stop.click();
  await expect.poll(interrupted).toBe(true);
  await expect.poll(rms).toBeLessThan(0.0001);
  await hear.click();
  await expect.poll(rms, { intervals: [20] }).toBeGreaterThan(0.001);
  expect(writes).toBe(0);
  await page.getByTestId("next-trial").click();
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 2");
  await expect.poll(interrupted).toBe(true);
  await expect.poll(rms).toBeLessThan(0.0001);
  await expect(stop).toHaveCount(0);
  await expect(feedback).toHaveCount(0);
  const prompt = await page.getByTestId("trial-prompt").textContent();
  if (!prompt) throw new Error("Missing spelling prompt");
  await page.reload();
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 2", { timeout: 30000 });
  await expect(page.getByTestId("trial-prompt")).toHaveText(prompt);
  await page.getByRole("button", { name: "Show me" }).click();
  await expect(hear).toHaveCount(0);
  await expect(feedback).toContainText("half step");
  await expect(feedback).not.toContainText(/Hear it|your pitch|your letter/i);
});
