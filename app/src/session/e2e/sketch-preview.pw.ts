// A throwaway session server and its real browser audio. The recap must not leave a player
// behind when the learner continues while samples are still loading.
import type { SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api, serverNow, travel } from "./support.ts";

type Sound = {
  transport: {
    get(): { playing: boolean; cps: number; bpm: number };
    haps(from: number, to: number): { track: string; begin: number }[];
  };
  master: { level(): { rms: number } };
  preload(...args: unknown[]): Promise<void>;
};
type AudioPage = { __oakStrudel: Sound; finishWarm?: () => void };
test.beforeEach(async ({ request, page }) => {
  await page.routeWebSocket(/.*/, () => {});
  travel(0);
  await api(request, "POST", "/api/dev/seed", { point: "fresh" });
  await api(request, "PUT", "/api/profile", { onboardedAt: new Date().toISOString() });
  await api(request, "POST", "/__e2e/complete-lessons", { ids: ["U00.L01", "U00.L02"] });
  await api(request, "POST", "/__e2e/qualify", { day: (await serverNow(request)).day, kind: "review" });
});
test.afterEach(() => travel(0));

const body = {
  title: "Three soft steps",
  originKind: "free",
  originId: null,
  sessionId: null,
  code: 'hummingbird: note("c4 e4 g4").s("piano")',
  meter: "3/4",
  bpm: 90,
  key: { tonic: "C", mode: "major" },
  analysis: null,
  note: null,
  band: null,
  tutorAssisted: false,
  flags: { lockedTools: [], previewTools: [] },
  ranOk: false,
};

