import { expect, type Locator, type Page, test } from "@playwright/test";
import { waitForDegreeTarget } from "../../../../e2e/support/degree.ts";
import { stack } from "./playwright.config.ts";

async function open(page: Page, family: string, lesson = "U03.L02", quiet = false) {
  await page.routeWebSocket(/.*/, () => {});
  const res = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL, "Content-Type": "application/json" },
    data: { point: `after ${lesson}`, mic: true, practice: false },
  });
  expect(res.ok(), await res.text()).toBe(true);
  if (quiet) {
    const result = await page.request.put(`${stack.apiURL}/api/voice/quiet`, {
      headers: { "X-Oak": "1", Origin: stack.baseURL },
      data: { quiet: true, scope: "today" },
    });
    expect(result.ok()).toBe(true);
  }
  await page.goto(`/practice/fam.deg.${family}`);
  await expect(page.getByTestId("start-set")).toBeFocused({ timeout: 30000 });
}

async function tabTo(page: Page, locator: Locator) {
  for (let i = 0; i < 9; i++) {
    if (await locator.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(locator).toBeFocused();
}

test("the unscored by-ear comparison can be heard, revealed and reset from the keyboard", async ({
  page,
}) => {
  const state = await mic(page);
  await open(page, "fet-major");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  const block = page.getByTestId("degree-anchor");
  const button = (name: RegExp) => block.getByRole("button", { name });
  await expect(button(/Play all/)).toBeFocused();
  await tabTo(page, button(/Try one by ear/));
  await page.keyboard.press("Space");
  await expect(button(/Play again/)).toBeFocused();
  const reveal = button(/Reveal degree/);
  await expect(reveal).toBeDisabled();
  await page.keyboard.press("Tab");
  await expect(button(/Home and target/)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(reveal).toBeEnabled({ timeout: 20000 });
  await tabTo(page, reveal);
  await page.keyboard.press("Enter");
  await expect(block.getByRole("status")).toContainText("You heard");
  await tabTo(page, button(/Try another/));
  await page.keyboard.press("Space");
  await expect(block.getByRole("status")).not.toContainText("You heard");
  await expect(reveal).toBeDisabled();
  await page.keyboard.press("Tab");
  await expect(button(/Back to pairs/)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(button(/Play all/)).toBeFocused();
  expect(await state()).toEqual({ opened: 0, live: false });
  await expect(page.getByTestId("trial-counter")).toHaveCount(0);
});

test("home comparison and immediate degree answers are keyboard accessible", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, "fet-major");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Compare with home" })).toBeFocused();
  await page.keyboard.press("Enter");
  const block = page.getByTestId("degree-anchor");
  const all = block.getByRole("button", { name: /Play all/ });
  await expect(all).toBeFocused();
  const stop = block.getByRole("button", { name: "Stop" });
  await expect(stop).toBeEnabled();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(stop).toBeFocused();
  await page.keyboard.press("Space");
  await expect(stop).toBeDisabled();
  await expect(block.getByRole("status")).toHaveText("Stopped");

  await page.keyboard.press("Tab");
  const pair = block.getByRole("button", { name: "1 to 1", exact: true });
  await expect(pair).toBeFocused();
  await page.keyboard.press("Space");
  await expect(pair).toHaveAttribute("aria-current", "true", { timeout: 20000 });
  await expect(block.getByRole("status")).toHaveText("1 to 1");
  await expect(pair.locator("svg.lucide-volume-2")).toBeVisible();
  await page.keyboard.press("r");
  await expect(pair).not.toHaveAttribute("aria-current", "true");
  await expect(pair.locator("svg.lucide-volume-2")).toHaveCount(0);
  await tabTo(page, block.getByRole("button", { name: "Start the set" }));
  await page.keyboard.press("Enter");
  const pad = page.locator('[data-answer="degree-pad"]');
  const options = pad.getByRole("radio");
  await expect(options.first()).toBeFocused({ timeout: 30000 });
  await expect(pad).toContainText("browse");
  await expect(pad).not.toContainText("check");
  const verdict = page.getByTestId("trial-feedback");
  await page.keyboard.press("ArrowRight");
  await expect(options.nth(1)).toBeFocused();
  await expect(options.nth(1)).toHaveCSS("outline-style", "solid");
  await expect(options.nth(1)).toHaveAttribute("tabindex", "0");
  await expect(pad.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(verdict).toHaveCount(0);
  await waitForDegreeTarget(page);
  await page.keyboard.press("Enter");
  await expect(verdict).toBeVisible();
  await expect(options.nth(1)).toBeChecked();
  await expect(options.nth(1)).toHaveAccessibleDescription(/^(In)?[Cc]orrect$/);
  await expect(options.nth(1).locator("svg")).toBeVisible();
  await expect(pad).not.toContainText("browse");
  await expect(pad).not.toContainText("check");
  if ((await verdict.getAttribute("data-correct")) === "false")
    await expect(options.getByText("answer", { exact: true })).toBeVisible();
  await expect(page.getByTestId("next-trial")).toBeFocused();
  await page.keyboard.press("Alt+r");
  await expect(options.first()).toBeFocused();
  await expect(verdict).toHaveCount(0);
  await expect(pad.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(options.getByText("answer", { exact: true })).toHaveCount(0);
  await waitForDegreeTarget(page);
  await page.keyboard.press("1");
  await expect(options.first()).toBeChecked();
  await expect(verdict).toHaveAttribute("data-practice", "true");
});

test("Find home previews and browsing are distinct from an answer", async ({ page }) => {
  await open(page, "tonic");
  await page.keyboard.press("Enter");
  const radios = page.getByRole("radio");
  await expect(radios.first()).toBeFocused({ timeout: 30000 });
  await page.keyboard.press("ArrowRight");
  await expect(radios.nth(1)).toBeFocused();
  const previews = page.locator("[data-audio-bars]");
  await expect(previews.nth(1)).toBeEnabled({ timeout: 20000 });
  await page.keyboard.press("Shift+Digit2");
  await expect(previews.nth(1)).toHaveAccessibleName(/^Stop /);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(radios.nth(1)).toBeChecked();
  await expect(radios.nth(1)).toHaveAccessibleDescription(/^(In)?[Cc]orrect$/);
  await expect(page.getByTestId("trial-feedback")).toBeVisible();
  await expect(previews.nth(1)).toHaveAccessibleName(/^Play /);
  await page.keyboard.press("Alt+r");
  await expect(radios.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(radios.nth(1)).toBeChecked();
  await expect(page.getByTestId("trial-feedback")).toHaveAttribute("data-practice", "true");
});

async function mic(page: Page, deny = false) {
  await page.addInitScript((deny) => {
    let opened = 0;
    const tracks: MediaStreamTrack[] = [];
    Object.assign(window, {
      micProbe: () => ({ opened, live: tracks.some((t) => t.readyState === "live") }),
    });
    navigator.mediaDevices.getUserMedia = async () => {
      opened++;
      if (deny && opened === 1) throw new DOMException("Permission denied", "NotAllowedError");
      const ctx = new AudioContext();
      const input = ctx.createMediaStreamDestination();
      const source = ctx.createOscillator();
      const gain = ctx.createGain();
      source.frequency.value = 220;
      gain.gain.value = opened === 1 ? 0 : 0.2;
      source.connect(gain).connect(input);
      source.start();
      source.stop(ctx.currentTime + 24);
      source.onended = () => void ctx.close();
      tracks.push(...input.stream.getTracks());
      return input.stream;
    };
  }, deny);
  return () =>
    page.evaluate(() =>
      (window as Window & { micProbe?: () => { opened: number; live: boolean } }).micProbe?.(),
    );
}

for (const family of ["sing", "resolve"])
  test(family, async ({ page }) => {
    const state = await mic(page);
    await open(page, family, "U03.L04");
    await page.keyboard.press("Enter");
    const start = page.getByTestId("drill-start");
    await expect(start).toBeFocused({ timeout: 30000 });
    await expect(page.getByTestId("pitch-lane")).toBeVisible();
    expect(await state()).toEqual({ opened: 0, live: false });
    await page.keyboard.press("Enter");
    await expect.poll(state, { timeout: 20000 }).toEqual({ opened: 1, live: true });
    await expect(page.getByTestId("stage-text")).toContainText(/sing now/i, { timeout: 15000 });
    const verdict = page.getByTestId("trial-feedback");
    await expect(verdict).toBeVisible({ timeout: 24000 });
    const next = page.getByTestId("next-trial");
    await expect(next).toBeFocused();
    await expect.poll(state).toEqual({ opened: 1, live: false });
    const advice = page.getByText(/Oak heard no voice/);
    await expect(advice).toBeVisible();
    await page.keyboard.press("Alt+r");
    await expect(start).toBeFocused();
    await expect(verdict).toHaveCount(0);
    await page.keyboard.press("Shift+s");
    await expect(verdict).toContainText("Skipped");
    await expect(advice).toHaveCount(0);
    expect(await state()).toEqual({ opened: 1, live: false });
    await expect(next).toBeFocused();
  });

test("a failed microphone request is retryable and skipping during capture stops the input", async ({
  page,
}) => {
  const state = await mic(page, true);
  await open(page, "sing");
  await page.keyboard.press("Enter");
  const start = page.getByTestId("drill-start");
  await expect(start).toBeFocused({ timeout: 30000 });
  await page.keyboard.press("Enter");
  await expect(page.getByText("The microphone is not available")).toBeVisible({ timeout: 19000 });
  expect(await state()).toEqual({ opened: 1, live: false });
  await expect(page.getByTestId("trial-feedback")).toHaveCount(0);
  await page.keyboard.press("Alt+r");

  await expect.poll(state, { timeout: 20000 }).toEqual({ opened: 2, live: true });
  await expect(page.getByText("The microphone is not available")).toHaveCount(0);
  await page.keyboard.press("Shift+s");
  await expect(page.getByTestId("trial-feedback")).toContainText("Skipped");
  await expect.poll(state).toEqual({ opened: 2, live: false });
  await expect(page.getByTestId("next-trial")).toBeFocused();
});

test("arrow keys still select answers on pads with a separate Check step", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/dev/gallery.html?state=idle&pin=1");
  await page.locator("main[data-ready='1']").waitFor({ timeout: 30000 });
  for (const widget of ["choice", "degree-pad"]) {
    const frame = page.locator(`[data-live="${widget}"]`);
    const radios = frame.getByRole("radio");
    await radios.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(radios.nth(1)).toBeFocused();
    await expect(radios.nth(1)).toBeChecked();
    await expect(frame.locator("[data-feedback]")).toHaveAttribute("data-feedback", "idle");
    await page.keyboard.press("Enter");
    await expect(frame.locator("[data-feedback]")).not.toHaveAttribute("data-feedback", "idle");
  }
});

for (const quietMode of [false, true])
  test(`guided resolution with ${quietMode ? "quiet mode" : "a sung follow-up"}`, async ({ page }) => {
    const state = await mic(page);
    await open(page, "fet-major", "U03.L04", quietMode);
    await page.keyboard.press("Enter");
    const next = page.getByTestId("next-trial");
    const first = page.locator("[data-degree]").first();
    for (let i = 0; i < 8; i++) {
      await expect(first).toBeFocused({ timeout: 20000 });
      await waitForDegreeTarget(page);
      await page.keyboard.press("Space");
      await expect(next).toBeFocused();
      if ((await next.textContent())?.includes(quietMode ? "Hear it home" : "Sing it home")) {
        await page.keyboard.press("Enter");
        if (quietMode) {
          const quiet = page.getByTestId("quiet-resolution");
          await expect(quiet.getByRole("button")).toBeFocused({ timeout: 20000 });
          await page.keyboard.press("Space");
          await expect(quiet).toHaveCount(0);
          await expect(page.getByTestId("trial-feedback")).toContainText(/in your head/);
          await expect(next).toBeFocused();
          expect(await state()).toEqual({ opened: 0, live: false });
        } else {
          await expect.poll(state, { timeout: 15000 }).toEqual({ opened: 1, live: true });
          await expect(page.getByTestId("pitch-lane")).toBeVisible();
          await page.keyboard.press("Shift+s");
          await expect.poll(state).toEqual({ opened: 1, live: false });
          await expect(page.getByTestId("trial-feedback")).toContainText("Singing skipped");
          await expect(next).toBeFocused();
        }
        return;
      }
      await page.keyboard.press("Enter");
    }
    throw new Error("No guided resolution in the set");
  });

test("degrees and n keeps number entry separate from immediate pad answers", async ({ page }) => {
  await open(page, "index");
  await page.keyboard.press("Enter");
  const frame = page.locator("[data-answer]");
  await expect(frame).toBeVisible({ timeout: 20000 });
  const typed = frame.locator("input");
  const isNumber = await typed.isVisible();
  if (isNumber) {
    await expect(typed).toBeFocused();
    await page.keyboard.press("2");
    await expect(typed).toHaveValue("2");
    await expect(page.getByTestId("trial-feedback")).toHaveCount(0);
    await expect(page.getByTestId("check-answer")).toBeEnabled();
    await page.keyboard.press("Enter");
  } else {
    const radio = frame.getByRole("radio").first();
    await expect(radio).toBeFocused();
    await page.keyboard.press("Space");
  }
  await expect(page.getByTestId("next-trial")).toBeFocused();
  await page.keyboard.press("Alt+r");
  await expect(page.getByTestId("trial-feedback")).toHaveCount(0);
  if (isNumber) await expect(typed).toHaveValue("");
  else await expect(frame.getByRole("radio", { checked: true })).toHaveCount(0);
});
