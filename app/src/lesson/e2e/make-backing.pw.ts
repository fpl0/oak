import type { SketchDetail } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { rms } from "../../studio/e2e/helpers.ts";
import { expect, stepIs, test } from "./support.ts";
import { noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

test("an independent jazz Make can change or drop the drummer without losing an edit and keeps the selected kit in Studio", async ({
  page,
}) => {
  test.setTimeout(110_000);
  await seed(page, "after J4.L02");
  await page.setViewportSize({ width: 1060, height: 740 });
  await page.goto("/learn/J4.L03?step=S5");
  await stepIs(page, "S5");
  const controls = page.getByRole("radiogroup", { name: "Drums by Oak" });
  const option = (name: string) => controls.getByRole("radio", { name, exact: true });
  await expect(option("Jazz-soul")).toBeChecked();
  const play = page.getByTestId("play-toggle");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('\nmel: note("d5 ~ f5 ~").s("vibes")');
  const heard = async () => {
    await play.click();
    await expect(play).toHaveAccessibleName("Stop", { timeout: 20_000 });
    expect(await rms(page, 1000)).toBeGreaterThan(0.001);
    return page.evaluate(() => {
      const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      const haps = transport.haps(0, 2);
      return {
        tune: haps.filter((x) => x.track === "mel").map((x) => x.value.note),
        drums: haps.filter((x) => x.track === "band.drums").map((x) => [x.begin, x.value.s]),
      };
    });
  };
  const jazz = await heard();
  expect(jazz.drums.length).toBeGreaterThan(0);
  expect(jazz.tune).toHaveLength(4);
  await option("Off").click();
  await expect(play).toHaveAccessibleName("Play");
  expect(await heard()).toEqual({ tune: jazz.tune, drums: [] });
  await option("Pop").click();
  await expect(play).toHaveAccessibleName("Play");
  const pop = await heard();
  expect(pop.drums.length).toBeGreaterThan(0);
  expect(pop.drums).not.toEqual(jazz.drums);
  expect(pop.tune).toEqual(jazz.tune);
  await play.click();
  await option("Jazz-soul").click();
  await expect(editor).toContainText('mel: note("d5 ~ f5 ~")');
  await noOverflow(page);
  const post = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/sketches"),
  );
  await page.getByTestId("save-sketch").click();
  const { sketch } = (await (await post).json()) as { sketch: SketchDetail };
  expect(sketch.versions.at(-1)?.band).toMatchObject({
    flavour: "flavour.jazz-soul",
    mutes: ["bass", "chords"],
  });
  await page.goto(`/studio/${sketch.id}`);
  await expect(editor).toContainText('mel: note("d5 ~ f5 ~")');
  expect(await heard()).toEqual(jazz);
});

test("a Make remembers a muted drummer across kit changes and in the saved sketch", async ({ page }) => {
  await seed(page, "after J4.L02");
  await page.goto("/learn/J4.L03?step=S5");
  await stepIs(page, "S5");
  const drums = page.getByRole("button", { name: "Mute Drums (Oak)", exact: true });
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(play).toHaveAccessibleName("Stop", { timeout: 20_000 });
  await drums.click();
  const header = page.getByTestId("make-backing");
  await expect(header).toContainText("Muted in the mix");
  await header.getByRole("radio", { name: "Pop", exact: true }).click();
  await expect(drums).toHaveAttribute("aria-pressed", "true");
  await expect(play).toHaveAccessibleName("Play");
  await expect(header).toContainText("Muted in the mix");
  const post = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/sketches"),
  );
  await page.getByTestId("save-sketch").click();
  const { sketch } = (await (await post).json()) as { sketch: SketchDetail };
  expect(sketch.versions.at(-1)?.band).toMatchObject({
    flavour: "flavour.pop",
    mutes: ["drums", "bass", "chords"],
  });
  await page.goto(`/studio/${sketch.id}`);
  await expect(drums).toHaveAttribute("aria-pressed", "true", { timeout: 20_000 });
  await drums.click();
  await expect(drums).toHaveAttribute("aria-pressed", "false");
});
