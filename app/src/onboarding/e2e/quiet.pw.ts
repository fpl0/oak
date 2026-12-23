// Quiet mode is a first-class path: no mic at all, the range is passed over and recorded as skipped, the first
// note becomes a listening step (never passed over silently), and nothing ever opens the microphone. Every screen
// has the same frame: the header says "Step N of 13 · name", the heading is that name, and the footer holds Back
// at its left and the primary at its right. Then a reload mid-way resumes on the same screen.
import { expect, test } from "@playwright/test";
import { useUiPrefs } from "../../../../e2e/support/ui.ts";
import {
  expectStep,
  fakeMic,
  fromTheReaction,
  noHmr,
  partContinue,
  position,
  reactContinue,
  resetData,
  shootAll,
  throughTheLoop,
  watchErrors,
} from "./helpers.ts";
import { stack } from "./playwright.config.ts";

test.use({ launchOptions: { args: fakeMic("voice.wav") } });
test.beforeEach(async ({ request }) => resetData(request, stack.apiURL));

const H = { "x-oak": "1" };

test("replaying the band keeps only the saved piano note editable", async ({ page, request }) => {
  await noHmr(page);
  await fromTheReaction(page, request, stack.apiURL, 2);
  await page.getByRole("button", { name: "Back: Change one number" }).click();
  await page.getByRole("button", { name: "Back: Your first loop" }).click();
  await page.getByTestId("loop-continue").click({ timeout: 30000 });
  await expectStep(page, "react");
  await page.getByRole("button", { name: "Back: Change one number" }).click();
  await expect(page.locator(".oak-mark-target")).toHaveText("2");
  await page.getByRole("button", { name: "Select the boxed number" }).click();
  await page.keyboard.type("6");
  await expect(page.locator(".oak-mark-target")).toHaveText("6");
  await expect(page.getByRole("textbox", { name: "Strudel code" })).toContainText("drums:");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByTestId("ending-6")).toBeVisible();
});

test("the first tutor question is an editable draft with no automatic send", async ({ page, request }) => {
  await noHmr(page);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/tutor/chat")) sent.push(r.url());
  });
  await fromTheReaction(page, request, stack.apiURL, 6);
  await reactContinue(page).click();
  await page.getByTestId("prefs-continue").click();
  await expectStep(page, "tutor");
  await page.getByTestId("tutor-ask").click();
  const box = page.getByTestId("composer");
  await expect(box).toHaveValue(/I changed the last piano note .* to 6/);
  await expect(box).toBeFocused();
  const question = await box.inputValue();
  await box.fill(`What changed?\n${question}`);
  await page.getByTestId("tutor-ask").click();
  await expect(box).toHaveValue(`What changed?\n${question}`);
  expect(sent).toHaveLength(0);
});

test("all five styles play a preview, and coming back keeps the chosen band", async ({ page, request }) => {
  await noHmr(page);
  const problems = watchErrors(page);
  await fromTheReaction(page, request, stack.apiURL, 6);
  for (const [id, label] of [
    ["ending-4", "Original · 4 G"],
    ["ending-6", "Yours · 6 B"],
  ] as const) {
    await page.getByTestId(id).click();
    await expect(page.getByTestId(id)).toHaveAccessibleName(`Stop ${label}`, { timeout: 15_000 });
    await expect(page.getByTestId(id)).toContainText(label);
  }
  await expect(page.getByTestId("ending-4")).toHaveAttribute("aria-pressed", "false");

  await reactContinue(page).click();
  await expectStep(page, "prefs");
  await expect(page.getByRole("radiogroup", { name: "Style" }).getByRole("radio")).toHaveCount(5);
  for (const style of ["pop", "indie", "jazz-soul", "funk", "electronic"]) {
    const preview = page.getByTestId(`preview-${style}`);
    await preview.click();
    await expect(preview).toHaveText("Stop", { timeout: 15_000 });
    await expect(page.getByRole("button", { name: /^Stop the .* style$/ })).toHaveCount(1);
  }
  await page.getByTestId("flavour-electronic").click();
  await page.getByTestId("prefs-continue").click();
  await expectStep(page, "tutor");
  await page.getByTestId("onb-back").click();
  await expectStep(page, "prefs");
  await expect(page.getByTestId("flavour-electronic")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("preview-electronic")).toHaveText("Hear it");
  expect(problems).toEqual([]);
});

