import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { waitForDegreeTarget } from "../../../../e2e/support/degree.ts";
import { stack } from "./playwright.config.ts";

interface Play {
  at: number;
  length: number;
  onsets: number[];
  ended?: number;
}
interface Monitor {
  __oakStrudel: OakStrudel;
  plays: Play[];
  levels: { time: number; peak: number; singing: boolean; live: boolean }[];
  input?: MediaStream;
  laneLabels?: Set<string>;
}

async function prepare(page: Page, level: number, family: string) {
  const resolution = family === "fam.deg.fet-major";
  const headers = { "X-Oak": "1", Origin: stack.baseURL };
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, { headers, data: { point: "fresh" } });
  expect(seed.ok()).toBe(true);
  const profile = await page.request.put(`${stack.apiURL}/api/profile`, {
    headers,
    data: { inputKind: "builtin", outputKind: "wired", noiseFloorDb: -60, quiet: false },
  });
  expect(profile.ok()).toBe(true);
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await page.addInitScript(
    ({ level, resolution }) => {
      Object.assign(window, {
        __oakDrillOpenAll: true,
        __oakDrillForce: { 0: { level, ...(resolution && { category: "deg.4", sung: true }) } },
      });
      // Real Web Audio and pitch analysis, synthetic input independent of the output under test.
      navigator.mediaDevices.getUserMedia = async () => {
        const ctx = new AudioContext();
        const input = ctx.createMediaStreamDestination();
        const tone = ctx.createOscillator();
        tone.frequency.value = 196;
        const gain = ctx.createGain();
        gain.gain.value = 0.1;
        tone.connect(gain).connect(input);
        tone.start();
        tone.stop(ctx.currentTime + 24);
        tone.onended = () => void ctx.close();
        (globalThis as unknown as Monitor).input = input.stream;
        return input.stream;
      };
    },
    { level, resolution },
  );
  await page.goto(`/practice/${family}`);
  await page.getByRole("spinbutton", { name: "Start at level" }).fill(String(level), { timeout: 60_000 });
  await page.getByTestId("start-set").click();
  if (resolution) {
    await expect(page.getByRole("group", { name: /Your answer/ })).toBeVisible({ timeout: 50_000 });
    await waitForDegreeTarget(page);
    await page.keyboard.press("1");
    await expect(page.getByTestId("next-trial")).toContainText("Sing it home");
  } else {
    await expect(page.getByTestId("drill-start")).toBeVisible({ timeout: 50_000 });
    if (family !== "fam.pit.match")
      await expect(page.getByTestId("stage-text")).toContainText("one quiet beat");
  }
  await page.evaluate(() => {
    const w = globalThis as unknown as Monitor;
    const oak = w.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    w.plays = [];
    w.levels = [];
    oak.playEvents = (plan, opts) => {
      const handle = play(plan, opts);
      const event: Play = {
        at: handle.startTime,
        length: plan.durationSec,
        onsets: [...new Set(plan.events.map((e) => e.at))],
      };
      w.plays.push(event);
      void handle.done.then(() => {
        event.ended = oak.ctx.currentTime;
      });
      return handle;
    };
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 1024;
    oak.master.analyser.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const poll = setInterval(() => {
      meter.getFloatTimeDomainData(samples);
      const stage = document.querySelector('[data-testid="stage-text"]')?.textContent ?? "";
      w.levels.push({
        time: oak.ctx.currentTime,
        peak: samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0),
        singing: /sing now/i.test(stage),
        live: w.input?.active ?? false,
      });
    }, 10);
    setTimeout(() => clearInterval(poll), 30_000);
  });
}

async function start(page: Page, level: number, family = "fam.pit.match") {
  const resolution = family === "fam.deg.fet-major";
  await prepare(page, level, family);
  if (family === "fam.mel.echo" && level === 1)
    await expect(page.getByTestId("sing-needle")).toContainText("Target");
  await page.getByTestId(resolution ? "next-trial" : "drill-start").click();
  if (!resolution && family !== "fam.pit.match")
    await expect(page.getByTestId("stage-text")).toContainText(/listen.*one quiet beat/i, {
      timeout: 18_000,
    });
  await expect(page.getByTestId("stage-text")).toContainText(/sing now/i, { timeout: 18_000 });
  await expect(page.getByTestId("stage-text")).not.toContainText(/sing now/i, { timeout: 12_000 });
  await expect(page.getByTestId("next-trial")).toContainText("Next trial", { timeout: 12_000 });
}

