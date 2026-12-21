// The R2 recap opens the right lesson, including on an unseeded preview.
// The audible first downbeat moves the strip only after the chosen count-in.
import { expect, test } from "./support.ts";
import { noOverflow } from "./w3support.ts";

test("seven eighths from the lesson to writing and a Studio meter change", async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/learn/R2.L02?preview=true&step=S6");
  await page.getByRole("button", { name: "Try this meter by ear" }).first().click({ timeout: 20000 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const pulses = room.getByTestId("pulse-strip").first().locator("[data-pulse]");
  await expect(room).toContainText("Seven steps home");
  await expect(room).toContainText("7/8 · 192 eighths/min");
  await expect(pulses).toHaveCount(14);
  await expect(room.locator('[data-weight="group"]')).toHaveCount(0);
  await room.getByRole("radio", { name: "Rebuild by ear" }).click();
  await expect(room).toContainText("The long step");
  await expect(pulses).toHaveCount(28);
  await expect(room.locator('[data-weight="group"]')).toHaveCount(8);
  await room.getByRole("radio", { name: "Write by ear" }).click();
  await expect(room).toContainText("Turn at the corner");
  await room.getByRole("combobox", { name: /Count in one bar/ }).selectOption("2+2+3");
  await room.getByRole("button", { name: "Hear the part" }).click();
  await expect(room).toContainText("Counting in");
  await expect(room.locator('[data-count-at][aria-current="step"]')).toHaveCount(1);
  await expect(room.locator('[data-current="true"]')).toHaveCount(0);
  await expect(room.locator('[data-current="true"]')).toHaveCount(1);
  await expect(room.locator('[data-count-at][aria-current="step"]')).toHaveCount(0);
  await room.screenshot({ path: info.outputPath("seven.png") });
  await expect(room.locator('[data-current="true"]')).toHaveAttribute("data-pulse", /^(?:[7-9]|1[0-3])$/, {
    timeout: 5000,
  });
  await room.getByRole("button", { name: "Stop", exact: true }).click();
  await noOverflow(page);

  // Open from Practice for the direct Studio route.
  await page.goto("/practice");
  await page.getByRole("button", { name: "Open listening room" }).click();
  await room
    .getByRole("combobox", { name: "Choose a challenge" })
    .selectOption({ label: "R2 · 7/8 · Seven steps home" });
  await room.getByRole("button", { name: "Show the code" }).click();
  await room.getByRole("button", { name: "Try it in Studio" }).click();
  await expect(page.getByTestId("sketch-title")).toHaveText(/^Seven steps home/);
  const meter = page.getByRole("combobox", { name: "Meter", exact: true });
  await expect(meter).toHaveValue("7/8");
  const code = page.locator(".cm-content").first();
  await expect(code).toContainText("setcpm(192/7)");
  await meter.selectOption("4/4");
  await expect(page.getByText("Same bar length", { exact: false })).toBeVisible();
  await expect(code).toContainText("setcpm(192/7)");
  await page.getByRole("button", { name: "Keep 192 BPM" }).click();
  await expect(code).toContainText("setcpm(192/4)");
  await noOverflow(page);
});

// All authored lead-sheet blocks except the two-part quiz covered separately.
// The MDX step and the answer area share one page, even on a smaller laptop.
for (const [lesson, steps] of [
  ["U07.L09", [1, 2, 3, 5]],
  ["U09.L03", [4]],
  ["U13.L03", [6]],
  ["J4.L04", [1, 2, 3, 4, 5]],
] as const) {
  test(`${lesson} shows a single melody and its chord symbols for each lead-sheet example`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    for (const step of steps) {
      await test.step(`S${step}`, async () => {
        await page.goto(`/learn/${lesson}?preview=true&step=S${step}`);
        await expect(page.getByTestId("lesson-step")).toHaveAttribute("data-step", `S${step}`, {
          timeout: 20_000,
        });
        // Listen steps with a recall cue start in by-ear mode and hide the Workbench's lead sheet until revealed.
        const reveal = page.getByRole("button", { name: "Show Strudel" });
        if (await reveal.isVisible().catch(() => false)) await reveal.click();
        // Listen steps with `panels.staff === "lead"` render the lead sheet in the Workbench's StaffView
        // (suppressing a duplicate LeadSheetView in the prompt column).
        const sheet = page.getByTestId("lead-sheet");
        const staff = page.getByTestId("staff-view");
        await expect(sheet.or(staff).first()).toBeVisible({ timeout: 20_000 });
        if ((await sheet.count()) > 0) {
          await expect(sheet).toHaveCount(1);
          await expect(sheet).toHaveAttribute("data-status", "ready", { timeout: 20_000 });
          await expect(sheet).toHaveAttribute("data-chords", /\S/);
          await expect(sheet.locator("svg .abcjs-note").first()).toBeVisible();
        } else {
          await expect(staff).toHaveCount(1);
          await expect(staff).toHaveAttribute("data-status", "ready", { timeout: 20_000 });
          await expect(staff).toHaveAttribute("data-lead", "1");
          await expect(staff).toHaveAttribute("data-chord-symbols", /\S/);
          await expect(staff.locator("svg .abcjs-note").first()).toBeVisible({ timeout: 20_000 });
        }
        await noOverflow(page);
      });
    }
  });
}