test("one Quiet mode choice saves my preferences and takes me straight to listening on return", async ({
  page,
  request,
}) => {
  await noHmr(page);
  const problems = watchErrors(page);
  await page.addInitScript(() => {
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia = () => {
      sessionStorage.setItem("mic-request", "yes");
      return Promise.reject(Error("no microphone for this test"));
    };
  });
  await fromTheReaction(page, request, stack.apiURL, 6);
  await reactContinue(page).click();
  await expectStep(page, "prefs");
  await page.getByTestId("flavour-electronic").click();
  await page.getByRole("button", { name: "Play in Quiet mode" }).press("Enter");
  await expectStep(page, "first-sing");
  await expect(page.getByTestId("onboarding")).toHaveAttribute("data-quiet", "1");
  const saved = async () => (await request.get(`${stack.apiURL}/api/onboarding`, { headers: H })).json();
  await expect.poll(async () => (await saved()).step).toBe("first-sing");
  const state = await saved();
  expect(state.firstEdit).toBe(6);
  expect([...state.skipped].sort()).toEqual(["headphones", "latency", "range", "tutor"]);
  expect(state.completed).not.toContain("first-sing");
  const profile = await (await request.get(`${stack.apiURL}/api/profile`, { headers: H })).json();
  expect(profile.quiet).toBe(true);
  expect(profile.inputKind).toBe("none");
  await page.reload();
  await expectStep(page, "first-sing");
  await expect(position(page)).toHaveText("Step 6 of 8 · Your first note");
  await page.goto("/");
  await expect(page.getByText("Step 6 of 8: Your first note.")).toBeVisible();
  await page.getByRole("link", { name: "Continue", exact: true }).click();
  await expectStep(page, "first-sing");
  await expect(position(page)).toHaveText("Step 6 of 8 · Your first note");
  await expect(page.getByTestId("onb-back")).toHaveText("Back: Your sound and your week");
  await page.getByTestId("onb-back").click();
  await expectStep(page, "prefs");
  await page.getByTestId("prefs-listen").click();
  await expectStep(page, "first-sing");
  await page.getByTestId("first-sing-start").click();
  await expect(page.getByTestId("first-sing-heard")).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => sessionStorage.getItem("mic-request"))).toBeNull();
  await partContinue(page).click();
  await expectStep(page, "sketch");
  await expect(page.locator(".cm-content")).toBeVisible({ timeout: 30000 });
  expect(problems).toEqual([]);
});

