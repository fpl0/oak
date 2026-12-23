import type { SketchDetail } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import {
  allStudioTools,
  api,
  createSketch,
  openSketch,
  rms,
  typeAtEnd,
  unlockFirstLessons,
  WB,
} from "./helpers.ts";

test.beforeEach(async ({ context, page }) => {
  await context.routeWebSocket(/.*/, () => {});
  await context.route("**/*", (route) =>
    new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort(),
  );
  await unlockFirstLessons(page);
});

const versions = async (page: Page, id: string) =>
  (await api<SketchDetail>(page, "GET", `/sketches/${id}`)).body.versions;
const editor = (page: Page) => page.locator(".cm-content").first();
const edit = 'bells: s("hh*2")';

test("a beginner can navigate from Scraps to Sketches and back with arrow keys", async ({ page }) => {
  const id = await createSketch(page, "My first beat");
  await page.route(/\/api\/sketches(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    body.items = body.items.filter((item: { id: string }) => item.id === id);
    await route.fulfill({ response: res, json: body });
  });
  await page.goto("/studio?scraps=1");
  const tabs = page.getByRole("tablist", { name: "Sketchbook" });
  const scraps = tabs.getByRole("tab", { name: "Scraps" });
  const sketches = tabs.getByRole("tab", { name: "Sketches" });
  await expect(scraps).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
  await scraps.press("ArrowLeft");
  await expect(sketches).toHaveAttribute("aria-selected", "true");
  await expect(sketches).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(scraps).toHaveAttribute("aria-selected", "true");
  await expect(scraps).toBeFocused();
});

test("leaving asks before losing the only copy when draft storage is blocked", async ({ page }) => {
  const id = await createSketch(page, "Small room");
  await openSketch(page, id);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("oak.studio.draft.")) throw new DOMException("Full", "QuotaExceededError");
      original.call(this, key, value);
    };
  });
  await typeAtEnd(page, edit);
  await expect(page.getByTestId("save-state")).toContainText("Draft only in this tab");
  let prompt = "";
  page.once("dialog", async (dialog) => {
    prompt = dialog.message();
    await dialog.dismiss();
  });
  await page.getByRole("main").getByRole("link", { name: "Studio", exact: true }).click();
  await expect.poll(() => prompt).toContain("unsaved edits");
  await expect(editor(page)).toContainText(edit);
  await nameVersion(page);
  await expect(page.getByTestId("save-state")).toContainText("Saved v2");
  await page.getByRole("main").getByRole("link", { name: "Studio", exact: true }).click();
  await expect(page).toHaveURL(/\/studio\/?$/);
});

async function nameVersion(page: Page) {
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+s");
  await page.getByTestId("version-name").fill("Rehearsal");
  await page.keyboard.press("Enter");
}

test("comparing keeps a draft and opening a saved version asks before replacing it", async ({ page }) => {
  const id = await createSketch(page, "Loose ends");
  await openSketch(page, id);
  await typeAtEnd(page, edit);
  await page.getByRole("button", { name: "Compare with version 1" }).click();
  await expect(page.getByTestId("matched-version-compare")).toBeVisible();
  await expect(editor(page)).toContainText(edit);
  const open = page.getByRole("button", { name: "Open version 1 in the editor" });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Replace this draft?" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor(page)).toContainText(edit);
  await page.reload();
  await expect(editor(page)).toContainText(edit, { timeout: 30_000 });
  await open.click();
  await dialog.getByRole("button", { name: "Discard draft and open v1" }).click();
  await expect(editor(page)).not.toContainText(edit);
  await expect(page.getByTestId("save-state")).toContainText("Saved v1");
  expect(await versions(page, id)).toHaveLength(1);
});

test("two tabs keep separate unfinished edits when one saves a new version", async ({ page, context }) => {
  const id = await createSketch(page, "Two rooms");
  const second = await context.newPage();
  const otherEdit = 'floor: s("bd*3")';
  await openSketch(page, id);
  await openSketch(second, id);
  await typeAtEnd(page, edit);
  await typeAtEnd(second, otherEdit);
  await page.reload();
  await expect(editor(page)).toContainText(edit, { timeout: 20_000 });
  await second.reload();
  await expect(editor(second)).toContainText(otherEdit, { timeout: 20_000 });
  await nameVersion(second);
  await expect(second.getByTestId("save-state")).toContainText("Saved v2");
  await page.reload();
  await expect(editor(page)).toContainText(otherEdit, { timeout: 20_000 });
  await page.getByRole("button", { name: "Recover draft from v1" }).click();
  await expect(editor(page)).toContainText(edit);
  await expect(editor(page)).not.toContainText(otherEdit);
  await nameVersion(page);
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
  const saved = await versions(page, id);
  expect(saved[1]?.code).toContain(otherEdit);
  expect(saved[2]?.code).toContain(edit);
});

