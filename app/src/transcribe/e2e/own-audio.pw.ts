// Own audio in Transcribe (contracts §6.12 L7; wave4.md §5.3): a generated WAV is imported (picked, decoded in
// the page, stored by the local server), its bars are set, a region loops at 0.75×, A/B switches between the
// recording and the learner's code without stopping, the checklist and notes are kept; Quiet mode offers
// typing instead of humming. Starts from the "own-audio project" seed.
import { expect, test } from "@playwright/test";
import { SCREENSHOT_MATRIX } from "../../../../e2e/support/stack.ts";
import { shoot, useUiPrefs } from "../../../../e2e/support/ui.ts";
import { api, seed } from "./support.ts";
import { makeWav } from "./wav.ts";

const SHOTS = new URL("./screenshots", import.meta.url).pathname;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

async function importWav(page: import("@playwright/test").Page) {
  await page.goto("/transcribe");
  await expect(page.getByRole("heading", { level: 1, name: "Transcribe" })).toBeVisible();
  await expect(page.getByTestId("import")).toContainText("Bring a recording");
  // The promise the old drop zone made ("it stays on this device") is still made where the file goes in.
  await expect(page.getByTestId("import")).toContainText("It stays on this device.");
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({
      name: "groove_take_1.wav",
      mimeType: "audio/wav",
      buffer: makeWav({ bpm: 120, bars: 8, leadInSec: 0.5 }),
    });
  await expect(page).toHaveURL(/\/transcribe\/tr/, { timeout: 30_000 });
  await expect(page.getByTestId("project-title")).toHaveText("groove take 1");
  await expect(page.getByTestId("waveform").locator("div").first()).toBeVisible();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30_000 });
}

