import { expect, setCode, stepIs, test } from "./support.ts";
import { reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an audio comparison plays beyond its first bar, stops and switches clips", async ({ page }) => {
  await seed(page, "after U08.L04");
  await page.goto("/learn/U08.L06?step=S2");
  await stepIs(page, "S2");
  await expect(page.getByTestId("play-stimulus")).toHaveCount(0);
  await expect(page.getByTestId("hear-alone")).toHaveCount(0);
  const a = page.getByRole("button", { name: "Play Card A", exact: true });
  const b = page.getByRole("button", { name: "Play Card B", exact: true });
  await expect(a).toHaveAttribute("data-audio-bars", "4");
  await a.click();
  const active = page.getByRole("button", { name: "Stop Card A", exact: true });
  await expect(active).toBeVisible();
  // 96 BPM in 4/4. The old player stopped after 2.65 seconds.
  await page.waitForTimeout(3800);
  await expect(active).toBeVisible();
  await b.click();
  await expect(a).toBeVisible();
  await page.getByRole("button", { name: "Stop Card B", exact: true }).click();
  await expect(b).toBeVisible();
  await b.click();
  await expect(b).toBeVisible({ timeout: 18000 });
  await expect(page.getByText("This clip couldn’t play.", { exact: false })).toHaveCount(0);
  await page.locator('[data-option="held"]').click();
  await page.getByTestId("check").click();
  const isolates = page.getByTestId("hear-alone");
  await expect(isolates).toHaveText(["Card A · The bass alone", "Card B · The bass alone"]);
  await expect(page.getByTestId("hear-in-context")).toHaveCount(0);
  await isolates.first().click();
  await expect(isolates.first()).toHaveText("Stop");
  await isolates.last().click();
  await expect(isolates.last()).toHaveText("Stop");
  await expect(isolates.first()).toHaveText("Card A · The bass alone");
  await isolates.last().click();
});

test("an audio comparison to a target with its own introductory cadence keeps the reference", async ({
  page,
}) => {
  await page.goto("/learn/U03.L02?preview=true&step=S6");
  await stepIs(page, "S6");
  const target = page.getByTestId("play-stimulus");
  await expect(target).toBeVisible();
  await target.click();
  await expect(target).toHaveText("Stop");
  await target.click();
});

test("a pickup plus four full bars survives the trip from Make to Studio", async ({ page }) => {
  await seed(page, "after U10.L08");
  await page.goto("/learn/U10.L09?step=S5");
  await stepIs(page, "S5");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(editor).toContainText("[~ ~ ~ 0]");
  const src = (await editor.locator(".cm-line").allTextContents())
    .join("\n")
    .replace(
      "<[~ ~ ~ 0] [0 0 0 0] [0 0 0@2] [0 0 [0 0] ~] [0@4]>",
      "<[~ ~ ~ -3] [2 2 1 1] [2 2 0@2] [-3 -3 [-1 -1] ~] [0@4]>",
    );
  expect(src).toContain("[-1 -1]");
  await setCode(page, src);
  await page.getByTestId("play-toggle").click();
  await expect(page.locator('[data-rule="the-spiritual"]')).toHaveAttribute("data-ok", "1", {
    timeout: 20_000,
  });
  await page.getByTestId("sketch-title").fill("Five cycles");
  await page.getByTestId("save-sketch").click();
  const link = page.getByRole("link", { name: "Open the sketch in Studio" });
  await expect(link).toBeVisible({ timeout: 20000 });
  await link.click();
  const length = page.getByRole("combobox", { name: "Length" });
  await expect(length).toHaveValue("5");
  await expect(page.getByTestId("bar-counter")).toHaveText("Pickup");
  await expect(length.locator("option:checked")).toHaveText("pickup + 4 bars");
  await length.selectOption("9");
  await length.selectOption("5");
  await page.reload();
  await expect(length).toHaveValue("5");
  await expect(page.getByTestId("bar-counter")).toHaveText("Pickup");
});

