// Sung steps: U03.L02 S8 against the real server with Chromium's fake microphone singing a steady middle C (the
// chords set home and a bar counts in, the take runs, each target says how it went: the two 1s on the note, the
// 3s and the 5 not, the attempt is stored, and Continue is open throughout: singing never gates); then Quiet mode
// (server state): S8 becomes "hear it in your head, then press Space", and the dev fixture's sight-sing becomes
// its identify equivalent, with nothing recorded.
import { expect, stepIs, test } from "./support.ts";
import { api, FIXTURE, fakeMicSingingC, reseedFresh, seed, setQuiet } from "./w3support.ts";

test.afterAll(async ({ request }) => {
  await reseedFresh(request);
});

test.use({ launchOptions: { args: fakeMicSingingC() } });
test.describe.configure({ mode: "serial" });
test.afterEach(async ({ page }) => {
  await setQuiet(page, false);
});

test("U03.L02 S8 with the fake microphone: the take, per-target marks, stored, never gating", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await seed(page, "after U02.CP");
  await setQuiet(page, false);
  await page.goto("/learn/U03.L02?step=S8");
  await stepIs(page, "S8");
  await expect(page.getByTestId("quiet-chip")).toHaveCount(0);
  await expect(page.getByTestId("hint")).toBeVisible();
  await expect(page.getByText("Listening tip", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("sing-targets").locator("li")).toHaveCount(5);
  await expect(page.getByTestId("sing-how")).toContainText("chords set home");
  await expect(page.getByTestId("continue")).toBeEnabled();

  await page.getByRole("button", { name: "Sing", exact: true }).click();
  await expect(page.getByTestId("sing-phase")).toHaveText(/Done/, { timeout: 60_000 });
  const marks = page.getByTestId("sing-targets").locator("li");
  await expect(marks.nth(0)).toHaveAttribute("data-mark", "on");
  await expect(marks.nth(4)).toHaveAttribute("data-mark", "on");
  await expect(marks.nth(2)).not.toHaveAttribute("data-mark", "on");
  await page.getByTestId("check").click();
  const fb = page.getByTestId("step-feedback");
  await expect(fb).toHaveAttribute("data-status", /fail|pass/);
  // The take read back in words (the walk of U03.L02 no longer takes one: this is U03.L02 S8's take): clean, and a
  // take that missed names the note that went wrong (walk.ts singStep's read-back).
  const said = ((await fb.textContent()) ?? "").trim();
  expect(said.length, "the take is read back").toBeGreaterThan(8);
  expect(said, "no raw IDs").not.toMatch(/\btb\.|\bfam\.|\bcd\.|\bterm\.|[{}]|undefined|NaN|\[object/);
  if ((await fb.getAttribute("data-status")) === "fail")
    expect(said, "names the note").toMatch(/Note \d|note \d|Hold each note|noise|voice/);
  const s8 = await api<{ attempts: number }>(page, "GET", "/lessons/U03.L02/steps/S8");
  expect(s8.body?.attempts).toBe(1);
  await expect(page.getByTestId("continue")).toBeEnabled();
});

test("Quiet mode: U03.L02 S8 is heard inside, Space says so, nothing is recorded", async ({ page }) => {
  await seed(page, "after U02.CP");
  await setQuiet(page, true);
  await page.goto("/learn/U03.L02?step=S8");
  await stepIs(page, "S8");
  await expect(page.getByTestId("quiet-chip")).toBeVisible();
  await expect(page.getByTestId("sing-quiet")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sing", exact: true })).toHaveCount(0);
  await expect(page.getByTestId("continue")).toHaveText(/Skip/);
  await page.getByTestId("step-title").focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("heard-it")).toBeDisabled();
  await expect(page.getByTestId("heard-it-done")).toHaveCount(0);
  const hear = page.getByTestId("hear-it");
  await hear.click();
  await expect(hear).toHaveAttribute("data-playing", "1");
  await hear.click();
  await expect(page.getByTestId("heard-it")).toBeDisabled();
  await hear.click();
  await expect(page.getByTestId("heard-it")).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId("step-title").focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("heard-it-done")).toBeVisible();
  await expect(page.getByTestId("continue")).toHaveText(/Continue/);
  const s8 = await api<{ attempts: number }>(page, "GET", "/lessons/U03.L02/steps/S8");
  expect(s8.body?.attempts ?? 0).toBe(0);
  await setQuiet(page, false);
});

