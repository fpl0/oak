import { expect, test } from "@playwright/test";
import { api, createSketch, sketchBody, unlockFirstLessons } from "./helpers.ts";

test("the sketchbook shows a full library without downloading every version history", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await unlockFirstLessons(page);
  const prefix = "Long-term studio fixture";
  const count = 64;
  const details = new Set<string>();
  const ids = new Set<string>();
  for (let i = 1; i <= count; i++) {
    const id = await createSketch(page, `${prefix} ${String(i).padStart(3, "0")}`);
    ids.add(id);
    const {
      title: _title,
      originKind: _kind,
      originId: _origin,
      ...body
    } = sketchBody("", 'setcpm(112/3)\ndrums: s("bd hh hh")', {
      meter: "3/4",
      bpm: 112,
      note: "Revised",
    });
    const saved = await api(page, "POST", `/sketches/${id}/versions`, body);
    expect(saved.status).toBe(200);
  }
  page.on("request", (req) => {
    const id = new URL(req.url()).pathname.match(/^\/api\/sketches\/([^/]+)$/)?.[1];
    if (id && ids.has(id)) details.add(id);
  });
  await page.goto("/studio");
  const cards = page.getByTestId("sketch-card").filter({ hasText: prefix });
  await expect(cards).toHaveCount(count, { timeout: 60000 });
  for (const card of [cards.first(), cards.last()]) {
    await expect(card).toContainText("Version 2");
    await expect(card).toContainText("112 BPM");
    await expect(card).toContainText("3/4");
  }
  await page.getByPlaceholder("Search sketches").fill(`${prefix} 002`);
  await expect(cards).toHaveCount(1);
  expect(details.size).toBe(0);
  await cards.first().click();
  await expect.poll(() => details.size).toBe(1);
});
