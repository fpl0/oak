// Oak 2.0 W1 capture anywhere (Task 1) against the real server: "Capture an idea" and Mod+Shift+K open the dialog on
// Today and in a lesson (focus mode); a tapped snare rhythm at 120 bpm lands in Studio › Scraps as a drums line; a
// voice memo (C4 E4 G4 E4 at 100 bpm, made here with @oak/pitch/synth) with four taps on its beat lands as a tune
// line in C major. Tap and Memo need the capture engines (W1 stage A). Run only at the wave gate (W1 plan Task 9
// Step B6).
import { concat, encodeWav16, silence, tone } from "@oak/pitch/synth";
import { expect, type Page, test } from "@playwright/test";
import { api, unlockFirstLessons } from "./helpers.ts";

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/\[eval\]|strudel/i.test(m.text())) errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

const captureDialog = (page: Page) => page.getByRole("dialog", { name: "Capture an idea" });

test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await unlockFirstLessons(page);
  await page.close();
});

test.describe.configure({ mode: "serial" });

test("the top-bar button and Mod+Shift+K open the capture dialog on Today and in a lesson", async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Capture an idea" }).click();
  const dialog = captureDialog(page);
  await expect(dialog).toBeVisible({ timeout: 20_000 });
  // The learner sees Oak's values before starting: C major, 90, 4/4.
  await expect(dialog.getByTestId("capture-bpm")).toHaveValue("90");
  await expect(dialog.getByTestId("capture-tonic")).toHaveValue("C");
  await expect(dialog.getByTestId("capture-meter")).toHaveValue("4/4");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.keyboard.press("ControlOrMeta+Shift+K");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");

  // In a lesson (focus mode), the focus bar has the button and the shortcut works too.
  await page.goto("/learn/U01.L01?preview=true");
  await expect(page.locator("[data-mode=focus]")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Capture an idea" }).click();
  await expect(dialog).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.keyboard.press("ControlOrMeta+Shift+K");
  await expect(dialog).toBeVisible();
  expect(errors).toEqual([]);
});

test("Tap: a snare rhythm at 120 bpm lands in scraps as a drums line", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Capture an idea" }).click();
  const dialog = captureDialog(page);
  await dialog.getByRole("radio", { name: "Tap" }).click();
  await dialog.getByTestId("capture-bpm").fill("120");
  // No drum is chosen for the learner.
  await expect(dialog.getByTestId("capture-tap-start")).toBeDisabled();
  await dialog.getByRole("radio", { name: "Snare" }).check();
  await expect(dialog.getByTestId("capture-bars")).toHaveValue("2");
  await dialog.getByTestId("capture-tap-start").click();
  // One bar of count-in, then two bars of taps on the beat (eight at 120 bpm: every 500 ms).
  await expect(dialog.getByTestId("capture-tapping")).toBeVisible({ timeout: 10_000 });
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Space");
    await page.waitForTimeout(500);
  }
  const result = dialog.getByTestId("capture-result");
  await expect(result).toBeVisible({ timeout: 10_000 });
  await expect(result).toContainText('drums: s("sd").struct(');
  await dialog.getByTestId("capture-save").click();
  await expect(dialog).toBeHidden();
  await page.goto("/studio?scraps=1");
  const row = page.getByTestId("scrap-row").filter({ hasText: 's("sd").struct(' });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("tapped");
  await expect(row).toHaveAttribute("data-role", "drums");
  expect(errors).toEqual([]);
});

