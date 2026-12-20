// A whole day's session with a keyboard and reduced motion in Bark. Setup
// is optional. The first exercise is to hold a note through a piano rest.
// Check the visible focus ring, the keyboard path to sound settings, and
// the handoff from each listening comparison to Continue. Self-check the
// first sung note, change the last piano note in Sketch 002, play it, save
// the edit and finish the Coda.
import { expect, type Page, test } from "@playwright/test";
import { useUiPrefs } from "../support/ui.ts";
import { noHmr, openToday, resetClock, reviewMic, seed, shootAll, watch } from "./support.ts";
import { chooseByNumber } from "./w4-support.ts";

test.use({
  launchOptions: { args: reviewMic("hold-c4.wav") },
  permissions: ["microphone"],
  reducedMotion: "reduce",
});

const active = (page: Page) =>
  page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null;
    if (!e || e === document.body) return { id: "body", text: "", ring: false };
    const cs = getComputedStyle(e);
    const ring =
      (cs.outlineStyle !== "none" && Number.parseFloat(cs.outlineWidth) > 0) ||
      (cs.boxShadow !== "none" && cs.boxShadow !== "");
    return {
      id: e.dataset.testid ?? (e.hasAttribute("data-option") ? "option" : ""),
      text: (e.textContent || e.getAttribute("aria-label") || "").trim(),
      ring,
    };
  });

/** Tab forward until the focused control matches; asserts it shows a focus ring. */
async function tabTo(page: Page, match: { id?: string; text?: RegExp }, max = 40): Promise<void> {
  // The screen may already have put focus on it (the Coda focuses "Done for today"): check before tabbing away.
  for (let i = -1; i < max; i++) {
    if (i >= 0) await page.keyboard.press("Tab");
    else await page.waitForTimeout(600);
    const a = await active(page);
    if ((match.id && a.id === match.id) || match.text?.test(a.text)) {
      expect(a.ring, `focus ring on ${a.id || a.text}`).toBe(true);
      return;
    }
  }
  throw new Error(`Tab never reached ${match.id ?? match.text}`);
}

async function press(page: Page, match: { id?: string; text?: RegExp }, key = "Enter"): Promise<void> {
  await tabTo(page, match);
  await page.keyboard.press(key);
}

async function onStep(page: Page, id: string) {
  await expect(page.getByTestId("lesson-step")).toHaveAttribute("data-step", id, { timeout: 30_000 });
}

test("a whole session from the keyboard, with reduced motion", async ({ page, request }) => {
  await resetClock(request);
  await seed(request, "onboarded");
  await noHmr(page);
  await useUiPrefs(page, { theme: "bark", motion: "system" });
  const problems = watch(page);
  await openToday(page);
  await press(page, { id: "start-session" });

  // Setup is optional. Its disclosure and links must be reachable without leaving the lesson.
  await onStep(page, "S1");
  await press(page, { text: /^Sound and microphone settings$/ });
  await tabTo(page, { text: /^headphones and timing$/ });
  await expect(page.getByRole("link", { name: "voice and microphone" })).toHaveAttribute(
    "href",
    "/settings/voice",
  );
  await page.keyboard.press("Shift+Tab");
  await expect.poll(async () => (await active(page)).text).toBe("Sound and microphone settings");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "headphones and timing" })).toBeHidden();

  // Play the entire piano loop before going on. For each new phrase,
  // answer by the number on screen and let the verdict hand focus to Continue.
  const play = page.getByTestId("play-toggle");
  const onward = page.getByTestId("continue");
  for (const [listen, compare, choice] of [
    ["S1", "S2", "second"],
    ["S3", "S4", "up"],
  ] as const) {
    await onStep(page, listen);
    await expect(page.locator("[data-setup-part]")).toHaveCount(0);
    await press(page, { id: "play-toggle" });
    await expect(play).toHaveAttribute("aria-pressed", "true");
    await expect(onward).toHaveText(/Continue/, { timeout: 20_000 });
    await press(page, { id: "play-toggle" });
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await press(page, { id: "continue" });
    await onStep(page, compare);
    await press(page, { id: "play-stimulus" });
    await expect(page.getByTestId("play-stimulus")).toHaveText("Play again", { timeout: 20_000 });
    await tabTo(page, { id: "option" });
    await chooseByNumber(page, choice);
    await press(page, { id: "check" });
    await expect(page.getByTestId("step-feedback")).toHaveAttribute("data-status", "pass");
    await expect(onward).toBeFocused();
    await press(page, { id: "continue" });
  }

  // Self-check without a microphone. A complete listen enables the choice.
  await onStep(page, "S5");
  await expect(page.getByTestId("sing-phase")).toContainText("One note", { timeout: 20_000 });
  await press(page, { text: /^Can't sing now$/ });
  const heard = page.getByRole("button", { name: "I heard it" });
  await expect(heard).toBeDisabled();
  await press(page, { id: "quiet-play" });
  await expect(heard).toBeEnabled({ timeout: 20_000 });
  await press(page, { text: /^I heard it$/ });
  await expect(page.getByText(/^Noted\./)).toBeVisible();
  await press(page, { id: "continue" });

  // Edit the last note, hear the return, stop and save the changed sketch.
  await onStep(page, "S6");
  await press(page, { text: /^Select last note$/ });
  const code = page.locator(".cm-content").first();
  await expect(code).toBeFocused();
  await page.keyboard.insertText("7");
  await expect(code).toContainText("[7 ~ ~ ~]");
  await page.keyboard.press("Escape");
  await shootAll(page, "keyboard-make");
  await press(page, { id: "play-toggle" });
  await expect(play).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("bar-counter")).toHaveText(/4\.[1-4] \/ 4/, { timeout: 20_000 });
  await press(page, { id: "play-toggle" });
  await expect(play).toHaveAttribute("aria-pressed", "false");
  await press(page, { id: "save-sketch" });

  // The Coda: past the toolbox moment, then Done for today.
  await expect(page).toHaveURL(/\/session\/coda$/, { timeout: 60_000 });
  const moment = page.getByTestId("coda-unlock-moment");
  await expect(moment.or(page.getByTestId("done-for-today")).first()).toBeVisible({ timeout: 30_000 });
  if (await moment.isVisible()) await press(page, { text: /See the rest of today/ });
  // The session closes first ("Closing the session…"); Done for today appears when it has.
  await expect(page.getByTestId("done-for-today")).toBeVisible({ timeout: 30_000 });
  await press(page, { id: "done-for-today" });
  await expect(page.getByTestId("today-card")).toHaveAttribute("data-state", "done");
  expect(problems).toEqual([]);
});