test("rebuild the melody by ear with the backing intact, switch drafts and recover after reload", async ({
  page,
}) => {
  await seed(page, "after U10.L08");
  await page.goto("/learn/U10.L09?step=S5");
  await stepIs(page, "S5");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(editor).toContainText("[~ ~ ~ 0]");
  const text = async () => (await editor.locator(".cm-line").allTextContents()).join("\n");
  const original = await text();
  await page.getByTestId("make-practice").locator("summary").click();
  await page
    .getByRole("combobox", { name: "Start the ear draft with" })
    .selectOption({ label: "Rest in mel" });
  await page.getByTestId("start-ear-draft").click();
  await expect(editor).toContainText('mel: n("~")');
  await expect(page.getByTestId("save-sketch")).toBeDisabled();
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("0 2 4 2");
  await expect(editor).toContainText('mel: n("0 2 4 2")');
  const second = await text();
  expect(second.split("mel:")[0]).toBe(original.split("mel:")[0]);
  const listen = page.getByTestId("hear-other-draft");
  await listen.click();
  await expect(listen).toHaveText("Stop");
  await listen.click();
  await expect(listen).toContainText("Hear first draft");
  await page.reload();
  await stepIs(page, "S5");
  await expect(editor).toContainText('mel: n("0 2 4 2")');
  const swap = page.getByTestId("switch-make-draft");
  await swap.click();
  await expect(editor).toContainText("[~ ~ ~ 0]");
  expect(await text()).toBe(original);
  await swap.click();
  await expect(editor).toContainText('mel: n("0 2 4 2")');
  expect(await text()).toBe(second);
  await expect(page.getByTestId("save-sketch")).toBeEnabled();
});

test("rebuild just the second chorus with the first still sounding", async ({ page }) => {
  await seed(page, "after U17.L01");
  await page.goto("/learn/U17.L02?step=S7");
  await stepIs(page, "S7");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await expect(editor).toContainText("const melChorus");
  const text = async () => (await editor.locator(".cm-line").allTextContents()).join("\n");
  const original = await text();
  const panel = page.getByTestId("make-practice");
  await panel.locator("summary").click();
  await panel.getByLabel("Start the ear draft with").selectOption({ label: "Rest in melChorus" });
  await expect(panel).toContainText("bars 5–8, bars 9–12");
  await panel.getByLabel("Appearances to rebuild").selectOption({ label: "Only bars 9–12" });
  await expect(panel).toContainText("Write mel2Chorus separately");
  await page.getByTestId("start-ear-draft").click();
  await expect(editor).toContainText('const mel2Chorus = n("~")');
  await expect(editor).toContainText("mel: arrange([4, melVerse], [4, melChorus], [4, mel2Chorus])");
  await expect(editor).toBeFocused();
  await expect(page.getByTestId("save-sketch")).toBeDisabled();
  const section = page.getByRole("region", { name: "Write by ear" });
  for (const name of ["Hear bars 9–12", "Hear original part alone"]) {
    await section.getByRole("button", { name }).click();
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              (
                globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
              ).__oakStrudel?.master.level().rms ?? 0,
          ),
        { timeout: 15000 },
      )
      .toBeGreaterThan(0.001);
    await section.getByRole("button", { name: "Stop", exact: true }).click();
  }
  await expect(section).not.toContainText("change one detail");
  await editor.click();
  await section.getByRole("button", { name: "Select my part" }).click();
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("<0 2 4 7>");
  await expect(section.getByRole("button", { name: "Select my part" })).toBeVisible();
  await expect(editor).toContainText('const mel2Chorus = n("<0 2 4 7>")');
  const second = await text();
  await page.reload();
  await stepIs(page, "S7");
  await expect(section).toContainText("bars 9–12");
  await section.getByRole("button", { name: "Select my part" }).click();
  await expect(editor).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("<0 2 4 7>");
  const swap = page.getByTestId("switch-make-draft");
  await swap.click();
  await expect(editor).not.toContainText("mel2Chorus");
  expect(await text()).toEqual(original);
  await swap.click();
  await expect(editor).toContainText("mel2Chorus");
  expect(await text()).toEqual(second);
});
