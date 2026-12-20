import { createHash } from "node:crypto";
import type { Album, AlbumTrackDetail } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";
import { api, blockHmr, seed, sineWav } from "./support.ts";

async function makeTrack(page: Page, id: "C0" | "C1") {
  const title = `Small room ${id}`;
  const sketch = await api<{ sketch: { id: string } }>(page, "POST", "/sketches", {
    title,
    originKind: "free",
    originId: null,
    sessionId: null,
    code: 'setcpm(30)\nmel: note("a4").s("sine")',
    bpm: 120,
    meter: "4/4",
    key: null,
    analysis: null,
    note: null,
    tutorAssisted: false,
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: true,
  });
  expect(sketch.status).toBe(200);
  const version = {
    sketchId: sketch.body.sketch.id,
    sketchVersion: 1,
    linerNotesMd: "First take.",
    theoryTags: [],
    attribution: null,
  };
  const track = await api<AlbumTrackDetail>(page, "POST", "/album/tracks", {
    capstoneId: id,
    side: "A",
    title,
    flavour: null,
    ...version,
  });
  expect(track.status).toBe(200);
  return { track: track.body, version };
}

test("a track moves to the Shelf and back without losing versions, notes or recordings", async ({ page }) => {
  await blockHmr(page);
  await seed(page, "fresh");
  await makeTrack(page, "C0");
  const { track, version } = await makeTrack(page, "C1");
  const path = `/album/tracks/${track.id}`;
  const add = await api<AlbumTrackDetail>(page, "POST", `${path}/versions`, {
    ...version,
    linerNotesMd: "A second pass.",
  });
  expect(add.status).toBe(200);
  const recordings = [sineWav({ seconds: 1, hz: 220 }), sineWav({ seconds: 1, hz: 330 })];
  const base = `${stack.apiURL}/api${path}/versions/2`;
  const headers = { origin: stack.baseURL, "x-oak": "1", "content-type": "audio/wav" };
  for (const data of recordings) {
    const upload = await page.request.post(`${base}/takes?durationS=1`, { headers, data });
    expect(upload.status()).toBe(200);
  }
  const read = async () => (await api<AlbumTrackDetail>(page, "GET", path)).body;
  const saved = await read();
  expect(saved).toMatchObject({ shelved: false, trackNo: 2, currentVersion: 2 });
  expect(saved.versions[1]?.takes).toHaveLength(2);
  await page.goto(`/album/${track.id}`);
  const where = page.getByTestId("track-eyebrow"),
    move = page.getByTestId("track-shelf");
  await expect(where).toHaveText("Side A · track 2", { timeout: 45000 });
  await move.click();
  await expect(move).toHaveText("Put it on the album");
  await expect(where).toHaveText("On the Shelf");
  await page.reload();
  await expect(move).toHaveText("Put it on the album", { timeout: 30000 });
  await expect(where).toHaveText("On the Shelf");
  await expect(page.getByRole("button", { name: "Remove from album" })).toHaveCount(0);
  await expect(page.getByTestId("track-shelf-state")).toContainText("versions and recordings");
  await expect(page.getByTestId("takes")).toContainText("plays by default");
  await expect(page.getByTestId("takes")).not.toContainText("plays on the album");
  expect(await read()).toEqual({ ...saved, shelved: true });
  const shelf = (await api<Album>(page, "GET", "/album")).body;
  expect(shelf.tracks.some((t) => t.id === track.id)).toBe(false);
  expect(shelf.shelf?.some((t) => t.id === track.id)).toBe(true);
  const remove = page.getByRole("button", { name: "Delete track permanently" });
  await expect(remove).toBeVisible();
  const confirm = page.waitForEvent("dialog").then(async (d) => {
    const message = d.message();
    await d.dismiss();
    return message;
  });
  await remove.click();
  expect(await confirm).toMatch(/Shelf.*2 versions.*recordings/);
  expect(await read()).toEqual({ ...saved, shelved: true });
  await move.click();
  await expect(move).toHaveText("Move to the Shelf");
  await expect(where).toHaveText("Side A · track 2");
  await move.click();
  await expect(where).toHaveText("On the Shelf");
  await page.goto("/album");
  const drawer = page.locator(`[data-shelf-track="${track.id}"]`);
  await expect(drawer).toContainText("Would appear on Side A", { timeout: 30000 });
  await drawer.getByTestId("shelf-to-album").click();
  await expect(drawer).toHaveCount(0);
  await expect(page.locator(`[data-track="${track.id}"]`)).toContainText(track.title);
  expect(await read()).toEqual(saved);
  for (const [i, bytes] of recordings.entries()) {
    const hash = await page.evaluate(
      async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw Error("Missing take");
        const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
        return [...new Uint8Array(digest)];
      },
      `/api${path}/versions/2/audio?take=${i + 1}`,
    );
    expect(Buffer.from(hash).toString("hex")).toBe(createHash("sha256").update(bytes).digest("hex"));
  }
});

test("returning to a finished project reflects its saved placement after each move", async ({ page }) => {
  await blockHmr(page);
  await seed(page, "C2 released");
  const track = (await api<Album>(page, "GET", "/album")).body.tracks.find((t) => t.capstoneId === "C2");
  if (!track) throw Error("Missing synthetic release");
  await page.goto(`/album/${track.id}`);
  const move = page.getByTestId("track-shelf");
  await expect(move).toHaveText("Move to the Shelf", { timeout: 45000 });
  await move.click();
  await expect(move).toHaveText("Put it on the album");
  await page.goto("/capstone/C2");
  const project = page.getByTestId("capstone-workspace");
  await expect(project.getByText("On the Shelf", { exact: true })).toBeVisible({ timeout: 45000 });
  await project.getByRole("link", { name: "Open the track" }).click();
  await expect(move).toHaveText("Put it on the album");
  await move.click();
  await expect(move).toHaveText("Move to the Shelf");
  await page.goto("/capstone/C2");
  await expect(project.getByText("On the album", { exact: true })).toBeVisible({ timeout: 45000 });
});
