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

test("J1.L01 compares both drafts over the same backing and opens a complete phrase in Studio", async ({
  page,
}) => {
  await seed(page, "after U13.CP");
  await page.goto("/learn/J1.L01?step=S7");
  await stepIs(page, "S7");
  const bench = page.getByTestId("workbench");
  await expect(bench).toHaveAttribute("data-piece-bars", "8");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  const original = `setcpm(146/4)
drums: s("rd rd rd rd").swingBy(1/3, 4).bank("jazzkit")
hats: s("~ hh ~ hh").bank("jazzkit")
mel: note("<[d5 ~ f5 ~] [b4 ~ g4 ~] [e5 ~ g5 ~] [a4 ~ c5 ~]>").s("vibes")`;
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(original);
  const kit = page.getByTestId("make-backing");
  await kit.getByRole("radio", { name: "Jazz-soul" }).click();
  const play = page.getByTestId("play-toggle");
  const heard = async () => {
    expect(await rms(page, 850)).toBeGreaterThan(0.001);
    return page.evaluate(() => {
      const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      const phrase = (at: number) =>
        transport
          .haps(at, at + 4)
          .map((h) => [h.track, Math.round((h.begin - at) * 1e5), h.value.s, h.value.note, h.value.gain]);
      return { bpm: transport.get().bpm, a: phrase(0), b: phrase(4) };
    });
  };
  const editorMix = async () => {
    await play.click();
    await expect(play).toHaveAccessibleName("Stop");
    const result = await heard();
    await play.click();
    return result;
  };
  const first = await editorMix();
  expect(first.bpm).toBe(146);
  expect(first.a.map(([track]) => track)).toEqual(
    expect.arrayContaining(["band.bass", "band.chords", "mel"]),
  );
  expect(first.b).toEqual(first.a);
  const panel = page.getByTestId("make-practice");
  await panel.locator("summary").click();
  await panel.getByLabel("Start the ear draft with").selectOption({ label: "Rest in drums" });
  await page.getByTestId("start-ear-draft").click();
  await expect(editor).toBeFocused();
  await page.keyboard.insertText("rd [rd rd] rd [rd rd]");
  await expect(page.getByTestId("make-checklist")).toContainText("Brief met.");
  const compare = page.getByTestId("hear-other-draft");
  const comparison = async () => {
    await compare.click();
    await expect(compare).toHaveText("Stop");
    const result = await heard();
    await compare.click();
    return result;
  };
  expect(await comparison()).toEqual(first);
  const second = await editorMix();
  expect(second.a).not.toEqual(first.a);
  expect(second.a.filter(([t]) => t !== "drums")).toEqual(first.a.filter(([t]) => t !== "drums"));
  const swap = page.getByTestId("switch-make-draft");
  await swap.click();
  await expect(editor).toContainText('drums: s("rd rd rd rd")');
  expect(await comparison()).toEqual(second);
  await swap.click();
  await expect(editor).toContainText("rd [rd rd]");
  const bass = page.getByRole("button", { name: "Mute Bass (Oak)", exact: true });
  await bass.click();
  expect((await comparison()).a).toEqual(first.a.filter(([t]) => t !== "band.bass"));
  await bass.click();
  await kit.getByRole("radio", { name: "Off" }).click();
  expect((await comparison()).a).toEqual(first.a.filter(([t]) => !String(t).startsWith("band.")));
  await kit.getByRole("radio", { name: "Jazz-soul" }).click();
  await expect(page.getByTestId("make-length-note")).toContainText("4-bar phrase");
  await page.getByTestId("save-sketch").click();
  await page.getByRole("link", { name: "Open the sketch in Studio" }).click();
  await expect(page.getByRole("combobox", { name: "Length" })).toHaveValue("4");
  await expect(editor).toContainText("rd [rd rd]");
  expect(await editorMix()).toEqual(second);
});

test("a one-bar waltz beat leaves both bars of the backing visible in Studio", async ({ page }) => {
  await seed(page, "after U01.L07");
  await page.goto("/learn/U01.L08?step=S7");
  await stepIs(page, "S7");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(108/3)\ndrums: s("bd hh sd")');
  await expect(page.getByTestId("make-checklist")).toContainText("Brief met.");
  await page.getByTestId("save-sketch").click();
  await page.getByRole("link", { name: "Open the sketch in Studio" }).click();
  await expect(page.getByRole("combobox", { name: "Length" })).toHaveValue("2");
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("play-toggle")).toHaveAccessibleName("Stop");
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  const bass = await page.evaluate(() => {
    const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
    return [0, 1].map((at) => transport.haps(at, at + 1).find((h) => h.track === "band.bass")?.value.note);
  });
  expect(bass[0]).toBeDefined();
  expect(bass[1]).toBeDefined();
  expect(bass[0]).not.toBe(bass[1]);
});