for (const [meter, bpm, cps] of [
  ["3/4", 108, 0.6],
  ["6/8", 72, 0.6],
] as const) {
  test(`Today and recap play the saved ${meter} sketch at its own pulse`, async ({ request, page }) => {
    const code =
      meter === "3/4" ? body.code : 'setcpm(72/2)\n\nhummingbird: note("c4 e4 g4 g4 e4 c4").s("piano")';
    const band =
      meter === "3/4" ? { bandId: "band.waltz-vamp", flavour: "flavour.pop", mutes: ["bass"] } : null;
    await api(request, "POST", "/api/sketches", {
      ...body,
      meter,
      code,
      band,
      bpm: meter === "3/4" ? bpm : body.bpm,
    });
    travel(12);
    await page.goto("/");
    const play = page.getByTestId("last-sketch-play");
    await expect(play).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("last-sketch")).toContainText(meter);
    const transport = () =>
      page.evaluate(() => (globalThis as unknown as AudioPage).__oakStrudel.transport.get());
    const level = () =>
      page.evaluate(() => (globalThis as unknown as AudioPage).__oakStrudel.master.level().rms);
    await play.click();
    await expect(play).toHaveAttribute("data-state", "playing", { timeout: 30000 });
    expect(await transport()).toMatchObject({ playing: true, bpm, cps });
    await expect.poll(level, { intervals: [30, 50, 80] }).toBeGreaterThan(0.001);
    await play.click();
    await expect(play).toHaveAttribute("data-state", "idle");
    if (meter === "6/8") {
      // Hold the real sample warm-up until the learner has already continued.
      await page.evaluate(() => {
        const env = globalThis as unknown as AudioPage;
        const oak = env.__oakStrudel;
        const warm = oak.preload.bind(oak);
        oak.preload = async (...args) => {
          oak.preload = warm;
          await new Promise<void>((resolve) => {
            env.finishWarm = resolve;
          });
          await warm(...args);
        };
      });
    }
    await page.getByTestId("start-session").click();
    const recap = page.getByTestId("recap-play");
    await expect(recap).toHaveAttribute("data-state", meter === "6/8" ? "loading" : "playing", {
      timeout: 30000,
    });
    if (meter === "3/4") {
      expect(await transport()).toMatchObject({ playing: true, bpm, cps });
      await expect.poll(level, { intervals: [30, 50, 80] }).toBeGreaterThan(0.001);
    } else await page.waitForFunction(() => !!(globalThis as unknown as AudioPage).finishWarm);
    await page.getByTestId("recap-continue").click();
    await expect(page.getByTestId("recap-card")).toHaveCount(0);
    if (meter === "6/8") await page.evaluate(() => (globalThis as unknown as AudioPage).finishWarm?.());
    await expect(page.getByTestId("sketch-block-light")).toBeVisible({ timeout: 30000 });
    await page.waitForTimeout(500);
    expect((await transport()).playing).toBe(false);
    await expect(page.getByTestId("sketch-source")).toContainText(body.title);
    const toggle = page.getByTestId("play-toggle");
    await expect(page.getByTestId("tempo")).toContainText(`${bpm} BPM`);
    await toggle.click();
    await expect(page.getByTestId("workbench")).toHaveAttribute("data-playing", "1");
    expect(await transport()).toMatchObject({ playing: true, bpm, cps });
    if (meter === "3/4") {
      await page.getByRole("button", { name: "Practice 100%" }).click();
      await expect.poll(async () => (await transport()).cps).toBeCloseTo(cps * 0.85, 4);
      for (const pct of [85, 70, 50]) await page.getByRole("button", { name: `Practice ${pct}%` }).click();
      await expect.poll(async () => (await transport()).cps).toBeCloseTo(cps, 4);
    }
    await toggle.click();
    if (meter === "3/4") {
      // The hidden loop player follows the editor's saved 108 BPM without a tempo line.
      await page.getByTestId("loop-toggle").click();
      await toggle.click();
      await expect(page.getByTestId("workbench")).toHaveAttribute("data-looping", "1");
      expect(await transport()).toMatchObject({ playing: true, bpm, cps });
      await toggle.click();
    }
    const save = page.getByTestId("save-sketch");
    await expect(save).toHaveText("Save sketch");
    await save.click();
    const coda = page.getByTestId("coda-sketch");
    const link = coda.getByRole("link", { name: "Open in Studio" });
    await expect(link).toBeVisible();
    const url = await link.getAttribute("href");
    if (!url?.startsWith("/studio/")) throw new Error("Missing Studio link");
    const sketch = await api<SketchDetail>(request, "GET", `/api/sketches/${url.slice("/studio/".length)}`);
    expect(sketch).toMatchObject({ title: "Light session", originKind: "free", originId: null });
    expect(sketch.versions[0]).toMatchObject({
      meter,
      bpm,
      code,
      band,
      key: body.key,
      analysis: { bars: 4 },
    });
    await page.getByTestId("done-for-today").click();
    await expect(page.getByTestId("today-card")).toHaveAttribute("data-state", "done");
    travel(13);
    await page.reload();
    await expect(page.getByTestId("today-card")).toHaveAttribute("data-state", "normal");
    await expect(page.getByTestId("last-sketch")).toContainText("Light session");
    await play.click();
    await expect(play).toHaveAttribute("data-state", "playing");
    expect(await transport()).toMatchObject({ playing: true, bpm, cps });
    await play.click();
    if (meter === "3/4") {
      // The Light sketch can parent siblings in different meters. Returning to the
      // parent restores its accompanying parts and original tempo (no setcpm line).
      await page.getByTestId("last-sketch").getByRole("link", { name: "Light session" }).click();
      const meterInput = page.getByRole("combobox", { name: "Meter", exact: true });
      await expect(meterInput).toHaveValue("3/4", { timeout: 30000 });
      await page.getByTestId("studio-tools").getByRole("radio", { name: "All tools" }).click();
      await expect(meterInput).toHaveValue("3/4");
      const panel = page.getByTestId("variation-panel");
      const addSibling = async () => {
        await panel.getByTestId("variation-add-sibling").click();
        await panel.getByTestId("variation-dimension-rhythm").check();
        await panel.getByTestId("variation-change-it").click();
        await expect(panel.getByTestId("variation-draft")).toBeVisible();
      };
      await page.getByRole("combobox", { name: "Length", exact: true }).selectOption("1");
      await addSibling();
      await meterInput.selectOption("6/8");
      const editor = page.locator(".cm-content").first();
      await editor.click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.insertText('setcpm(72/2)\n\nhummingbird: note("c4 e4 g4 g4 e4 c4").s("piano")');
      await panel.getByTestId("variation-keep-sibling").click();
      await expect(page.getByTestId("save-state")).toContainText("Saved v2");
      await panel.getByTestId("back-to-back-play").click();
      await expect.poll(transport).toMatchObject({ playing: true, bpm: 108, cps: 0.6 });
      const tracks = await page.evaluate(() =>
        (globalThis as unknown as AudioPage).__oakStrudel.transport.haps(0, 1).map((h) => h.track),
      );
      expect(tracks).toContain("band.chords");
      expect(tracks).not.toContain("band.bass");
      await expect.poll(transport).toMatchObject({ playing: true, bpm: 72, cps: 0.6 });
      await expect(panel.getByTestId("back-to-back-now")).toHaveCount(0);
      await addSibling();
      await expect(meterInput).toHaveValue("3/4");
      await expect(page.getByTestId("band-select")).toHaveValue("band.waltz-vamp");
      await expect(editor).toContainText(body.code);
      await page.getByTestId("play-toggle").click();
      await expect.poll(transport).toMatchObject({ playing: true, bpm: 108, cps: 0.6 });
    }
  });
}