test("a failed named save explains the retry in the open dialog and keeps its name", async ({ page }) => {
  const id = await createSketch(page, "Rain");
  await openSketch(page, id);
  await typeAtEnd(page, edit);
  const url = `**/api/sketches/${id}/versions`;
  await page.route(url, (route) => route.abort());
  await nameVersion(page);
  const dialog = page.getByRole("dialog", { name: "Name this version" });
  await expect(dialog.getByRole("alert")).toContainText("Could not save");
  await expect(page.getByTestId("version-name")).toHaveValue("Rehearsal");
  await page.unroute(url);
  await dialog.getByRole("button", { name: "Save v2" }).click();
  await expect(dialog).toBeHidden();
  const saved = await versions(page, id);
  expect(saved).toHaveLength(2);
  expect(saved[1]?.note).toBe("Rehearsal");
  expect(saved[1]?.code).toContain(edit);
});

test("editing imported text signals unsaved work and opening a safe version exits review", async ({
  page,
}) => {
  const id = await createSketch(page, "Notebook");
  const added = await api(page, "POST", `/sketches/${id}/versions`, {
    sessionId: null,
    code: 's("bd sd")',
    bpm: 90,
    meter: "4/4",
    key: null,
    analysis: null,
    note: null,
    tutorAssisted: false,
    band: null,
    flags: { lockedTools: [], previewTools: [], reviewBeforeRun: true },
    ranOk: false,
  });
  expect(added.status).toBe(200);
  await page.goto(`/studio/${id}`);
  const review = page.getByTestId("review-panel");
  await review.getByRole("button", { name: "Edit as text" }).click();
  const text = review.getByRole("textbox");
  await text.fill(edit);
  await expect(page.getByTestId("save-state")).toContainText("Edited text only in this tab");
  const open = page.getByRole("button", { name: "Open version 1 in the editor" });
  await open.click();
  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(text).toHaveValue(edit);
  await open.click();
  await page.getByRole("button", { name: "Discard draft and open v1" }).click();
  await expect(review).toHaveCount(0);
  await expect(editor(page)).toContainText("drums:", { timeout: 30_000 });
  await page.getByRole("button", { name: "Open version 2 in the editor" }).click();
  await expect(review).toBeVisible();
  await expect(page.getByTestId("review-code")).toContainText('s("bd sd")');
  await expect(editor(page)).toHaveCount(0);
});

test("a failed album link can retry without duplicating the B-side sketch version", async ({ page }) => {
  const id = await createSketch(page, "Spring");
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByRole("button", { name: "Make a B-side" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a B-side" });
  const url = "**/api/album/tracks";
  await page.route(url, (route) => route.abort());
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  expect(await versions(page, id)).toHaveLength(2);
  await page.unroute(url);
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await expect(page.getByRole("link", { name: "Open the track", exact: true })).toBeVisible();
  expect(await versions(page, id)).toHaveLength(2);
});

test("a lost album reply is reconciled before creating a second track", async ({ page }) => {
  const id = await createSketch(page, "Summer");
  await openSketch(page, id);
  await allStudioTools(page);
  await page.getByRole("button", { name: "Make a B-side" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a B-side" });
  const url = "**/api/album/tracks";
  await page.route(url, async (route) => {
    expect((await route.fetch()).ok()).toBe(true);
    await route.abort();
  });
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await page.unroute(url);
  await dialog.getByRole("button", { name: "Save as B-side" }).click();
  await expect(page.getByRole("link", { name: "Open the track", exact: true })).toBeVisible();
  const album = await api<{ tracks: { sketchId: string }[] }>(page, "GET", "/album");
  expect(album.body.tracks.filter((track) => track.sketchId === id)).toHaveLength(1);
  expect(await versions(page, id)).toHaveLength(2);
});

test("a return to the original groove while a save is in flight keeps the latest performance", async ({
  page,
}) => {
  const original = 'setcpm(112/4)\ndrums: s("bd hh sd hh")';
  const change = 'setcpm(112/4)\ndrums: s("bd*4")';
  const id = await createSketch(page, "A return", original);
  const takes = async () => (await versions(page, id)).map((v) => v.code);
  await openSketch(page, id);

  const play = page.getByTestId("play-toggle");
  let release!: () => void;
  const wait = new Promise<void>((complete) => {
    release = complete;
  });
  let count = 0;
  const url = `**/api/sketches/${id}/versions`;
  await page.route(url, async (route) => {
    if (++count === 1) await wait;
    await route.continue();
  });
  const run = async (code: string) => {
    await editor(page).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
    await play.click();
    await expect(page.locator(WB)).toHaveAttribute("data-playing", "1");
    await expect.poll(() => rms(page, 400)).toBeGreaterThan(0.001);
    await play.click();
    await expect(page.locator(WB)).toHaveAttribute("data-playing", "0");
  };
  try {
    await run(change);
    await expect.poll(() => count).toBe(1);
    await run(change);
    await run(original);
  } finally {
    release();
  }
  await expect.poll(takes).toEqual([original, change, original]);
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
  await page.reload();
  await expect(editor(page)).toContainText('s("bd hh sd hh")', { timeout: 20_000 });
  await expect(page.getByTestId("save-state")).toContainText("Saved v3");
});
