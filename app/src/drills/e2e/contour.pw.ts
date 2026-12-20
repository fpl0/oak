import { expect, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";
import { stack } from "./playwright.config.ts";

type Probe = { firstNote: number; lastNote: number; now: () => number; rms: () => number };

test("melodic dictation previews the movement, offers all four buttons and separates a retry", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  const seed = await page.request.post(`${stack.apiURL}/api/dev/seed`, {
    headers: { "X-Oak": "1", Origin: stack.baseURL },
    data: { point: "after U03.L10", mic: true, practice: false },
  });
  expect(seed.ok()).toBe(true);
  const { warmup } = fixturePlan();
  const familyId = "fam.mel.dictation";
  warmup.items = [
    warmItem(`${DAY}:w:0`, {
      kind: "blocked-intro",
      familyId,
      cardIds: [familyId],
      level: 1,
      trials: 4,
      mic: false,
    }),
  ];
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => route.fulfill({ json: warmup }));
  await page.goto("/practice/review");
  const preview = page.getByTestId("listen-block");
  await expect(preview).toBeVisible({ timeout: 30000 });
  await expect(preview).toContainText(/chords.*direction/i);
  await expect(preview).toContainText(/all the way/);
  await expect(preview).toContainText(/then/);
  await page.evaluate(async () => {
    const path = "/src/lib/oak.ts";
    const { getOak }: typeof import("../../lib/oak.ts") = await import(path);
    const oak = await getOak();
    const probe = globalThis as unknown as Probe;
    probe.now = () => oak.ctx.currentTime;
    probe.rms = () => oak.master.level().rms;
    const play = oak.playEvents.bind(oak);
    oak.playEvents = (plan, opts) => {
      const handle = play(plan, opts);
      probe.firstNote = handle.startTime + (plan.events.at(-4)?.at ?? 0);
      probe.lastNote = handle.startTime + (plan.events.at(-1)?.at ?? 0);
      return handle;
    };
  });
  await preview.getByRole("button", { name: /Start the set/ }).click();
  const options = page.getByRole("radio");
  await expect(options.first()).toBeFocused({ timeout: 30000 });
  await expect(options).toHaveCount(4);
  for (const [i, label] of ["Up all the way", "Down all the way", "Up, then down", "Down, then up"].entries())
    await expect(options.nth(i)).toHaveAccessibleName(`${i + 1}. ${label}`);
  const feedback = page.getByTestId("trial-feedback");
  await page.keyboard.press("2");
  await expect(feedback).toHaveCount(0);
  await expect(options.nth(1)).not.toBeChecked();
  await expect(page.getByTestId("stage-text")).toContainText("last note");
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const probe = globalThis as unknown as Probe;
          return probe.now() > probe.firstNote + 0.1 && probe.rms() > 0.001;
        }),
      { timeout: 10000, intervals: [40] },
    )
    .toBe(true);
  await expect(options.first()).toBeDisabled();
  await page.keyboard.press("3");
  await expect(feedback).toHaveCount(0);
  await expect(options.first()).toBeEnabled({ timeout: 15000 });
  expect(
    await page.evaluate(() => {
      const probe = globalThis as unknown as Probe;
      return probe.now() - probe.lastNote;
    }),
  ).toBeGreaterThanOrEqual(0);
  const correct = await page.evaluate(() => {
    const { __oakDrillTrial } = window as Window & {
      __oakDrillTrial?: { events: { track: string; midi: number }[] };
    };
    const notes = __oakDrillTrial?.events.filter((e) => e.track === "mel").map((e) => e.midi) ?? [];
    if (notes.length < 3) throw new Error("Missing tune");
    const up = Number(notes[1]) > Number(notes[0]);
    const end = Number(notes.at(-1)) > Number(notes.at(-2));
    return up ? (end ? 1 : 3) : end ? 4 : 2;
  });
  await page.keyboard.press(String((correct % 4) + 1));
  await expect(feedback).toHaveAttribute("data-correct", "false");
  await expect(feedback).toContainText(/first move|Note 2 is/);
  await page.keyboard.press("Alt+r");
  await expect(options.first()).toBeFocused();
  await expect(options.first()).toBeEnabled({ timeout: 15000 });
  await page.keyboard.press(String(correct));
  await expect(feedback).toHaveAttribute("data-practice", "true");
  await expect(feedback).toHaveAttribute("data-correct", "true");
  await expect(feedback).not.toContainText(/first move|Note 2 is/);
  const before = await page.evaluate(() => (globalThis as unknown as Probe).lastNote);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("trial-counter")).toContainText("Trial 2 of 4");
  await expect(options).toHaveCount(4);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  // An interruption after the first notes can hide the turn.
  await expect
    .poll(
      () =>
        page.evaluate((before) => {
          const probe = globalThis as unknown as Probe;
          return probe.firstNote > before && probe.now() > probe.firstNote + 0.1;
        }, before),
      { timeout: 10000, intervals: [40] },
    )
    .toBe(true);
  await page.evaluate(() => {
    (globalThis as unknown as { __oakStrudel: { stopAll(): void } }).__oakStrudel.stopAll();
  });
  await expect(page.getByTestId("stage-text")).toContainText("The full melody didn’t play. No replay used.");
  await page.keyboard.press("1");
  await expect(feedback).toHaveCount(0);
  await page.keyboard.press("r");
  await expect(options.first()).toBeEnabled({ timeout: 15000 });
  await expect(feedback).toHaveCount(0);
});
