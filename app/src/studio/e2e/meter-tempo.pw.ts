import type { SketchDetail } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, type Page, test } from "@playwright/test";
import { allStudioTools, api, createSketch, openSketch, WB } from "./helpers.ts";

const waltz = 'setcpm(90/3) // rain\nmel: note("c4 e4 g4").s("triangle")\ndrums: s("bd hh hh")';
const bass = 'bass: note("c2 ~ g2")';
const meter = (page: Page) => page.getByRole("combobox", { name: "Meter", exact: true });
const choice = (page: Page) => page.getByRole("status").filter({ hasText: "Same bar length ·" });

test.use({ viewport: { width: 1140, height: 768 } });
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
});

async function openWaltz(page: Page) {
  const id = await createSketch(page, "Three in the Rain", waltz, { meter: "3/4", bpm: 90 });
  await openSketch(page, id);
  await allStudioTools(page);
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(`\n${bass}`);
  await expect(page.locator(".cm-content")).toContainText(bass);
  await meter(page).selectOption("6/8");
  return id;
}

for (const [action, bpm, cps] of [
  ["Keep bar length", 60, 0.5],
  ["Keep 90 BPM", 90, 0.75],
] as const) {
  test(`Three in the Rain · ${action} is a single undoable tempo edit in 6/8`, async ({ page }, info) => {
    const id = await openWaltz(page);
    const editor = page.locator(".cm-content");
    const notice = choice(page);
    await expect(notice).toContainText("Same bar length · 60 dotted quarters per minute");
    await expect(notice).toContainText("setcpm(60/2)");
    await expect(notice).toContainText("setcpm(90/2)");
    await expect(editor).toContainText("setcpm(90/3) // rain");
    await expect(editor).toContainText(bass);
    await notice.screenshot({ path: info.outputPath("tempo.png") });
    const written = `setcpm(${bpm}/2)`;
    await notice.getByRole("button", { name: action }).click();
    await expect(notice).toHaveCount(0);
    await expect(editor).toContainText(`${written} // rain`);
    await expect(editor).toContainText(bass);
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).toContainText("setcpm(90/3) // rain");
    await expect(editor).toContainText(bass);
    await expect(meter(page)).toHaveValue("6/8");
    await page.keyboard.press("ControlOrMeta+Shift+z");
    await expect(editor).toContainText(written);
    const versions = async () => (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;
    expect(await versions()).toHaveLength(1);
    await page.getByTestId("play-toggle").click();
    await expect(page.locator(WB)).toHaveAttribute("data-playing", "1", { timeout: 20000 });
    await expect(page.getByTestId("tempo")).toContainText(`${bpm} BPM · 6/8 · dotted quarter`);
    const speed = await page.evaluate(() =>
      (globalThis as typeof globalThis & { __oakStrudel: OakStrudel }).__oakStrudel.transport.cps(),
    );
    expect(speed).toBeCloseTo(cps, 10);
    await expect(page.getByTestId("save-state")).toContainText("Saved v2");
    expect((await versions()).at(-1)).toMatchObject({
      code: `${waltz.replace("setcpm(90/3)", written)}\n${bass}`,
      meter: "6/8",
      bpm,
    });
    await page.getByTestId("play-toggle").click();
  });
}

test("leave the tempo untouched, then type through a later choice without stale rewrites", async ({
  page,
}) => {
  await openWaltz(page);
  const editor = page.locator(".cm-content");
  const notice = choice(page);
  await notice.getByRole("button", { name: "Leave code as is" }).click();
  await expect(notice).toHaveCount(0);
  await expect(editor).toContainText("setcpm(90/3) // rain");
  await expect(page.getByTestId("tempo")).toContainText("60 BPM · 6/8 · dotted quarter");
  await meter(page).selectOption("3/4");
  await expect(notice.getByRole("button", { name: "Keep 60 BPM" })).toBeVisible();
  await expect(notice.getByRole("button", { name: "Leave code as is" })).toHaveCount(0);
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText(" // dry");
  await expect(notice).toHaveCount(0);
  await expect(editor).toContainText("setcpm(90/3) // rain");
  await expect(editor).toContainText(`${bass} // dry`);
});
