import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { seedFirst, setCode, watchErrors } from "./w5-support.ts";
import { CF_A_SINGLE } from "./w6-pieces.ts";

type Sound = typeof globalThis & { __oakStrudel: OakStrudel; referenceGain?: AudioParam };

test("CF-A forgets the previous reference level and credit after silence or editing the single", async ({
  page,
}) => {
  const errors = watchErrors(page);
  await page.routeWebSocket(/.*/, () => {});
  await seedFirst(page, ["CF-A.S3 done"], false);
  await page.goto("/capstone/CF-A");
  const play = page.getByTestId("play-toggle");
  await expect(play).toBeEnabled({ timeout: 30000 });
  const quiet = CF_A_SINGLE.replace(/^([a-z]+: .+)$/gm, "$1.gain(.06)");
  await setCode(page, "CF-A", quiet);
  const master = page.getByTestId("master-card");
  const limiter = master.getByRole("tab", { name: /The limiter/ });
  const reference = master.getByRole("tab", { name: /A reference listen/ });
  const measure = master.getByTestId("master-measure");
  const reading = master.getByTestId("master-reading");
  const verdict = master.getByTestId("master-match");
  const listen = master.getByTestId("master-hear-reference");
  const credit = master.getByTestId("master-credit");
  const done = master.getByTestId("master-tick-reference");
  const rms = () => page.evaluate(() => (globalThis as Sound).__oakStrudel.master.level().rms);
  const gain = () => page.evaluate(() => (globalThis as Sound).referenceGain?.value ?? -1);
  await limiter.click();
  expect(
    await page.evaluate(() =>
      (globalThis as Sound).__oakStrudel.editors.get("oak_capstone-CF-A_0_")?.getCode(),
    ),
  ).toBe(quiet);
  await play.click();
  await expect.poll(rms, { timeout: 30000 }).toBeGreaterThan(0.001);
  await measure.click();
  await expect(measure).toHaveText("Stop measuring");
  await page.waitForTimeout(1500);
  await measure.click();
  await expect(reading).toContainText("Average level");
  await play.click();
  await expect(play).toHaveAccessibleName("Play");
  // Observe the actual gain node used for the decoded recording. Leave the graph intact.
  await page.evaluate(() => {
    const w = globalThis as Sound;
    AudioBufferSourceNode.prototype.connect = new Proxy(AudioBufferSourceNode.prototype.connect, {
      apply(connect, source, args) {
        if (args[0] instanceof GainNode) w.referenceGain = args[0].gain;
        return Reflect.apply(connect, source, args);
      },
    });
  });
  await reference.click();
  await listen.click();
  await expect(verdict).toContainText("turned down");
  await expect.poll(rms).toBeGreaterThan(0.0001);
  await expect.poll(gain).toBeGreaterThan(0);
  expect(await gain()).toBeLessThan(0.98);
  await listen.click();
  await done.check();
  await expect(credit).toContainText("Chromatic Colour");

  await limiter.click();
  await expect.poll(rms).toBeLessThan(0.0001);
  await measure.click();
  await expect(measure).toHaveText("Stop measuring");
  await page.waitForTimeout(800);
  await measure.click();
  await expect(reading).toContainText("Nothing sounded");
  await expect(master.getByTestId("master-progress")).toHaveText("0 of 4 · never required");
  await reference.click();
  await expect(done).not.toBeChecked();
  await expect(credit).toHaveCount(0);
  await expect(verdict).toContainText("original levels");
  await listen.click();
  await expect.poll(rms).toBeGreaterThan(0.001);
  await expect.poll(gain).toBeCloseTo(1, 4);
  await done.check();
  await expect(credit).toContainText("Chromatic Colour");

  await setCode(page, "CF-A", CF_A_SINGLE);
  await expect(reference).toHaveAttribute("aria-selected", "true");
  await expect(listen).toHaveText("Hear 20 seconds of it");
  await expect(done).not.toBeChecked();
  await expect(credit).toHaveCount(0);
  await limiter.click();
  await expect(reading).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the first edit survives opening the mastering workbench", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await seedFirst(page, ["CF-A.S3 done"], false);
  const quiet = CF_A_SINGLE.replace(/^([a-z]+: .+)$/gm, "$1.gain(.06)");
  // Paste as soon as the editor is registered, before React publishes its handle to the transport.
  await page.addInitScript((code) => {
    const observer = new MutationObserver(() => {
      const editor = (globalThis as Sound).__oakStrudel?.editors.get("oak_capstone-CF-A_0_");
      if (!editor || editor.disposed) return;
      observer.disconnect();
      editor.view.dispatch({
        changes: { from: 0, to: editor.view.state.doc.length, insert: code },
        userEvent: "input.paste",
      });
    });
    observer.observe(document, { subtree: true, childList: true });
  }, quiet);
  await page.goto("/capstone/CF-A");
  await expect(page.getByTestId("play-toggle")).toBeEnabled({ timeout: 30000 });
  await expect(page.getByTestId("workbench")).toHaveAttribute("data-analysis", "ready", { timeout: 30000 });
  const draft = await page.evaluate(() =>
    (globalThis as Sound).__oakStrudel.editors.get("oak_capstone-CF-A_0_")?.getCode(),
  );
  expect(draft).toBe(quiet);
});
