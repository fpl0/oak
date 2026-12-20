import type { OakStrudel } from "@oak/strudel";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { cents, pitchAt, startCapture, stopCapture } from "../../album/e2e/support.ts";

type AudioWindow = typeof globalThis & { __oakStrudel: OakStrudel };

const key = (scope: Locator, note: string) =>
  scope
    .getByRole("group", { name: "Reference piano" })
    .getByRole("button", { name: `Play ${note}`, exact: true });
async function setLine(page: Page, editor: Locator, text: string) {
  await editor.focus();
  await editor.press("ControlOrMeta+a");
  await page.keyboard.insertText(text);
  await expect(editor).toHaveText(text);
}

async function levelsAfterAttack(page: Page) {
  const { a, sr } = await stopCapture(page);
  const start = a.findIndex((x) => Math.abs(x) > 0.003);
  expect(start).toBeGreaterThanOrEqual(0);
  return (at: number) => {
    const slice = a.subarray(start + Math.round(at * sr), start + Math.round((at + 0.04) * sr));
    expect(slice.length).toBeGreaterThan(sr * 0.039);
    return Math.sqrt(slice.reduce((sum, x) => sum + x * x, 0) / slice.length);
  };
}

test("the two-note warm-up separates the pitches and leaves its written rest audible", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Follow a melody", exact: true }).click({ timeout: 30000 });
  const panel = page.getByTestId("follow-line");
  await panel.getByText("Warm up with two notes", { exact: true }).click();
  const hear = panel.getByRole("button", { name: "Hear two notes" });
  await expect(hear).toBeVisible();
  await page.waitForFunction(() => !!(globalThis as AudioWindow).__oakStrudel);
  await startCapture(page, false);
  await hear.click();
  await expect(hear).toBeHidden();
  await expect(hear).toBeVisible({ timeout: 15000 });
  const phrase = await levelsAfterAttack(page);
  // Two attacks at 82 BPM, then the third beat is a rest.
  expect(phrase(0.1)).toBeGreaterThan(0.001);
  expect.soft(phrase(0.66)).toBeLessThan(0.0001);
  expect(phrase(0.85)).toBeGreaterThan(0.001);
  expect.soft(phrase(1.7)).toBeLessThan(0.0001);
  await panel.getByText("Count on the piano", { exact: true }).click();
  const keyboard = panel.getByRole("group", { name: "Piano for this jump" });
  await startCapture(page, false);
  await keyboard.getByRole("button").nth(11).click();
  await page.waitForTimeout(1100);
  const key = await levelsAfterAttack(page);
  expect(key(0.1)).toBeGreaterThan(0.001);
  expect(key(0.78)).toBeLessThan(0.0001);
});