test("import a WAV, set the bars, loop a region at 0.75× and switch A/B", async ({ page }) => {
  test.setTimeout(180_000);
  await seed(page, "own-audio project");
  await importWav(page);
  const id = page.url().split("/").pop() as string;

  // The bars: 120 BPM, bar 1 half a second in (the generated lead-in).
  await page.getByTestId("bpm-input").fill("120");
  await expect
    .poll(async () => (await api<{ bpm: number }>(page, "GET", `/transcriptions/${id}`)).body.bpm)
    .toBe(120);
  await page.getByTestId("project-title").click();
  // Downbeat by API-free keys: the playhead is at 0; nudge bar 1 to 0.5 s with "Bar 1 starts here" after a seek.
  await page.getByRole("button", { name: "Bar 1 starts here" }).click();
  await expect(page.getByTestId("downbeat")).toHaveText("0:00.0");
  for (let i = 0; i < 50; i++) await page.getByRole("button", { name: /later by 10 milliseconds/ }).click();
  await expect(page.getByTestId("downbeat")).toHaveText("0:00.5");

  // Keyboard only from here: the page has focus.
  const root = page.getByTestId("transcribe-project");
  await root.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press(",");
  await expect(page.getByTestId("transport-rate")).toContainText("75 %");
  await page.keyboard.press("l");
  await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
  // With a loop on, Alt+arrows move it bar by bar.
  await page.keyboard.press("Alt+ArrowRight");
  await page.keyboard.press("Alt+ArrowRight");
  await expect(page.getByTestId("loop-label")).toHaveText("bar 3");
  await page.keyboard.press("Alt+ArrowLeft");
  await expect(page.getByTestId("loop-label")).toHaveText("bar 2");
  await page.keyboard.press("l");
  await expect(page.getByTestId("loop-label")).toHaveText("Off");

  // A and B at the playhead while it plays: [ in bar 2, ] in bar 3 → the loop is exactly A–B (about 3.0 s – 5.6 s),
  // inside bars 2–3, never widened to the whole bars.
  const pos = async () => {
    const text = (await page.getByTestId("position").textContent()) ?? "";
    const [m, sec] = (text.split(" / ")[0] ?? "0:0").split(":");
    return Number(m) * 60 + Number(sec);
  };
  await page.keyboard.press("Space");
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Pause/);
  await expect.poll(pos, { timeout: 15_000, intervals: [50] }).toBeGreaterThanOrEqual(3);
  await page.keyboard.press("[");
  await expect(page.getByTestId("loop-label")).toContainText("A at 0:03");
  await expect.poll(pos, { timeout: 15_000, intervals: [50] }).toBeGreaterThanOrEqual(5.6);
  await page.keyboard.press("]");
  await expect(page.getByTestId("loop-label")).toHaveText(/^0:03\.\d–0:05\.\d in bars 2–3$/);
  const loopLabel = (await page.getByTestId("loop-label").textContent()) ?? "";

  // The playhead stays inside A–B while it loops.
  await page.waitForTimeout(400);
  const times: number[] = [];
  for (let i = 0; i < 16; i++) {
    times.push(await pos());
    await page.waitForTimeout(250);
  }
  for (const t of times) {
    expect(t).toBeGreaterThanOrEqual(2.9);
    expect(t).toBeLessThanOrEqual(5.9);
  }
  expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(1);

  // A/B: the learner's code (a labelled line) is heard at the same place; the transport keeps playing.
  const editor = page.locator(".cm-content").first();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText('setcpm(120/4)\n\nbass: n("<0 3>").scale("A2:major").s("ebass")\n');
  await root.focus();
  await page.keyboard.press("v");
  await expect(page.getByRole("radio", { name: "Mine" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Pause/);
  await page.keyboard.press("o");
  await expect(page.getByRole("radio", { name: "Both" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("v");
  await expect(page.getByRole("radio", { name: "Source" })).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("v");
  await expect(page.getByRole("radio", { name: "Mine" })).toHaveAttribute("aria-checked", "true");
  // Still the same loop, still playing: a switch never restarts the transport.
  await expect(page.getByTestId("loop-label")).toHaveText(loopLabel);
  await page.keyboard.press("Space");
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Play/);

  // The checklist and a saved version.
  await page.getByTestId("check-contour-2").click();
  await page.getByTestId("check-rhythm-1").click();
  await expect
    .poll(
      async () =>
        (await api<{ checklist: Record<string, number> }>(page, "GET", `/transcriptions/${id}`)).body
          .checklist,
    )
    .toEqual({ contour: 2, rhythm: 1 });
  await page.getByTestId("save-version").click();
  await expect(page.getByTestId("versions")).toContainText("v1");

  // Name the loop as a section: it is kept with the project and drawn on the waveform.
  await page.getByPlaceholder(/Name this loop/).fill("Verse");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect
    .poll(async () => {
      const p = await api<{ regions: { label: string; kind: string }[] }>(
        page,
        "GET",
        `/transcriptions/${id}`,
      );
      return p.body.regions.map((r) => `${r.kind}:${r.label}`);
    })
    .toEqual(["section:Verse"]);
  await expect(page.getByTestId("waveform")).toContainText("Verse");

  // Drag across the waveform: the span becomes the loop. Then the spectrogram (Shift+S) and zoom (>).
  await page.getByTestId("waveform").scrollIntoViewIfNeeded();
  const box = (await page.getByTestId("waveform").boundingBox()) as { x: number; y: number; width: number };
  await page.mouse.move(box.x + box.width * 0.62, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + 60, { steps: 4 });
  await page.mouse.move(box.x + box.width * 0.8, box.y + 60, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId("loop-label")).toHaveText(/bars? \d/);
  await expect(page.getByTestId("loop-label")).not.toHaveText("bars 2–3");
  await root.focus();
  await page.keyboard.press("Shift+S");
  await expect(page.getByTestId("spectrogram")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press(">");
  await expect(page.getByRole("button", { name: "Zoom out" })).toBeEnabled();
  await page.waitForTimeout(500);
  await shoot(page, SHOTS, "own-audio-spectrogram", "paper");
  await page.keyboard.press("Shift+S");
  await page.keyboard.press("<");

  // Every transport key is in the shortcut sheet.
  await page.keyboard.press("?");
  const sheet = page.getByRole("dialog");
  await expect(sheet).toContainText("Transcribe");
  await expect(sheet).toContainText("Switch between the source and your code");
  await expect(sheet).toContainText("Set the loop start (A) at the playhead");
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await root.focus();

  for (const s of SCREENSHOT_MATRIX) {
    await page.setViewportSize({ width: s.width, height: s.height });
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), s.theme);
    await page.waitForTimeout(400);
    await shoot(page, SHOTS, "own-audio-project", s.theme);
  }
});

test("work out the opening of a recording, correct drift and keep a version and reflection", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await seed(page, "own-audio project");
  await importWav(page);
  const projectUrl = page.url();
  const id = projectUrl.split("/").pop() as string;
  const read = async () =>
    (
      await api<{
        downbeatS: number;
        bpm: number;
        status: string;
        versions: { code: string }[];
        settings: { notes: string; rate: number; loop: { startS: number; endS: number } | null };
      }>(page, "GET", `/transcriptions/${id}`)
    ).body;
  const waveform = page.getByTestId("waveform");
  const seek = async (timeS: number) => {
    const width = await waveform.evaluate((el) => el.clientWidth);
    // At fit the generated waveform is 17 s long, including its half-second pickup and tail.
    await waveform.click({ position: { x: (width * timeS) / 17, y: 58 } });
  };
  await seek(0.5);
  await page.getByRole("button", { name: "Bar 1 starts here" }).click();
  await expect(page.getByTestId("downbeat")).toHaveText("0:00.5");
  const mark = (await read()).downbeatS;
  const bpm = page.getByTestId("bpm-input");
  // Real keystrokes, including the incomplete "1" and "12".
  await bpm.pressSequentially("122");
  await bpm.press("Enter");
  await expect(page.getByTestId("check-drift")).toHaveText("Check bar 8");
  await expect(page.getByTestId("version-state")).toHaveText("Starter code");
  const editor = page.locator(".cm-content").first();
  await expect(editor).toContainText('note("c4")');
  await page.getByTestId("key-tonic").selectOption("A");
  await page.getByLabel("Key: mode", { exact: true }).selectOption("dorian");
  await expect(editor).toContainText('scale("A4:dorian")');

  await page.getByTestId("recording-speed").click();
  await expect(page.getByTestId("transport-rate")).toContainText("75 %");
  await page.getByTestId("loop-opening").click();
  await expect(page.getByTestId("loop-label")).toHaveText("bars 1–2");
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Pause/);
  await page.getByTestId("check-drift").click();
  await expect(page.getByTestId("loop-label")).toHaveText("bars 7–8");
  const fit = page.getByTestId("fit-tempo");
  await expect(fit).toHaveText("Pause to adjust");
  await fit.click();
  await expect(page.getByTestId("drift-offset")).toHaveText("On the line");
  await expect(fit).toBeDisabled();
  await seek(14.5);
  await expect(page.getByTestId("drift-offset")).toContainText("late");
  const offset = page.getByRole("slider", { name: "Bar 8 downbeat offset" });
  await offset.press("ArrowRight");
  await offset.press("ArrowLeft");
  await expect(fit).toBeEnabled();
  await fit.click();
  await expect.poll(async () => (await read()).bpm).toBeCloseTo(120, 0);
  expect((await read()).downbeatS).toBe(mark);
  await expect(page.getByTestId("loop-label")).toHaveText("bars 1–2");
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Play/);
  await expect(page.getByTestId("version-state")).toHaveText("Starter code");

  const phrase = 'melody: note("<a3 d4>").s("piano")';
  const code = `setcpm(${(await read()).bpm}/4)\n\n${phrase}`;
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(`setcpm(122/4)\n\n${phrase}`);
  await expect(page.getByTestId("version-state")).toHaveText("Unsaved code");
  await page.getByRole("button", { name: "Match the tempo line" }).click();
  await expect(page.getByTestId("tempo-mismatch")).toHaveCount(0);
  await expect(editor).toContainText(phrase);
  await page.getByTestId("recording-speed").click();
  await page.getByTestId("loop-opening").click();
  await page.getByRole("radio", { name: "Both" }).click();
  await expect(page.getByRole("radio", { name: "Both" })).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("transport-play").click();
  await page.getByTestId("check-contour-2").click();
  await expect(page.getByTestId("mark-done")).toHaveText("Save version and mark done");
  await page.getByTestId("mark-done").click();
  await expect(page.getByTestId("version-state")).toHaveText("Saved v1");
  await expect.poll(async () => (await read()).status).toBe("done");
  expect((await read()).versions.map((v) => v.code)).toEqual([code]);

  // Leave inside the normal debounce window. The next visit opens the saved version and reflection.
  const reflection = "Bar 2 starts on D. I heard it more clearly at full speed.";
  await page.getByTestId("notes").fill(reflection);
  await page.getByTestId("transcribe-project").getByRole("link", { name: "Transcribe", exact: true }).click();
  await expect(page).toHaveURL(/\/transcribe$/);
  await expect.poll(async () => (await read()).settings.notes).toBe(reflection);
  const { settings } = await read();
  expect(settings.rate).toBe(1);
  expect(settings.loop?.startS).toBeCloseTo(mark, 2);
  expect(settings.loop?.endS).toBeCloseTo(mark + 4, 1);
  await page.goto(projectUrl);
  await expect(page.getByTestId("notes")).toHaveValue(reflection);
  await expect(editor).toContainText(phrase);
  const span = page.getByTestId("draft-bars");
  await expect(span.locator("option:checked")).toHaveText("Match recording · 8 bars");
  await span.selectOption("2");
  await expect(span).toHaveValue("2");
  await expect(page.getByTestId("loop-label")).toHaveText("bars 1–2");
  await page.reload();
  await expect(span).toHaveValue("2");
  await span.selectOption("");
  await expect(span).toHaveValue("");
  const copy = page.getByTestId("transcription-variation");
  await expect(copy).toContainText("copy covers 8 bars");
  await copy.getByRole("button", { name: "Write in Studio" }).click();
  await expect(page).toHaveURL(/\/studio\/[^/?]+$/);
  const sk = await api<{ versions: unknown[] }>(page, "GET", `/sketches/${page.url().split("/").at(-1)}`);
  expect(sk.body.versions[0]).toMatchObject({ code, analysis: { bars: 8 } });
  const firstCopy = page.url();
  await page.getByTestId("variation-source").getByRole("link").click();
  await expect(page).toHaveURL(projectUrl);
  const resume = copy.getByRole("link", { name: /Variation · v1/ });
  await expect(resume).toHaveAttribute("href", new URL(firstCopy).pathname);
  await expect(copy.getByRole("button", { name: "Write in Studio" })).not.toBeVisible();
  await resume.click();
  await expect(page).toHaveURL(firstCopy);
});

