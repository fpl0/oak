import { expect, test } from "@playwright/test";
import { bsideTrack } from "../../studio/b-side.ts";
import { stack } from "./playwright.config.ts";
import { api, blockHmr, seed } from "./support.ts";

test("imported covers grow from the seed without running the score, even for a formerly trusted release", async ({
  page,
}) => {
  await blockHmr(page);
  await seed(page, "JC1 released");
  await page.goto("/album");
  const track = page.locator("section[data-side='B'] li[data-track]").first();
  await track.getByRole("link").first().click();
  // The album shows this cover twice until the track route has loaded.
  await expect(page.getByRole("heading", { level: 1, name: "ii–V Ballad", exact: true })).toBeVisible();
  const cover = page.getByRole("img", { name: /^Cover of ii–V Ballad[:,]/ });
  await expect(cover).toHaveAccessibleName(/16 rings, one per bar, C major, 72 BPM/, { timeout: 60000 });
  await expect(page.getByText(/16 bars at 72 BPM in C major/)).toBeVisible();
  // Built worker URLs are hashed. Watch for even a transient start of the
  // same workers after restoring the backup without inspecting the grader realm.
  const trustedWorkers = new Set(page.workers().map((worker) => worker.url()));
  expect(trustedWorkers.size).toBeGreaterThan(0);

  const headers = { origin: stack.baseURL, "x-oak": "1" };
  const archive = await page.request.get(`${stack.apiURL}/api/backup/export?audio=1`, { headers });
  expect(archive.ok()).toBe(true);
  const confirm = await api<{ nonce: string }>(page, "POST", "/confirm", {
    action: "backup.import",
    target: "*",
  });
  expect(confirm.status).toBe(200);
  const restored = await page.request.post(`${stack.apiURL}/api/backup/import`, {
    headers: {
      ...headers,
      "content-type": "application/octet-stream",
      "x-oak-confirm": confirm.body.nonce,
    },
    data: await archive.body(),
  });
  expect(restored.ok(), await restored.text()).toBe(true);

  const restarted: string[] = [];
  page.on("worker", (worker) => {
    if (trustedWorkers.has(worker.url())) restarted.push(worker.url());
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "Review the code" })).toBeVisible();
  await expect(cover).toHaveAccessibleName("Cover of ii–V Ballad, grown from its seed");
  await expect(page.getByRole("img", { name: "Cover of ii–V Ballad v1, grown from its seed" })).toBeVisible();
  await expect(page.getByTestId("export")).toHaveCount(0);
  expect(restarted).toEqual([]);
});

test("a trusted cover reads the written mode if the version was saved before key analysis", async ({
  page,
}) => {
  await blockHmr(page);
  await seed(page, "fresh");
  const title = "The low seventh";
  const sketch = await api<{ sketch: { id: string } }>(page, "POST", "/sketches", {
    title,
    originKind: "free",
    originId: null,
    sessionId: null,
    code: 'setcpm(96/4)\nmel: n("<[6 4 2 0] [0 2 4 0]>").scale("G4:mixolydian").s("piano")',
    bpm: 96,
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
  const track = await api<{ id: string }>(
    page,
    "POST",
    "/album/tracks",
    bsideTrack(title, sketch.body.sketch.id, 1),
  );
  expect(track.status).toBe(200);
  await page.goto(`/album/${track.body.id}`);
  await expect(page.getByRole("img", { name: /^Cover of The low seventh:/ })).toHaveAccessibleName(
    /2 rings, one per bar, G mixolydian, 96 BPM/,
    { timeout: 60000 },
  );
});
