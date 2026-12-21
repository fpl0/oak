import type { SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api, createSketch, openSketch, unlockFirstLessons } from "./helpers.ts";

test("a key and meter change survives an immediate exit even before writing a note", async ({ page }) => {
  page.setDefaultTimeout(12000);
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const id = await createSketch(page, "Bicycle Bells", "setcpm(112/4)", { bpm: 112 });
  const getVersion = async () => (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;
  await openSketch(page, id);
  await page.getByRole("button", { name: "Band and timing" }).click();
  const tonic = page.getByLabel("Key: tonic");
  const mode = page.getByLabel("Key: mode");
  const meter = page.getByRole("combobox", { name: "Meter", exact: true });
  const status = page.getByTestId("save-state");
  await expect(status).toContainText("Saved v1");
  await tonic.selectOption("A");
  await mode.selectOption("minor");
  await expect(status).toContainText("Draft");
  await meter.selectOption("3/4");
  await page.getByTestId("band-select").selectOption("band.waltz-vamp");
  await page.reload();
  await expect(tonic).toHaveValue("A", { timeout: 20000 });
  await expect(mode).toHaveValue("minor");
  await expect(meter).toHaveValue("3/4");
  await expect(page.getByTestId("band-select")).toHaveValue("band.waltz-vamp");
  await expect(status).toContainText("Draft");
  expect(await getVersion()).toHaveLength(1);
  await page.getByRole("button", { name: "Go back to v1" }).click();
  await expect(tonic).toHaveValue("");
  await expect(mode).toBeDisabled();
  await expect(meter).toHaveValue("4/4");
  await expect(page.getByTestId("band-select")).toHaveValue("");
  await expect(status).toContainText("Saved v1");
  await tonic.selectOption("A");
  await mode.selectOption("minor");
  await page.reload();
  await expect(mode).toHaveValue("minor", { timeout: 20000 });
  await page.locator(".cm-content").first().click();
  await page.keyboard.press("ControlOrMeta+s");
  await page.getByTestId("version-name").fill("Keep this key");
  await page.keyboard.press("Enter");
  await expect(status).toContainText("Saved v2");
  await expect(page.getByText("Restored the edits you had not run yet")).toHaveCount(0);
  expect((await getVersion()).at(-1)).toMatchObject({
    key: { tonic: "A", mode: "minor" },
    bpm: 112,
    meter: "4/4",
  });
  await page.reload();
  await expect(status).toContainText("Saved v2");
  await expect(mode).toHaveValue("minor");
  await expect(page.getByText("Restored the edits you had not run yet")).toHaveCount(0);
});

test("one sounding scale suggests the Band key without changing the saved sketch or overriding a choice", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const code = 'setcpm(90/3)\nmel: n("0 2 4").scale("D4:minor").s("piano")\ndrums: s("bd hh hh")';
  const id = await createSketch(page, "Raincoat", code, { meter: "3/4", bpm: 90 });
  await openSketch(page, id);
  const tonic = page.getByLabel("Key: tonic");
  const mode = page.getByLabel("Key: mode");
  await expect(tonic.locator("option:checked")).toHaveText("D (from code)");
  await expect(mode).toHaveValue("minor");
  await expect(page.getByTestId("save-state")).toContainText("Saved v1");
  await page.getByTestId("band-select").selectOption("band.waltz-vamp");
  await expect(tonic).toHaveValue("D");
  await expect(mode).toHaveValue("minor");
  await tonic.selectOption("F");
  await mode.selectOption("major");
  await page.reload();
  await expect(tonic).toHaveValue("F", { timeout: 20000 });
  await expect(mode).toHaveValue("major");
  await expect(page.locator(".cm-content")).toContainText('scale("D4:minor")');
  await expect(tonic.locator('option[value=""]')).toHaveText("D (from code)");
  await tonic.selectOption("");
  await expect(tonic.locator("option:checked")).toHaveText("D (from code)");
  await expect(mode).toHaveValue("minor");
  const versions = (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;
  expect(versions).toHaveLength(1);
  expect(versions[0]?.key).toBeNull();
});