test("narrow a phrase inside the active loop, move it by the grip, then resize an edge", async ({ page }) => {
  await seed(page, "own-audio project");
  await importWav(page);
  const wave = page.getByTestId("waveform");
  await expect(wave.locator("canvas").first()).toBeVisible();
  await wave.scrollIntoViewIfNeeded();
  const bounds = async (target: import("@playwright/test").Locator) => {
    const rect = await target.boundingBox();
    if (!rect) throw new Error("Missing waveform or loop control");
    return rect;
  };
  const box = await bounds(wave);
  const loop = wave.locator('[part~="ab-loop"]');
  async function drag(from: number, to: number, y = box.y + 55) {
    await page.mouse.move(from, y);
    await page.mouse.down();
    await page.mouse.move(to, y, { steps: 16 });
    await page.mouse.up();
  }
  const x = (n: number) => box.x + box.width * n;
  const left = async () => ((await loop.boundingBox())?.x ?? 0) - box.x;
  const width = async () => (await loop.boundingBox())?.width ?? 0;
  await drag(x(0.08), x(0.85));
  await expect(loop).toBeVisible();
  await expect.poll(width).toBeGreaterThan(box.width * 0.68);
  await drag(x(0.22), x(0.5));
  await expect.poll(width).toBeLessThan(box.width * 0.34);
  await expect.poll(width).toBeGreaterThan(box.width * 0.22);
  const original = await width();
  const grip = loop.locator('[part="loop-grip"]');
  const g = await bounds(grip);
  await drag(g.x + g.width / 2, g.x + g.width / 2 + box.width * 0.25, g.y + g.height / 2);
  await expect.poll(left).toBeGreaterThan(box.width * 0.4);
  expect(await width()).toBeCloseTo(original, 0);
  const end = await bounds(loop.locator('[part~="region-handle-right"]'));
  await drag(end.x + end.width / 2, end.x - box.width * 0.1);
  await expect.poll(width).toBeLessThan(original * 0.8);
  expect(await left()).toBeGreaterThan(box.width * 0.4);

  // The learner marks a section, leaves the loop and practises a shorter
  // span inside it. A named span must not consume pointer events.
  await page.getByPlaceholder(/Name this loop/).fill("Answer");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(wave).toContainText("Answer");
  await page.getByRole("button", { name: "Loop on (L)" }).click();
  await expect(loop).toHaveCount(0);
  await wave.scrollIntoViewIfNeeded();
  const after = await bounds(wave);
  await drag(after.x + after.width * 0.49, after.x + after.width * 0.6, after.y + 48);
  await expect(loop).toBeVisible({ timeout: 4000 });
  await expect.poll(width).toBeLessThan(after.width * 0.15);
  expect(await left()).toBeGreaterThan(after.width * 0.45);
});

test("match a tuning note, move only the written part, undo and save the edited pitch", async ({ page }) => {
  await seed(page, "own-audio project");
  await importWav(page);
  await page.getByTestId("bpm-input").fill("120");
  await page.getByTestId("project-title").click();
  await page.getByRole("button", { name: "Bar 1 starts here" }).click();
  const match = page.getByTestId("pitch-match");
  await match.locator("summary").click();
  await match.getByRole("button", { name: "Hear A4" }).click();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (
              globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
            ).__oakStrudel?.master.level().rms ?? -1,
        ),
      { intervals: [30, 60], timeout: 2500 },
    )
    .toBeGreaterThan(0.005);
  await match.getByRole("button", { name: "Hear a half step lower" }).click();
  await expect(match.getByLabel("Tuning note")).toHaveValue("68");
  await match.getByRole("button", { name: "Hear a half step higher" }).click();
  const editor = page.locator(".cm-content").first();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(
    'setcpm(120/4)\nmelody: note("<[a4 fs4] d4>").s("sine")\nbass: note("d2").s("triangle")',
  );
  await match.getByRole("button", { name: "Use A as home" }).click();
  await expect(page.getByTestId("key-tonic")).toHaveValue("A");
  await expect(editor).toContainText('note("<[a4 fs4] d4>")');
  const range = match.getByRole("slider", { name: "Draft pitch" });
  const written = match.getByLabel("Written note");
  const target = match.getByLabel("Try this note instead");
  await expect(written).toHaveValue("69");
  await written.selectOption({ label: "fs4" });
  await target.selectOption({ label: "A4" });
  await expect(range).toHaveValue("3");
  await expect(editor).toContainText('note("<[a4 fs4] d4>")');
  await written.selectOption({ label: "a4" });
  await expect(target.locator("option:checked")).toHaveText("C5");
  await match.getByRole("button", { name: "Reset preview" }).click();
  await expect(range).toHaveValue("0");
  const move = async () => {
    await range.focus();
    for (let i = 0; i < 7; i++) await range.press("ArrowRight");
    await expect(range).toHaveValue("7");
    await expect(target.locator("option:checked")).toHaveText("E5");
  };
  await move();
  await match.getByRole("button", { name: "Hear both" }).click();
  await expect(match.getByRole("button", { name: "Pause both" })).toBeVisible({ timeout: 30000 });
  await expect(editor).toContainText('note("<[a4 fs4] d4>")');
  const volume = match.getByRole("slider", { name: "Recording in Both" });
  await expect(volume).toHaveValue("100");
  await volume.press("Home");
  await expect(volume).toHaveValue("10");
  await expect(range).toHaveValue("7");
  await page.getByTestId("save-version").click();
  await expect(page.getByText(/Pitch preview is on/).first()).toBeVisible();
  await match.getByRole("button", { name: "Apply to draft" }).click();
  await expect(editor).toContainText('note("<[e5 cs5] a4>")');
  await expect(editor).toContainText('note("a2")');
  await expect(range).toHaveValue("0");
  await match.getByRole("button", { name: "Undo pitch edit" }).click();
  await expect(editor).toContainText('note("<[a4 fs4] d4>")');
  await move();
  await match.locator("summary").click();
  await expect(page.getByTestId("version-state")).toHaveText("Unsaved code");
  await match.locator("summary").click();
  await expect(range).toHaveValue("0");
  await move();
  await match.getByRole("button", { name: "Apply to draft" }).click();
  // A dismissed control can leave the document itself focused.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("version-state")).toHaveText("Saved v1");
  await page.reload();
  await expect(editor).toContainText('note("<[e5 cs5] a4>")');
  await expect(page.getByTestId("key-tonic")).toHaveValue("A");
  await match.locator("summary").click();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText('melody: note("fs4 g4 a4")');
  await match.getByLabel("Try this note instead").selectOption("3");
  const restore = page.getByRole("button", { name: "Restore saved v1" });
  page.once("dialog", (dialog) => dialog.dismiss());
  await restore.click();
  await expect(range).toHaveValue("3");
  page.once("dialog", (dialog) => dialog.accept());
  await restore.click();
  await expect(range).toHaveValue("0");
  await expect(editor).toContainText('note("<[e5 cs5] a4>")');
  await range.press("ArrowRight");
  await expect(range).toHaveValue("1");
  await page.getByTestId("versions").getByRole("button", { name: "Open in the editor" }).click();
  await expect(range).toHaveValue("0");
  await expect(page.getByTestId("version-state")).toHaveText("Saved v1");
});

