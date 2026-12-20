import type { OakStrudel } from "@oak/strudel";
import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("the guided circle follows the example and stays hidden on unaided steps", async ({ page }, info) => {
  await seed(page, "after U03.L06");
  await page.setViewportSize({ width: 1376, height: 900 });
  await page.goto("/learn/U03.L07?step=S3");
  await stepIs(page, "S3");
  const ring = page.getByTestId("circle");
  const current = page.getByTestId("circle-current");
  await expect(ring).toBeVisible({ timeout: 5000 });
  await expect(current).toHaveText("C major");
  await expect(page.getByTestId("feature-moment")).toContainText("Circle");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  const code = await editor.textContent();
  for (const [width, height] of [
    [1376, 900],
    [1024, 768],
    [760, 720],
  ] as const) {
    await page.setViewportSize({ width, height });
    await noOverflow(page);
    await expect(ring).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath(`guide-${width}.png`) });
  }
  await page.setViewportSize({ width: 1376, height: 900 });
  await expect(ring.getByRole("option")).toHaveCount(12);
  const play = page.getByTestId("play-toggle");
  const notes = () =>
    page.evaluate(() => {
      const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      return [0, 1].map((bar) => transport.haps(bar, bar + 1).map((event) => event.value.note));
    });
  await play.click();
  await expect(current).toHaveText("G major");
  await expect(ring.locator("[aria-selected=true]")).toHaveAccessibleName(/G major, 1 sharp/);
  const plan = await notes();
  expect(plan[0]).toHaveLength(4);
  expect(plan[1]).not.toEqual(plan[0]);
  await play.click();
  await expect(current).toHaveText("C major");

  // Going around the ring by keyboard loops only the opening bar. Stop and Esc both restore the plan.
  await ring.focus();
  await ring.press("ArrowLeft");
  await ring.press("Enter");
  const status = page.getByTestId("circle-status");
  await expect(status).toContainText(/bar 1 in F major.*1 flat/);
  await expect(current).toHaveText("F major");
  const level = () =>
    page.evaluate(
      () => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.master.level().rms,
    );
  await expect.poll(level).toBeGreaterThan(0.001);
  const preview = await notes();
  expect(preview[0]).toHaveLength(4);
  expect(preview[0]).not.toEqual(plan[0]);
  expect(preview[1]).toEqual(preview[0]);
  await page.screenshot({ path: info.outputPath("guide-preview.png") });
  await expect(page.getByTestId("circle-use")).toHaveCount(0);
  await expect(play).toHaveAccessibleName(/stop/i);
  await ring.press("Escape");
  await expect(current).toHaveText("C major");
  await expect(page.getByTestId("circle-stop")).toHaveCount(0);
  await ring.getByRole("option", { name: /^C major/ }).click();
  await expect(status).toContainText(/bar 1 in C major/);
  expect(await notes()).toEqual([plan[0], plan[0]]);
  await play.click();
  await expect(page.getByTestId("circle-stop")).toHaveCount(0);
  await ring.getByRole("option", { name: /^F♯ major/ }).click();
  await expect(status).toContainText(/bar 1 in F♯ major.*6 sharps/);
  await expect.poll(level).toBeGreaterThan(0.001);
  await page.keyboard.press("Control+.");
  await expect(page.getByTestId("circle-stop")).toHaveCount(0, { timeout: 2000 });
  await expect(play).toHaveAccessibleName("Play");
  expect(await editor.textContent()).toBe(code);
  for (const step of ["S1", "S6"]) {
    await page.goto(`/learn/U03.L07?step=${step}`);
    await stepIs(page, step);
    await expect(ring).toHaveCount(0);
    await page.keyboard.press("Shift+c");
    await expect(ring).toHaveCount(0);
  }
});

