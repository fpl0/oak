import { expect, test } from "@playwright/test";
import { PREFS_KEY } from "../../../../e2e/support/ui.ts";
import { stack } from "./playwright.config.ts";

test.use({ viewport: { width: 1440, height: 900 } });

test("Studio shares the unsaved pulse and key only with the draft code", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ tutorOpen: true })),
    PREFS_KEY,
  );
  const headers = { "X-Oak": "1", "Content-Type": "application/json", Origin: stack.baseURL };
  const path = `${stack.apiURL}/api/sketches`;
  const code = 'setcpm(90/3)\nmel: note("d4 f4 a4").s("sine")';
  const save = await page.request.post(path, {
    headers,
    data: {
      title: "Wind on the water",
      originKind: "free",
      originId: null,
      sessionId: null,
      code,
      bpm: 90,
      meter: "3/4",
      key: { tonic: "A", mode: "minor" },
      analysis: null,
      note: null,
      tutorAssisted: false,
      band: null,
      flags: { lockedTools: [], previewTools: [] },
      ranOk: true,
    },
  });
  expect(save.ok(), await save.text()).toBe(true);
  const id = (await save.json()).sketch.id;
  await page.goto(`/studio/${id}`);
  const all = page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" });
  if (!(await all.isChecked())) await all.click();
  const panel = page.getByTestId("tutor-chat");
  const chip = panel.locator('[data-chip="code"]');
  await expect(chip).toContainText("3/4 · 90 BPM · A minor");
  await page.getByRole("combobox", { name: "Meter", exact: true }).selectOption("6/8");
  await page.getByLabel("Key: tonic").selectOption("D");
  await page.getByLabel("Key: mode").selectOption("dorian");
  await expect(chip).toContainText("6/8 · 60 BPM · D dorian");
  await expect(panel.locator('[data-chip="key"]')).toHaveCount(0);
  const stored = await page.request.get(`${path}/${id}`, { headers });
  expect((await stored.json()).versions).toMatchObject([{ meter: "3/4", bpm: 90 }]);
  const send = async (count: number) => {
    const body = page.waitForRequest("**/api/tutor/chat");
    const box = panel.getByTestId("composer");
    await box.fill("I hear a lilt. Which beat should I mark? #echo");
    await box.press("Enter");
    await expect(panel.getByTestId("tutor-message")).toHaveCount(count);
    await expect(panel.getByTestId("tutor-message").last()).toHaveAttribute("data-status", "done");
    return (await body).postDataJSON();
  };

  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  const hidden = await send(1);
  expect(hidden).not.toHaveProperty("learnerCode");
  expect(hidden).not.toHaveProperty("studioMusic");
  expect(hidden.userText).not.toContain("D dorian");
  const reply = panel.getByTestId("tutor-message").last();
  await expect(reply).toContainText("Everything I was given");
  await expect(reply).not.toContainText("meter:");
  await expect(reply).not.toContainText("A minor");
  await chip.click();
  const shared = await send(2);
  expect(shared).toMatchObject({
    learnerCode: code,
    studioMusic: { meter: "6/8", bpm: 60, key: { tonic: "D", mode: "dorian" } },
  });
  await expect(reply).toContainText("key: D dorian · meter: 6/8 · bpm: 60");
  await expect(reply).toContainText("BPM counts dotted quarter notes · 2 per bar");
  await expect(reply).toContainText("characteristic tone is 6");
});

test("a listening question follows the learner's work without posting or copying their score", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/studio");
  await page.getByRole("button", { name: "New sketch" }).click();
  await page.getByLabel("Title").fill("Private listening example");
  await page.getByRole("button", { name: "Create sketch" }).click();
  const panel = page.getByTestId("tutor-chat");
  if (!(await panel.isVisible())) await page.getByTestId("tutor-toggle").click();
  const suggested = panel.getByTestId("suggested");
  await expect(suggested).toContainText("one edit in Strudel");
  const box = panel.getByTestId("composer");
  await box.fill("I’m listening for a softer ending.");
  await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
  const editor = page.locator(".cm-content").first();
  const code = 'melody: note("a4 g4 e4 c4").s("piano")';
  await editor.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  await page.getByRole("button", { name: "Try chords" }).click();
  await expect(suggested).toContainText("try two chords");
  await panel.locator('[data-chip="code"]').click();
  await expect(suggested).not.toContainText("try two chords");
  const draft = page.getByTestId("try-chords").getByRole("button", { name: "Draft a tutor question" });
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/tutor/chat")) sent.push(r.url());
  });
  await draft.click();
  await expect(box).toBeFocused();
  await expect(box).toHaveValue(/^I’m listening for a softer ending.\nI’m trying two chords/);
  await expect(box).not.toHaveValue(/Private listening example|a4|g4|piano/);
  await expect(editor).toHaveText(code);
  await draft.click();
  expect((await box.inputValue()).split("\n")).toHaveLength(2);
  expect(sent).toHaveLength(0);
});
