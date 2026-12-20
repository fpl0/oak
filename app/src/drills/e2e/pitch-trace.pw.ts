// Only the microphone input is synthetic. The worklet, detection, canvas and practice runner are real.
import { expect, type Page, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";

type PitchProbe = {
  stopTone: () => void;
  liveTrace: boolean;
  liveNeedle: boolean;
  changed: () => boolean;
};
declare global {
  interface Window {
    pitchProbe: PitchProbe;
  }
}

async function prepare(page: Page, level: number) {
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
  await page.addInitScript(() => {
    Object.assign(window, { __oakDrillOpenAll: true });
    let first = true;
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const input = ctx.createMediaStreamDestination();
      const signal = ctx.createOscillator();
      const gain = ctx.createGain();
      signal.frequency.value = 220;
      gain.gain.value = first ? 0.16 : 0;
      first = false;
      signal.connect(gain).connect(input);
      signal.start();
      signal.stop(ctx.currentTime + 12);
      signal.onended = () => void ctx.close();
      window.pitchProbe.stopTone = () => {
        gain.gain.value = 0;
      };
      return input.stream;
    };
  });
  await page.goto("/practice/fam.pit.match");
  const step = page.getByRole("spinbutton", { name: "Start at level" });
  await step.fill(String(level), { timeout: 60_000 });
  await expect(step).toHaveValue(String(level));
  await page.getByTestId("start-set").click();
  await expect(page.getByTestId("drill-start")).toBeVisible({ timeout: 60_000 });
  const live = await page.evaluate(
    () =>
      (window as Window & { __oakDrillTrial?: { params: { liveTrace?: boolean } } }).__oakDrillTrial?.params
        .liveTrace,
  );
  expect(live).toBe(level === 1);
  await watchLane(page);
}

async function watchLane(page: Page) {
  await page.getByTestId("pitch-lane").evaluate(async (canvas: HTMLCanvasElement) => {
    await new Promise(requestAnimationFrame);
    // Sample a strip through the early part of the take, away from the target label. A sung
    // line crosses it even when the tone lies above or below the lane's displayed range.
    const strip = () =>
      canvas.getContext("2d")?.getImageData(Math.floor(canvas.width / 5), 0, 3, canvas.height).data;
    const initial = strip();
    if (!initial) throw new Error("Missing pitch canvas");
    const probe: PitchProbe = {
      stopTone: () => {},
      liveTrace: false,
      liveNeedle: false,
      changed: () => strip()?.some((v, i) => v !== initial[i]) ?? false,
    };
    window.pitchProbe = probe;
    const sample = () => {
      if (
        !canvas.isConnected ||
        window.pitchProbe !== probe ||
        document.querySelector('[data-testid="trial-feedback"]')
      )
        return;
      probe.liveTrace ||= probe.changed();
      probe.liveNeedle ||=
        document.querySelector('[data-testid="sing-needle"]')?.textContent?.includes("You are ") ?? false;
      requestAnimationFrame(sample);
    };
    sample();
  });
}

test("level 1 shows a live line and clears the needle on silence and restart", async ({ page }) => {
  await prepare(page, 1);
  const stage = page.getByTestId("stage-text");
  const needle = page.getByTestId("sing-needle");
  await expect(stage).toContainText(/sing with the note/i);
  await page.getByTestId("drill-start").click();
  await expect(needle).toContainText("You are ", { timeout: 15_000 });
  await expect
    .poll(() => page.evaluate(() => window.pitchProbe.liveTrace), { timeout: 1400, intervals: [50] })
    .toBe(true);
  await page.evaluate(() => window.pitchProbe.stopTone());
  await expect(needle).not.toContainText("You are ", { timeout: 950 });
  await expect(stage).toContainText(/sing now/i);
  await expect(page.getByTestId("trial-feedback")).toBeVisible();
  await page.keyboard.press("Alt+KeyR");
  await expect(page.getByTestId("drill-start")).toBeVisible();
  await watchLane(page);
  await page.getByTestId("drill-start").click();
  await expect(stage).toContainText(/sing now/i);
  await expect(page.getByTestId("trial-feedback")).toBeVisible({ timeout: 10_000 });
  expect(await page.evaluate(() => window.pitchProbe.liveNeedle)).toBe(false);
  expect(await page.evaluate(() => window.pitchProbe.liveTrace)).toBe(false);
});

for (const level of [2, 3, 4]) {
  test(`level ${level} waits until feedback to show the sung line`, async ({ page }) => {
    await prepare(page, level);
    await page.getByTestId("drill-start").click();
    await expect(page.getByTestId("stage-text")).toContainText(/sing now/i, { timeout: 15_000 });
    await expect(page.getByText("Your pitch line appears after you sing.")).toBeVisible();
    await expect(page.getByTestId("trial-feedback")).toBeVisible({ timeout: 10_000 });
    expect(await page.evaluate(() => [window.pitchProbe.liveTrace, window.pitchProbe.liveNeedle])).toEqual([
      false,
      false,
    ]);
    await expect.poll(() => page.evaluate(() => window.pitchProbe.changed())).toBe(true);
  });
}