test("the seeded project opens with its regions and versions; Quiet mode offers typing instead of humming", async ({
  page,
}) => {
  await seed(page, "own-audio project");
  await api(page, "PUT", "/voice/quiet", { quiet: true, scope: "today" });
  const list = await api<{ items: { id: string; sourceKind: string }[] }>(page, "GET", "/transcriptions");
  const own = list.body.items.find((t) => t.sourceKind === "own-audio");
  expect(own, "the seed has an own-audio project").toBeTruthy();
  await useUiPrefs(page, { theme: "paper", motion: "off" });
  await page.goto(`/transcribe/${own?.id}`);
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByTestId("versions")).toBeVisible();
  await page.getByTestId("hum-open").click();
  await expect(page.getByRole("dialog")).toContainText("Quiet mode is on");
  await expect(page.getByTestId("hum-start")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("an own-audio project: on the real stretch engine, Claude reviews the code and the checklist, and deleting it removes the recording", async ({
  page,
}) => {
  test.setTimeout(150_000);
  await seed(page, "own-audio project");
  const list = await api<{ items: { id: string; sourceKind: string; audioId: string | null }[] }>(
    page,
    "GET",
    "/transcriptions",
  );
  const own = list.body.items.find((t) => t.sourceKind === "own-audio");
  expect(own?.audioId, "the seed has an own-audio project with a recording").toBeTruthy();
  await useUiPrefs(page, { theme: "paper", motion: "off" });
  await page.goto(`/transcribe/${own?.id}`);
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByTestId("source")).toHaveAttribute("data-engine", "stretch");
  // The remembered player settings come back (the seed saved 0.75×).
  await expect(page.getByTestId("transport-rate")).toContainText("75 %");

  // A review from the scripted tutor: kept, and shown as a card beside the code.
  const reviews = page.getByTestId("transcription-reviews");
  await expect(reviews.getByTestId("request-transcription-review")).toBeVisible({ timeout: 30_000 });
  await reviews.getByTestId("request-transcription-review").click();
  await expect(reviews.getByTestId("review-cards")).toBeVisible({ timeout: 90_000 });
  for (const s of SCREENSHOT_MATRIX) {
    await page.setViewportSize({ width: s.width, height: s.height });
    await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), s.theme);
    await page.waitForTimeout(300);
    await shoot(page, SHOTS, "own-audio-review", s.theme);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "paper"));

  // Delete: one question names the recording; the project and its recording go.
  const status = (aid: string) =>
    page.evaluate(
      async (a) => (await fetch(`/api/audio/${a}`, { headers: { Range: "bytes=0-0" } })).status,
      aid,
    );
  expect([200, 206]).toContain(await status(own?.audioId as string));
  let question = "";
  page.once("dialog", (d) => {
    question = d.message();
    void d.accept();
  });
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/transcribe$/, { timeout: 30_000 });
  expect(question).toContain("its recording");
  // A media GET from the page itself (the server wants Sec-Fetch-Site: same-origin for audio).
  expect(await status(own?.audioId as string)).toBe(404);
});