test("Quiet mode: a sight-sing with an identify fallback asks for the degrees instead", async ({ page }) => {
  await setQuiet(page, true);
  await page.goto(`${FIXTURE}&step=S5`);
  await stepIs(page, "S5");
  const box = page.getByTestId("sing-quiet-identify");
  await expect(box).toBeVisible();
  await page.getByText("Listening tip").click();
  await expect(page.getByText(/Find the first note on the staff/)).toBeVisible();
  // Read the staff first. The exact degrees and their sound come back after a check.
  await expect(page.getByTestId("sing-targets")).toHaveCount(0);
  await expect(box.getByTestId("hear-it")).toHaveCount(0);
  for (const d of ["1", "3", "2", "2", "1"]) await box.locator(`[data-degree="${d}"]`).click();
  await page.getByTestId("quiet-check").click();
  await expect(page.getByTestId("quiet-verdict")).toContainText("It goes do re mi re do");
  await expect(box.getByTestId("sing-targets")).toContainText("do");
  await expect(box.getByTestId("hear-it")).toBeVisible();
  await expect(page.getByTestId("continue")).toBeEnabled();
  await setQuiet(page, false);
});

test("Quiet mode lets a learner skip both calls without making a voice attempt", async ({ page }) => {
  await seed(page, "after U02.L06");
  await setQuiet(page, true);
  await page.goto("/learn/U02.L07?step=S4");
  await stepIs(page, "S4");
  const next = page.getByTestId("continue");
  await expect(next).toHaveText("Skip");
  await next.click();
  await stepIs(page, "S5");
  const r = await api<{ attempts: number }>(page, "GET", "/lessons/U02.L07/steps/S4");
  expect(r.body?.attempts ?? 0).toBe(0);
});

