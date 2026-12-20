import { readFile } from "node:fs/promises";
import type { SketchDetail } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, rms, unlockFirstLessons } from "./helpers.ts";

const eight = 'setcpm(240/4)\nmel: note("<c4 d4 e4 f4 ~ ~ g4 c5>").s("sine").gain(.35)';
const two = 'setcpm(240/4)\nmel: note("<d4 e4>").s("sine").gain(.35)';
const versions = async (page: Page, id: string) =>
  (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
  await unlockFirstLessons(page);
});

async function blank(page: Page) {
  // A full Studio blank starts with a tempo and no saved analysis.
  const id = await createSketch(page, "Longer loop", "setcpm(90/4)\n\n");
  await openSketch(page, id);
  await allStudioTools(page);
  return id;
}
async function save(page: Page, code: string, n: number, named = false) {
  await page.locator(".cm-content").first().focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(code);
  if (named) {
    await page.keyboard.press("ControlOrMeta+s");
    await page.getByTestId("version-name").fill(`Turn ${n}`);
    await page.keyboard.press("Enter");
  } else {
    await page.keyboard.press("ControlOrMeta+Enter");
  }
  await expect(page.getByTestId("save-state")).toContainText(`Saved v${n}`, { timeout: 30000 });
  if (!named) await page.keyboard.press("ControlOrMeta+.");
}
const length = (page: Page) => page.getByRole("combobox", { name: "Length", exact: true });

test("twelve bars keep their length, meter and key through phrase help, reopening and JS export", async ({
  page,
}) => {
  const id = await blank(page);
  const meter = page.getByRole("combobox", { name: "Meter", exact: true });
  const tonic = page.getByLabel("Key: tonic");
  await meter.selectOption("3/4");
  await tonic.selectOption("G");
  await length(page).selectOption("12");
  const code = [
    "setcpm(108/3)",
    'mel: note("g4 b4 d5 b4 a4 g4").s("sine").slow(2)',
    'low: note("<g2 a2 b2 c3 d3 e3 g3 a3 e3 d3 b2 g2>").s("sine")',
  ].join("\n");
  await save(page, code, 2, true);
  const saved = await versions(page, id);
  expect(saved.at(-1)).toMatchObject({
    code,
    meter: "3/4",
    key: { tonic: "G", mode: "major" },
    bpm: 108,
    analysis: { bars: 12 },
  });
  const help = page.getByTestId("two-bars");
  await expect(help.locator("summary")).toHaveText("How length works");
  await help.locator("summary").click();
  await expect(length(page)).toHaveValue("12");
  await expect(help).toContainText("12 bars");
  await expect(help.getByRole("button")).toHaveCount(0);
  await openSketch(page, id);
  await expect(meter).toHaveValue("3/4");
  await expect(tonic).toHaveValue("G");
  await expect(page.getByLabel("Key: mode")).toHaveValue("major");
  await expect(length(page)).toHaveValue("12");
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-piece-bars", "12");
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.locator("input").fill("length");
  await palette.getByText("How length works in Studio").click();
  await expect(help.locator("summary")).toBeFocused();
  await expect(length(page)).toHaveValue("12");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByTestId("export-download").click();
  const js = await readFile(await (await download).path(), "utf8");
  expect(js).toContain("// G major · 3/4 · 108 BPM");
  expect(js).toContain("// Saved analysis · 12 bars");
  expect(js.endsWith(code)).toBe(true);
  expect(await versions(page, id)).toEqual(saved);
});

