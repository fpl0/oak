import type { SketchDetail, UnitSongDetail } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import type { Page } from "@playwright/test";
import lift from "../../../../content/core/U17/L02/lesson.ts";
import { rms } from "../../studio/e2e/helpers.ts";
import { expect, stepIs, test } from "./support.ts";
import { api, noOverflow, reseedFresh, seed } from "./w3support.ts";

test.afterAll(async ({ request }) => reseedFresh(request));

const bridge = `setcpm(132/4)
const changes = "<Cm7 F7 Bb^7 Bb^7>"
bass: note("<[c2 g1] [f1 c2] [bb1 f1] [bb1 d2]>").s("upright")
chords: chord(changes).dict("guidetones").voicing().struct("x ~ ~ x ~ ~ ~ ~").swingBy(1/3, 4).s("rhodes").gain(.6)
mel: note("<[eb4 ~ ~ g4 bb4 c5 ~ g4] [eb4 ~ ~ f4 a4 c5 ~ f4] [d4 ~ f4 a4 bb4 ~ ~ c5] [a4 ~ f4 ~ d4 ~ ~ ~]>").swingBy(1/3, 4).s("vibes")`;

async function passage(page: Page, prefix = "", bars = 4) {
  expect(await rms(page, 850)).toBeGreaterThan(0.001);
  return page.evaluate(
    ({ prefix, bars }) => {
      const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      const haps = transport.haps(0, bars);
      return {
        bpm: transport.get().bpm,
        hasBacking: haps.some((h) => h.track.startsWith("band.")),
        notes: haps
          .filter((h) => ["mel", "chords", "bass"].some((t) => h.track === prefix + t))
          .map((h) => [h.track.slice(prefix.length), h.begin, h.end, h.value.s, h.value.note, h.value.gain]),
      };
    },
    { prefix, bars },
  );
}

test("a swung bridge returns at both placements and in Studio, separately from the listening challenge", async ({
  page,
}) => {
  await seed(page, "after J1.L03");
  await page.goto("/learn/J1.L04?step=S6");
  await stepIs(page, "S6");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(bridge);
  await expect(page.getByTestId("make-checklist")).toContainText("Brief met.");
  const bench = page.getByTestId("workbench");
  await expect(bench).toHaveAttribute("data-loop", "13-16");
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(bench).toHaveAttribute("data-playing", "1");
  const performance = await passage(page);
  expect(performance.bpm).toBe(132);
  expect(performance.hasBacking).toBe(true);
  expect(performance.notes).toHaveLength(42);
  await play.click();
  await page.getByTestId("save-sketch").click();
  const grew = page.getByTestId("coda-song-grew");
  await expect(grew).toBeVisible();
  const take = (await api<UnitSongDetail>(page, "GET", "/songs/J1")).body?.takes.find(
    (t) => t.lessonId === "J1.L04",
  );
  expect(take?.code).toBe(bridge);
  await expect(grew.locator('[data-section="bridge-bb1"]')).toHaveAttribute("aria-pressed", "true");
  const listen = grew.getByTestId("coda-song-after");
  await listen.click();
  await expect(grew.locator('[data-section="bridge-bb1"]')).toHaveAttribute("data-playing", "1");
  expect(await passage(page, "band.take.J1.L04.")).toEqual(performance);
  await listen.click();
  const reprise = grew.locator('[data-section="bridge-bb2"]');
  await reprise.click();
  await expect(reprise).toHaveAttribute("data-playing", "1");
  expect(await passage(page, "band.take.J1.L04.")).toEqual(performance);
  await listen.click();
  await grew.getByRole("button", { name: /listening challenge/ }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  await expect(room.getByText("Catch the comp", { exact: true })).toBeVisible();
  await room.getByRole("button", { name: "Play take A" }).click();
  expect(await rms(page, 900)).toBeGreaterThan(0.001);
  await room.getByRole("button", { name: "Show the code" }).click();
  const posted = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/sketches"),
  );
  await room.getByRole("button", { name: "Save a copy in Studio" }).click();
  const { sketch } = (await (await posted).json()) as { sketch: SketchDetail };
  expect(sketch.id).not.toBe(take?.sketchId);
  expect(sketch.versions[0]?.code).toContain('.struct("~ x ~ ~ ~ x ~ ~").swingBy(1/3,4)');
  await page.keyboard.press("Escape");
  await grew.getByRole("link", { name: "Open sketch in Studio" }).click();
  await expect(page.getByTestId("saved-song")).toContainText("Bars 13–16");
  await page.reload();
  await expect(bench).toHaveAttribute("data-loop", "13-16");
  await play.click();
  await expect(bench).toHaveAttribute("data-playing", "1");
  expect(await passage(page)).toEqual(performance);
  await play.click();
  await page.goto(`/studio/${sketch.id}`);
  await expect(bench).toHaveAttribute("data-piece-bars", "2");
  await expect(page.getByTestId("saved-song")).toHaveCount(0);
  await play.click();
  await expect(bench).toHaveAttribute("data-playing", "1");
  expect(await rms(page, 900)).toBeGreaterThan(0.001);
  await play.click();
  await noOverflow(page);
});