test("a pickup plays before bar one, loops with it and travels to Studio", async ({ page }) => {
  test.setTimeout(120000);
  await seed(page, "own-audio project");
  await page.goto("/transcribe");
  const buffer = makeWav({ bpm: 120, bars: 2, leadInSec: 0.5 });
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({ name: "Pickup.wav", mimeType: "audio/wav", buffer });
  await expect(page).toHaveURL(/\/transcribe\/tr/);
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  expect((await api(page, "PATCH", path, { bpm: 120, meter: "4/4", downbeatS: 0.5 })).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  const cm = page.locator(".cm-content").first();
  const code = 'setcpm(120/4)\n\nmel: note("<[~ ~ ~ a3] a4 a5>").s("sine")';
  await cm.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  const choice = page.getByTestId("draft-pickup");
  await choice.selectOption("1");
  await expect(page.getByTestId("pickup-example")).toContainText("[~ ~ ~ g4] c5");
  await expect(cm).toContainText("[~ ~ ~ a3] a4 a5");
  await page.getByTestId("save-version").click();
  await expect(page.getByTestId("version-state")).toHaveText("Saved v1");
  await page.reload();
  await expect(choice).toHaveValue("1");
  await expect(cm).toContainText("[~ ~ ~ a3] a4 a5");
  await page.getByRole("button", { name: "Loop pickup and bar 1" }).click();
  await page.getByRole("radio", { name: "Mine" }).click();
  // Listen to at least one full repeat. Only the low pickup (220 Hz)
  // and bar 1 (440) may sound. The second full bar is an octave higher.
  const pitches = await livePitchOrder(page, 3600);
  expect(pitches).toContain(220);
  expect(pitches).toContain(440);
  expect(pitches).not.toContain(880);
  await page.getByTestId("transport-play").click();
  const copy = page.getByTestId("transcription-variation");
  await expect(page.getByTestId("loop-label")).toHaveText("pickup + bar 1");
  await expect(copy).toContainText("Studio reads v1 as a pickup and 2 full bars");
  await choice.selectOption("");
  await expect(copy).not.toContainText("as a pickup");
  await choice.selectOption("1");
  await page.getByText("How do I keep the band in time?").click();
  await expect(page.getByTestId("pickup-example")).toContainText('.struct("<~ x x>")');
  await expect(copy).toContainText("write your pickup and save another version first");
  await copy.getByRole("button", { name: "Write in Studio" }).click();
  await expect(page).toHaveURL(/\/studio\/[^/?]+$/);
  const sk = await api<{ versions: unknown[] }>(page, "GET", `/sketches/${page.url().split("/").at(-1)}`);
  expect(sk.body.versions[0]).toMatchObject({ code, analysis: { bars: 3, pickup: { units: [1, 1] } } });
});
test("listen to two beats, thin the recording, and return to the saved loop", async ({ page }) => {
  await seed(page, "own-audio project");
  // Three continuous tones so the live analyser can distinguish an
  // actual filter from a change to the recording's overall gain.
  await page.goto("/transcribe");
  const buffer = makeWav({ bpm: 120, bars: 8 });
  for (let i = 44; i < buffer.length; i += 2) {
    const t = (Math.PI * (i - 44)) / 22050;
    buffer.writeInt16LE(Math.round(4000 * (Math.sin(t * 82) + Math.sin(t * 220) + Math.sin(t * 660))), i);
  }
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({ name: "two.wav", mimeType: "audio/wav", buffer });
  await expect(page).toHaveURL(/\/transcribe\/tr/);
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  expect((await api(page, "PATCH", path, { bpm: 120, meter: "6/8", downbeatS: 0.5 })).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  const focus = page.getByRole("region", { name: "Listen closely" });
  const button = (name: string) => focus.getByRole("button", { name, exact: true });
  await page.getByTestId("transcribe-project").focus();
  await page.keyboard.press("l");
  await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
  await button("Loop two beats").click();
  await expect(focus).toContainText("bar 1, beat 1");
  await expect(button("One beat earlier")).toBeDisabled();
  const diff = (middle = false) =>
    page.evaluate((mid) => {
      type Oak = { master: { analyser: AnalyserNode } };
      const a = (globalThis as { __oakStrudel?: Oak }).__oakStrudel?.master.analyser;
      if (!a) return null;
      const bins = new Float32Array(a.frequencyBinCount);
      a.getFloatFrequencyData(bins);
      const band = (hz: number) => {
        const i = Math.round((hz * a.fftSize) / a.context.sampleRate);
        return Math.max(...bins.slice(Math.max(0, i - 1), i + 2));
      };
      const lo = band(82),
        hi = band(660);
      if (mid) return band(220) < -54 ? null : band(220) - Math.max(lo, hi);
      return Math.max(lo, hi) < -54 ? null : lo - hi;
    }, middle);
  const balanced = async () => expect.poll(async () => Math.abs((await diff()) ?? 99)).toBeLessThan(5);
  await balanced();
  await button("Low end").click();
  await expect.poll(() => diff()).toBeGreaterThan(24);
  await button("One beat later").click();
  await expect(focus).toContainText("bar 1, beat 2");
  await button("One beat later").click();
  await expect(focus).toContainText("bar 2, beat 1");
  await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
  await button("Above the bass").click();
  await expect.poll(() => diff()).toBeLessThan(-14);
  await button("Middle notes").click();
  await expect.poll(() => diff(true)).toBeGreaterThan(11);
  await button("Full sound").click();
  await balanced();
  await button("Stop and return").click();
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Play/);
  await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
  await expect(page.getByTestId("position")).toContainText("0:00.5");
  // Find a pickup, keep the fractional loop, and reopen it. The comparison
  // addresses only the kept loop, while its waveform follows the audition.
  await button("Loop two beats").click();
  const region = page.getByTestId("waveform").locator('[part~="ab-loop"]');
  const left = async () => (await region.boundingBox())?.x ?? 0;
  await expect(region).toBeVisible();
  const from = await left();
  await button("One beat later").click();
  await expect.poll(left).toBeGreaterThan(from + 5);
  const comparison = page.getByTestId("reading-comparison");
  await comparison.locator("summary").click();
  await expect(comparison).toContainText("Keep these beats");
  await button("Keep these beats").click();
  await expect(page.getByTestId("loop-label")).toContainText("0:01.0–0:02.0");
  await expect(comparison).not.toContainText("Keep these beats");
  await expect
    .poll(async () => (await api<{ settings: { loop: unknown } }>(page, "GET", path)).body.settings.loop)
    .toEqual({ startS: 1, endS: 2 });
  await button("Low end").click();
  await page.reload();
  await expect(button("Full sound")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("loop-label")).toContainText("0:01.0–0:02.0");
});

test("Low end balances a quiet bass against the learner’s pitch, including quieter recordings", async ({
  page,
}) => {
  await seed(page, "own-audio project");
  await page.goto("/transcribe");
  const buffer = makeWav({ bpm: 75, bars: 4 });
  for (let i = 44; i < buffer.length; i += 2) {
    const t = (Math.PI * (i - 44)) / 22050;
    buffer.writeInt16LE(Math.round(600 * Math.sin(t * 110) + 6200 * Math.sin(t * 660)), i);
  }
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({ name: "soft bass.wav", mimeType: "audio/wav", buffer });
  await expect(page).toHaveURL(/\/transcribe\/tr/);
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  expect((await api(page, "PATCH", path, { bpm: 75, meter: "4/4", downbeatS: 0 })).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  await page.getByRole("button", { name: "Low end", exact: true }).click();
  await page.getByRole("button", { name: "Find one note" }).click();
  const match = page.getByTestId("find-pitch");
  await expect(match).toContainText("Try Pure");
  await match.getByLabel("Try this pitch").selectOption("45");
  const [bass, ref] = await page.evaluate(async () => {
    type Oak = { master: { level(): { rms: number } } };
    const oak = (globalThis as { __oakStrudel?: Oak }).__oakStrudel;
    if (!oak) throw Error("No meter");
    const start = performance.now();
    let bass = 0,
      ref = 0;
    while (performance.now() - start < 1400) {
      const t = performance.now() - start;
      const { rms } = oak.master.level();
      if (t < 470) bass = Math.max(bass, rms);
      if (t > 600) ref = Math.max(ref, rms);
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
    return [bass, ref] as const;
  });
  expect(bass).toBeGreaterThan(0.023);
  expect(ref).toBeGreaterThan(0.02);
  expect(Math.abs(20 * Math.log10(bass / ref))).toBeLessThan(4);
  const raise = match.getByRole("button", { name: "Hear both an octave higher" });
  await raise.click();
  await expect(raise).toHaveAttribute("aria-pressed", "true");
  await expect(match).toContainText("You hear a3. Keep and copy still use a2.");
  await match.getByRole("button", { name: "Keep this note" }).click();
  await match.getByLabel("Try this pitch").selectOption("57");
  // Two cells at A2, then the learner’s A2 and A3. The lifted audition
  // should emit only A3 and A4 here. The dominant 660 Hz stays filtered.
  expect(await livePitchOrder(page, 2200)).toEqual([220, 440]);
  await expect(match).toContainText("Kept a2");
  await expect(match.getByRole("button", { name: "Copy a3", exact: true })).toBeVisible();
  await match.getByLabel("Try this pitch").selectOption("45");
  await match.getByRole("button", { name: "Clear reference" }).click();
  await match.getByRole("button", { name: "Previous step of the count" }).click();
  await match.getByLabel("Recording length").selectOption("2");
  await match.getByLabel("Skip the attack").check();
  await match.getByRole("button", { name: "Keep this note" }).click();
  await expect(match).toContainText("Bar 1 · beat 3");
  const pair = match.getByRole("button", { name: "Compare the pair" });
  await pair.click();
  await page.waitForTimeout(3300);
  await expect(pair).toHaveAttribute("aria-pressed", "true");
  await match.getByRole("button", { name: "Build a chord" }).click();
  await expect(match.getByLabel("Recording length")).toHaveValue("2");
  await expect(match.getByLabel("Skip the attack")).toBeChecked();
  await match.getByRole("button", { name: "Back to one note" }).click();
  await expect(match.getByLabel("Recording length")).toHaveValue("2");
  await page.getByRole("button", { name: "Full sound", exact: true }).click();
  await expect(raise).toHaveCount(0);
  await expect(match).not.toContainText("Try Pure");
  await expect(match.getByLabel("Try this pitch")).toHaveValue("45");
});

async function livePitchOrder(page: import("@playwright/test").Page, duration: number) {
  return page.evaluate(async (duration) => {
    type Oak = { master: { analyser: AnalyserNode } };
    const a = (globalThis as { __oakStrudel?: Oak }).__oakStrudel?.master.analyser;
    if (!a) throw new Error("Missing analyser");
    const bins = new Float32Array(a.frequencyBinCount);
    const notes: number[] = [];
    const start = performance.now();
    while (performance.now() - start < duration) {
      a.getFloatFrequencyData(bins);
      const power = (hz: number) => {
        const i = Math.round((hz * a.fftSize) / a.context.sampleRate);
        return Math.max(...bins.slice(Math.max(0, i - 1), i + 2));
      };
      const highest = [220, 440, 880].sort((a, b) => power(b) - power(a))[0];
      if (highest && power(highest) > -42 && highest !== notes.at(-1)) notes.push(highest);
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    return notes;
  }, duration);
}

test("match one pitch against a recording and leave the count, loop and draft alone", async ({
  page,
}, info) => {
  await seed(page, "own-audio project");
  await page.goto("/transcribe");
  const buffer = makeWav({ bpm: 75, bars: 4 });
  for (let i = 44; i < buffer.length; i += 2) {
    const t = (i - 44) / (2 * 22050);
    const hz = t < 0.4 ? 220 : 880;
    buffer.writeInt16LE(Math.round(6000 * Math.sin(2 * Math.PI * hz * t)), i);
  }
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({ name: "A string.wav", mimeType: "audio/wav", buffer });
  await expect(page).toHaveURL(/\/transcribe\/tr/);
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  expect((await api(page, "PATCH", path, { bpm: 75, meter: "4/4", downbeatS: 0 })).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  const cm = page.locator(".cm-content").first();
  const code = await cm.textContent();
  await page.getByTestId("transcribe-project").focus();
  await page.keyboard.press("l");
  await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
  await page.getByRole("button", { name: "Find one note" }).click();
  const find = page.getByTestId("find-pitch");
  await expect(find).toContainText("Bar 1 · beat 1");
  await expect(find.getByRole("button", { name: "Previous step of the count" })).toBeDisabled();
  await find.getByLabel("Try this pitch").selectOption("69");
  const tones = await livePitchOrder(page, 1650);
  expect(tones).toEqual([220, 440]);
  const previousBar = find.getByRole("button", { name: "Previous bar", exact: true });
  await expect(previousBar).toBeDisabled();
  await find.getByRole("button", { name: "Next bar", exact: true }).click();
  await expect(find).toContainText("Bar 2 · beat 1");
  expect(await livePitchOrder(page, 650)).toEqual([880]);
  await previousBar.click();
  await expect(find).toContainText("Bar 1 · beat 1");
  expect(await livePitchOrder(page, 650)).toEqual([220]);
  await expect(find.getByLabel("Try this pitch")).toHaveValue("69");
  const guesses = find.getByTestId("two-guesses");
  await guesses.locator("summary").click();
  await guesses.getByRole("button", { name: "Set A · a4" }).click();
  await find.getByLabel("Try this pitch").selectOption("81");
  await guesses.getByRole("button", { name: "Recording, A, recording, B" }).click();
  expect(await livePitchOrder(page, 2950)).toEqual([220, 440, 220, 880]);
  await guesses.getByRole("button", { name: "A then B over recording" }).click();
  await expect(guesses.getByRole("button", { name: "Stop comparison" })).toBeVisible();
  await guesses.getByRole("button", { name: "Use A · a4" }).click();
  await expect(find.getByLabel("Try this pitch")).toHaveValue("69");
  await expect(guesses.getByRole("button", { name: "Set A · a4" })).toBeVisible();
  await guesses.locator("summary").click();
  await guesses.locator("summary").click();
  await guesses.getByRole("button", { name: "Set A · a4" }).click();
  const nextBeat = find.getByRole("button", { name: "Next step of the count" });
  await nextBeat.click();
  await expect(guesses.getByRole("button", { name: "Set A · a4" })).toBeVisible();
  await find.getByLabel("Try this pitch").selectOption("70");
  await guesses.getByRole("button", { name: /Set A · (bb4|as4)/ }).click();
  await find.getByRole("button", { name: "Previous step of the count" }).click();
  await expect(guesses.locator("summary")).toContainText("A is a4");
  await guesses.getByRole("button", { name: "Use A · a4" }).click();
  await guesses.locator("summary").click();
  // The bright tone carries a second harmonic. Pure keeps the same fundamental alone.
  const secondHarmonic = async (tone: string) => {
    await find.getByRole("combobox", { name: "Tone" }).selectOption(tone);
    return page.evaluate(async () => {
      type Oak = { master: { analyser: AnalyserNode } };
      const a = (globalThis as { __oakStrudel?: Oak }).__oakStrudel?.master.analyser;
      if (!a) throw new Error("Missing analyser");
      const bins = new Float32Array(a.frequencyBinCount);
      const peaks = (hz: number) => {
        const i = Math.round((hz * a.fftSize) / a.context.sampleRate);
        return Math.max(...bins.slice(i - 1, i + 2));
      };
      const start = performance.now();
      let strength = -150;
      while (performance.now() - start < 1500) {
        a.getFloatFrequencyData(bins);
        if (peaks(440) > -42) strength = Math.max(strength, peaks(880));
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      return strength;
    });
  };
  expect(await secondHarmonic("Bright")).toBeGreaterThan(-50);
  expect(await secondHarmonic("Pure")).toBeLessThan(-60);
  // A loud import used to mask the learner’s pitch, especially on Together.
  // Read the two actual signals, not the slider positions.
  await find.getByRole("button", { name: "Together" }).click();
  const relative = await page.evaluate(async () => {
    type Oak = { master: { analyser: AnalyserNode } };
    const a = (globalThis as { __oakStrudel?: Oak }).__oakStrudel?.master.analyser;
    if (!a) throw Error("No master");
    const bins = new Float32Array(a.frequencyBinCount);
    const peak = (hz: number) => {
      const i = Math.round((hz * a.fftSize) / a.context.sampleRate);
      return Math.max(...bins.slice(i - 1, i + 2));
    };
    const start = performance.now();
    const pairs = [];
    while (performance.now() - start < 700) {
      a.getFloatFrequencyData(bins);
      const file = peak(220),
        reference = peak(440);
      if (Math.min(file, reference) > -48) pairs.push(file - reference);
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
    const ordered = pairs.sort((a, b) => a - b);
    return ordered[Math.floor(ordered.length / 2)] ?? 100;
  });
  expect(Math.abs(relative)).toBeLessThan(3);
  await expect(find.getByLabel("Try this pitch")).toHaveValue("69");
  await find.getByRole("button", { name: "Build a chord" }).click();
  const chord = find.getByRole("group", { name: "Build a chord by ear" });
  await find.getByLabel("Try this pitch").selectOption("76");
  await expect(chord).toContainText('note("[a4,e5]")');
  await chord.getByLabel("Skip the attack").check();
  await expect(find).toContainText("Bar 1 · beat 1");
  await chord.getByRole("button", { name: "Compare chord" }).click();
  const stages = await page.evaluate(async () => {
    type Oak = { master: { analyser: AnalyserNode } };
    const analyzer = (globalThis as { __oakStrudel?: Oak }).__oakStrudel?.master.analyser;
    if (!analyzer) throw Error("No master");
    const result: number[] = [];
    const bins = new Float32Array(analyzer.frequencyBinCount);
    const start = performance.now();
    while (performance.now() - start < 2250) {
      analyzer.getFloatFrequencyData(bins);
      let mask = 0;
      for (const [hz, bit] of [
        [220, 1],
        [440, 2],
        [659, 4],
      ] as const) {
        const i = Math.round((hz * analyzer.fftSize) / analyzer.context.sampleRate);
        if (Math.max(...bins.slice(i - 1, i + 2)) > -40) mask |= bit;
      }
      if (mask && result.at(-1) !== mask) result.push(mask);
      await new Promise((resolve) => setTimeout(resolve, 22));
    }
    return result;
  });
  const first = stages.indexOf(1);
  const two = stages.indexOf(6, first + 1);
  expect(first, JSON.stringify(stages)).toBeGreaterThanOrEqual(0);
  expect(two, JSON.stringify(stages)).toBeGreaterThan(first);
  expect(stages.indexOf(7, two + 1), JSON.stringify(stages)).toBeGreaterThan(two);
  await chord.getByLabel("Recording length").selectOption("1");
  await find.getByRole("button", { name: "Hear this span" }).click();
  expect(await livePitchOrder(page, 1000)).toEqual([220, 880]);
  await chord.getByLabel("Recording length").selectOption("2");
  await find.getByRole("button", { name: "Hear this span" }).click();
  await page.waitForTimeout(1040);
  await expect(find.getByRole("button", { name: "Hear this span" })).toHaveAttribute("aria-pressed", "true");
  await expect(find.getByRole("button", { name: "Hear this span" })).toHaveAttribute("aria-pressed", "false");
  await chord.getByRole("button", { name: "Mute a4 in chord" }).click();
  await expect(chord).toContainText('note("e5")');
  await chord.getByRole("button", { name: "Hear a4 in chord" }).click();
  await chord.getByRole("button", { name: "Keep e5 in chord" }).click();
  await find.getByLabel("Try this pitch").selectOption("72");
  await find.getByRole("combobox", { name: "Tone" }).selectOption("Keys");
  await expect(chord).toContainText('note("[a4,c5,e5]")');
  await find.screenshot({ path: info.outputPath("playing-chord.png") });
  await chord.getByRole("button", { name: "Release e5" }).click();
  await expect(chord).toContainText('note("[a4,c5]")');
  await guesses.locator("summary").click();
  await guesses.getByRole("button", { name: "Set A · a4 + c5" }).click();
  await chord.getByRole("button", { name: "Move a4" }).click();
  await expect(find.getByLabel("Try this pitch")).toHaveValue("69");
  await find.getByLabel("Try this pitch").selectOption("68");
  await expect(chord).toContainText('note("[ab4,c5]")');
  await guesses.getByRole("button", { name: "A then B over recording" }).click();
  await guesses.getByRole("button", { name: "Use B · ab4 + c5" }).click();
  await expect(chord).toContainText('note("[ab4,c5]")');
  await chord.getByRole("button", { name: "Keep ab4 in chord" }).click();
  await chord.getByRole("button", { name: "Release ab4" }).click();
  await expect(chord).toContainText('note("c5")');
  await expect(find.getByLabel("Try this pitch")).toHaveValue("72");
  await chord.getByRole("button", { name: "Back to one note" }).click();
  await expect(chord).toHaveCount(0);
  expect(await cm.textContent()).toBe(code);
  await find.getByRole("combobox", { name: "Tone" }).selectOption("Pure");
  await find.getByLabel("Try this pitch").selectOption("69");
  await find.getByRole("button", { name: "Keep this note" }).click();
  await expect(find).toContainText("Kept a4 at Bar 1 · beat 1");
  const pair = find.getByRole("button", { name: "Compare the pair" });
  await expect(pair).toBeEnabled();
  await find.getByRole("button", { name: "Try an octave lower" }).click();
  await expect(find).toContainText("one octave down");
  expect(await livePitchOrder(page, 2600)).toEqual([220, 880, 440, 220]);
  await pair.focus();
  await page.keyboard.press("Shift+ArrowUp");
  await expect(find.getByLabel("Try this pitch")).toHaveValue("69");
  await page.keyboard.press("ArrowUp");
  await expect(find).toContainText("a half step up");
  await page.keyboard.press("ArrowUp");
  await expect(find).toContainText("a whole step up");
  await pair.click();
  await expect(pair).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: info.outputPath("pitch-pair.png") });
  await find.getByRole("button", { name: "Clear reference" }).click();
  await expect(pair).toHaveCount(0);
  await expect(find.getByRole("button", { name: "Stop", exact: true })).toBeHidden();
  await find.getByLabel("Try this pitch").selectOption("69");
  await find.getByRole("button", { name: "Previous step of the count" }).click();
  await find.getByRole("button", { name: "Next step of the count" }).click();
  await expect(find).toContainText("beat 1 · &");
  expect(await livePitchOrder(page, 650)).toEqual([880]);
  await find.getByRole("button", { name: "Try a half step lower" }).click();
  await expect(find.getByLabel("Try this pitch")).toHaveValue("68");
  await find.getByRole("button", { name: "Together" }).click();
  await find.getByRole("button", { name: "Stop", exact: true }).click();
  await page.getByRole("button", { name: "Close pitch match" }).click();
  await expect(page.getByTestId("loop-label")).toHaveText("bar 1");
  expect(await cm.textContent()).toBe(code);

  const wave = page.getByTestId("waveform");
  await wave.scrollIntoViewIfNeeded();
  const selectNearThree = async () => {
    const third = await wave.locator('[part~="bar-2"]').boundingBox();
    const fourth = await wave.locator('[part~="bar-3"]').boundingBox();
    if (!third || !fourth) throw new Error("Missing bar lines");
    await page.mouse.move(third.x - 4, third.y + 55);
    await page.mouse.down();
    await page.mouse.move(fourth.x + 1, fourth.y + 55, { steps: 20 });
    await page.mouse.up();
  };
  await selectNearThree();
  await expect(page.getByTestId("loop-label")).toHaveText("bar 3");
  await page.getByRole("button", { name: "Find one note" }).click();
  await expect(find).toContainText("Bar 3 · beat 1");
  await page.getByRole("button", { name: "Close pitch match" }).click();
  await page.getByRole("button", { name: "Loop on (L)" }).click();
  await wave.scrollIntoViewIfNeeded();
  await page.keyboard.down("Alt");
  await selectNearThree();
  await page.keyboard.up("Alt");
  await expect(page.getByTestId("loop-label")).toContainText("bars 2–4");
});

test("local chord help stays usable with tutor off and drafts only the chosen pitches on request", async ({
  page,
}) => {
  test.setTimeout(110000);
  await seed(page, "own-audio project");
  await page.setViewportSize({ width: 1440, height: 900 });
  const mode = async (backend: "auto" | "off") => {
    const change = await api(page, "PUT", "/settings/tutor", {
      value: { backend, softMonthlyUsd: 25, softWarnedMonth: null },
    });
    expect(change.status).toBe(200);
  };
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/tutor/")) writes.push(r.url());
  });
  const find = page.getByTestId("find-pitch");
  const help = find.getByText("How can I check this by ear?");
  const draft = find.getByRole("button", { name: "Draft a tutor question" });
  const play = async () => {
    await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
    await page.getByRole("button", { name: "Find one note" }).click();
    await find.getByLabel("Try this pitch").selectOption("53");
    await find.getByRole("button", { name: "Build a chord" }).click();
    await find.getByLabel("Try this pitch").selectOption("60");
    await find.getByRole("button", { name: "Keep c4 in chord" }).click();
    await find.getByLabel("Try this pitch").selectOption("57");
    await find.getByRole("button", { name: "Mute c4 in chord" }).click();
    await help.click();
    await expect(find.getByText(/Mute one note for a listen/)).toBeVisible();
  };
  await mode("off");
  try {
    await importWav(page);
    const path = `/transcriptions/${page.url().split("/").pop()}`;
    expect((await api(page, "PATCH", path, { bpm: 120, meter: "4/4", downbeatS: 0.5 })).status).toBe(200);
    await page.reload();
    await play();
    await expect(draft).toHaveCount(0);
  } finally {
    await mode("auto");
  }
  await page.reload();
  await play();
  await page.getByRole("button", { name: "Middle notes" }).click();
  await find.getByLabel("Recording length").selectOption("2");
  await find.getByLabel("Skip the attack").check();
  await draft.click();
  const box = page.getByTestId("composer");
  await expect(box).toBeFocused({ timeout: 10000 });
  await expect(box).toHaveValue(/f3, a3 together/);
  await expect(box).toHaveValue(/Middle notes, two beats, Skip the attack/);
  await expect(box).not.toHaveValue(/c4|groove|\.wav|audioId/);
  await box.fill(`I’m unsure about the second note. ${await box.inputValue()}`);
  await expect(box).toHaveValue(/second note/);
  expect(writes).toEqual([]);
});

test("one count-in then two bars of recording, with a choice between three beats and two", async ({
  page,
}, info) => {
  test.setTimeout(110000);
  await seed(page, "own-audio project");
  await page.setViewportSize({ width: 1280, height: 720 });
  await importWav(page);
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  const read = async () =>
    (await api<{ bpm: number; meter: string; downbeatS: number }>(page, "GET", path)).body;
  expect((await api(page, "PATCH", path, { bpm: 90, meter: "3/4", downbeatS: 0.5 })).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  const tempo = page.getByTestId("tempo-card");
  await expect(tempo).toContainText("9/8 (2+2+2+3)");
  await expect(tempo).not.toContainText("9/8i");
  await expect(tempo).toContainText("Tap 1, 2, 3");
  const cm = page.locator(".cm-content").first();
  await cm.click();
  await page.keyboard.press("ControlOrMeta+a");
  const code = 'setcpm(90/3)\nmel: note("a4 f4 g4").s("piano")';
  await page.keyboard.insertText(code);
  const count = page.getByRole("region", { name: "Count over recording" });
  await page.getByRole("button", { name: "Hear count over recording" }).click();
  await expect(count.getByRole("status")).toHaveText("Count in", { timeout: 5000 });
  await expect(count.locator('[aria-current="step"]')).toHaveCount(1);
  await expect(count.locator('[data-count-weight="beat"]')).toHaveCount(2);
  await count.getByLabel("Try a count").selectOption("6/8");
  const heard = await page.evaluate(async () => {
    type Oak = { master: { analyser: AnalyserNode } };
    const master = (globalThis as { __oakStrudel?: Oak }).__oakStrudel?.master.analyser;
    if (!master) throw Error();
    // Use a separate unsmoothed analyser. The normal meter smooths out
    // short clicks, and its reading depends on the frame rate.
    const analyzer = master.context.createAnalyser();
    analyzer.smoothingTimeConstant = 0;
    master.connect(analyzer);
    const bins = new Float32Array(analyzer.frequencyBinCount);
    const start = performance.now();
    const bright = (hz: number) => {
      const i = Math.round((hz * analyzer.fftSize) / analyzer.context.sampleRate);
      return Math.max(...bins.slice(i - 1, i + 2)) > -47;
    };
    let before = 0,
      after = 0,
      clicks = 0;
    while (performance.now() - start < 5800) {
      analyzer.getFloatFrequencyData(bins);
      const t = performance.now() - start;
      if (t < 1600 && bright(220)) before++;
      if (t > 2300 && bright(220)) after++;
      if (t > 2300 && (bright(784) || bright(523)) && (bright(220) || bright(294))) clicks++;
      await new Promise((resolve) => setTimeout(resolve, 12));
    }
    master.disconnect(analyzer);
    return { before, after, clicks };
  });
  expect(heard.before).toBe(0);
  expect(heard.after).toBeGreaterThan(10);
  expect(heard.clicks).toBeGreaterThan(1);
  await expect(count.locator('[data-count-weight="beat"]')).toHaveCount(1);
  await expect(count).toContainText("1 la li, 2 la li");
  await expect(count.getByRole("status")).toHaveText("bars 1–2");
  await count.screenshot({ path: info.outputPath("count.png") });
  expect(await read()).toMatchObject({ bpm: 90, meter: "3/4", downbeatS: 0.5 });
  await expect(count).toContainText("three pairs or two groups of three");
  const later = count.getByRole("button", { name: "Later bars" });
  const earlier = count.getByRole("button", { name: "Earlier bars" });
  await expect(earlier).toBeDisabled();
  for (const start of [3, 5, 7]) {
    await later.click();
    await expect(count).toContainText(`then bars ${start}–${start + 1}`);
  }
  await expect(later).toBeDisabled();
  await count.getByRole("button", { name: "Hear 3/4 again" }).click();
  await expect(count).toContainText("then bars 7–8");
  await earlier.click();
  await expect(count).toContainText("then bars 5–6");
  await count.getByRole("button", { name: "Stop count" }).click();
  await expect(count.locator('[aria-current="step"]')).toHaveCount(0);
  await count.getByLabel("Try a count").selectOption("6/8");
  await count.getByRole("button", { name: "Use 6/8 · 60 dotted quarters/min" }).click();
  await expect.poll(read).toMatchObject({ bpm: 60, meter: "6/8", downbeatS: 0.5 });
  await expect(count).toHaveCount(0);
  await expect(cm).toContainText('mel: note("a4 f4 g4")');
  await expect(cm).toContainText("setcpm(90/3)");
  // The new pulse may require a recurring decimal. The round trip must keep bar starts fixed.
  expect((await api(page, "PATCH", path, { bpm: 84.1, meter: "3/4" })).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("recording-draft")).toContainText("Draft restored");
  await expect(page.getByTestId("version-state")).toHaveText("Unsaved code");
  for (const [meter, shown] of [
    ["6/8", "56.1"],
    ["3/4", "84.1"],
  ] as const) {
    await page.getByRole("button", { name: "Hear count over recording" }).click();
    await count.getByLabel("Try a count").selectOption(meter);
    await count.getByRole("button", { name: new RegExp(`Use ${meter} · ${shown}`) }).click();
    await expect.poll(async () => (await read()).meter).toBe(meter);
    await expect(page.getByTestId("bpm-input")).toHaveValue(shown);
    expect((await read()).bpm).toBeCloseTo(meter === "6/8" ? (84.1 * 2) / 3 : 84.1, 8);
  }
  await expect(cm).toContainText("setcpm(90/3)");
  await page.getByTestId("save-version").click();
  await expect(page.getByTestId("version-state")).toHaveText("Saved v1");
  await expect(page.getByTestId("recording-draft")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("version-state")).toHaveText("Saved v1");
  await expect(cm).toContainText('mel: note("a4 f4 g4")');
});

test("typing a tempo before the meter save returns keeps the chosen count and key", async ({ page }) => {
  await seed(page, "own-audio project");
  await importWav(page);
  const path = `/transcriptions/${new URL(page.url()).pathname.split("/").pop()}`;
  const read = async () => (await api(page, "GET", path)).body;
  await page.getByRole("button", { name: "Bar 1 starts here" }).click();
  await expect(page.getByTestId("downbeat")).toHaveText("0:00.0");
  let release = () => {};
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(`**${path}`, async (route) => {
    const req = route.request();
    if (req.method() !== "PATCH" || req.postDataJSON().meter !== "3/4") return route.continue();
    const response = await route.fetch();
    await wait;
    await route.fulfill({ response });
  });
  const waltz = page.getByTestId("tap-step").getByRole("radio", { name: /3\/4/ });
  try {
    await waltz.click();
    await expect.poll(read).toMatchObject({ meter: "3/4" });
    const bpm = page.getByTestId("bpm-input");
    await bpm.pressSequentially("104");
    await bpm.press("Enter");
    await page.getByTestId("key-tonic").selectOption("A");
  } finally {
    release();
  }
  await expect.poll(read).toMatchObject({ meter: "3/4", bpm: 104, downbeatS: 0, key: { tonic: "A" } });
  await page.reload();
  await expect(waltz).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("bpm-input")).toHaveValue("104");
  await expect(page.getByTestId("key-tonic")).toHaveValue("A");
});

test("fine-tuning the recording clears a draft pitch preview and leaves the original text ready to save", async ({
  page,
}) => {
  await seed(page, "own-audio project");
  await importWav(page);
  await page.getByTestId("bpm-input").fill("120");
  await page.getByTestId("project-title").click();
  await page.getByRole("button", { name: "Bar 1 starts here" }).click();
  const editor = page.locator(".cm-content").first();
  const line = 'melody: note("a4 d5").s("sine")';
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(line);
  const match = page.getByTestId("pitch-match");
  await match.locator("summary").click();
  const draft = match.getByRole("slider", { name: "Draft pitch" });
  await draft.press("ArrowRight");
  await expect(page.getByTestId("version-state")).toHaveText("Pitch preview only");
  await page.getByRole("slider", { name: "Fine-tune" }).press("ArrowRight");
  await expect(page.getByTestId("transport-cents")).toContainText("+5¢");
  await expect(draft).toBeHidden();
  await expect(page.getByTestId("version-state")).toHaveText("Unsaved code");
  await page.getByTestId("save-version").click();
  await expect(page.getByTestId("version-state")).toHaveText("Saved v1");
  await match.getByRole("button", { name: "Restore original pitch" }).click();
  await expect(draft).toHaveValue("0");
  await page.reload();
  await expect(editor).toHaveText(line);
});

test("Hear both plays the entire recording twice from start to finish with no stray opening note", async ({
  page,
}) => {
  await seed(page, "own-audio project");
  await page.goto("/transcribe");
  // Four seconds exactly. A4 in the draft, a low A3 in the file, then A5
  // in the draft. The last beat and any time past the file should be quiet.
  const buffer = makeWav({ bpm: 480 / 3.5, bars: 2 });
  for (let i = 44; i < buffer.length; i += 2) {
    const t = (i - 44) / (2 * 22050);
    buffer.writeInt16LE(t > 1 && t < 1.75 ? Math.round(10000 * Math.sin(440 * Math.PI * t)) : 0, i);
  }
  await page
    .getByTestId("import")
    .locator("input[type=file]")
    .setInputFiles({ name: "Two bars.wav", mimeType: "audio/wav", buffer });
  await expect(page).toHaveURL(/\/transcribe\/tr/);
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  expect((await api(page, "PATCH", path, { bpm: 120, meter: "4/4", downbeatS: 0 })).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  const cm = page.locator(".cm-content").first();
  await cm.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText('melody: note("<[a4 ~] [a5 ~]>").s("sine").gain(.65)');
  const key = page.getByTestId("pitch-match");
  await key.locator("summary").click();
  for (let take = 0; take < 2; take++) {
    await key.getByRole("button", { name: "Hear both" }).click();
    await expect(key.getByRole("button", { name: "Pause both" })).toBeVisible({ timeout: 30000 });
    const heard = await livePitchOrder(page, 4600);
    expect(heard).toEqual([440, 220, 880]);
    await expect(page.getByTestId("position")).toHaveText("0:04.0 / 0:04.0");
  }
});
