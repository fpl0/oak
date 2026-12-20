import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./support.ts";

type SoundPage = { starts: number[] };

test("follow a swung piano through the band, then hear only my draft rhythm without replacing my notes", async ({
  page,
}, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 990, height: 720 });
  let mic = 0;
  await page.exposeFunction("oakMicRequested", () => {
    mic++;
  });
  await page.addInitScript(() => {
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async () => {
        await (globalThis as unknown as { oakMicRequested(): Promise<void> }).oakMicRequested();
        throw Error("No microphone in this test");
      };
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  const button = (name: string) => room.getByRole("button", { name, exact: true });
  await room.getByRole("radio", { name: "Write by ear" }).click();
  await room
    .getByRole("combobox", { name: "Choose a challenge" })
    .selectOption({ label: "J4 · Back before midnight" });
  const editor = room.locator(".cm-content");
  await expect(editor).toContainText('note("~")');
  await button("Practise one bar").click();
  await expect(button("Hear my rhythm")).toBeDisabled();
  await room.getByLabel("Bar to practise").selectOption("1");
  const stage = room.getByTestId("echo-stage").locator('[aria-current="step"]');
  const level = () =>
    page.evaluate(
      () =>
        (
          globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
        ).__oakStrudel?.master.level().rms ?? 0,
    );
  const hear = async (label: string) => {
    await expect(stage).toHaveText(label, { timeout: 20000 });
    await expect.poll(level, { intervals: [30, 50, 80], timeout: 1250 }).toBeGreaterThan(0.001);
  };
  await expectNoOverflow(page);
  await page.evaluate(() => {
    const play = AudioBufferSourceNode.prototype.start;
    const w = globalThis as unknown as SoundPage;
    w.starts = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer) w.starts.push(args[0] ?? this.context.currentTime);
      play.apply(this, args);
    };
  });
  await button("Follow the piano").focus();
  await page.keyboard.press("Enter");
  await hear("Band");
  await hear("Solo");
  await expect(stage).toHaveText("Your turn");
  // The jazz ride and electric piano have long tails. Check for a quiet
  // decay and no fresh attacks anywhere in the gap, not digital zero.
  await expect.poll(level, { intervals: [100], timeout: 1250 }).toBeLessThan(0.005);
  await hear("Band again");
  await expect(button("Follow the piano")).toBeVisible();
  const starts = await page.evaluate(() => (globalThis as unknown as SoundPage).starts);
  const bar = (4 * 60) / 136;
  const zero = Math.min(...starts);
  const at = (k: number) =>
    starts
      .map((on) => Math.round((on - zero) * 1000 - k * bar * 1000))
      .filter((ms) => ms >= -5 && ms < bar * 1000 - 5);
  expect(at(0).length).toBeGreaterThan(10);
  expect(at(1)).toHaveLength(3);
  expect(at(2)).toEqual([]);
  expect(at(3)).toHaveLength(at(0).length);
  await expect(editor).toContainText('note("~")');
  await button("Select the rest").click();
  await page.keyboard.insertText("c4 [~ c4] c4 ~");
  await expect(editor).toContainText("c4 [~ c4] c4 ~");
  const written = await editor.textContent();
  await button("Hear my rhythm").click();
  await hear("Band");
  await hear("My taps");
  await hear("Together");
  await expect(button("Hear my rhythm")).toBeVisible();
  expect(await editor.textContent()).toEqual(written);
  await expect(button("Check my part")).toBeDisabled();
  await expect(room).not.toContainText("One way to play it");
  await expectNoOverflow(page);
  expect(mic).toBe(0);
  expect(errors).toEqual([]);
  await room.screenshot({ path: info.outputPath("follow-the-piano.png") });
  await expect(room).not.toContainText("Bar 2 · G7");
  await expect(room).toContainText("bar practice count as listening by ear");
  const play = async (label: string) => {
    await button(label).click();
    await expect(button("Stop")).toBeVisible();
    await expect(button(label)).toBeVisible({ timeout: 18000 });
  };
  await play("Hear the part");
  const write = async (bar: string) => {
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(
      `mel: note("<[d4 [~ f4] a4 ~] [b4 [~ a4] g4 ~] [${bar}] [a4 [~ g4] f4 ~]>").s("piano").swingBy(1/3,4).gain(.7)`,
    );
  };
  await write("eb4 [~ g4] bb4 ~");
  await play("Play mine");
  await button("Check my part").click();
  await expect(room).toContainText("First match · Solo · One bar at a time");
  await expect(room).toContainText("Keep bar 2 (G7). In bar 3 (C minor)");
  await write("ab4@2 g4@3 eb4@3");
  const scroller = room.locator(".cm-scroller");
  await expect.poll(() => scroller.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(editor).toContainText('mel: note("<[d4');
  const select = room.getByLabel("Bar to practise");
  await select.selectOption({ label: "Bar 3 · Cm7" });
  await page.evaluate(() => {
    (globalThis as unknown as SoundPage).starts = [];
  });
  await button("Compare with band").click();
  await hear("Band alone");
  await hear("Original");
  await hear("Reply");
  await expect(button("Compare with band")).toBeVisible();
  const three = await page.evaluate(() => (globalThis as unknown as SoundPage).starts);
  const beginning = Math.min(...three);
  const attacks = (n: number) => three.filter((x) => Math.floor((x - beginning + 0.005) / bar) === n);
  expect(attacks(0).length).toBeGreaterThan(7);
  expect(attacks(1).length).toBe(attacks(0).length + 3);
  expect(attacks(2).length).toBe(attacks(0).length + 3);
  await expect(button("Save both in Studio")).toBeHidden();
  await expect(room).toContainText("First match · Solo · One bar at a time");
  await expectNoOverflow(page);
  await room.screenshot({ path: info.outputPath("answer-with-band.png") });
  if (await button("Solo the piano").count()) await button("Solo the piano").click();
  if (await button("¾ speed").count()) await button("¾ speed").click();
  await expect(button("Bring back the band")).toBeVisible();
  await expect(button("Original speed")).toBeVisible();
  await button("Try another take").click();
  await expect(button("Solo the piano")).toBeVisible();
  await expect(button("¾ speed")).toBeVisible();
  await button("Return to last take").click();
  await expect(editor).toContainText("ab4@2 g4@3 eb4@3");
  expect(mic).toBe(0);
  expect(errors).toEqual([]);
});