test("a restored sketch links back to Studio but neither surface starts it", async ({ page, request }) => {
  const saved = await api<{ sketch: { id: string } }>(request, "POST", "/api/sketches", {
    ...body,
    flags: { ...body.flags, reviewBeforeRun: true },
  });
  travel(12);
  await page.goto("/");
  for (const id of ["last-sketch", "recap-card"]) {
    if (id === "recap-card") await page.getByTestId("start-session").click();
    const card = page.getByTestId(id);
    await expect(card).toContainText("Review the imported code", { timeout: 30000 });
    await expect(card.getByRole("link", { name: body.title })).toHaveAttribute(
      "href",
      `/studio/${saved.sketch.id}`,
    );
    await expect(page.getByTestId(id === "recap-card" ? "recap-play" : "last-sketch-play")).toHaveCount(0);
  }
  await page.getByTestId("recap-continue").click();
  await expect(page.getByTestId("sketch-block-light")).toContainText("Here’s a fresh loop");
  await expect(page.locator(".cm-content")).toContainText("setcpm(90/4)");
  await expect(page.locator(".cm-content")).not.toContainText("hummingbird");
});

test("a U01 verse plays the learner’s three kicks in bar 5 over the song and stops before bar 13", async ({
  request,
  page,
}) => {
  await api(request, "POST", "/__e2e/complete-lessons", { ids: ["U01.L03"] });
  const original = {
    ...body,
    title: "Three kicks across the verse",
    originKind: "lesson-make",
    originId: "U01.L03",
    code: 'setcpm(100/4)\n\ndrums: s("bd*3")',
    meter: "4/4",
    bpm: 100,
    band: {
      bandId: "band.unit-song",
      flavour: "flavour.indie",
      mutes: [],
      song: { unitId: "U01", takeIds: [] },
    },
  };
  const make = await api<{ sketch: SketchDetail }>(request, "POST", "/api/sketches", original);
  travel(12);
  await page.goto("/");
  const card = page.getByTestId("last-sketch");
  await expect(card).toContainText("Bars 5–12", { timeout: 30000 });
  const play = page.getByTestId("last-sketch-play");
  await play.click();
  await expect(play).toHaveAttribute("data-state", "playing", { timeout: 30000 });
  const haps = await page.evaluate(() =>
    (globalThis as unknown as AudioPage).__oakStrudel.transport.haps(0, 9),
  );
  expect(haps.filter((h) => h.track === "drums" && h.begin < 1).map((h) => h.begin)).toEqual([
    0,
    1 / 3,
    2 / 3,
  ]);
  expect(haps.some((h) => h.track.startsWith("band.oak."))).toBe(true);
  expect(haps.every((h) => h.begin < 8)).toBe(true);
  await play.click();
  // Recap hears the most recent sketch. Light always returns to the actual Make.
  await api(request, "POST", "/api/sketches", body);
  await page.reload();
  await expect(page.getByTestId("last-sketch")).toContainText(body.title);
  await page.getByTestId("start-session").click();
  await expect(page.getByTestId("recap-card")).toContainText(body.title, { timeout: 30000 });
  await page.getByTestId("recap-continue").click();
  const bench = page.getByTestId("workbench");
  await expect(page.getByTestId("sketch-source")).toContainText(original.title);
  await expect(bench).toHaveAttribute("data-loop", "5-12");
  await page.getByTestId("play-toggle").click();
  await expect(bench).toHaveAttribute("data-playing", "1");
  const live = await page.evaluate(() =>
    (globalThis as unknown as AudioPage).__oakStrudel.transport.haps(0, 1),
  );
  expect(live.some((h) => h.track.startsWith("band.oak."))).toBe(true);
  expect(live.filter((h) => h.track === "drums")).toHaveLength(3);
  await page.getByTestId("play-toggle").click();
  await page.getByTestId("save-sketch").click();
  await page.getByTestId("coda-sketch").getByRole("link", { name: "Open in Studio" }).click();
  await expect(page.getByTestId("saved-song")).toContainText("Bars 5–12", { timeout: 30000 });
  await expect(bench).toHaveAttribute("data-loop", "5-12");
  const lightId = new URL(page.url()).pathname.split("/").at(-1);
  const light = await api<SketchDetail>(request, "GET", `/api/sketches/${lightId}`);
  expect(light).toMatchObject({ originKind: "free", originId: original.originId });
  expect(light.versions[0]).toMatchObject({ band: original.band, bpm: 100, meter: "4/4" });
  // Moving to a different meter detaches the backing from the new version only.
  await page.getByRole("combobox", { name: "Meter", exact: true }).selectOption("3/4");
  await expect(page.getByTestId("band-select")).toHaveValue("");
  await expect(page.getByTestId("saved-song")).toHaveCount(0);
  await page.getByTestId("play-toggle").click();
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  const altered = await api<SketchDetail>(request, "GET", `/api/sketches/${lightId}`);
  expect(altered.versions[0]).toMatchObject({ band: original.band, meter: "4/4" });
  expect(altered.versions[1]).toMatchObject({ band: null, meter: "3/4", bpm: 75 });
  const retained = await api<SketchDetail>(request, "GET", `/api/sketches/${make.sketch.id}`);
  expect(retained.versions).toHaveLength(1);
  expect(retained.versions[0]).toMatchObject({ code: original.code, band: original.band });
  travel(24);
  await page.goto("/");
  await expect(page.getByTestId("last-sketch")).toContainText("3/4");
  await page.getByTestId("start-session").click();
  await page.getByTestId("recap-continue").click();
  await expect(page.getByTestId("sketch-source")).toContainText(original.title);
  await expect(bench).toHaveAttribute("data-loop", "5-12");
});