for (const family of ["fam.mel.echo", "fam.int.sing"]) {
  test(`${family} needs the complete model before recording, even after a silent start`, async ({ page }) => {
    await prepare(page, 2, family);
    await page.evaluate(() => {
      const oak = (globalThis as unknown as Monitor).__oakStrudel;
      const original = oak.preload.bind(oak);
      oak.preload = async (spec) => {
        oak.preload = original;
        return { ...(await original(spec)), missing: ["piano"] };
      };
    });
    const retry = page.getByRole("button", { name: /Retry sound/ });
    await page.getByTestId("drill-start").click();
    await expect(retry).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId("stage-text")).toContainText(
      family === "fam.mel.echo" ? /melody.*No replay used/ : /starting note.*No replay used/,
    );
    const state = () =>
      page.evaluate(() => {
        const { plays, input } = globalThis as unknown as Monitor;
        return [plays.length, input?.active ?? false];
      });
    expect(await state()).toEqual([0, false]);
    await retry.click();
    await expect.poll(state).toEqual([1, true]);
    await page.evaluate(() => (globalThis as unknown as Monitor).__oakStrudel.stopAll());
    await expect(retry).toBeVisible();
    expect(await state()).toEqual([1, false]);
    await expect(page.getByTestId("trial-feedback")).toHaveCount(0);
    await page.keyboard.press("r");
    await expect.poll(state).toEqual([2, true]);
    await expect(page.getByTestId("stage-text")).toContainText(/sing now/i, { timeout: 18000 });
    await expect(page.getByTestId("trial-feedback")).toBeVisible({ timeout: 12000 });
    expect(await state()).toEqual([2, false]);
  });
}

for (const level of [1, 2, 3]) {
  test(`sung interval level ${level} keeps the second pitch private until review`, async ({ page }) => {
    await page.addInitScript(() => {
      const labels = new Set<string>();
      (globalThis as unknown as Monitor).laneLabels = labels;
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...params) {
        if (this.canvas.dataset.testid === "pitch-lane") labels.add(text);
        draw.call(this, text, ...params);
      };
    });
    await prepare(page, level, "fam.int.sing");
    const lane = page.getByTestId("sing-needle");
    const pair = page.getByRole("button", { name: /Hear both notes/ });
    await expect(lane).not.toContainText("Target");
    await expect(lane).toContainText(level === 1 ? /guide/i : /by ear/);
    await expect(pair).toHaveCount(0);
    await page.keyboard.press("a");
    await page.getByTestId("drill-start").click();
    await expect(page.getByTestId("stage-text")).toContainText(/sing now/i, { timeout: 10000 });
    await expect(lane).not.toContainText("Target");
    if (level > 1) await expect(lane).not.toContainText("You are");
    else await expect(lane).toContainText("You are", { timeout: 1800 });
    expect(
      await page.evaluate(() => Array.from((globalThis as unknown as Monitor).laneLabels ?? [])),
    ).toEqual([level === 1 ? "Pitch guide" : "Note 1"]);
    await expect(page.getByTestId("trial-feedback")).toBeVisible({ timeout: 10000 });
    await expect(lane).toContainText("Target");
    await expect(page.getByRole("button", { name: /Hear the starting note/ })).toBeVisible();
    const before = await measurements(page);
    expect(before.attacks).toHaveLength(1);
    expect(before.attacks[0]).toHaveLength(1);
    expect(before.attacks[0]?.[0]).toBeGreaterThan(0.001);
    expect(before.inCapture).toBeLessThan(0.001);
    expect(before.micClosed).toBe(true);
    await pair.click();
    await expect
      .poll(async () => (await measurements(page)).attacks[1]?.[1] ?? 0, { timeout: 5500 })
      .toBeGreaterThan(0.001);
    expect((await measurements(page)).attacks[1]?.[0]).toBeGreaterThan(0.001);
  });
}

