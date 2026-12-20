import { expect, test } from "@playwright/test";
import { tune } from "../../listen/follow/music.ts";
import { expectNoOverflow } from "./support.ts";

test("follow one melody from a blank editor to the band and a fresh return", async ({ page }, info) => {
  test.setTimeout(150000);
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  const open = () => page.getByRole("button", { name: "Follow a melody" }).click();
  await open();
  const panel = page.getByTestId("follow-line");
  const btn = (name: string) => panel.getByRole("button", { name, exact: true });
  const editor = panel.locator(".cm-content");
  const t = tune(0);
  const input = (notes: number[]) => `note("${notes.map(t.name).join(" ")}")`;
  const level = () =>
    page.evaluate(
      () =>
        (
          globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
        ).__oakStrudel?.master.level().rms ?? 0,
    );
  const audible = async (label: string) => {
    const b = btn(label);
    await b.click();
    await expect.poll(level, { intervals: [30, 80, 100], timeout: 15000 }).toBeGreaterThan(0.001);
    await expect(b).toBeVisible({ timeout: 10000 });
  };
  const draft = async (text: string) => {
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(text);
    await expect(editor).toHaveText(text);
    await audible("Play my line");
  };
  await expect(editor).toHaveText("");
  await expect(btn("Keep my take")).toBeDisabled();
  await panel.getByLabel("Reference pitch").selectOption("69");
  await audible("Hear reference");
  await audible("Hear it alone");
  await draft(input(t.solo));
  await btn("Keep my take").click();
  await expect(editor).toHaveText("");
  await expect(panel).not.toContainText(input(t.solo));
  await expect(btn("Melody then mine on piano")).toHaveCount(0);
  const firstNotes = "Compare first notes on piano";
  await expect(btn(firstNotes)).toHaveCount(0);
  const picker = panel.getByLabel("Reference pitch");
  await expect(picker).toHaveValue("60");
  await picker.selectOption("96");
  await audible("Hear home");
  await expect(picker).toHaveValue("60");
  await panel.getByText("Find the first note", { exact: true }).click();
  await expect(panel.getByLabel("Opening sound")).toHaveCount(0);
  await btn("Try an octave higher").click();
  await expect(picker).toHaveValue("72");
  await expect(panel).toContainText("Opening beat");
  await expect.poll(level).toBeGreaterThan(0.001);
  await expect(panel).toContainText("Together");
  await expect(btn("Compare C5")).toBeVisible();
  await btn("Compare C5").press("ArrowDown");
  await expect(picker).toHaveValue("71");
  await btn("Try a half step higher").click();
  await expect(picker).toHaveValue("72");
  await expect(btn("Compare C5")).toBeVisible();
  await expect(editor).toHaveText("");
  await expect(panel).toContainText("Listen to the whole melody first.");
  await expect(panel).not.toContainText(input(t.mix));
  await panel.getByLabel("Play C5 before the melody", { exact: false }).check();
  await btn("Hear the band").click();
  await expect(panel).toContainText("Reference · C5 twice");
  await expect.poll(level).toBeGreaterThan(0.001);
  await expect(panel).toContainText("Now follow the vibraphone");
  await expect.poll(level).toBeGreaterThan(0.001);
  await expect(btn("Hear the band")).toBeVisible();
  await draft(input(t.mix.map((n) => n - 12)));
  await btn("Keep my take").click();
  await expect(panel).toContainText("octave number");
  await expect(panel).toContainText("First take · last reference C5 · compared the opening");
  await expect(panel).not.toContainText(input(t.mix));
  await expect(btn("Answer this line in Studio")).toBeVisible();
  await expect(panel).toContainText("Both jumps have the right direction and size.");
  const matchShape = panel.getByLabel("Start both on C4", { exact: false });
  await audible(firstNotes);
  await expect(panel).toContainText("After the take · opening during revision · piano comparison");
  await expect(picker).toHaveValue("72");
  await expect(editor).toHaveText(input(t.mix.map((n) => n - 12)));
  await matchShape.check();
  await expect(btn(firstNotes)).toHaveCount(0);
  await audible("Compare from C4");
  await expect(editor).toHaveText(input(t.mix.map((n) => n - 12)));
  await matchShape.uncheck();
  await panel.getByLabel("Opening sound").selectOption("lower");
  await btn("Compare C5").click();
  await expect(panel).toContainText("Piano · C4");
  await expect(btn("Compare C5")).toBeVisible();
  await expect(panel).toContainText("opening during revision");
  await expect(panel).toContainText("First take · last reference C5 · compared the opening");
  await expect(picker).toHaveValue("72");
  await btn("1 · Alone · kept").click();
  await expect(panel).toContainText("octave number");
  await expect(picker).toHaveValue("69");
  await btn("Revisit the band").click();
  await expect(picker).toHaveValue("72");
  await panel.getByLabel("Just this jump", { exact: false }).check();
  await expect(panel).toContainText("Reference C5 to the first note");
  await panel.getByLabel("Compare both an octave lower").check();
  await expect(panel).toContainText("Reference C4 to the first note");
  await btn("Melody then mine on piano").click();
  await expect(panel).toContainText("Playing Melody");
  await expect.poll(level).toBeGreaterThan(0.001);
  await expect(panel).toContainText("Playing Your take");
  await expect.poll(level).toBeGreaterThan(0.001);
  await expect(btn("Melody then mine on piano")).toBeVisible();
  await draft(input(t.mix.map((n, i) => (i === 1 ? n + 1 : n))));
  await btn("Check revision").click();
  await expect(panel.getByLabel("Just this jump", { exact: false })).toBeChecked();
  await expect(btn(firstNotes)).toHaveCount(0);
  await expect(panel).toContainText("Revision kept");
  await draft(input(t.mix));
  await expect(panel).toContainText("Ready to check the revision");
  await btn("Check revision").click();
  await expect(panel).toContainText("Revision kept");
  await expect(panel).toContainText("All three pitches match");
  await panel
    .getByRole("textbox", { name: "What helped you find the line?" })
    .fill("I held onto the higher sound over the bass.");
  await panel.getByText("My melody progress").click();
  await expect(panel).toContainText("one complete pair");
  await panel.getByText("Reference pitches and revisions").click();
  await expect(panel).toContainText("You kept the written notes hidden");
  await expect(panel).toContainText("Listening tools used on 1 of 1");
  await panel.getByText("My melody progress").click();
  await panel.screenshot({ path: info.outputPath("kept.png") });
  await btn("Fresh melody · band first").click();
  await expect(editor).toHaveText("");
  await expect(btn("Hear the band")).toBeVisible();
  await expect(btn("Hear it alone")).toHaveCount(0);
  await expectNoOverflow(page);
  await page.reload();
  await page.goto("/progress");
  const progress = page.getByTestId("melody-progress");
  await expect(progress).toContainText("one complete pair");
  await expect(progress).toContainText("One of those lines starts on a different pitch");
  await expect(progress.getByRole("row", { name: /^In the band/ }).getByRole("cell")).toHaveText([
    "2/2",
    "2/2",
    "0/3",
  ]);
  await expect(progress.getByRole("row", { name: /^Alone/ }).getByRole("cell")).toHaveText([
    "2/2",
    "2/2",
    "3/3",
  ]);
  await progress.getByText("Reference pitches and revisions").click();
  await expect(progress).toContainText("0 of 3 notes matched at first and 3 matched on the latest check");
  await expect(progress).toContainText("3 of 6 notes matched on the first try");
  await progress.getByRole("button", { name: "Follow a melody" }).click();
  await expect(btn("Hear the band")).toBeVisible();
  await expect(editor).toHaveText("");
  await page
    .getByRole("dialog", { name: "Follow a melody" })
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expectNoOverflow(page);
  await page.goto("/transcribe");
  await page.getByText("No file? Try an Oak recording").click();
  await open();
  await expect(btn("Hear the band")).toBeVisible();
  await panel.getByLabel("Saved melody practice").selectOption("0");
  await expect(panel).toContainText("All three pitches match");
  await expect(editor).toHaveText(input(t.mix));
  await expect(panel).toContainText(input(t.mix.map((n) => n - 12)));
  await expect(panel).toContainText("octave lower · single jump · 2 revisions");
  await expect(picker).toHaveValue("72");
  await expect(panel.getByRole("textbox", { name: "What helped you find the line?" })).toHaveValue(
    /higher sound/,
  );
  await btn("Answer this line in Studio").click();
  await expect(page).toHaveURL(/studio\//, { timeout: 15000 });
  await expect(page.getByTestId("studio-tools")).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".cm-content").first()).toContainText(`const melodyReply = ${input(t.mix)}`, {
    timeout: 15000,
  });
  await page.getByRole("button", { name: "Select my reply" }).click();
  await page.keyboard.insertText("g5 d5 g5");
  await expect(page.locator(".cm-content").first()).toContainText('const melodyReply = note("g5 d5 g5")');
  await expect(page.locator(".cm-content").first()).toContainText(`const melodyCall = ${input(t.mix)}`);
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.keyboard.press("ControlOrMeta+.");
  await page.getByRole("button", { name: "Save and explain my choice" }).click();
  const reason = "The return to G after D makes the phrase sound settled.";
  await page.getByTestId("version-name").fill("High answer");
  await page.getByTestId("version-reason").fill(reason);
  await page.getByRole("button", { name: "Save v3" }).click();
  await expect(page.getByTestId("version-name")).toHaveCount(0);
  await page.reload();
  await page.getByText("Why I kept this version").click({ timeout: 30000 });
  await expect(page.getByRole("region", { name: "Call and answer" })).toContainText(reason);
  await expect(page.locator(".cm-content").first()).not.toContainText(reason);
});
