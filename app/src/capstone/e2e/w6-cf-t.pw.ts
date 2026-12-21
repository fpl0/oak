// CF-T "Standard Transcription" through its four sessions on the capstone stack (5210/8810, the fake tutor), one
// test per session, each from its own seed (wave6.md §6):
// - S1 from "CF-T open (U15.L01 done)": the song chosen; the form map opens the session and the bass waits for it;
//   a wrong map is marked "not yet" and says what to listen for (never the answer); the song's own map passes and
//   writes the draft (one const per distinct section, one arrange() per part); the bass of each section passes; the
//   session finishes.
// - S2 from "C6 open" (CF-T.S1 done): the changes, section by section, pass; the session finishes.
// - S3 from "CF-T.S2 done": the tune, section by section, passes; the session finishes.
// - S4 from "after U16.L03" (CF-T.S3 done): the rubric of the last session (the four parts, the song's own
//   sections) is open on a draft without drums and met once a drum part is added; reviewed; released by keyboard.
// What is right comes from the chosen song's answer key in content/repertoire. The grading (gradeFormMap, the
// phrase matchers, the S4 rubric) is unit-tested in x1/cft.test.ts and content/core/capstones/CF-T; the release
// uses the seeded take (d9).
import { expect, type Page, test } from "@playwright/test";
import { useUiPrefs } from "../../../../e2e/support/ui.ts";
import { capstoneDef, editor, seedFirst, setCode, shots, watchErrors } from "./w5-support.ts";
import { arranged, releaseByKeyboard, type Song, songOf } from "./w6-support.ts";

test.describe.configure({ mode: "serial" });
test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});

const CFT = capstoneDef("CF-T");

/** Opens CF-T; picks the first song when it asks; returns the song in the workspace. */
async function openCft(page: Page): Promise<Song> {
  await page.goto("/capstone/CF-T");
  await expect(page.getByRole("heading", { level: 1, name: CFT.title })).toBeVisible({ timeout: 60_000 });
  const songs = page.getByRole("radiogroup", { name: "The song" });
  if (await songs.isVisible().catch(() => false)) await songs.getByRole("radio").first().click();
  const start = page.getByRole("button", { name: /^(Start|Continue) session \d of 4$/ });
  if (await start.isVisible().catch(() => false)) await start.click();
  await expect(page.getByTestId("capstone-workspace")).toHaveAttribute("data-kind", "transcribe", {
    timeout: 60_000,
  });
  await expect(page.getByTestId("song-source")).toBeVisible({ timeout: 60_000 });
  const id = await page.getByTestId("song-source").getAttribute("data-song");
  expect(CFT.song ?? []).toContain(id);
  return songOf(String(id));
}

/** Names section `i` of the strip from the keyboard: select the section, then type its letter. */
async function nameSection(page: Page, i: number, label: string) {
  await page.getByTestId("cft-form-map").getByTestId("form-section").nth(i).click();
  await page.keyboard.press(label);
  await expect(page.getByTestId("cft-form-map").getByTestId("form-section").nth(i)).toHaveAttribute(
    "data-label",
    label,
  );
}

const tempo = (s: Song) => `setcpm(${s.bpm}/4)`;
const rows = (page: Page, layer: string) =>
  page.getByTestId("x1-checks").locator(`[data-check^="${layer}-"]`);

async function passRows(page: Page, layer: string) {
  const r = rows(page, layer);
  await expect(r).toHaveCount(4);
  // The seed never holds what the session is to produce: every section of this layer is still to be checked.
  for (let i = 0; i < 4; i++) await expect(r.nth(i)).toHaveAttribute("data-state", /^(new|open)$/);
  for (let i = 0; i < 4; i++) {
    const row = r.nth(i);
    await row.getByTestId("check-phrase").click();
    await expect(row).toHaveAttribute("data-state", "passed", { timeout: 60_000 });
  }
}

async function finish(page: Page, n: number) {
  await page.getByTestId("finish-session").click();
  await expect(page.getByRole("status").filter({ hasText: `Session ${n} of 4 done.` })).toBeVisible({
    timeout: 30_000,
  });
}