test("Quiet mode plays both notes for pitch memory and counts each imagined call once", async ({
  page,
}, info) => {
  await seed(page, "after U02.L06");
  const reset = await api(page, "PUT", "/profile", {
    vocalLowMidi: null,
    vocalHighMidi: null,
    comfortLowMidi: null,
    comfortHighMidi: null,
  });
  expect(reset.status).toBe(200);
  await setQuiet(page, true);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      document.documentElement.dataset.micRequested = "yes";
      throw new Error("Microphone opened in quiet mode");
    };
  });
  await page.goto("/learn/U02.L07?step=S2");
  await stepIs(page, "S2");
  await expect(page.getByTestId("step-task")).toHaveCount(0);
  const footer = page.getByTestId("step-footer");
  await expect(footer.getByTestId("hint")).toHaveCount(0);
  await expect(footer.getByTestId("ask-nudge")).toHaveCount(0);
  await page.getByTestId("step-title").focus();
  await page.keyboard.press("h");
  await expect(footer.getByText(/Hold your hand level/)).toBeVisible();
  await expect(footer.getByTestId("hint-texts")).toHaveCount(0);
  const tip = await api<{ rung: number }>(page, "GET", "/lessons/U02.L07/steps/S2");
  expect(tip.body?.rung).toBe(0);
  const play = page.getByTestId("hear-it");
  const next = page.getByTestId("continue");
  const same = page.getByRole("button", { name: "Same", exact: true });
  await expect(same).toBeDisabled();
  await play.click();
  await expect(play).toHaveAttribute("data-playing", "1");
  const peaks = await page.evaluate(async () => {
    const audio = (globalThis as unknown as { __oakStrudel: { master: { level(): { rms: number } } } })
      .__oakStrudel;
    const start = performance.now();
    const values = [0, 0];
    while (performance.now() - start < 2460) {
      const offset = performance.now() - start;
      const i = offset < 850 ? 0 : offset >= 1820 ? 1 : -1;
      if (i >= 0) values[i] = Math.max(values[i] ?? 0, audio.master.level().rms);
      await new Promise((resolve) => setTimeout(resolve, 35));
    }
    return values;
  });
  for (const peak of peaks) expect(peak).toBeGreaterThan(0.001);
  await expect(next).toHaveText("Skip");
  await same.click();
  await expect(page.getByTestId("quiet-verdict")).toBeVisible();
  await expect(next).toHaveText(/^Continue/);
  await page.getByRole("button", { name: "Another comparison" }).click();
  await play.click();
  await expect(same).toBeDisabled();
  await expect(page.getByTestId("quiet-verdict")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-mic-requested", "yes");
  await page.goto("/learn/U02.L07?step=S4");
  await stepIs(page, "S4");
  await footer.getByText("Listening tip").click();
  await expect(footer.getByText(/Tap its rhythm/)).toBeVisible();
  const echo = page.getByTestId("quiet-play");
  const heard = page.getByRole("button", { name: "I heard it", exact: true });
  const unsure = page.getByRole("button", { name: "Not sure yet" });
  await expect(page.getByRole("button", { name: "Play it", exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Play", exact: true })).toHaveCount(0);
  await expect(page.locator('[data-answer="mic"]').getByText("Enter", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check all" })).toHaveCount(0);
  await expect(heard.first()).toBeDisabled();
  await expect(unsure.last()).toBeDisabled();
  await expect(next).toHaveText("Skip");
  // The other part cancels an earlier call, including one still loading.
  await echo.first().click();
  await expect(echo.first()).toHaveAttribute("data-playing", "1");
  await echo.last().click();
  await expect(echo.first()).toHaveAttribute("data-playing", "0");
  await expect(echo.last()).toHaveAttribute("data-playing", "1");
  await echo.last().click();
  await expect(heard.first()).toBeDisabled();
  await expect(unsure.last()).toBeDisabled();
  await expect(page.getByText("Quiet mode · 0 of 2 self-checks")).toBeVisible();
  await echo.first().click();
  await expect(unsure.first()).toBeDisabled();
  await expect(heard.first()).toBeEnabled();
  await heard.first().press("Enter");
  await expect(next).toHaveText("Skip");
  await expect(page.getByText("Quiet mode · 1 of 2 self-checks")).toBeVisible();
  await unsure.first().click();
  await expect(unsure.first()).toHaveAttribute("aria-pressed", "true");
  await expect(unsure.last()).toBeDisabled();
  await expect(page.getByText("Quiet mode · 1 of 2 self-checks")).toBeVisible();
  await page.screenshot({ path: info.outputPath("quiet-echo.png") });
  await expect(next).toHaveText("Skip");
  await echo.last().click();
  await expect(unsure.last()).toBeEnabled();
  await unsure.last().click();
  await expect(page.getByText("Quiet mode · 2 of 2 self-checks")).toBeVisible();
  await echo.last().click();
  await expect(heard.last()).toBeDisabled();
  await expect(heard.last()).toBeEnabled();
  await heard.last().click();
  await expect(page.getByText("Quiet mode · 2 of 2 self-checks")).toBeVisible();
  await expect(next).toHaveText(/^Continue/);
  await expect(page.locator("html")).not.toHaveAttribute("data-mic-requested", "yes");
  for (const s of ["S2", "S4"]) {
    const r = await api<{ attempts: number }>(page, "GET", `/lessons/U02.L07/steps/${s}`);
    expect(r.body?.attempts ?? 0).toBe(0);
  }
  await page.goto("/learn/U02.L07?step=S6");
  await stepIs(page, "S6");
  await expect(page.getByText("Singing isn’t assessed", { exact: false })).toBeVisible();
  await expect(page.getByText(/I can sing back|I can match a note/)).toHaveCount(0);
  await expect(page.getByTestId("make-checklist")).toContainText("2–4 bars");
  const write = async (second: string) => {
    await page.getByTestId("editor-root").locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`setcpm(80/4)\n\nmel: note("<[d4 ${second} ~ ~] ~>").s("piano")`);
  };
  await write("d5");
  await expect(page.getByTestId("make-status")).toContainText(
    "D5 in bar 1 is outside the default practice range. Try a note from C3 to C5",
  );
  await write("f4");
  await expect(page.getByTestId("make-checklist")).toHaveAttribute("data-state", "met");
});
