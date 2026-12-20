import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

type Clip = { pitches: number[]; sounds: string[]; levels: number[] };
type Probe = { clips: Clip[]; __oakStrudel: OakStrudel };
test("an interval can be revisited by voice, in the original sound and octave", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/settings/about");
  await expect(page.locator("#main")).toBeAttached();
  await page.evaluate(async () => {
    const el = document.createElement("section");
    el.style.cssText = "position:fixed;inset:0;z-index:60;overflow:auto;background:white;padding:12px";
    document.body.append(el);
    const fixture = "/src/lesson/e2e/interval-review.fixture.tsx";
    (await import(/* @vite-ignore */ fixture)).mountIntervalReview(el);
    const lib = "/src/lib/oak.ts";
    const oak: OakStrudel = await (await import(/* @vite-ignore */ lib)).getOak();
    const qa = globalThis as unknown as Probe;
    qa.clips = [];
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 8192;
    oak.master.analyser.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const play = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      const h = play(plan, opts);
      const pitches = plan.events.map((e) => Number(e.value.note));
      const levels = pitches.map(() => 0);
      qa.clips.push({ pitches, sounds: plan.events.map((e) => e.value.s), levels });
      const timer = window.setInterval(() => {
        const now = oak.ctx.currentTime - h.startTime;
        plan.events.forEach((e, i) => {
          if (now - e.at < 0.205 || now - e.at > 0.385) return;
          meter.getFloatTimeDomainData(samples);
          const angle = (2 * Math.PI * 440 * 2 ** ((Number(e.value.note) - 69) / 12)) / oak.ctx.sampleRate;
          let x = 0,
            y = 0;
          samples.forEach((sample, j) => {
            const a = sample * (1 - Math.cos((2 * Math.PI * j) / samples.length));
            x += a * Math.cos(angle * j);
            y += a * Math.sin(angle * j);
          });
          levels[i] = Math.max(levels[i] ?? 0, (2 * Math.hypot(x, y)) / samples.length);
        });
      }, 25);
      void h.done.then(() => clearInterval(timer));
      return h;
    };
  });
  const clips = () => page.evaluate(() => (globalThis as unknown as Probe).clips);
  const lesson = page.getByTestId("ear-after");
  const walk = lesson.getByTestId("hear-interval-walk");
  await walk.click();
  await expect(lesson.getByRole("status")).toHaveText("Lower note");
  await expect(lesson.getByRole("status")).toHaveText("Higher note");
  await walk.click();
  await expect(lesson.getByRole("status")).toHaveText("");
  await expect(lesson).not.toContainText(/7th|octave apart/);
  const review = page.getByTestId("checkpoint-answers");
  await review.getByRole("button", { name: /Review my answers/ }).click();
  const body = review.getByTestId("answer-detail");
  const button = (name: string) => body.getByRole("button", { name, exact: true });
  await expect(body).toContainText("together, a 7th apart");
  await expect(body).toContainText("do an octave apart");
  await page.setViewportSize({ width: 375, height: 720 });
  expect(await review.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  for (const name of ["Hear just the pair", "Lower note down to do", "Higher note down to do"]) {
    await button(name).press("Enter");
    await expect(body.getByRole("button", { name: /^Stop/ })).toBeVisible();
    await expect(button(name)).toBeVisible();
  }
  const [, pair, lower, higher] = await clips();
  if (!pair || !lower || !higher) throw Error("Missing review playback");
  expect(pair.pitches).toHaveLength(2);
  expect([lower.pitches[0], higher.pitches[0]]).toEqual(pair.pitches);
  expect(Number(higher.pitches.at(-1)) - Number(lower.pitches.at(-1))).toBe(12);
  for (const clip of [pair, lower, higher]) {
    expect(new Set(clip.sounds)).toEqual(new Set(["triangle"]));
    expect(Math.min(...clip.levels)).toBeGreaterThan(0.001);
  }
  await button("Hear the key and pair").click();
  await expect.poll(async () => (await clips()).length).toBe(5);
  expect((await clips()).at(-1)?.pitches.length).toBeGreaterThan(2);
  expect((await clips()).at(-1)?.pitches.slice(-2)).toEqual(pair.pitches);
  await review.getByRole("button", { name: /Ascending/ }).click();
  await expect(body).toContainText("a 7th higher");
  await expect(button("First note down to do")).toBeVisible();
  await expect(button("Second note down to do")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms))
    .toBeLessThan(0.001);
});
