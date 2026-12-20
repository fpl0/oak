import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";
import { api, blockHmr, seed, sineWav } from "./support.ts";

test("restoring a library without audio preserves takes and only downloads recordings on hand", async ({
  page,
}) => {
  await blockHmr(page);
  await seed(page, "fresh");
  const headers = { origin: stack.baseURL, "x-oak": "1" };
  const sketch = await api<{ sketch: { id: string } }>(page, "POST", "/sketches", {
    title: "Test composition",
    originKind: "free",
    originId: null,
    sessionId: null,
    code: 'note("d4 e4")',
    bpm: 96,
    meter: "4/4",
    key: null,
    analysis: null,
    note: null,
    tutorAssisted: false,
    band: null,
    flags: { lockedTools: [], previewTools: [] },
    ranOk: false,
  });
  expect(sketch.status).toBe(200);
  const release = await api<{ id: string }>(page, "POST", "/album/tracks", {
    title: "Test release",
    sketchId: sketch.body.sketch.id,
    sketchVersion: 1,
    side: "Bside",
    capstoneId: null,
    flavour: null,
    linerNotesMd: "",
    theoryTags: [],
    attribution: null,
  });
  expect(release.status).toBe(200);
  const trackId = release.body.id;
  const url = `${stack.apiURL}/api/album/tracks/${trackId}`;
  const record = async (hz: number) => {
    const data = sineWav({ seconds: 1, hz });
    const saved = await page.request.put(`${url}/versions/1/audio`, {
      headers: { ...headers, "content-type": "audio/wav" },
      data,
    });
    expect(saved.ok()).toBe(true);
    return data;
  };
  await record(330);
  const archive = await page.request.get(`${stack.apiURL}/api/backup/export?audio=0`, { headers });
  expect(archive.ok()).toBe(true);
  const nonce = async (action: string, target: string) =>
    (await api<{ nonce: string }>(page, "POST", "/confirm", { action, target })).body.nonce;
  // Only the synthetic track just created in this stack. The archive has
  // its release history but intentionally contains no recording files.
  const removed = await page.request.delete(url, {
    headers: { ...headers, "x-oak-confirm": await nonce("track.delete", trackId) },
  });
  expect(removed.ok()).toBe(true);
  const restored = await page.request.post(`${stack.apiURL}/api/backup/import`, {
    headers: {
      ...headers,
      "content-type": "application/zip",
      "x-oak-confirm": await nonce("backup.import", "*"),
    },
    data: await archive.body(),
  });
  expect(restored.ok()).toBe(true);
  await page.goto("/album");
  const albumRow = page.locator(`li[data-track="${trackId}"]`);
  await expect(albumRow).toContainText("Recording unavailable", { timeout: 30000 });
  await expect(albumRow.getByRole("link", { name: "Download the recording" })).toHaveCount(0);
  await expect(page.getByTestId("album-meta")).toContainText("no playback available");
  await expect(page.getByRole("button", { name: "Play all" })).toBeDisabled();
  await albumRow.getByRole("link", { name: "Test release" }).click();
  await expect(page.getByText(/recording is unavailable/i)).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId("track-audio")).toHaveCount(0);
  await expect(page.getByTestId("download-audio")).toHaveCount(0);
  const second = await record(440);
  await page.reload();
  await expect(page.getByTestId("track-audio")).toHaveAttribute("data-take", "2");
  const old = page.getByTestId("takes").locator('li[data-take="1"]');
  await expect(old).toContainText("Audio unavailable");
  await expect(old.locator("button, a")).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByTestId("download-audio").click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/take2\.wav$/);
  expect((await readFile(await file.path())).equals(second)).toBe(true);
});