test("switching circle keys just before a downbeat replaces queued notes and the displayed bar", async ({
  page,
}) => {
  await seed(page, "after U03.L06");
  await page.goto("/learn/U03.L07?step=S3");
  await stepIs(page, "S3");
  const ring = page.getByTestId("circle");
  await expect(ring).toBeVisible({ timeout: 5000 });
  // The first visible choice must work, even before inspecting the code or roll.
  const slot = (key: string) => ring.getByRole("option", { name: new RegExp(`^${key} major`) });
  const roll = page.getByTestId("roll-canvas");
  await slot("C").click();
  await expect(page.getByTestId("circle-status")).toContainText("Looping bar 1 in C major");
  await page.getByRole("button", { name: "Notes table", exact: true }).click();
  const notes = page.getByTestId("notes-table").getByRole("button");
  for (const [key, now, old] of [
    ["G", 196, 523.25],
    ["C", 523.25, 196],
    ["F♯", 185, 523.25],
  ] as const) {
    // Switch inside the scheduler's lookahead so the old bar's next piano attack has already been queued.
    const before = await slot(key).evaluate(async (el) => {
      const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      const until = performance.now() + 4000;
      while (transport.audibleCycle() < 0.982 && performance.now() < until)
        await new Promise((r) => setTimeout(r, 5));
      const cycle = transport.audibleCycle();
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      return cycle;
    });
    await expect(page.getByTestId("circle-status")).toContainText(`Looping bar 1 in ${key} major`);
    const levels = await page.evaluate(
      async ({ now, old }) => {
        const { transport, ctx, master } = (globalThis as unknown as { __oakStrudel: OakStrudel })
          .__oakStrudel;
        const meter = ctx.createAnalyser();
        meter.fftSize = 8192;
        // The low piano fundamentals can cancel when the stereo sample is downmixed.
        const split = ctx.createChannelSplitter(2);
        master.analyser.connect(split);
        split.connect(meter, 0);
        const samples = new Float32Array(meter.fftSize);
        const until = performance.now() + 2000;
        while (transport.audibleCycle() < 0.165 && performance.now() < until)
          await new Promise((r) => setTimeout(r, 10));
        meter.getFloatTimeDomainData(samples);
        master.analyser.disconnect(split);
        split.disconnect();
        const magnitude = (hz: number) => {
          let x = 0,
            y = 0;
          for (const [i, sample] of samples.entries()) {
            const a = (2 * Math.PI * hz * i) / ctx.sampleRate;
            const frame = sample * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / samples.length));
            x += Math.cos(a) * frame;
            y += Math.sin(a) * frame;
          }
          return (4 * Math.hypot(x, y)) / samples.length;
        };
        return {
          now: magnitude(now),
          old: magnitude(old),
          notes: transport.haps(0, 1).map((h) => String(h.value.note).replace("#", "♯")),
        };
      },
      { now, old },
    );
    expect(before).toBeGreaterThan(0.97);
    expect(levels.now).toBeGreaterThan(0.005);
    expect(levels.old).toBeLessThan(0.002);
    expect(levels.notes).toHaveLength(4);
    expect(await notes.allTextContents()).toEqual(levels.notes);
    await expect(roll).toHaveAttribute("data-window", "0-1", { timeout: 1000 });
    expect(Number(await page.getByTestId("roll-canvas").getAttribute("data-playhead"))).toBeGreaterThan(0);
    await expect(page.getByTestId("roll-stale")).toHaveCount(0);
  }
  const preview = () =>
    page.evaluate(() => {
      const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      return { cps: transport.cps(), count: transport.haps(0, 1).length };
    });
  const full = await preview();
  await page.getByRole("button", { name: "Practice 100%" }).click();
  await expect.poll(async () => (await preview()).cps).toBeCloseTo(full.cps * 0.85);
  const mute = page.locator(".oak-track-chip").getByRole("button", { name: /^Mute / });
  await mute.click();
  await expect.poll(async () => (await preview()).count).toBe(0);
  await mute.click();
  await expect.poll(async () => (await preview()).count).toBe(4);
  await page.getByTestId("circle-stop").click();
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(
      () => (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel.master.level().rms,
    ),
  ).toBeLessThan(0.0001);
  await expect(notes).toHaveCount(16);
  await expect(roll).toHaveAttribute("data-notes", "16");
  await expect(roll).toHaveAttribute("data-window", "0-4");
});
