import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";

type Probe = { __oakStrudel: OakStrudel; notes: unknown[][] };

test("step-size examples after a verdict play both sizes without recording an original replay", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/e2e/step-hearing.html");
  const controls = page.getByTestId("ear-after");
  const choose = (name: string) => page.getByRole("button", { name, exact: true }).click({ timeout: 40_000 });
  await expect(page.getByTestId("heard")).toHaveText("0", { timeout: 40_000 });
  await expect(controls).toHaveCount(0);
  await choose("checkpoint");
  await expect(controls).toHaveCount(0);
  await choose("fail");
  const compare = controls.getByRole("button", { name: "Half step, then whole step" });
  await expect(compare).toBeVisible();
  await expect(controls.getByRole("button")).toHaveCount(2);
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const play = w.__oakStrudel.playEvents.bind(w.__oakStrudel);
    w.notes = [];
    w.__oakStrudel.playEvents = (plan, opts) => {
      w.notes.push(plan.events.map((e) => e.value.note));
      return play(plan, opts);
    };
  });
  await compare.click();
  const phase = controls.getByRole("status");
  for (const name of ["Half step", "Whole step"]) {
    await expect(phase).toHaveText(name);
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms), {
        intervals: [25],
        timeout: 1000,
      })
      .toBeGreaterThan(0.001);
  }
  await expect(phase).toHaveText("");
  await expect(page.getByTestId("heard")).toHaveText("0");
  await choose("Original pair");
  await expect(page.getByTestId("heard")).toHaveText("1");
  expect(await page.evaluate(() => (globalThis as unknown as Probe).notes)).toEqual([
    [66, 65, 66, 64],
    [66, 64],
  ]);
  await choose("pass");
  await compare.click();
  await expect(phase).toHaveText("Half step");
  await choose("Stop");
  await expect(phase).toHaveText("");
  await choose("unchecked");
  await expect(controls).toHaveCount(0);
});

test("after a wave miss compare the same isolated bass line, charging only the actual target", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/e2e/step-hearing.html?wave");
  const controls = page.getByTestId("ear-after");
  const choose = (name: string) => page.getByRole("button", { name, exact: true }).click({ timeout: 40_000 });
  const heard = page.getByTestId("heard");
  await expect(heard).toHaveText("0", { timeout: 40_000 });
  await expect(controls).toHaveCount(0);
  await choose("checkpoint");
  await expect(controls).toHaveCount(0);
  await choose("fail");
  const compare = controls.getByTestId("hear-compare");
  await expect(compare).toHaveText("Your wave, then target", { timeout: 6000 });
  await expect(controls.getByTestId("hear-alone")).toHaveText("The bass alone");
  await page.evaluate(() => {
    const w = globalThis as unknown as Probe;
    const play = w.__oakStrudel.playEvents.bind(w.__oakStrudel);
    w.notes = [];
    w.__oakStrudel.playEvents = (plan, opts) => {
      w.notes.push(plan.events.map((e) => [e.value.note, e.value.s, e.dur, e.value.gain]));
      return play(plan, opts);
    };
  });
  await choose("Your wave");
  await expect(controls.getByTestId("hear-yours")).toHaveText("Stop");
  await choose("Stop");
  await expect(heard).toHaveText("0");
  await compare.focus();
  await page.keyboard.press("Enter");
  const phase = controls.getByRole("status");
  for (const name of ["Your answer", "Target"]) {
    await expect(phase).toHaveText(name);
    await expect(heard).toHaveText(name === "Target" ? "1" : "0");
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as Probe).__oakStrudel.master.level().rms), {
        intervals: [25],
        timeout: 1200,
      })
      .toBeGreaterThan(0.001);
  }
  const [submitted, sequence] = await page.evaluate(
    () => (globalThis as unknown as Probe).notes as [number, string, number, number][][],
  );
  expect(submitted?.map(([pitch, wave]) => [pitch, wave])).toEqual([
    [53, "sine"],
    [48, "sine"],
  ]);
  expect(sequence).toEqual([
    ...(submitted ?? []),
    ...(submitted ?? []).map(([pitch, , dur, gain]) => [pitch, "sawtooth", dur, gain]),
  ]);
  await choose("unchecked");
  await expect(controls).toHaveCount(0);
  await choose("pass");
  await expect(controls.getByTestId("hear-alone")).toBeVisible();
  await expect(compare).toHaveCount(0);
  await expect(heard).toHaveText("1");
});

test("the first piano degree has finished before the target plays in Yours, then target", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/e2e/step-hearing.html?degree");
  await page.getByRole("button", { name: "fail" }).click({ timeout: 40_000 });
  const compare = page.getByTestId("hear-compare");
  await expect(compare).toHaveText("Yours, then target");
  type DegreeProbe = Probe & {
    take: Promise<{ gap: number; first: number; second: number; retained: boolean }>;
  };
  await page.evaluate(() => {
    const w = globalThis as unknown as DegreeProbe;
    const oak = w.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 1024;
    oak.master.analyser.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const rms = () => {
      meter.getFloatTimeDomainData(samples);
      return Math.sqrt(samples.reduce((sum, n) => sum + n * n, 0) / samples.length);
    };
    w.take = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("No degree comparison")), 6500);
      oak.playEvents = (plan, opts) => {
        oak.playEvents = play;
        const h = play(plan, opts);
        const [one, two] = plan.events;
        if (!one || !two) return h;
        let first = 0,
          second = 0,
          gap = -1;
        const read = () => {
          const t = oak.ctx.currentTime - h.startTime;
          if (t > 0.12 && t < 0.4) first = Math.max(first, rms());
          if (t > two.at - 0.3 && t < two.at - 0.08) gap = Math.max(gap, rms());
          if (t > two.at + 0.12) second = Math.max(second, rms());
          if (t < two.at + 0.42) return setTimeout(read, 12);
          clearTimeout(timeout);
          oak.master.analyser.disconnect(meter);
          resolve({ first, second, gap, retained: two.value.release === undefined });
        };
        read();
        return h;
      };
    });
  });
  await compare.click();
  const levels = await page.evaluate(() => (globalThis as unknown as DegreeProbe).take);
  expect(levels.first).toBeGreaterThan(0.001);
  expect(levels.second).toBeGreaterThan(0.001);
  expect(levels.gap).toBeGreaterThanOrEqual(0);
  expect(levels.gap).toBeLessThan(0.0001);
  expect(levels.retained).toBe(true);
  await expect(page.getByTestId("heard")).toHaveText("1");
});