test("Try the keys leaves room between a learner’s chosen piano notes and respects Stop during preload", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click({ timeout: 30000 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  await room.getByRole("radio", { name: "Write by ear" }).click();
  await room.getByLabel("Choose a challenge").selectOption({ label: "Unit 3 · At the garden gate" });
  await room.getByText("Try the keys", { exact: true }).click();
  const piano = room.locator("details").filter({ has: page.getByRole("group", { name: "Reference piano" }) });
  const capture = async (pitch: string, ms: number) => {
    await startCapture(page, false);
    await key(room, pitch).click();
    await page.waitForTimeout(ms);
    return levelsAfterAttack(page);
  };
  const single = await capture("e4", 1050);
  await piano.getByRole("button", { name: "Use e4 as starting note" }).click();
  const pair = await capture("a4", 1450);
  expect(single(0.1)).toBeGreaterThan(0.002);
  expect.soft(single(0.78)).toBeLessThan(0.0001);
  expect(pair(0.1)).toBeGreaterThan(0.002);
  expect.soft(pair(0.49)).toBeLessThan(0.0001);
  expect(pair(0.66)).toBeGreaterThan(0.002);
  expect.soft(pair(1.13)).toBeLessThan(0.0001);

  type Blocked = AudioWindow & { release?: () => void };
  await page.evaluate(() => {
    const qa = globalThis as Blocked;
    const oak = qa.__oakStrudel;
    const preload = oak.preload.bind(oak);
    oak.preload = async (...args) => {
      await new Promise<void>((resolve) => {
        qa.release = resolve;
      });
      return preload(...args);
    };
  });
  await piano.getByRole("button", { name: "Hear pair again" }).click();
  await page.waitForFunction(() => !!(globalThis as Blocked).release);
  await page.keyboard.press("Control+.");
  await startCapture(page, false);
  await page.evaluate(() => (globalThis as Blocked).release?.());
  await page.waitForTimeout(900);
  const after = await stopCapture(page);
  expect(after.a.length).toBeGreaterThan(after.sr * 0.7);
  expect(after.a.some((x) => Math.abs(x) > 0.001)).toBe(false);
});

test("Garden Gate · play F sharp on the part’s guitar and replay the same pitch off screen", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click({ timeout: 30000 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  await room.getByRole("radio", { name: "Write by ear" }).click();
  await room.getByLabel("Choose a challenge").selectOption({ label: "Unit 3 · At the garden gate" });
  const editor = room.locator(".cm-content");
  await expect(editor).toContainText('s("cleangtr")', { timeout: 20000 });
  await room.getByText("Try the keys", { exact: true }).click();
  const piano = room.locator("details").filter({ has: page.getByRole("group", { name: "Reference piano" }) });
  const sound = piano.getByRole("radiogroup", { name: "Reference sound" });
  const original = sound.getByRole("radio", { name: "Piano" });
  await expect(original).toBeChecked();
  await expect(key(room, "g4")).toHaveAccessibleDescription("Home note, step 0");
  await expect(piano.getByRole("button", { name: "Replay key" })).toBeDisabled();
  const line = "mel: n('~').scale('G4:major').s('piano')";
  await setLine(page, editor, line);
  await original.press("ArrowRight");
  await expect(sound.getByRole("radio", { name: "Clean guitar (part)" })).toBeChecked();
  await expect(piano).not.toContainText("Last key");
  await key(room, "f#4").click();
  await expect(piano).toContainText("Last key f#4 · −1 in G4 major", { timeout: 12000 });
  await expect(piano).toContainText('n("-1").scale("G4:major")');
  await piano.screenshot({ path: info.outputPath("garden-keys.png") });
  await piano.getByRole("button", { name: "Lower octave" }).click();
  await expect(key(room, "g3")).not.toHaveAccessibleDescription(/home note/i);
  const replay = piano.getByRole("button", { name: "Replay f#4" });
  // Capture a new attack from silence, not the tail of the key just pressed.
  await page.waitForTimeout(1000);
  await startCapture(page, false);
  await replay.click();
  await page.waitForTimeout(520);
  const { a, sr } = await stopCapture(page);
  const attack = a.findIndex((sample) => Math.abs(sample) > 0.003);
  expect(attack).toBeGreaterThanOrEqual(0);
  const hz = pitchAt(a, sr, attack + Math.round(0.06 * sr));
  expect(Math.abs(cents(hz, 440 * 2 ** ((66 - 69) / 12))), `F♯4 replay at ${hz} Hz`).toBeLessThan(30);
  await expect(key(room, "f#3")).toHaveAttribute("tabindex", "0");
  await piano.getByRole("button", { name: "Use f#4 as starting note" }).click();
  await expect(key(room, "f#3")).toBeFocused();
  await key(room, "b3").click();
  await expect(piano).toContainText("f#4 (-1) → b3 (-5)");
  await expect(piano).toContainText("Down 7 semitones · perfect fifth");
  await page.waitForTimeout(1400);
  await startCapture(page, false);
  await piano.getByRole("button", { name: "Hear pair again" }).click();
  await page.waitForTimeout(1250);
  const pair = await stopCapture(page);
  const onset = pair.a.findIndex((sample) => Math.abs(sample) > 0.003);
  expect(onset).toBeGreaterThanOrEqual(0);
  for (const [t, midi] of [
    [0.06, 66],
    [0.62, 59],
  ] as const) {
    const pitch = pitchAt(pair.a, pair.sr, onset + Math.round(t * pair.sr));
    expect(
      Math.abs(cents(pitch, 440 * 2 ** ((midi - 69) / 12))),
      `pair ${midi} sounded at ${pitch}`,
    ).toBeLessThan(35);
  }
  await piano.getByRole("button", { name: "Use b3 as starting note" }).click();
  await expect(key(room, "b3")).toBeFocused();
  await piano.getByRole("button", { name: "Higher octave" }).click();
  await key(room, "f#4").click();
  await expect(piano).toContainText("Up 7 semitones · perfect fifth");
  await piano.getByRole("button", { name: "Clear starting note" }).click();
  await expect(key(room, "f#4")).toBeFocused();
  await expect(piano.getByRole("button", { name: "Hear pair again" })).toHaveCount(0);
  await expect(editor).toHaveText(line);
  // One sample missing from the pack must not silently turn a key into a rest.
  await page.evaluate(() => {
    const oak = (globalThis as AudioWindow).__oakStrudel;
    const preload = oak.preload;
    oak.preload = (spec) =>
      spec.sounds[0]?.s === "cleangtr"
        ? Promise.resolve({ missing: ["cleangtr"], synths: 0, warmed: 0, ms: 1 })
        : preload(spec);
  });
  await replay.click();
  await expect(piano.getByRole("alert")).toContainText("Clean guitar couldn’t load");
  await expect(original).toBeChecked();
  await expect(piano).toContainText("Last key f#4 · −1 in G4 major");
  await expect(editor).toHaveText(line);
  await expect(room).not.toContainText("This take is guided");
  await expect(room).not.toContainText("Start at ");
});

test("Harbour reference translates only the played key, follows draft and octave, and never edits the answer", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1060, height: 840 });
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click({ timeout: 30000 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  await room.getByRole("radio", { name: "Write by ear" }).click();
  await room.getByLabel("Choose a challenge").selectOption({ label: "Unit 13 · 6/8 · Across the harbour" });
  const editor = room.locator(".cm-content");
  await expect(editor).toContainText('note("~")', { timeout: 20000 });
  const line = "mel: n('~').scale('G4:major').s('triangle')";
  await setLine(page, editor, line);
  await room.getByText("Try the keys", { exact: true }).click();
  const piano = room.locator("details").filter({ has: page.getByRole("group", { name: "Reference piano" }) });
  const last = piano.getByRole("status");
  await expect(piano).not.toContainText("Last key");
  const home = key(room, "g4");
  await expect(home).toHaveAccessibleDescription("Home note, step 0");
  await piano.getByRole("radio", { name: "Triangle (part)" }).click();
  await home.click();
  await expect(last).toContainText("Last key g4 · 0 in G4 major", { timeout: 12000 });
  await home.press("ArrowLeft");
  await expect(key(room, "f#4")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(last).toContainText("Last key f#4 · −1 in G4 major");
  await expect(last).toContainText('n("-1").scale("G4:major")');
  await expect(editor).toHaveText(line);
  await expect(room).not.toContainText("This take is guided");
  await piano.screenshot({ path: info.outputPath("harbour-keys.png") });
  await piano.getByRole("button", { name: "Lower octave" }).click();
  await key(room, "f#3").click();
  await expect(last).toContainText("Last key f#3 · −8 in G4 major");
  const changed = line.replace("G4:major", "G3:mixolydian");
  await setLine(page, editor, changed);
  await expect(last).toContainText('n("-1#").scale("G3:mixolydian")');
  await expect(last).toContainText("raises the step by one semitone");
  await expect(editor).toHaveText(changed);
  const two = line.replace("G4:major", "<G4:major D4:dorian>");
  await setLine(page, editor, two);
  await expect(piano).toContainText("one fixed scale");
  await expect(piano.locator("[aria-description]")).toHaveCount(0);
  await expect(last).toHaveText("Last key f#3");
  await expect(last).not.toContainText("mixolydian");
  await expect(editor).toHaveText(two);
});

test("Ear practice keeps note entry, uses the new draft scale, and makes no tutor request", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && /\/api\/(?:tutor|listening|lessons|sketches)\//.test(r.url()))
      sent.push(r.url());
  });
  await page.setViewportSize({ width: 980, height: 760 });
  await page.goto("/practice");
  await page.getByRole("button", { name: "Quick ear practice" }).click({ timeout: 30000 });
  const room = page.getByRole("dialog", { name: "Quick ear practice" });
  await room.getByRole("button", { name: "Write by ear" }).click();
  await room.getByLabel("Choose a listening skill").selectOption("U03");
  const line = room.getByRole("textbox", { name: "Your Strudel line" });
  const start = await line.inputValue();
  await room.getByRole("region", { name: "Write by ear" }).getByText("Try the keys", { exact: true }).click();
  const piano = room.locator("details").filter({ has: page.getByRole("group", { name: "Reference piano" }) });
  await piano.getByRole("radio", { name: "Vibraphone (part)" }).click();
  await key(room, "c4").click();
  await expect(piano).toContainText("Last key c4 · 0 in C4 major", { timeout: 12000 });
  await expect(piano).toContainText('note("c4")');
  await expect(line).toHaveValue(start);
  const draft = 'n("~").scale("D4:dorian").s("piano")';
  await line.fill(draft);
  await expect(piano).toContainText("Last key c4 · −1 in D4 Dorian");
  await expect(piano).toContainText('n("-1").scale("D4:dorian")');
  await expect(line).toHaveValue(draft);
  await piano.screenshot({ path: info.outputPath("ear-keys.png") });
  expect(await piano.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(sent).toEqual([]);
});