test("Memo: a recording with four taps on its beat lands as a tune line in C major", async ({ page }) => {
  const errors = watchErrors(page);
  const SR = 44_100;
  const beat = 60 / 100;
  const note = (hz: number) => tone({ hz, seconds: beat * 0.9, sampleRate: SR, wave: "voice", amp: 0.5 });
  const gap = () => silence(beat * 0.1, SR);
  const pcm = concat([
    silence(0.5, SR),
    note(261.63),
    gap(),
    note(329.63),
    gap(),
    note(392.0),
    gap(),
    note(329.63),
    gap(),
    silence(0.5, SR),
  ]);
  const wav = Buffer.from(encodeWav16(pcm, SR));

  await page.goto("/");
  await page.getByRole("button", { name: "Capture an idea" }).click();
  const dialog = captureDialog(page);
  await dialog.getByRole("radio", { name: "Voice memo" }).click();
  await expect(dialog.getByTestId("capture-tonic")).toHaveValue("C");
  await dialog.getByRole("radio", { name: "Tune" }).click();
  await dialog
    .getByTestId("capture-memo-file")
    .setInputFiles({ name: "idea.wav", mimeType: "audio/wav", buffer: wav });
  await expect(dialog).toContainText("idea.wav");
  await dialog.getByTestId("capture-memo-start").click();
  await expect(dialog.getByTestId("capture-listening")).toBeVisible({ timeout: 10_000 });
  // Playback starts 0.1 s after the click; the first note 0.5 s into the file. Four taps, one per note.
  await page.waitForTimeout(600);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Space");
    if (i < 3) await page.waitForTimeout(beat * 1000);
  }
  const result = dialog.getByTestId("capture-result");
  await expect(result).toBeVisible({ timeout: 20_000 });
  await expect(result).toContainText('mel: n("');
  await expect(result).toContainText('.scale("C4:major")');
  await dialog.getByTestId("capture-save").click();
  await expect(dialog).toBeHidden();
  await page.goto("/studio?scraps=1");
  const row = page.getByTestId("scrap-row").filter({ hasText: "from a voice memo" });
  await expect(row).toHaveCount(1);
  await expect(row).toHaveAttribute("data-role", "tune");
  await expect(row.getByTestId("scrap-code")).toContainText('n("');
  await expect(row.getByTestId("scrap-code")).toContainText('.scale("C4:major")');
  expect(errors).toEqual([]);
});

async function openPending(page: Page, to: "scrap" | "sketch") {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/settings/audio");
  const code = 'drums: s("hh").struct("x ~ x ~ ~ x")';
  await page.evaluate(
    ({ code, to }) => {
      const body = {
        role: "drums",
        label: "drums",
        code,
        bpm: 117,
        meter: "6/8",
        key: null,
        sourceKind: "tap",
        sourceRef: null,
      };
      sessionStorage.setItem("oak.capture.pending", JSON.stringify({ body, to }));
    },
    { code, to },
  );
  await page.getByTestId("capture-button").first().click();
  await expect(page.getByTestId("capture-result")).toContainText(code);
  return code;
}

test("discarding a recovered sketch returns to the current scrap request", async ({ page }) => {
  await openPending(page, "sketch");
  const dialog = captureDialog(page);
  await expect(page.getByTestId("capture-save")).toHaveText("Save and open as a sketch");
  await page.getByTestId("capture-discard").click();
  await expect(dialog).toContainText("It goes to your scraps as one line of code.");
});

test("a lost scrap reply followed by a reload keeps a single capture and its settings", async ({ page }) => {
  const code = await openPending(page, "scrap");
  const url = "**/api/scraps";
  let saved = "";
  await page.route(url, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    saved = (await response.json()).id;
    await route.abort();
  });
  const button = page.getByTestId("capture-save");
  await button.click();
  await expect.poll(() => saved).not.toBe("");
  await expect(button).toBeEnabled();
  await page.unroute(url);
  await page.reload();
  await page.getByTestId("capture-button").first().click();
  await button.click();
  await expect(captureDialog(page)).toBeHidden();
  const scraps = await api<{ items: { id: string; code: string }[] }>(page, "GET", "/scraps?origin=saved");
  expect(scraps.body.items.filter((s) => s.code === code).map((s) => s.id)).toEqual([saved]);
  await page.getByTestId("capture-button").first().click();
  await expect(page.getByTestId("capture-bpm")).toHaveValue("117");
  await expect(page.getByTestId("capture-meter")).toHaveValue("6/8");
});

test("a lost sketch reply lets the same capture reopen its original Studio take", async ({ page }) => {
  const code = await openPending(page, "sketch");
  const url = "**/api/sketches";
  let saved = "";
  await page.route(url, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    saved = (await response.json()).sketch.id;
    await route.abort();
  });
  const button = page.getByTestId("capture-save");
  await button.click();
  await expect.poll(() => saved).not.toBe("");
  await expect(page.getByTestId("capture-discard")).toHaveText("Keep in scraps", { timeout: 2500 });
  await page.unroute(url);
  await button.click();
  await expect(page).toHaveURL(new RegExp(`/studio/${saved}`), { timeout: 30000 });
  await expect(page.locator(".cm-content")).toContainText(code, { timeout: 30000 });
});