test("an advanced echo gives the entry beat and timing, revealing pitches only after singing", async ({
  page,
}) => {
  await prepare(page, 4, "fam.mel.echo");
  const lane = page.getByTestId("sing-needle");
  await expect(lane).toContainText("by ear", { timeout: 900 });
  const stage = page.getByTestId("stage-text");
  await expect(stage).toContainText(/\d+ notes.*\d+ BPM/);
  await page.getByTestId("drill-start").click();
  await expect(stage).toContainText(/chords/i);
  await expect(stage).toContainText(/listen to the \d+ notes/i, { timeout: 9000 });
  await expect(lane).not.toContainText("Target");
  // The quiet beat can be shorter than the interval between assertion retries.
  await page.waitForFunction(
    () => /sing next/i.test(document.querySelector('[data-testid="stage-text"]')?.textContent ?? ""),
    undefined,
    { timeout: 9000 },
  );
  await expect(stage).toContainText(/sing now/i);
  await expect(lane).not.toContainText("Target");
  await expect(page.getByTestId("trial-feedback")).toBeVisible({ timeout: 12000 });
  await expect(lane).toContainText("Target");
  const result = await measurements(page);
  expect(Math.min(...(result.attacks[0] ?? []))).toBeGreaterThan(0.001);
  expect(result.inCapture).toBeLessThan(0.001);
  expect(result.micClosed).toBe(true);
});

test("Try again and Next can stop a sing-first model after the original take is saved", async ({ page }) => {
  const takes: unknown[] = [];
  page.on("request", (r) => {
    if (r.method() !== "POST" || !r.url().endsWith("/trials")) return;
    for (const trial of r.postDataJSON().trials)
      if (trial.idx === 0 && trial.sungResolution) takes.push(trial.sungResolution);
  });
  await start(page, 3, "fam.deg.fet-major");
  for (const index of [1, 3]) {
    await page.waitForFunction(
      (index) => {
        const { plays, __oakStrudel } = globalThis as unknown as Monitor;
        const model = plays[index];
        return model && __oakStrudel.ctx.currentTime >= model.at + 0.2;
      },
      index,
      { timeout: 15_000 },
    );
    await expect(page.getByTestId("stage-text")).toContainText("The way home");
    if (index === 1) await page.keyboard.press("Alt+KeyR");
    else await page.getByTestId("next-trial").click();
    await expect
      .poll(() =>
        page.evaluate((index) => {
          const model = (globalThis as unknown as Monitor).plays[index];
          return !!model?.ended && model.ended < model.at + model.length;
        }, index),
      )
      .toBe(true);
  }
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 2");
  expect(takes.length).toBeGreaterThanOrEqual(2);
  expect(takes[1]).toEqual(takes[0]);
});

async function measurements(page: Page) {
  return page.evaluate(() => {
    const { plays, levels } = globalThis as unknown as Monitor;
    const first = plays[0];
    const singing = levels.filter((l) => l.singing && l.live);
    const start = singing[0]?.time ?? 0;
    const end = singing.at(-1)?.time ?? 0;
    const peak = (from: number, to: number) =>
      levels.reduce((p, v) => (v.time >= from && v.time < to ? Math.max(p, v.peak) : p), 0);
    if (!first) throw new Error("Missing model playback");
    return {
      attacks: plays.map((p) => p.onsets.map((t) => peak(p.at + t + 0.07, p.at + t + 0.28))),
      beat: first.onsets[1] ?? 0,
      rest: start - (levels.findLast((l) => l.time < start && l.peak > 0.001)?.time ?? 0),
      inCapture: peak(start - 0.2, end - 0.1),
      turnStart: start - first.at,
      turnLength: end - start,
      during: peak(start + 0.08, end - 0.1),
      afterModel: peak(first.at + first.length + 0.09, end - 0.1),
      micClosed: !(globalThis as unknown as Monitor).input?.active,
      replayAfter: (plays[1]?.at ?? 0) - end,
    };
  });
}