test("blank sketch Run, named save, reload, blind listen and B-side WAV include bars 5–8", async ({
  page,
}) => {
  const id = await blank(page);
  await save(page, eight, 2);
  expect((await versions(page, id))[1]?.analysis?.bars).toBe(8);
  const revised = eight.replace("g4 c5", "e4 d5");
  await save(page, revised, 3, true);
  expect((await versions(page, id))[2]).toMatchObject({
    code: revised,
    analysis: { bars: 8, durationSec: 8 },
  });
  await page.reload();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-piece-bars", "8", { timeout: 30000 });
  await expect(length(page)).toHaveValue("8");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  expect((await page.getByTestId("export-preview").textContent())?.endsWith(revised)).toBe(true);
  await page.keyboard.press("Escape");
  const notes = page.getByTestId("final-listen");
  await notes.getByRole("button", { name: /Final listen/ }).click();
  await notes.getByRole("textbox", { name: "Bar", exact: true }).fill("8");
  const blind = notes.getByTestId("passage-compare");
  await expect(blind).toContainText("Bars 7–8");
  await blind.getByTestId("compare-a").click();
  await expect(blind.getByTestId("compare-a")).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  expect(await rms(page, 550)).toBeGreaterThan(0.001);
  await blind.getByRole("button", { name: "Stop", exact: true }).click();
  await page.getByRole("button", { name: "Make a B-side" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a B-side" });
  await expect(dialog).toContainText("8 bars");
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await page.getByRole("link", { name: "Open the track", exact: true }).click({ timeout: 15000 });
  const download = page.waitForEvent("download", { timeout: 60000 });
  await page.getByTestId("export-wav").click();
  const wav = await readFile(await (await download).path());
  const rate = wav.readUInt32LE(24);
  expect(wav.readUInt32LE(40) / (rate * 4)).toBeGreaterThanOrEqual(8);
  let peak = 0;
  for (let i = 44 + rate * 4 * 7; i < 44 + rate * 4 * 8; i += 4)
    peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
  expect(peak).toBeGreaterThan(100);
});

test("a shorter current loop does not cut the earlier take in matched playback or on open", async ({
  page,
}) => {
  const id = await blank(page);
  await save(page, eight, 2, true);
  await save(page, two, 3, true);
  await expect(length(page)).toHaveValue("2");
  await page.getByRole("button", { name: "Compare with version 2" }).click();
  const card = page.getByTestId("matched-version-compare");
  const prior = card.getByTestId("compare-b");
  await prior.click();
  await expect(prior).toHaveAttribute("aria-pressed", "true", { timeout: 30000 });
  const bar = card.getByRole("progressbar", { name: "Version playback" });
  await expect.poll(async () => Number(await bar.getAttribute("max"))).toBeCloseTo(8, 2);
  await card.getByTestId("compare-a").click();
  await expect.poll(async () => Number(await bar.getAttribute("max"))).toBeCloseTo(2, 2);
  await card.getByRole("button", { name: "Stop", exact: true }).click();
  await page.getByRole("button", { name: "Open version 2 in the editor" }).click();
  await expect(length(page)).toHaveValue("8");
  expect(await versions(page, id)).toHaveLength(3);
});

test("a deliberate loop length survives saves and reload, even when the notes repeat sooner", async ({
  page,
}) => {
  const id = await blank(page);
  await length(page).selectOption("8");
  await save(page, two, 2, true);
  expect((await versions(page, id))[1]?.analysis?.bars).toBe(8);
  await length(page).selectOption("4");
  await save(page, eight, 3, true);
  expect((await versions(page, id))[2]?.analysis?.bars).toBe(4);
  await page.reload();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-piece-bars", "4", { timeout: 30000 });
  await expect(length(page)).toHaveValue("4");
});

test("older four-bar readings reopen and compare the entire phrase without writing over history", async ({
  page,
}) => {
  const id = await blank(page);
  // Model the old full Studio blank, which always analysed the first four bars.
  await page.route(`**/api/sketches/${id}/versions`, async (route) => {
    const body = route.request().postDataJSON();
    body.analysis.bars = 4;
    body.analysis.durationSec = 4;
    await route.continue({ postData: JSON.stringify(body) });
  });
  await save(page, eight, 2, true);
  await save(page, eight.replace("g4 c5", "f5 b4"), 3, true);
  const old = await versions(page, id);
  expect(old.map((v) => v.analysis?.bars)).toEqual([undefined, 4, 4]);
  await page.reload();
  await expect(length(page)).toHaveValue("8", { timeout: 10000 });
  const notes = page.getByTestId("final-listen");
  await notes.getByRole("button", { name: /Final listen/ }).click();
  await notes.getByRole("textbox", { name: "Bar", exact: true }).fill("8");
  const blind = notes.getByTestId("passage-compare");
  await expect(blind).toContainText("Bars 7–8");
  await expect(notes.getByRole("combobox", { name: "Compare with an earlier sketch version" })).toHaveValue(
    "2",
  );
  await page.getByRole("button", { name: "Open version 2 in the editor" }).click();
  await expect(length(page)).toHaveValue("8");
  await length(page).selectOption("4");
  await page.reload();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-piece-bars", "4", { timeout: 30000 });
  await expect(length(page)).toHaveValue("4");
  expect(await versions(page, id)).toEqual(old);
});
