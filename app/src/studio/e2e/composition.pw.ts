import type { SketchDetail } from "@oak/api";
import { expect, test } from "@playwright/test";
import { api, createSketch, rms, WB } from "./helpers.ts";

// A later unit unlocks the layered transport. Leave the shared test stack
// at its starting point so first-lesson cases still see first-lesson tools.
test.afterEach(async ({ page }) => {
  await page.goto("about:blank");
  expect((await api(page, "POST", "/dev/seed", { point: "fresh" })).status).toBe(200);
});

test("from a hidden three-beat call to an original sketch, revisited by ear", async ({ page }, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 1024, height: 768 });
  expect((await api(page, "POST", "/dev/seed", { point: "after U01.L09" })).status).toBe(200);
  await createSketch(page, "An earlier bell", 'setcpm(96/4)\nmel: note("a4 f4 ~ c4").s("piano")');
  await page.goto("/practice?compose=U01.L09");
  await expect(page.getByRole("combobox", { name: "Choose a composition" })).toHaveValue("U01.L09", {
    timeout: 45000,
  });
  await expect(page.getByText("Seven stones", { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: "Hear example", exact: true }).click();
  await expect.poll(() => rms(page, 500), { timeout: 15000 }).toBeGreaterThan(0.001);
  await page.getByRole("combobox", { name: "Example part" }).selectOption({ label: "Hi-hat alone" });
  await page.getByRole("button", { name: "Hear example", exact: true }).click();
  await expect.poll(() => rms(page, 500), { timeout: 15000 }).toBeGreaterThan(0.001);
  await page.getByRole("button", { name: "Start with just the tempo" }).click();
  const guide = page.getByRole("region", { name: "Write from silence" });
  await expect(guide).toContainText("Can you still feel one?", { timeout: 45000 });
  await expect(page.locator(WB)).toBeVisible();
  const editor = page.locator(".cm-content");
  await expect(editor).toHaveText("setcpm(108/3)");
  await guide.locator("summary").first().click();
  await expect(guide.getByText(/extra rim comes/)).not.toBeVisible();
  await guide.getByText("Play it live", { exact: true }).click();
  await expect(guide).toContainText("Next bar brings in your edits");
  await guide.getByText("Play it live", { exact: true }).click();
  await guide.getByRole("combobox", { name: "An earlier idea" }).selectOption({ label: "An earlier bell" });
  await guide.getByRole("button", { name: "Hear earlier piece" }).click();
  await expect.poll(() => rms(page, 500), { timeout: 15000 }).toBeGreaterThan(0.001);
  await expect(editor).toHaveText("setcpm(108/3)");
  await page.screenshot({ path: info.outputPath("recall.png") });
  await guide.locator("summary").first().click();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('\ndrums: s("<[bd ~ rim] [bd rim rim] [bd ~ rim] [bd ~ ~]>")');
  await page.getByTestId("play-toggle").click();
  await expect(page.locator(WB)).toHaveAttribute("data-playing", "1");
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.getByTestId("play-toggle").click();
  await page.goto("/practice?compose=U01.L09");
  await page.getByRole("link", { name: /Continue Footsteps/ }).click();
  await expect(editor).toContainText("bd ~ rim");
  await expect(guide).toBeVisible();
});

test("the first ungraded idea needs no course tools or model answer", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "after U00.L02" })).status).toBe(200);
  await page.goto("/practice");
  const open = page.getByText("Write from silence · Window bell", { exact: true });
  await open.click();
  await expect(page.getByRole("combobox", { name: "Choose a composition" })).toHaveCount(0);
  await page.getByRole("button", { name: "Start with just the tempo" }).click();
  const editor = page.locator(`${WB} .cm-content`);
  await expect(editor).toHaveText("setcpm(84/4)", { timeout: 45000 });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('\nmel: note("f4 ~ g4 c5").s("piano")');
  await page.getByTestId("play-toggle").click();
  await expect.poll(() => rms(page, 500), { timeout: 15000 }).toBeGreaterThan(0.001);
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.getByTestId("play-toggle").click();
  await expect(page.getByRole("region", { name: "Write from silence" })).toBeVisible();
});

test("losing the network leaves local composition, playback and saving available", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "after U00.L02" })).status).toBe(200);
  await page.goto("/practice?compose=U00.L02");
  const start = page.getByRole("button", { name: "Start with just the tempo" });
  await expect(start).toBeEnabled({ timeout: 45000 });
  // The network interface goes down, but the local server stays reachable.
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await start.click();
  await expect(page).toHaveURL(/\/studio\/sk/, { timeout: 10000 });
  const editor = page.locator(`${WB} .cm-content`);
  await expect(editor).toHaveText("setcpm(84/4)", { timeout: 45000 });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.insertText('\nmel: note("f4 ~ g4 c5").s("sine")');
  await page.getByTestId("play-toggle").click();
  await expect.poll(() => rms(page, 500), { timeout: 15000 }).toBeGreaterThan(0.001);
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.getByTestId("play-toggle").click();
  const id = new URL(page.url()).pathname.split("/").pop();
  const saved = await api<SketchDetail>(page, "GET", `/sketches/${id}`);
  expect(saved.body.versions).toHaveLength(2);
  expect(saved.body.versions[1]?.code).toContain("f4 ~ g4 c5");
});