test("Quiet mode: the whole onboarding without a microphone, keyboard only", async ({ page, request }) => {
  await noHmr(page);
  await useUiPrefs(page, { theme: "bark", motion: "off" });
  const problems = watchErrors(page);
  await throughTheLoop(page, 0, { shots: true });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What you changed");
  await expect(page.getByText("0 plays C, the note the loop calls home")).toBeVisible();
  await expect(reactContinue(page)).toBeFocused();
  await page.keyboard.press("Enter");

  await expectStep(page, "prefs");
  await expect(position(page)).toHaveText("Step 5 of 13 · Your sound and your week");
  await shootAll(page, "05-prefs");
  await page.getByTestId("prefs-continue").focus();
  await page.keyboard.press("Enter");

  await expectStep(page, "tutor");
  await expect(page.getByTestId("tutor-ready")).toBeVisible({ timeout: 15_000 });
  await shootAll(page, "06-tutor");
  await page.getByTestId("tutor-continue").focus();
  await page.keyboard.press("Enter");

  // Headphones can be set up later; the rail then reads "skipped" for it.
  await expectStep(page, "headphones");
  await expect(page.getByTestId("lr-play")).toBeFocused();
  await shootAll(page, "07-headphones");
  await page.getByTestId("part-skip").focus();
  await page.keyboard.press("Enter");

  // No mic: "Set up later" is Quiet mode (said on screen), and the mic never opens.
  await expectStep(page, "mic");
  await expect(page.getByTestId("onb-back")).toHaveText("Back: Headphones");
  await expect(page.getByText(/Set up later; you can switch the mic on/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Go back to 7. Headphones (skipped)" })).toBeVisible();
  await shootAll(page, "08-mic-ask");
  await page.getByTestId("mic-quiet").focus();
  await page.keyboard.press("Enter");
  await expectStep(page, "latency");
  await expect(page.getByTestId("onboarding")).toHaveAttribute("data-quiet", "1");
  await expect(position(page)).toHaveText("Step 9 of 12 · Timing");
  await expect(page.getByTestId("onb-back")).toHaveText("Back: Microphone");
  await expect(page.getByTestId("latency-sing")).toHaveCount(0);
  await expect(page.getByText("Singing timing is measured when the mic is on")).toBeVisible();
  await expect(page.getByTestId("tap-start")).toBeFocused();
  await shootAll(page, "09-latency-quiet");
  await page.getByTestId("part-skip").focus();
  await page.keyboard.press("Enter");

  // The first note, as a listening step: hear it, learn its name, go on.
  await expectStep(page, "first-sing");
  await expect(position(page)).toHaveText("Step 10 of 12 · Your first note");
  await expect(page.getByTestId("onb-back")).toHaveText("Back: Timing");
  await page.getByTestId("onb-back").click();
  await expectStep(page, "latency");
  await page.getByTestId("part-skip").click();
  await expectStep(page, "first-sing");
  await expect(page.getByTestId("first-sing-start")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("first-sing-heard")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("You heard C, the home note.")).toBeVisible();
  await expect(partContinue(page)).toBeFocused();
  await shootAll(page, "10-first-note-listening");
  await page.keyboard.press("Enter");

  await expectStep(page, "sketch");
  await expect(page.locator('[data-testid="workbench"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("screen-sketch")).toContainText("In mel, <…> plays one group per bar.");
  await shootAll(page, "11-sketch");
  await page.getByTestId("select-melody").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".cm-content")).toBeFocused();
  await page.keyboard.type("0 ~ 2 ~");
  await expect(page.locator(".cm-content")).toContainText("[0 ~ 2 ~]");
  const unheard = page.getByText("Press Play to hear your version before saving.");
  await expect(unheard).toBeVisible();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(unheard).toBeHidden();
  const compare = page.getByRole("button", { name: "Hear bar 2 before and after" });
  await expect(page.getByText("Which version leaves a gap at the end?")).toBeVisible();
  await compare.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("back-to-back-now")).toContainText("Playing before");
  await expect(page.getByTestId("back-to-back-now")).toContainText("Playing after", { timeout: 10000 });
  await expect(compare).toBeVisible({ timeout: 10000 });
  await expect(page.locator(".cm-content")).toContainText("[0 ~ 2 ~]");
  await page.getByTestId("sketch-save").focus();
  await page.keyboard.press("Enter");
  await expectStep(page, "coda");
  await expect(page.getByTestId("coda-rows")).toContainText(
    "Quiet mode: singing steps become listening steps",
  );
  await expect(page.getByTestId("coda-rows")).toContainText("Heard: that note is home");
  await expect(page.getByTestId("coda-done")).toBeFocused();
  await shootAll(page, "12-coda");
  await page.getByTestId("onb-back").focus();
  await page.keyboard.press("Enter");
  await expectStep(page, "sketch");
  await expect(page.locator(".cm-content")).toContainText("[0 ~ 2 ~]");
  await page.getByTestId("sketch-save").focus();
  await page.keyboard.press("Enter");
  await expectStep(page, "coda");
  await expect(page.getByTestId("coda-done")).toBeFocused();
  await page.getByRole("button", { name: "Finish and open Sketch 001 in Studio" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/studio\/[^/]+$/, { timeout: 15_000 });
  await expect(page.locator(".cm-content")).toContainText("[0 ~ 2 ~]", { timeout: 30000 });
  await expect(page.getByRole("button", { name: /Microphone is live/ })).toHaveCount(0);

  const profile = await (await request.get(`${stack.apiURL}/api/profile`, { headers: H })).json();
  expect(profile.quiet).toBe(true);
  expect(profile.inputKind).toBe("none");
  expect(profile.onboardedAt).not.toBeNull();
  const onb = await (await request.get(`${stack.apiURL}/api/onboarding`, { headers: H })).json();
  expect([...onb.skipped].sort()).toEqual(["headphones", "latency", "range"]);
  expect(onb.completed).toContain("first-sing");
  expect(onb.completed).toContain("coda");
  expect(problems).toEqual([]);
});

test("resumes on the same screen after a reload, and never ahead of the work done", async ({ page }) => {
  await noHmr(page);
  await useUiPrefs(page, { theme: "paper" });
  const problems = watchErrors(page);
  await throughTheLoop(page, 3);
  // A reload on the reaction: the same screen, the same number, after one gesture to wake sound.
  await page.reload();
  await expectStep(page, "react");
  await page.getByTestId("gate-start").click();
  await expect(page.getByText("3 plays F above a low G")).toBeVisible();
  await reactContinue(page).click();
  await expectStep(page, "prefs");
  await page.getByTestId("flavour-pop").click();
  await page.getByTestId("prefs-continue").click();
  await expectStep(page, "tutor");

  await page.reload();
  await expectStep(page, "tutor");
  // A hand-typed URL ahead of the work done goes back to where the learner is.
  await page.goto("/onboarding/sketch");
  await expectStep(page, "tutor");
  // Today's old numbered link resumes too.
  await page.goto("/onboarding/1");
  await expectStep(page, "tutor");
  // Back goes to finished screens, with the step's one name; a done dot in the header does too.
  await expect(page.getByTestId("onb-back")).toHaveText("Back: Your sound and your week");
  await page.getByTestId("onb-back").click();
  await expectStep(page, "prefs");
  await page.goBack();
  await expectStep(page, "tutor");
  await page.getByRole("button", { name: "Go back to 2. Your first loop (done)" }).click();
  await expectStep(page, "loop");
  expect(problems).toEqual([]);
});

test("a first edit works with visible controls alone, from the band to the isolated piano", async ({
  page,
}, info) => {
  await noHmr(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/onboarding/1");
  await expectStep(page, "welcome");
  await page.getByTestId("start-sound").click();
  await expectStep(page, "loop", 60000);
  const transport = page.getByTestId("transport");
  const button = (label: string) => page.getByRole("button", { name: label, exact: true });
  await expect(transport.getByTestId("play-toggle")).toHaveText(/Stop/, { timeout: 20000 });
  await expect(page.getByTestId("bar-counter")).toHaveText(/Bar \d · Beat \d of 4/);
  await expect(page.getByTestId("count-along").locator('[data-on="1"]')).toHaveCount(1);
  await expect(page.locator('[data-layer="mel"]')).toContainText("Next pass");
  await expect(page.getByText(/Try muting the bass/)).toBeVisible({ timeout: 30000 });
  await transport.getByTestId("mute-bass").click();
  await expect(page.getByText(/Press Bass again/)).toBeVisible();
  await transport.getByTestId("mute-bass").click();
  await page.getByTestId("loop-continue").click({ timeout: 30000 });
  await expectStep(page, "edit");
  await transport.getByTestId("play-toggle").click();
  await expect(transport.getByTestId("play-toggle")).toContainText("Play");
  await transport.getByTestId("mute-mel").click();
  await expect(page.getByText("The piano is muted")).toBeVisible();
  await transport.getByTestId("mute-mel").click();
  await expect(page.getByText("The piano is muted")).toBeHidden();
  await page.getByRole("radio", { name: "7, high C" }).check();
  await expect(page.locator(".oak-mark-target")).toHaveText("7");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "6, B" })).toBeChecked();
  await expect(page.locator(".oak-mark-target")).toHaveText("6");
  await button("Select the boxed number").click();
  await expect(page.getByRole("textbox", { name: "Strudel code" })).toBeFocused();
  await page.keyboard.type("2");
  await expect(page.locator(".oak-mark-target")).toHaveText("2");
  await expect(page.getByRole("radio", { name: "2, E" })).toBeChecked();
  await page.screenshot({ path: info.outputPath("first-note.png") });
  await button("Play my edit").click();
  await expectStep(page, "react");
  const level = () =>
    page.evaluate(
      () =>
        (
          globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
        ).__oakStrudel?.master.level().rms ?? 0,
    );
  await button("Piano alone").click();
  await expect(button("Bring back the band")).not.toHaveAttribute("aria-pressed");
  await expect(page.getByTestId("ending-2")).toContainText("Stop");
  await expect.poll(level).toBeGreaterThan(0.001);
  await page.getByTestId("ending-4").click();
  await expect(page.getByTestId("ending-4")).toContainText("Stop");
  await button("Bring back the band").click();
  await expect(page.getByTestId("ending-4")).toContainText("Stop");
  await expect.poll(level).toBeGreaterThan(0.001);
  await page.screenshot({ path: info.outputPath("compare-endings.png") });
  await page.getByTestId("ending-4").click();
  await expect.poll(level).toBeLessThan(0.001);
  await page
    .getByTestId("react-actions")
    .getByRole("button", { name: /Try again/i })
    .click();
  await expect(page.getByRole("textbox", { name: "Strudel code" })).toBeFocused();
  await page.keyboard.type("6");
  await expect(page.getByTestId("react-reaction")).toBeHidden();
  await expect(page.getByText("Your last ending used 2")).toBeVisible();
  await button("Hear and keep the new ending").click();
  await expect(page.getByTestId("ending-6")).toBeVisible();
  await reactContinue(page).click();
  await expectStep(page, "prefs");
});