test("the chord and note quiz shares one legible lead sheet above both answers", async ({ page }, info) => {
  await page.setViewportSize({ width: 1366, height: 840 });
  await page.goto("/learn/U07.L09?preview=true&step=S6");
  const lead = page.getByTestId("lead-sheet");
  await expect(lead).toHaveAttribute("data-status", "ready", { timeout: 30000 });
  await page.screenshot({ path: info.outputPath("waltz-quiz.png") });
  await expect(lead).toHaveAttribute("data-chords", "G C D G");
  await expect(lead.locator("svg text").filter({ hasText: /^D$/ })).toBeVisible();
  await expect(page.locator("[data-part] svg .abcjs-note")).toHaveCount(0);
  // Only the learner's typed chord has an audition, not the hidden answer.
  await expect(page.locator('[data-example="one-bar"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hear it", exact: true })).toBeDisabled();
  await page.locator('[data-part="1"] input').first().fill("D");
  await page.locator('[data-part="2"] input').first().fill("A");
  await page.getByRole("button", { name: /Check all/ }).click();
  await expect(page.getByTestId("continue")).toBeEnabled();
  await noOverflow(page);
});

test("Reading a lead sheet opens a waltz, with three pulses in the count and twelve in the tune", async ({
  page,
}) => {
  await page.goto("/learn/U07.L09?preview=true&step=S7");
  await page.getByRole("button", { name: "Try this meter by ear" }).first().click({ timeout: 30000 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  await expect(room.getByLabel("Choose a challenge").locator("option:checked")).toHaveText(
    "Unit 7 · 3/4 · One step left",
  );
  await expect(room.getByRole("heading", { name: "One step left" })).toBeVisible();
  for (const letter of ["A", "B"]) {
    await room.getByRole("button", { name: `Play take ${letter}` }).click();
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              (
                globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
              ).__oakStrudel?.master.level().rms ?? 0,
          ),
        { timeout: 15000 },
      )
      .toBeGreaterThan(0.001);
    await expect(room.getByRole("button", { name: `Play take ${letter}` })).toBeVisible({ timeout: 10000 });
  }
  await expect(room).not.toContainText("Playback stopped");
  await room.getByRole("radio", { name: "Write by ear" }).click();
  await expect(room).toContainText("The orchard gate");
  await expect(room.locator(".cm-content")).toContainText('note("~")');
  await room.getByRole("combobox", { name: /Count in one bar/ }).selectOption("3");
  await room.getByRole("button", { name: "Hear the part" }).click();
  await expect(room).toContainText("Counting in");
  await expect(room.locator("[data-count-at]")).toHaveCount(3);
  const pulses = room.getByTestId("pulse-strip").first().locator("[data-pulse]");
  await expect(pulses).toHaveCount(12);
  await expect(room.locator('[data-current="true"]')).toHaveAttribute("data-pulse", /^[234]$/, {
    timeout: 10000,
  });
  await room.getByRole("button", { name: "Stop", exact: true }).click();
  await noOverflow(page);
});

test("Compound Meter opens a pickup comparison and a new four-bar melody in two big beats", async ({
  page,
}) => {
  await page.goto("/learn/U13.L04?preview=true&step=S8");
  await page.getByRole("button", { name: "Try this meter by ear" }).first().click({ timeout: 30000 });
  const room = page.getByRole("dialog", { name: "Listening room" });
  const pulses = room.getByTestId("pulse-strip").first().locator("[data-pulse]");
  await expect(room.getByLabel("Choose a challenge").locator("option:checked")).toHaveText(
    "Unit 13 · 6/8 · Before the bass",
  );
  await expect(pulses).toHaveCount(4);
  await room.getByRole("radio", { name: "Rebuild by ear" }).click();
  await expect(room).toContainText("A breath before home");
  await expect(pulses).toHaveCount(8);
  await room.getByRole("radio", { name: "Write by ear" }).click();
  await expect(room).toContainText("Across the harbour");
  await expect(room.locator(".cm-content")).toContainText('note("~")');
  await room.getByRole("combobox", { name: /Count in one bar/ }).selectOption("3+3");
  await room.getByRole("button", { name: "Hear the part" }).click();
  await expect(room).toContainText("Counting in");
  await expect(room.locator('[data-count-at][aria-current="step"]')).toHaveCount(1);
  await expect(pulses).toHaveCount(8);
  await expect(room.locator('[data-current="true"]')).toHaveAttribute("data-pulse", /^[23]$/, {
    timeout: 10000,
  });
  await room.getByRole("button", { name: "Stop", exact: true }).click();
  await noOverflow(page);
});