test("a Studio preview keeps the chosen span and backing mutes, leaving Today stops it", async ({
  request,
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTestId("today-card")).toHaveAttribute("data-state", "normal");
  await expect(page.getByTestId("last-sketch")).toHaveCount(0);
  const saved = await api<{ sketch: { id: string } }>(request, "POST", "/api/sketches", {
    ...body,
    meter: "4/4",
    bpm: 96,
    key: { tonic: "C", mode: "major" },
    code: 'setcpm(96/4)\n\nmel: n("0 2 4 2").scale("C4:major").s("piano")',
    band: { bandId: "band.axis-4bar", flavour: "flavour.pop", mutes: ["bass"] },
  });
  await page.evaluate((id) => localStorage.setItem(`oak.studio.length.${id}`, "12"), saved.sketch.id);
  await page.reload();
  const card = page.getByTestId("last-sketch");
  await expect(card).toContainText("12 bars", { timeout: 30000 });
  const play = page.getByTestId("last-sketch-play");
  await play.click();
  await expect(play).toHaveAttribute("data-state", "playing", { timeout: 30000 });
  const tracks = await page.evaluate(() =>
    (globalThis as unknown as AudioPage).__oakStrudel.transport.haps(0, 4).map((h) => h.track),
  );
  expect(tracks).toContain("mel");
  expect(tracks).toContain("band.chords");
  expect(tracks).not.toContain("band.bass");
  await card.getByRole("link", { name: body.title }).click();
  await expect(page.getByTestId("sketch-title")).toHaveText(body.title, { timeout: 30000 });
  await expect
    .poll(() =>
      page.evaluate(() => (globalThis as unknown as AudioPage).__oakStrudel.transport.get().playing),
    )
    .toBe(false);
});