for (const level of [1, 2, 3]) {
  test(`Match the note level ${level} keeps the piano in its own time window`, async ({ page }) => {
    await start(page, level);
    const result = await measurements(page);
    const info = `measurement ${JSON.stringify(result)}`;
    expect(result.attacks[0]?.[0], info).toBeGreaterThan(0.001);
    expect(result.micClosed, info).toBe(true);
    expect(result.turnLength, info).toBeGreaterThan(2.4);
    expect(Math.abs(result.turnStart - (level === 1 ? 0 : level === 2 ? 2 : 3)), info).toBeLessThan(0.25);
    if (level === 1) expect(result.during, info).toBeGreaterThan(0.001);
    else expect.soft(result.during, info).toBeLessThan(0.001);
    expect(result.afterModel, info).toBeLessThan(0.001);
  });
}
for (const level of [2, 3]) {
  test(`Sing it home level ${level} plays the whole model on the correct side of the take`, async ({
    page,
  }) => {
    await start(page, level, "fam.deg.fet-major");
    if (level === 3) {
      await page.waitForFunction(
        () => {
          const { plays, __oakStrudel } = globalThis as unknown as Monitor;
          const replay = plays[1];
          return replay && __oakStrudel.ctx.currentTime > replay.at + replay.length;
        },
        undefined,
        { timeout: 8000 },
      );
    }
    const result = await measurements(page);
    const info = `measurement ${JSON.stringify(result)}`;
    expect(result.micClosed, info).toBe(true);
    expect(result.turnLength, info).toBeGreaterThan(1.5);
    expect(result.attacks, info).toHaveLength(level === 3 ? 2 : 1);
    const path = result.attacks.at(-1) ?? [];
    expect(path, info).toHaveLength(4);
    expect(Math.min(...path), info).toBeGreaterThan(0.001);
    if (level === 3) expect(result.replayAfter, info).toBeGreaterThan(0);
    expect(result.during, info).toBeLessThan(0.001);
  });
}

for (const [family, prompt, answer] of [
  ["fam.deg.resolve", "Hear the key and first note", "Hear the whole line"],
  ["fam.deg.sing", "Hear the key again", "Hear the degree"],
  ["fam.mel.echo", "Hear the key and melody", "Hear the melody alone"],
] as const) {
  test(`${family} leaves one quiet beat before singing and replays its original prompt`, async ({ page }) => {
    await start(page, 1, family);
    const result = await measurements(page);
    const info = `measurement ${JSON.stringify(result)}`;
    const heard = result.attacks[0] ?? [];
    if (family === "fam.mel.echo") expect(heard.length, info).toBeGreaterThan(4);
    else {
      const degree = family === "fam.deg.sing";
      expect(heard, info).toHaveLength(degree ? 4 : 5);
      expect(Math.abs(result.turnStart - (degree ? 6 : 8) * result.beat), info).toBeLessThan(0.2);
    }
    expect(Math.min(...heard), info).toBeGreaterThan(0.001);
    expect(Math.abs(result.rest - result.beat), info).toBeLessThan(0.25);
    expect(result.inCapture, info).toBeLessThan(0.001);
    expect(result.turnLength, info).toBeGreaterThan(1.5);
    expect(result.micClosed, info).toBe(true);

    await expect(page.getByRole("button", { name: prompt })).toBeVisible();
    await expect(page.getByRole("button", { name: answer })).toBeVisible();
    await page.keyboard.press("r");
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Monitor).plays.length)).toBe(2);
    await page.keyboard.press("a");
    await expect.poll(() => page.evaluate(() => (globalThis as unknown as Monitor).plays.length)).toBe(3);
    const [startTimes, againTimes, answerTimes] = await page.evaluate(() =>
      (globalThis as unknown as Monitor).plays.map((p) => p.onsets),
    );
    expect(againTimes).toEqual(startTimes);
    if (family === "fam.deg.sing") expect(answerTimes).toHaveLength(1);
    else expect(answerTimes?.length).toBeGreaterThan(1);
  });
}