for (const separate of [false, true])
  test(
    separate
      ? "a sketch outside the assigned sections plays independently in Studio"
      : "the strings sit out the verse and the saved sketch opens on the lift",
    async ({ page }) => {
      await seed(page, "after U17.L01");
      await page.goto("/learn/U17.L02?step=S7");
      await stepIs(page, "S7");
      const rich = lift.steps
        .at(-1)
        ?.exercise?.tests.find(
          (t) => t.expect === "pass" && "code" in t.response && t.response.code.includes("pad:"),
        );
      if (!rich || !("code" in rich.response)) throw new Error("Missing arranged lift");
      const code = separate
        ? 'setcpm(101/4)\nconst melBridge = note("f4 g4")\nmel: arrange([2, melBridge]).s("piano")'
        : rich.response.code.replace("112/4", "108/4");
      const editor = page.getByTestId("editor-root").locator(".cm-content");
      await editor.click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.insertText(code);
      const save = page.getByTestId("save-sketch");
      if (separate) await expect(save).toContainText("anyway");
      else await expect(page.getByTestId("make-checklist")).toContainText("Brief met.");
      await save.click();
      const grew = page.getByTestId("coda-song-grew");
      await expect(grew).toBeVisible();
      if (separate) {
        await expect(grew).toContainText("on its own in Studio");
        await expect(grew.getByTestId("coda-song-after")).toHaveCount(0);
      } else {
        await expect(grew.locator('[data-cell="pad@verse1"]')).toHaveAttribute("data-rests", "1");
        await expect(grew.locator('[data-cell="pad@chorus2"]')).toHaveAttribute("data-owner", "today");
        await expect(grew.locator('[data-section="chorus2"]')).toHaveAttribute("aria-pressed", "true");
      }
      await grew.getByRole("link", { name: "Open sketch in Studio" }).click();
      await expect(page.getByTestId("saved-song")).toContainText(separate ? "on its own" : "Bars 45–52");
      const bench = page.getByTestId("workbench");
      await expect(bench).toHaveAttribute("data-piece-bars", separate ? "2" : "60");
      const play = page.getByTestId("play-toggle");
      await play.click();
      await expect(bench).toHaveAttribute("data-playing", "1");
      const result = await passage(page, "", separate ? 2 : 4);
      expect(result.hasBacking).toBe(!separate);
      expect(result.bpm).toBe(separate ? 101 : 108);
      if (separate) expect(result.notes.map((row) => row[3])).toEqual(["piano", "piano", "piano", "piano"]);
      else expect(result.notes.find((row) => row[0] === "bass")?.[4]).toMatch(/^d2$/i);
      await play.click();
      await noOverflow(page);
    },
  );

test("a first beat keeps the learner’s clap, rests and tempo in the recap and Studio", async ({ page }) => {
  await seed(page, "after U00.L02");
  await page.goto("/learn/U01.L01?step=S8");
  await page.getByTestId("new-song-start").or(page.getByTestId("save-sketch")).first().waitFor();
  if (await page.getByTestId("new-song-start").isVisible()) await page.getByTestId("new-song-start").click();
  await stepIs(page, "S8");
  const editor = page.getByTestId("editor-root").locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText('setcpm(101/4)\ndrums: s("bd cp bd cp")');
  await expect(page.getByTestId("make-checklist")).toContainText("Brief met.");
  await page.getByTestId("save-sketch").click();
  const grew = page.getByTestId("coda-song-grew");
  await expect(grew.locator('[data-cell="hats@intro"]')).toHaveAttribute("data-rests", "1");
  await expect(grew).toContainText("clap");
  const drums = async () => {
    expect(await rms(page, 850)).toBeGreaterThan(0.001);
    return page.evaluate(() => {
      const { transport } = (globalThis as unknown as { __oakStrudel: OakStrudel }).__oakStrudel;
      return {
        bpm: transport.get().bpm,
        hits: transport
          .haps(0, 1)
          .filter((h) => h.track.endsWith("drums"))
          .map((h) => h.value.s),
      };
    });
  };
  const expected = { bpm: 101, hits: ["bd", "cp", "bd", "cp"] };
  const listen = grew.getByTestId("coda-song-after");
  await listen.click();
  await expect(grew.locator('[data-section="intro"]')).toHaveAttribute("data-playing", "1");
  expect(await drums()).toEqual(expected);
  await listen.click();
  await grew.getByRole("link", { name: "Open sketch in Studio" }).click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-loop", "1-4");
  const play = page.getByTestId("play-toggle");
  await play.click();
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
  expect(await drums()).toEqual(expected);
  await play.click();
});
