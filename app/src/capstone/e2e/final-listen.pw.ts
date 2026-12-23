// Real playback on the throwaway capstone stack. No recording, release or review.
import { expect, test } from "@playwright/test";
import { useUiPrefs } from "../../../../e2e/support/ui.ts";
import { api, editor, seedFirst, setCode, watchErrors } from "./w5-support.ts";
import { C7_FULL, CF_A_SINGLE } from "./w6-pieces.ts";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

test.afterEach(async ({ page }) => {
  await api(page, "PUT", "/dev/clock", { reset: true });
});

test("C7 can mark a change by ear, reopen it and hear a different draft without another check", async ({
  page,
}, testInfo) => {
  test.setTimeout(160_000);
  const errors = watchErrors(page);
  await seedFirst(page, ["C7.S2 done"]);
  await useUiPrefs(page, { theme: "paper", motion: "off" });
  await page.goto("/capstone/C7");
  await editor(page, "C7");
  const song = C7_FULL.replace("100/4", "140/4");
  await setCode(page, "C7", song);
  await expect(page.getByTestId("req-count")).toHaveText(/^(\d+) of \1 met$/, { timeout: 45_000 });
  await page.getByTestId("check-track").click();
  const release = page.getByTestId("release");
  await expect(release).toBeEnabled({ timeout: 30_000 });
  // Hold the server's review clock only. Card retrievability drifts with wall time,
  // even without a single new observation. Music still runs in real time.
  await api(page, "PUT", "/dev/clock", { freeze: true });
  const evidence = () =>
    Promise.all(["/skills/map", "/capstones/C7/check-history"].map((url) => api(page, "GET", url)));
  const before = await evidence();
  const card = page.getByTestId("final-listen");
  await card.getByRole("button", { name: /Your intention/ }).click();
  const intention = "Let the first verse settle before the lift.";
  await card.getByLabel(/listener to notice/).fill(intention);
  await card.screenshot({ path: testInfo.outputPath("notes.png") });
  await card.getByRole("button", { name: "Listen without guides" }).click();
  const listen = page.getByRole("dialog", { name: "Final listen" });
  const mark = listen.getByRole("button", { name: "Mark this moment" });
  await expect(mark).toBeEnabled({ timeout: 30_000 });
  await expect(listen).not.toContainText(/verse|chorus|bar \d/i);
  await expect
    .poll(() => listen.evaluate((el) => getComputedStyle(el, "::backdrop").backgroundColor))
    .toBe(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
  await page.screenshot({ path: testInfo.outputPath("listening.png") });
  await page.waitForFunction(() => {
    const oak = (
      window as unknown as {
        __oakStrudel: { transport: { audibleCycle(): number }; master: { level(): { peak: number } } };
      }
    ).__oakStrudel;
    return oak.transport.audibleCycle() > 1.05 && oak.master.level().peak > 0.0001;
  });
  await mark.click();
  await expect(listen).toContainText("Moment marked.");
  await expect(listen).toBeHidden({ timeout: 75_000 });
  await expect(card).toContainText("Played to the end");
  const bar = card.getByLabel("Bar", { exact: true });
  expect(Number(await bar.inputValue())).toBeGreaterThan(1);
  const marker = await bar.inputValue();
  const revision = "I left the last beat free.";
  await card.getByLabel(/What did you change/).fill(revision);
  await expect(release).toBeEnabled();
  expect(await evidence()).toEqual(before);
  await api(page, "PUT", "/dev/clock", { freeze: false });
  await page.reload();
  await editor(page, "C7");
  await card.getByRole("button", { name: /Your intention/ }).click();
  await expect(card).toContainText("Played to the end");
  await expect(card.getByLabel(/listener to notice/)).toHaveValue(intention);
  await expect(bar).toHaveValue(marker);
  await expect(card.getByLabel(/What did you change/)).toHaveValue(revision);
  await setCode(page, "C7", song.replace("hh*8", "hh*4"));
  await expect(card).toContainText("edited the draft");
  await expect(card).toContainText("still the right spot");
  await expect(card.getByLabel(/What did you change/)).toHaveValue(revision);
  expect(errors).toEqual([]);
});

test("CF-A can stop the single without marking it played or moving the Master steps", async ({ page }) => {
  const errors = watchErrors(page);
  await seedFirst(page, ["CF-A.S3 done"]);
  await useUiPrefs(page, { theme: "bark", motion: "off" });
  await page.goto("/capstone/CF-A");
  await editor(page, "CF-A");
  await setCode(page, "CF-A", CF_A_SINGLE);
  await expect(page.getByTestId("req-count")).toHaveText(/^(\d+) of \1 met$/, { timeout: 45_000 });
  const card = page.getByTestId("final-listen");
  await card.getByRole("button", { name: "Listen without guides" }).click();
  const listen = page.getByRole("dialog", { name: "Final listen" });
  await expect(listen.getByRole("button", { name: "Stop" })).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => listen.evaluate((el) => getComputedStyle(el, "::backdrop").backgroundColor))
    .toBe(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
  await page.keyboard.press("Escape");
  await expect(listen).toBeHidden();
  await expect(card).not.toContainText("Played to the end");
  await card.getByRole("button", { name: /Your intention/ }).click();
  await expect(card.getByLabel("Hear the transition").locator("option:checked")).toContainText("Bridge");
  await card.getByRole("button", { name: "Play without guides" }).click();
  await expect(listen.getByRole("button", { name: "Mark this moment" })).toBeEnabled({ timeout: 20000 });
  await expect(listen).not.toContainText(/verse|chorus|bridge|bar \d/i);
  await listen.getByRole("button", { name: "Mark this moment" }).click();
  await expect(listen).toBeHidden({ timeout: 20000 });
  await expect(card.getByLabel("Bar", { exact: true })).toHaveValue("31");
  await expect(card).toContainText("starts at bar 33");
  await expect(card).not.toContainText("Played to the end");
  await expect(page.getByTestId("master-progress")).toHaveText("0 of 4 · never required");
  expect(errors).toEqual([]);
});

test("the first drum project can be revised by ear before submitting anything", async ({ page }) => {
  await seedFirst(page, ["C0 ready"]);
  await page.goto("/capstone/C0");
  await page.getByRole("radio", { name: "From scratch" }).click();
  await page.getByRole("button", { name: "Start session 1 of 1" }).click();
  await editor(page, "C0");
  const groove =
    'setcpm(101/4)\nkick: s("bd ~ [~ bd] ~")\nsnare: s("<[~ sd ~ sd]!3 [sd sd ~ sd]>")\nhats: s("hh*8")';
  await setCode(page, "C0", groove);
  const card = page.getByTestId("final-listen");
  await card.getByRole("button", { name: /Your intention/ }).click({ timeout: 30000 });
  await expect(card).toContainText("Tap the next downbeat after the fill");
  await card.getByLabel(/listener to notice/).fill("Leave the last eighth free.");
  const history = () => api(page, "GET", "/capstones/C0/check-history");
  const before = await history();
  await card.getByRole("button", { name: "Listen without guides" }).click();
  const dialog = page.getByRole("dialog", { name: "Final listen" });
  await dialog.getByRole("button", { name: "Mark this moment" }).click({ timeout: 30000 });
  await expect(card).toContainText("Played to the end", { timeout: 30000 });
  expect(await history()).toEqual(before);
  await page.reload();
  await editor(page, "C0");
  await card.getByRole("button", { name: /Your intention/ }).click();
  await expect(card.getByLabel(/listener to notice/)).toHaveValue("Leave the last eighth free.");
});