test("the tutor panel keeps a single played reference readable without sending the draft", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/tutor/")) sent.push(r.url());
  });
  await page.setViewportSize({ width: 1310, height: 768 });
  await page.goto("/settings/about");
  await expect(page.locator("#main")).toBeVisible({ timeout: 30000 });
  const chat = page.getByTestId("tutor-chat");
  if (!(await chat.isVisible())) await page.getByTestId("tutor-toggle").click({ timeout: 8000 });
  await chat.getByRole("button", { name: "Ear practice" }).click({ timeout: 10000 });
  await chat.getByRole("button", { name: "Write by ear" }).click();
  await chat.getByLabel("Choose a listening skill").selectOption("U03");
  const part = chat.getByRole("region", { name: "Write by ear" });
  const line = part.getByRole("textbox", { name: "Your Strudel line" });
  const draft = 'n("~").scale("Eb4:harmonic:minor").s("piano")';
  await line.fill(draft);
  await part.getByText("Try the keys", { exact: true }).click();
  await key(part, "c4").click();
  const piano = part.locator("details").filter({ has: page.getByRole("group", { name: "Reference piano" }) });
  await expect(piano).toContainText("in E♭4 harmonic minor", { timeout: 12000 });
  await expect(key(part, "eb4")).toHaveAccessibleDescription("Home note, step 0");
  await expect(piano).toContainText("one semitone");
  await piano.getByRole("button", { name: "Use c4 as starting note" }).click();
  await key(part, "eb4").click();
  await expect(piano).toContainText("Up 3 semitones · minor third");
  await expect(line).toHaveValue(draft);
  await piano.screenshot({ path: info.outputPath("tutor-keys.png") });
  expect(await piano.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(sent).toEqual([]);
});