test("nine eighths retain their length and separate drafts in both groupings", async ({ page }, info) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.setViewportSize({ width: 980, height: 720 });
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click();
  const room = page.getByRole("dialog", { name: "Listening room" });
  await room.getByRole("radio", { name: "Write by ear" }).click();
  const picker = room.getByRole("combobox", { name: "Choose a challenge" });
  const editor = room.locator(".cm-content");
  const regular = "R2 · 9/8 (3+3+3) · The ferry bell";
  const uneven = "R2 · 9/8 (2+2+2+3) · One stone missing";
  for (const [label, tempo, group, pulses, code] of [
    [regular, "60 dotted quarters/min", "3+3+3", 12, 'note("c4 e4 g4")'],
    [uneven, "180 eighths/min", "2+2+2+3", 36, 'note("c4@2 e4@2 g4@2 e4@3")'],
  ] as const) {
    await picker.selectOption({ label });
    await expect(room).toContainText(tempo);
    await expect(room).not.toContainText("9/8i");
    await expect(room.getByTestId("pulse-strip").first().locator("[data-pulse]")).toHaveCount(pulses);
    await expect(editor).toContainText('note("~")');
    await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(code);
    await room.getByRole("combobox", { name: /Count in one bar/ }).selectOption(group);
    await room.getByRole("button", { name: "Hear the part", exact: true }).click();
    await expect(room).toContainText("Counting in", { timeout: 20000 });
    await expect(room.locator("[data-count-at]")).toHaveCount(9);
    const start = Date.now();
    await expect(room.locator('[data-current="true"]')).toHaveCount(1, { timeout: 6000 });
    expect(Date.now() - start).toBeGreaterThan(2000);
    expect(Date.now() - start).toBeLessThan(4500);
    await page.screenshot({ path: info.outputPath(`nine-${pulses}.png`) });
    await room.getByRole("button", { name: "Stop", exact: true }).click();
    await expectNoOverflow(page);
  }
  await picker.selectOption({ label: regular });
  await expect(editor).toContainText('note("c4 e4 g4")');
  await picker.selectOption({ label: uneven });
  await expect(editor).toContainText('note("c4@2 e4@2 g4@2 e4@3")');
});
