import { expect, type Page, test } from "@playwright/test";
import { noHmr, patchProfile, resetData } from "./helpers.ts";
import { stack } from "./playwright.config.ts";

// Only the input is synthetic. The mic graph, worklet, grading and calibration request are the app's.
async function firstNote(page: Page, notes: (number | null)[]) {
  await noHmr(page);
  await page.addInitScript((pitches) => {
    let opens = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      const midi = pitches[opens++];
      document.documentElement.dataset.micOpens = String(opens);
      const ctx = new AudioContext();
      const mic = ctx.createMediaStreamDestination();
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = 440 * 2 ** (((midi ?? 60) - 69) / 12);
      gain.gain.value = midi == null ? 0 : 0.15;
      tone.connect(gain).connect(mic);
      tone.start();
      tone.stop(ctx.currentTime + 1.5);
      tone.onended = () => void ctx.close();
      return mic.stream;
    };
  }, notes);
  await page.goto("/settings/voice/setup?part=first-sing");
  await page.getByTestId("first-sing-start").click();
}

test.beforeEach(async ({ request }) => {
  await resetData(request, stack.apiURL);
  await patchProfile(request, stack.apiURL, {
    inputKind: "builtin",
    outputKind: "wired",
    comfortLowMidi: 54,
    comfortHighMidi: 66,
    noiseFloorDb: -60,
  });
});

async function finishHeldNote(page: Page) {
  await expect(page.getByTestId("first-sing-status")).toHaveText("Hold it steady…", { timeout: 10_000 });
  // Hold through the detector's 600 ms window before ending the take.
  await page.waitForTimeout(700);
  await page.getByTestId("take-stop").click();
}

test("silence and steady misses get distinct feedback in either direction", async ({ page }) => {
  await firstNote(page, [null, 67, 50]);
  await expect(page.getByTestId("first-sing-status")).toHaveText("Now sing it back.", { timeout: 10_000 });
  await page.getByTestId("take-stop").click({ timeout: 10_000 });
  await expect(page.getByText("No steady note yet")).toBeVisible();
  for (const [note, direction] of [
    ["G", "up"],
    ["D", "down"],
  ]) {
    await page.getByTestId("result-retry").click();
    await finishHeldNote(page);
    await expect(page.getByText(`Oak heard a steady ${note}.`)).toBeVisible();
    await expect(page.getByTestId("first-sing-result")).toContainText(`slide ${direction}`);
    await expect(page.getByText("No steady note yet")).toHaveCount(0);
    await expect(page.getByTestId("result-continue")).toBeDisabled();
  }
});

test("retry saves the accepted octave without another take, then misses are practice", async ({ page }) => {
  const saves: unknown[] = [];
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/profile/calibration", async (route) => {
    saves.push(route.request().postDataJSON());
    if (saves.length === 1) {
      await pending;
      return route.fulfill({ status: 503, json: { message: "Unavailable" } });
    }
    await route.continue();
  });
  await firstNote(page, [72, 55]);
  await finishHeldNote(page);
  const next = page.getByTestId("result-continue");
  const retry = page.getByTestId("result-retry");
  try {
    await expect(page.getByTestId("part-running")).toContainText("Saving…");
    await expect(next).toHaveCount(0);
    await expect(retry).toHaveCount(0);
  } finally {
    release();
  }
  await expect(page.getByTestId("first-sing-unsaved")).toBeVisible();
  await expect(page.getByTestId("first-sing-result")).toHaveCount(0);
  await expect(next).toBeDisabled();
  await expect(retry).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(next).toBeFocused();
  await expect(next).toBeEnabled();
  await expect(page.locator("html")).toHaveAttribute("data-mic-opens", "1");
  await expect(page.getByTestId("first-sing-takes").locator("li")).toHaveCount(1);
  expect(saves).toHaveLength(2);
  expect(saves[1]).toEqual(saves[0]);
  await retry.click();
  await finishHeldNote(page);
  await expect(page.getByTestId("first-sing-result")).toContainText("Your earlier note still counts.");
  await expect(page.getByTestId("first-sing-takes")).toContainText("Try 2 · practice");
  await expect(next).toBeEnabled();
  expect(saves).toHaveLength(2);
});