test("CF-T session 1 from “CF-T open”: the form map first, wrong then right, the draft from it, the bass", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = watchErrors(page);
  await seedFirst(page, ["CF-T open (U15.L01 done)"]);
  await useUiPrefs(page, { theme: "paper", motion: "off" });
  const song = await openCft(page);
  await editor(page, "CF-T");
  const sections = song.answerKey.sections ?? [];
  expect(sections.length).toBe(4);

  // At laptop width every bar in the 32-bar strip is readable. None show "1…".
  const strip = page.getByTestId("bar-timeline");
  await expect(strip.locator('[data-bar-label="32"]')).toBeVisible();
  expect(
    await strip.locator("[data-bar-label]").evaluateAll((els) =>
      els.every((el) => {
        const parent = el.parentElement?.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        return (
          parent &&
          r.width > 0 &&
          r.left >= parent.left &&
          r.right <= parent.right &&
          el.scrollWidth <= el.clientWidth
        );
      }),
    ),
  ).toBe(true);
  await strip.locator('[data-bar-label="16"]').click();
  await expect(page.getByRole("button", { name: "Loop bar 16", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Loop bar 16", exact: true }).click();
  // A and B (including the keyboard) mark the playhead. Keep a loop in
  // whole bars and let the learner advance it by one without losing speed.
  const source = page.getByTestId("song-source");
  await source.getByRole("button", { name: /Set the loop start/ }).click();
  await expect(source.getByTestId("loop-label")).toContainText("A at");
  await source.getByTestId("transport-play").click();
  await expect
    .poll(async () => await source.getByTestId("position").textContent(), { timeout: 15000 })
    .toMatch(/^0:0[123]/);
  await source.getByRole("button", { name: /Set the loop end/ }).click();
  await expect(source.getByTestId("loop-label")).toHaveText(/^bars? 1/);
  await source.getByTestId("transport-play").click();
  await page.keyboard.press("Alt+ArrowRight");
  await expect(source.getByTestId("loop-label")).toHaveText(/^bars? 2/);
  await page.keyboard.press("l");
  await expect(source.getByTestId("loop-label")).toHaveText("Off");
  // The map opens the session; the bass waits for it.
  const map = page.getByTestId("cft-form-map");
  await expect(map).toBeVisible();
  await expect(rows(page, "bass").first()).toHaveAttribute("data-state", "locked");
  // The checks are the song's sections; their letters would give the form away, so none yet.
  await expect(rows(page, "bass").first()).toContainText("Section 1 · bass");

  // Wrong: two halves. Not yet, and it says what to listen for without giving the map.
  const half = Math.floor(song.answerKey.bars / 2) + 1;
  await map.locator(`[data-testid="form-line"][data-bar="${half}"]`).click();
  await nameSection(page, 0, "A");
  await nameSection(page, 1, "B");
  await map.getByTestId("cft-form-check").click();
  const feedback = map.getByTestId("cft-form-feedback");
  await expect(feedback).toContainText(/not yet/i, { timeout: 30_000 });
  await expect(feedback).not.toContainText("AABA");
  await expect(rows(page, "bass").first()).toHaveAttribute("data-state", "locked");
  await shots(page, "cft-s1-form-wrong");

  // Right: the song's own sections. The draft is written from it.
  await map.locator(`[data-testid="form-line"][data-bar="${half}"]`).click();
  for (const s of sections.slice(1))
    await map.locator(`[data-testid="form-line"][data-bar="${s.bars[0]}"]`).click();
  await expect(map.getByTestId("form-section")).toHaveCount(sections.length);
  for (const [i, s] of sections.entries()) await nameSection(page, i, s.label);
  await map.getByTestId("cft-form-check").click();
  await expect(map.getByTestId("cft-form-state")).toHaveAttribute("data-state", "passed", {
    timeout: 30_000,
  });
  await expect(page.locator(".cm-content").first()).toContainText("bass: arrange(");
  await expect(rows(page, "bass").first()).not.toHaveAttribute("data-state", "locked");
  await expect(rows(page, "bass").nth(2)).toContainText(`Section 3 (${sections[2]?.label}) · bass`);

  // The first A of Five Foot Two splits bar 8 between C and G7 ([0 4]). Writing a
  // full-bar G7 bass ([4 8]) there is a close pass (91%), with two places in bar 8 to hear again.
  const exact = `${tempo(song)}\n\nbass: ${song.answerKey.layers.bass}`;
  expect(song.id).toBe("song.five-foot-two");
  await setCode(page, "CF-T", exact.replace("[4 1] [0 4] [0 4] [0 4]", "[4 1] [0 4] [4 8] [0 4]"));
  await passRows(page, "bass");
  const first = rows(page, "bass").first();
  const verdict = page.getByTestId("x1-feedback");
  await expect(first).toContainText("best 91%");
  await first.getByTestId("check-again").click();
  await expect(verdict).toContainText("difference in bar 8");
  await expect(verdict.getByText("Show what differs")).toBeVisible();
  await verdict.getByText("Show what differs").click();
  await expect(verdict.getByText(/Bar 8, beat 3/)).toBeVisible();
  await verdict.getByRole("button", { name: "Loop bar 8", exact: true }).click();
  await expect(
    page.getByTestId("song-source").getByRole("button", { name: "Loop bar 8", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await setCode(page, "CF-T", exact);
  await expect(first.getByTestId("last-phrase-check")).toContainText("Draft changed");
  await first.getByTestId("check-again").click();
  await expect(first).toContainText("best 100%", { timeout: 30000 });
  await expect(first.getByTestId("last-phrase-check")).not.toContainText("Draft changed");
  await expect(first.getByTestId("last-phrase-check")).toContainText(/Last checked v\d/);
  await expect(page.getByTestId("finish-session")).toBeEnabled();
  await shots(page, "cft-s1-bass");
  await finish(page, 1);
  expect(errors).toEqual([]);
});

test("CF-T session 2 from “C6 open”: the changes, section by section", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await seedFirst(page, ["C6 open"]);
  await useUiPrefs(page, { theme: "bark", motion: "off" });
  const song = await openCft(page);
  await editor(page, "CF-T");
  await expect(page.locator('[data-session="CF-T.S2"]')).toHaveAttribute("aria-current", "step");
  const l = song.answerKey.layers;
  // A named pattern for each distinct section, exactly as Oak leaves them
  // after mapping the form. Editing the first A initially edits all repeats.
  const rests = 'note("<~ ~ ~ ~ ~ ~ ~ ~>")';
  await setCode(
    page,
    "CF-T",
    [
      tempo(song),
      `bass: ${l.bass}`,
      `const chordsA = ${rests}`,
      `const chordsB = ${rests}`,
      "chords: arrange([8, chordsA], [8, chordsA], [8, chordsB], [8, chordsA])",
    ].join("\n"),
  );
  const changes = page.getByTestId("x2-changes");
  await expect(changes).toContainText("sections 1, 2, 4");
  const grid = page.getByTestId("changes-chart");
  await grid.locator('[data-bar="0"]').click();
  await page.keyboard.press("1");
  await expect(page.locator(".cm-content").first()).toContainText('const chordsA = chord("<C ');
  await changes.getByTestId("changes-section").nth(1).click();
  await expect(grid.locator('[data-bar="0"]')).toHaveAccessibleName(/Bar 9: .*C/);
  await changes.getByRole("button", { name: "Separate bars 9–16" }).click();
  await expect(changes).toContainText("chordsA2");
  await grid.locator('[data-bar="0"]').click();
  await page.keyboard.press("5");
  await expect(page.locator(".cm-content").first()).toContainText('const chordsA2 = chord("<G');
  await changes.getByTestId("changes-section").first().click();
  await expect(grid.locator('[data-bar="0"]')).toHaveAccessibleName(/Bar 1: .*C/);
  await setCode(page, "CF-T", `${tempo(song)}\n\nbass: ${l.bass}\nchords: ${l.chords}`);
  await passRows(page, "changes");
  await shots(page, "cft-s2-changes");
  await finish(page, 2);
  expect(errors).toEqual([]);
});

test("CF-T session 3 from “CF-T.S2 done”: the tune, section by section", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await seedFirst(page, ["CF-T.S2 done"]);
  await useUiPrefs(page, { theme: "paper", motion: "off" });
  const song = await openCft(page);
  await editor(page, "CF-T");
  await expect(page.locator('[data-session="CF-T.S3"]')).toHaveAttribute("aria-current", "step");
  const l = song.answerKey.layers;
  // A first sketch with a single repeated attack. Let the student narrow
  // the source after a miss and split a shared section before the next try.
  const melody = [
    tempo(song),
    `bass: ${l.bass}`,
    `chords: ${l.chords}`,
    'const melA = note("g4").s("piano")',
    'const melB = note("d4").s("piano")',
    "mel: arrange([8, melA], [8, melA], [8, melB], [8, melA])",
  ].join("\n");
  await setCode(page, "CF-T", melody);
  const select = page.getByTestId("section-pattern");
  await expect(select).toContainText("melA");
  const focus = page.getByTestId("focus-layer");
  await expect(focus).toHaveCount(0);
  await rows(page, "melody").first().getByTestId("check-phrase").click();
  await expect(focus).toBeVisible({ timeout: 30000 });
  const only = focus.getByRole("button", { name: "Melody only" });
  await only.click();
  await expect(only).toHaveAttribute("aria-pressed", "true");
  const source = page.getByTestId("song-source");
  await source.getByTestId("transport-play").click();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (
              globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
            ).__oakStrudel?.master.level().rms ?? -1,
        ),
      { timeout: 15000 },
    )
    .toBeGreaterThan(0.001);
  await source.getByTestId("transport-play").click();
  await select.getByRole("button", { name: /9–16/ }).click();
  await expect(focus).toHaveCount(0);
  await expect(source.getByTestId("loop-label")).toHaveText("bars 9–16");
  await select.getByRole("button", { name: "Separate bars 9–16" }).click();
  await expect(select).toContainText("Edit melA2");
  await expect(page.locator(".cm-content").first()).toContainText("[8, melA2]");
  await select.getByTestId("changes-section").first().click();
  await expect(focus.getByRole("button", { name: "Full mix" })).toHaveAttribute("aria-pressed", "true");
  await setCode(page, "CF-T", `${tempo(song)}\n\nbass: ${l.bass}\nchords: ${l.chords}\nmelody: ${l.melody}`);
  await passRows(page, "melody");
  await finish(page, 3);
  expect(errors).toEqual([]);
});

test("CF-T session 4 from “after U16.L03”: the four parts and the song's sections; reviewed; released", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await seedFirst(page, ["after U16.L03"]);
  await useUiPrefs(page, { theme: "bark", motion: "off" });
  const song = await openCft(page);
  await editor(page, "CF-T");
  await expect(page.locator('[data-session="CF-T.S4"]')).toHaveAttribute("aria-current", "step");
  const l = song.answerKey.layers;
  // The form was mapped in session 1 (in another browser): the song's sections stand on the strip, named.
  await expect(page.getByTestId("cft-form-state")).toHaveAttribute("data-state", "passed");
  await expect(page.getByTestId("cft-form-map").getByTestId("form-section")).toHaveCount(4);
  await expect(page.getByTestId("x1-checks")).toContainText("checked on the whole arrangement");
  // The seeded draft is the transcription as three whole lines: no drums, no sections yet.
  const rubric = page.getByTestId("session-rubric");
  const roles = rubric.locator('[data-rule="roles"]');
  const form = rubric.locator('[data-rule="form"]');
  await expect(roles).toHaveAttribute("data-state", "open", { timeout: 30_000 });
  await expect(form).toHaveAttribute("data-state", "open");
  // The arrangement: a drum part, and every part cut into the song's own sections.
  const sections = song.answerKey.sections ?? [];
  const groove = 's("bd ~ bd ~, ~ sd ~ sd, rd*8").gain(.4)';
  const drums = {
    consts: [...new Set(sections.map((x) => x.label))].map((x) => `const drums${x} = ${groove}`),
    track: `drums: arrange(${sections.map((x) => `[${x.bars[1] - x.bars[0] + 1}, drums${x.label}]`).join(", ")})`,
  };
  const tracks = [
    drums,
    arranged("bass", l.bass as string, sections),
    arranged("chords", l.chords as string, sections),
    arranged("mel", l.melody as string, sections),
  ];
  await setCode(
    page,
    "CF-T",
    [tempo(song), "", ...tracks.flatMap((t) => t.consts), "", ...tracks.map((t) => t.track)].join("\n"),
  );
  await expect(roles).toHaveAttribute("data-state", "met", { timeout: 30_000 });
  await expect(form).toHaveAttribute("data-state", "met");
  await expect(page.getByTestId("song-window")).toHaveCount(0);
  const extended = [
    tempo(song),
    ...tracks.flatMap((t) => t.consts),
    ...tracks.map((t) => {
      const part = t.track.split(":")[0];
      const intro = part === "drums" ? 's("hh ~ hh ~")' : 's("~")';
      return `const ${part}Intro = ${intro}\n${t.track.replace("arrange(", `arrange([2, ${part}Intro], `)}`;
    }),
  ].join("\n");
  await setCode(page, "CF-T", extended);
  const align = page.getByTestId("song-window");
  await expect(align).toContainText("34 bars");
  await expect(align.getByRole("combobox")).toHaveValue("2");
  await align.getByRole("combobox").selectOption("0");
  await align.getByRole("button", { name: "Reset to bar 3" }).click();
  await expect(align.getByRole("combobox")).toHaveValue("2");
  await expect(form).toHaveAttribute("data-state", "met", { timeout: 30000 });
  await shots(page, "cft-s4");
  await page.getByTestId("request-review").click();
  const review = page.getByTestId("review-summary");
  await expect(review).toBeVisible({ timeout: 60_000 });
  await expect(review.locator("[data-revision]")).toHaveCount(2);
  await releaseByKeyboard(page, song.title);
  expect(errors).toEqual([]);
});
