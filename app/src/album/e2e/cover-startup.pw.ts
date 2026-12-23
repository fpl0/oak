import type { Album } from "@oak/api";
import { expect, test } from "@playwright/test";
import { stack } from "./playwright.config.ts";
import { api, blockHmr, seed } from "./support.ts";

test("a trusted cover can read the music after the first grader fails to start", async ({ page }) => {
  await blockHmr(page);
  await seed(page, "JC1 released");
  const album = (await api<Album>(page, "GET", "/album")).body;
  const track = album.tracks.find((t) => t.capstoneId === "JC1");
  if (!track) throw new Error("Missing JC1 release");

  // This project uses Vite. Stall the first worker module only, leaving
  // the loader and the replacement worker untouched.
  let attempts = 0;
  await page.route(
    (url) => url.pathname.endsWith("/grader/src/worker.ts") && url.searchParams.has("worker_file"),
    (route) => {
      attempts++;
      if (attempts === 1)
        return route.fulfill({ contentType: "application/javascript", body: "/* never ready */" });
      return route.continue();
    },
  );
  await page.goto(`${stack.baseURL}/album/${track.id}`);
  const cover = page.getByRole("img", { name: /^Cover of ii–V Ballad[:,]/ });
  await expect(cover).toHaveAccessibleName(/16 rings, one per bar, C major, 72 BPM/, { timeout: 60000 });
  expect(attempts).toBeGreaterThanOrEqual(2);
});
