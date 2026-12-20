// Fill gaps between the daily journeys and the existing per-unit walks.
// Do not chain progress here. A broken lesson must not hide the next one.
import { stack } from "./playwright.config.ts";
import { expect, test } from "./support.ts";
import { api, reseedFresh, setQuiet } from "./w3support.ts";
import { lessonDefW5 } from "./w5walk.ts";
// Preview runs locally only for locked lessons. Completed lessons reopen at their last saved step.
import { shownFrom, walkLesson } from "./walk.ts";

test.beforeAll(async ({ request }) => {
  const seed = await request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", "Content-Type": "application/json", Origin: stack.baseURL },
    data: { point: "fresh" },
    timeout: 120_000,
  });
  expect(seed.ok(), await seed.text()).toBe(true);
});
test.afterAll(async ({ request }) => reseedFresh(request));

for (const id of [
  "U01.L03",
  "U01.L05",
  "U01.L07",
  "U01.L08",
  "U01.L09",
  "U02.L02",
  "U02.L03",
  "U02.L05",
  "U02.L06",
  "U02.L07",
  "U02.L08",
  "U06.L13",
  "U07.L11",
  "U08.L06",
  "U09.L06",
  "U09.L07",
  "J3.L05",
  "R1.L06",
  "A2.L07",
  "A2.L08",
  "A2.L09",
]) {
  test(`${id} opens, plays and accepts its reference in Quiet mode`, async ({ page }) => {
    test.setTimeout(150_000);
    await setQuiet(page, true);
    expect((await api(page, "PUT", "/profile", { targetMinutes: 20 })).status).toBe(200);
    const def = await lessonDefW5(id);
    await page.goto(`/learn/${id}?preview=true`);
    const seen = await walkLesson(page, def, {
      lessonId: id,
      mic: false,
      quiet: true,
      preview: true,
      mistakes: false,
      listen: "short",
    });
    for (const step of shownFrom(def)) expect(seen, `${id} ${step} opened`).toContain(step);
  });
}