test("switch studies, then return from Studio to the matching take", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "after U01.L09" })).status).toBe(200);
  await page.goto("/practice?compose=U01.L09");
  const select = page.getByRole("combobox", { name: "Choose a composition" });
  await expect(select).toHaveValue("U01.L09", { timeout: 45000 });
  await select.focus();
  await select.selectOption("U00.L02");
  await expect(select).toHaveValue("U00.L02");
  await expect(select).toBeFocused();
  await page.getByRole("button", { name: "Start with just the tempo" }).click();
  await expect(page.getByRole("region", { name: "Write from silence" })).toContainText("Window bell", {
    timeout: 45000,
  });
  await page.goBack();
  await expect(select).toHaveValue("U00.L02");
  await expect(page.getByRole("link", { name: /Continue Window bell/ })).toBeVisible();
  const summary = page.getByText("Write from silence · Window bell", { exact: true });
  await summary.click();
  await expect(select).not.toBeVisible();
  await expect(page).toHaveURL(/\/practice\/?$/);
  await summary.click();
  await expect(select).toHaveValue("U00.L02");
  await page.reload();
  await expect(select).toHaveValue("U00.L02", { timeout: 45000 });
});

test("the earlier idea can wait four bars to enter, and a tempo alone is not offered for playback", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "after U00.L02" })).status).toBe(200);
  await createSketch(page, "Tempo only", "setcpm(120/4)\n\n");
  const analysis = {
    bars: 8,
    durationSec: 16,
    bpm: 120,
    key: [],
    roles: {},
    slots: [],
    schemas: [],
    cadences: [],
    form: "",
    energy: [],
    devices: [],
  };
  await createSketch(page, "Waiting bell", 'setcpm(120/4)\nmel: note("<~!4 d4 e4 f4 g4>").s("sine")', {
    bpm: 120,
    analysis: { ...analysis, entrances: [{ track: "mel", onset: [4, 1] }] },
  });
  // Older saves have a length but no record of where the music comes in.
  const older = await createSketch(
    page,
    "Older bell",
    'setcpm(120/4)\nmel: note("<~!5 d4 e4 f4>").s("sine")',
    {
      bpm: 120,
      analysis,
    },
  );
  await page.goto("/practice?compose=U00.L02");
  await page.getByRole("button", { name: "Start with just the tempo" }).click();
  const guide = page.getByRole("region", { name: "Write from silence" });
  await guide.locator("summary").first().click();
  const choose = guide.getByRole("combobox", { name: "An earlier idea" });
  const hear = guide.getByRole("button", { name: "Hear earlier piece" });
  await choose.selectOption({ label: "Tempo only" });
  await expect(guide.getByText("Choose a different sketch to hear.")).toBeVisible();
  await expect(hear).not.toBeVisible();
  await choose.selectOption({ label: "Waiting bell" });
  await hear.click();
  await expect.poll(() => rms(page, 500), { timeout: 10000 }).toBeGreaterThan(0.001);
  await expect(guide).toContainText("Bars 5–8");
  await guide.getByRole("button", { name: "Stop earlier piece" }).click();
  await choose.selectOption({ label: "Older bell" });
  await expect(guide).toContainText("Bars 6–8");
  await hear.click();
  await expect.poll(() => rms(page, 500), { timeout: 10000 }).toBeGreaterThan(0.001);
  await guide.getByRole("button", { name: "Stop earlier piece" }).click();
  const saved = await api<SketchDetail>(page, "GET", `/sketches/${older}`);
  expect(saved.body.versions[0]?.analysis).not.toHaveProperty("entrances");
  await expect(page.locator(`${WB} .cm-content`)).toHaveText("setcpm(84/4)");
});

test("recover a lost reply when starting a composition without creating a duplicate sketch", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  expect((await api(page, "POST", "/dev/seed", { point: "after U00.L02" })).status).toBe(200);
  await page.goto("/practice?compose=U00.L02");
  const start = page.getByRole("button", { name: "Start with just the tempo" });
  const url = "**/api/sketches";
  let saved = "";
  await page.route(url, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    saved = (await response.json()).sketch.id;
    await route.abort();
  });
  await start.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.unroute(url);
  await start.click();
  await expect(page).toHaveURL(/\/studio\/sk/);
  const result = await api<{ items: { originId: string | null }[] }>(page, "GET", "/sketches");
  expect(result.body.items.filter((s) => s.originId === "composition/U00.L02")).toHaveLength(1);
  expect(new URL(page.url()).pathname).toBe(`/studio/${saved}`);
});
