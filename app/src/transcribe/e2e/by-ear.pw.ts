import type { TranscriptionDetail } from "@oak/api";
import { expect, type Page, test } from "@playwright/test";
import { RECORDINGS } from "../recordings/catalog.ts";
import { api, seed } from "./support.ts";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await seed(page, "own-audio project");
});

const editor = (page: Page) => page.locator(".cm-content").first();
async function open(page: Page, room: "duo" | "band") {
  await page.goto("/transcribe");
  await page.getByText("No file? Try an Oak recording").click();
  await page.getByRole("button", { name: room === "duo" ? "Short duet" : "Full band", exact: true }).click();
  await expect(page).toHaveURL(/\/transcribe\/tr/, { timeout: 30000 });
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  await expect(editor(page)).toHaveText("");
  return (await api<TranscriptionDetail>(page, "GET", `/transcriptions/${page.url().split("/").pop()}`)).body;
}

for (const room of ["duo", "band"] as const) {
  test(`${room} recordings play locally, with no givens or starter and untried music first`, async ({
    page,
  }) => {
    test.setTimeout(180000);
    for (const r of RECORDINGS.filter((r) => r.room === room)) {
      const p = await open(page, room);
      await expect(page.getByTestId("project-title")).toHaveText(r.title);
      expect(p).toMatchObject({
        key: null,
        downbeatS: null,
        meter: null,
        bpm: null,
        player: "audio",
        settings: { practiceRecording: r.id },
      });
      await page.getByTestId("transport-play").click();
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const analyser = (globalThis as { __oakStrudel?: { master: { analyser: AnalyserNode } } })
                .__oakStrudel?.master.analyser;
              if (!analyser) return -Infinity;
              const bins = new Float32Array(analyser.frequencyBinCount);
              analyser.getFloatFrequencyData(bins);
              return Math.max(...bins);
            }),
          { intervals: [120, 200, 300] },
        )
        .toBeGreaterThan(-60);
    }
  });
}

test("check a duet in stages without filling in the blank editor, then carry only my notes to Studio", async ({
  page,
}) => {
  page.setDefaultTimeout(11000);
  const p = await open(page, "duo");
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  await expect(check.locator("pre")).toHaveCount(0);
  await click("Check by ear");
  await click("Check my count");
  await expect(check).toContainText("Choose a meter");
  await click("Show Oak’s count");
  await click("Use this count");
  await expect(page.getByTestId("grid-summary")).toContainText("88 BPM");
  await click("Check my count");
  await expect(check).toContainText("Your count lines up");
  await page.getByTestId("key-tonic").selectOption("G");
  await expect(page.getByTestId("key-tonic")).toHaveValue("G");
  await click("Check my key");
  await expect(check).toContainText("Try another home");
  await click("Show Oak’s key");
  await click("Use this key");
  await expect(page.getByTestId("key-tonic")).toHaveValue("C");
  await expect(editor(page)).toHaveText("");
  const draft = 'melody: note("<[c4 e4 g4@2] [a4 g4 g4@2] [d4 ~ e4 d4] [c4@3 ~]>").s("vibes")';
  const write = async (code: string) => {
    await editor(page).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText(code);
  };
  await write(draft);
  await click("Check this part");
  await expect(check).toContainText("Bar 2, beat 3");
  await expect(check.getByLabel("Bars to hear")).toHaveValue("2");
  await expect(check).not.toContainText("f4");
  await click("Hear two beats");
  await expect(check).toContainText("Source · two beats");
  await expect(check).toContainText("Bar 2 · beats 2 and 3");
  await expect(check).toContainText("Your draft · two beats");
  await expect(check.getByLabel("Bars to hear")).toHaveValue("2");
  await expect(editor(page)).toHaveText(draft);
  await click("Source then mine");
  await expect(check).toContainText("Source · bar 2");
  await expect(check).toContainText("Your draft · bar 2");
  await click("Stop");
  await click("Solo then ensemble");
  await expect(check).toContainText("Ensemble · bar 2");
  await click("Stop");
  const code = draft.replace("g4 g4", "g4 f4");
  await write(code);
  await expect(check).not.toContainText("Bar 2, beat 3");
  await click("Check this part");
  await expect(check).toContainText("All 4 bars match");
  await click("Show written melody");
  await expect(check.locator("pre")).toContainText("piano");
  await expect(editor(page)).toHaveText(code);
  await page.getByRole("radio", { name: "Mine" }).click();
  await expect(page.getByRole("radio", { name: "Mine" })).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("save-version").click();
  const copy = page.getByTestId("transcription-variation");
  await expect(copy).toContainText("copy covers 4 bars");
  await page.reload();
  await expect(page.getByTestId("by-ear")).toBeVisible();
  await expect(page.getByTestId("recording-part")).toHaveCount(0);
  await expect(editor(page)).toHaveText(code);
  await copy.getByRole("button", { name: "Write in Studio" }).click();
  await expect(page).toHaveURL(/\/studio\/[^/?]+$/);
  const sk = await api<{ versions: unknown[] }>(page, "GET", `/sketches/${page.url().split("/").at(-1)}`);
  expect(sk.body.versions[0]).toMatchObject({ code, analysis: { bars: 4 } });
  expect((await api<TranscriptionDetail>(page, "GET", `/transcriptions/${p.id}`)).body.currentVersion).toBe(
    1,
  );
});

test("a saved first reading is audible beside the revision, including after reload", async ({ page }) => {
  const p = await open(page, "duo");
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  const first = 'melody: note("<[d4 e4 g4@2] [a4 g4 f4@2] [d4 ~ e4 d4] [c4@3 ~]>")';
  await editor(page).click();
  await page.keyboard.insertText(first);
  await click("Save before checking");
  await expect(check).toContainText("Saved v1");
  await click("Check by ear");
  await click("Check this part");
  await expect(check).toContainText("Bar 1, beat 1");
  await expect(check).toContainText("Before self-check · v1");
  const revised = first.replace("d4 e4", "c4 e4");
  await click("Select in draft");
  await page.keyboard.insertText("c4");
  await expect(editor(page)).toHaveText(revised);
  await expect(check).not.toContainText("Bar 1, beat 1");
  await click("Check this part");
  await expect(check).toContainText("All 4 bars match");
  const report = page.getByTestId("part-review");
  await report.getByRole("button", { name: "What matches so far?" }).click();
  await expect(report).toContainText("v1 was saved before self-check.");
  await expect(report).toContainText("1 newly matched · 0 no longer match");
  await check.getByLabel("Bars to hear").selectOption("3");
  await click("v1 then now · bar 1");
  await expect(check.getByLabel("Bars to hear")).toHaveValue("1");
  await expect(check).toContainText("Before self-check · v1 · bar 1");
  await expect(check).toContainText("Your draft · bar 1");
  await click("Stop");
  await expect(report.getByRole("row", { name: /Exact pitches/ }).getByRole("cell")).toHaveText([
    "9/10",
    "10/10",
  ]);
  await page.getByTestId("save-version").click();
  await expect(page.getByTestId("versions")).toContainText("v2");
  await page.reload();
  await expect(editor(page)).toHaveText(revised);
  await click("Check by ear");
  await check.getByLabel("Bars to hear").selectOption("1");
  await click("v1 then mine");
  await expect(check).toContainText("Before self-check · v1 · bar 1");
  await expect(check).toContainText("Your draft · bar 1");
  await click("Stop");
  await check.locator("summary").filter({ hasText: "Before self-check" }).click();
  await expect(check).toContainText("part feedback");
  const project = (await api<TranscriptionDetail>(page, "GET", `/transcriptions/${p.id}`)).body;
  expect(project.settings?.firstCheck).toMatchObject({ afterVersion: 1, aids: ["part"] });
  expect(project.versions.map((v) => v.code)).toEqual([first, revised]);
});

test("check the rhythm and jumps independently, then ask for an experiment only when enabled", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/tutor/")) writes.push(r.url());
  });
  const mode = async (backend: "auto" | "off") => {
    const change = await api(page, "PUT", "/settings/tutor", {
      value: { backend, softMonthlyUsd: 25, softWarnedMonth: null },
    });
    expect(change.status).toBe(200);
  };
  const card = page.getByTestId("by-ear");
  const check = card.getByRole("button", { name: "Check this part" });
  const focus = card.getByLabel("Listen for", { exact: true });
  const ask = card.getByRole("button", { name: "Draft a tutor question" });
  const code = 'melody: note("<[d4 f#4 a4@2] [b4 a4 g4@2] [e4 ~ f#4 e4] [d4@3 ~]>")';
  await mode("off");
  try {
    await open(page, "duo");
    await editor(page).click();
    await page.keyboard.insertText(code);
    await card.getByRole("button", { name: "Check by ear" }).click();
    await check.click();
    await expect(card).toContainText("Bar 1, beat 1");
    await expect(ask).toHaveCount(0);
    await focus.selectOption("starts");
    await check.click();
    await expect(card).toContainText("match the starts");
    await focus.selectOption("jumps");
    await check.click();
    await expect(card).toContainText("jumps and starts match");
    await card.getByRole("button", { name: "Source then mine" }).click();
    await expect(card).toContainText("Your draft · bar 1");
    await card.getByRole("button", { name: "Stop", exact: true }).click();
    await expect(editor(page)).toHaveText(code);
    await page.getByTestId("save-version").click();
    await expect(page.getByTestId("versions")).toContainText("v1");
  } finally {
    await mode("auto");
  }
  await page.reload();
  await card.getByRole("button", { name: "Check by ear" }).click();
  await check.click();
  await ask.click();
  const question = page.getByTestId("composer");
  await expect(question).toBeFocused();
  await expect(question).toHaveValue(/one listening experiment/);
  await expect(question).toHaveValue(/melody.*bar 1/);
  await expect(question).not.toHaveValue(/Linen|\.wav|note\(|c4|d4/);
  expect(writes).toEqual([]);
});

test("try both thirds over the recording, choose minor and keep the draft", async ({ page }) => {
  await open(page, "duo");
  const check = page.getByTestId("pitch-match");
  const code = 'melody: note("a4 a4 c5 a4")';
  await editor(page).click();
  await page.keyboard.insertText(code);
  await check.locator("summary").click();
  await check.getByRole("button", { name: "Hear major" }).click();
  await expect(check).toContainText("A · C♯ · E");
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            (
              globalThis as { __oakStrudel?: { master: { level(): { rms: number } } } }
            ).__oakStrudel?.master.level().rms ?? -1,
        ),
      { intervals: [50, 100], timeout: 3000 },
    )
    .toBeGreaterThan(0.005);
  await expect(page.getByTestId("key-tonic")).toHaveValue("");
  await check.getByRole("button", { name: "Play source", exact: true }).click();
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Pause/);
  await check.getByRole("button", { name: "Hear minor" }).click();
  await expect(check).toContainText("A · C · E");
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Pause/);
  await check.getByRole("button", { name: "Pause source" }).click();
  await expect(page.getByTestId("transport-play")).toHaveAccessibleName(/Play/);
  await check.getByRole("button", { name: "Use A minor" }).click();
  await expect(page.getByTestId("key-tonic")).toHaveValue("A");
  await expect(page.getByLabel("Key: mode")).toHaveValue("minor");
  await expect(editor(page)).toHaveText(code);
  await check.getByRole("button", { name: "Hear a half step higher" }).click();
  await expect(check).not.toContainText("A · C · E");
  await expect(page.getByLabel("Key: mode")).toHaveValue("minor");
});

test("move from feedback to the note without losing the comparison on small screens", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 690 });
  await open(page, "duo");
  const check = page.getByTestId("by-ear");
  const code = 'melody: note("<[c4 e4 g4@2] [a4 g4 b4@2] [d4 ~ e4 d4] [c4@3 ~]>").s("piano")';
  await editor(page).click();
  await page.keyboard.insertText(code);
  await check.getByRole("button", { name: "Check by ear" }).click();
  const part = check.getByRole("button", { name: "Check this part" });
  await part.click();
  const jump = check.getByRole("button", { name: "Select in draft" });
  await jump.click();
  await expect(editor(page)).toBeInViewport();
  await expect(part).toBeInViewport();
  await expect(check.getByLabel("Bars to hear")).toHaveValue("2");
  const gap = page.locator("main");
  await expect.poll(() => gap.first().evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThan(3);
  await page.setViewportSize({ width: 680, height: 660 });
  const go = page.getByRole("button", { name: "Go to By ear" });
  await go.click();
  await expect(part).toBeFocused();
  await jump.click();
  await page.keyboard.insertText("f4");
  await expect(editor(page)).toHaveText(code.replace("b4", "f4"));
  await go.click();
  await part.press("Enter");
  await expect(check).toContainText("All 4 bars match");
});

test("edit a long hold and hear the rest before the next beat", async ({ page }) => {
  await open(page, "duo");
  const check = page.getByTestId("by-ear");
  const code = 'melody: note("<[c4 e4 g4@2] [a4 g4 f4@2] [d4@2 e4 d4] [c4@3 ~]>").s("piano")';
  await editor(page).click();
  await page.keyboard.insertText(code);
  await check.getByRole("button", { name: "Check by ear" }).click();
  const part = check.getByRole("button", { name: "Check this part" });
  await part.click();
  await expect(check).toContainText("start of the rest at beat 2");
  await expect(check).toContainText("next note comes in at beat 3");
  await check.getByRole("button", { name: "Hear just the hold" }).click();
  await expect(check).toContainText("Source · hold");
  await expect(check).toContainText("Your draft · hold");
  await check.getByRole("button", { name: "Stop the hold" }).click();
  await expect(editor(page)).toHaveText(code);
  await check.getByRole("button", { name: "Select in draft" }).click();
  await page.keyboard.insertText("d4 ~");
  await expect(editor(page)).toHaveText(code.replace("d4@2", "d4 ~"));
  await expect(check.getByRole("button", { name: "Hear just the hold" })).toHaveCount(0);
  await part.click();
  await expect(check).toContainText("All 4 bars match");
});

test("hear the lower and upper lines independently, then return to the whole chord", async ({ page }) => {
  await open(page, "band");
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  const code = 'keys: note("<g3 b3 f#3 [g3 g3] g3 g3 a3 g3>")';
  await editor(page).click();
  await page.keyboard.insertText(code);
  await click("Check by ear");
  const part = check.getByLabel("Part to compare"),
    focus = check.getByLabel("Listen for");
  await part.selectOption("chords");
  await focus.selectOption("lower");
  await click("Check this part");
  await expect(check).toContainText("lower voice matches across all 8 bars");
  await focus.selectOption("upper");
  await click("Check this part");
  await expect(check).toContainText("Bar 1, beat 1");
  const bar = check.getByLabel("Bars to hear");
  await bar.selectOption("4");
  await click("Hear the whole upper voice");
  await expect(check).toContainText("Whole upper voice · bar 2 of 8", { timeout: 10000 });
  await expect(bar).toHaveValue("4");
  await click("Stop whole line");
  await bar.selectOption("1");
  await click("Solo then ensemble");
  await expect(check).toContainText("Ensemble · bar 1");
  await click("Stop");
  await focus.selectOption("notes");
  await click("Check this part");
  await expect(check).toContainText("highest voice");
  const report = page.getByTestId("part-review");
  const toggle = report.getByRole("button", { name: "What matches so far?" });
  await toggle.click();
  await expect(report.getByRole("table")).toBeVisible();
  for (const name of ["lower", "upper", "notes"]) {
    await focus.selectOption(name);
    await click("Check this part");
    await expect(check).toContainText(name === "lower" ? "lower voice matches" : "Bar 1, beat 1");
  }
  await expect(report.getByRole("table")).toBeVisible();
  await toggle.press("Enter");
  await expect(report.getByRole("table")).toHaveCount(0);
  await toggle.press("Space");
  await expect(report.getByRole("table")).toBeVisible();
  await expect(editor(page)).toHaveText(code);
  await focus.selectOption("lower");
  await part.selectOption("melody");
  await expect(focus).toHaveValue("notes");
  await expect(check.locator("pre")).toHaveCount(0);
});

test("open my chord symbols as notes and undo in one step without seeing the answer", async ({ page }) => {
  await open(page, "band");
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  const code = 'chords: chord("<Em G Am Bm Em C B Em>").voicing().sound("piano")';
  await editor(page).click();
  await page.keyboard.insertText(code);
  await click("Check by ear");
  await check.getByLabel("Part to compare").selectOption("chords");
  await click("Check this part");
  const report = page.getByTestId("part-review");
  await report.getByRole("button", { name: "What matches so far?" }).click();
  await expect(report).toContainText("Extra notes");
  await click("Write out my voicings");
  await expect(editor(page)).toContainText('chords: note("<[e3,b3,e4,g4,b4]');
  await expect(editor(page)).toContainText('.sound("piano")');
  await click("Check this part");
  await expect(report.getByRole("table")).toBeVisible();
  await expect(report).toContainText("Extra notes");
  await expect(check.locator("pre")).toHaveCount(0);
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor(page)).toHaveText(code);
  await expect(report).toHaveCount(0);
});

test("start a named recording again from a blank page without altering the earlier take", async ({
  page,
}) => {
  test.setTimeout(150000);
  async function pick() {
    await page.goto("/transcribe");
    await page.getByText("No file? Try an Oak recording").click();
    await page.getByLabel("Pick by title").selectOption("ear.woodsmoke");
  }
  async function begin() {
    await page.getByRole("button", { name: "New blank take" }).click();
    await expect(page.getByTestId("project-title")).toHaveText("Woodsmoke", { timeout: 30000 });
    await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
    await expect(editor(page)).toHaveText("");
    return page.url().split("/").pop();
  }
  await pick();
  const first = await begin();
  const path = `/transcriptions/${first}`;
  expect((await api(page, "PATCH", path, { bpm: 96, meter: "4/4", downbeatS: 0 })).status).toBe(200);
  await page.reload();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  await page.getByRole("button", { name: "Low end", exact: true }).click();
  await page.getByRole("button", { name: "Find one note" }).click();
  const tools = page.getByText("Listening tools I tried", { exact: true });
  await tools.focus();
  await page.keyboard.press("Space");
  await expect(tools.locator("..")).toHaveAttribute("open", "");
  await expect(page.getByTestId("transport-play")).toBeEnabled();
  const used = page.getByTestId("by-ear");
  await expect(used).toContainText("Before the first save · recording filter");
  await expect(used).not.toContainText("pitch comparison");
  await page.getByTestId("find-pitch").getByLabel("Try this pitch").selectOption("45");
  await expect(used).toContainText("recording filter, pitch comparison");
  expect((await api<TranscriptionDetail>(page, "GET", path)).body.settings?.firstCheck).toBeUndefined();
  await page.getByRole("button", { name: "Close pitch match" }).click();
  const code = 'melody: note("e4 d4 c4 ~")';
  await editor(page).click();
  await page.keyboard.insertText(code);
  const check = page.getByTestId("by-ear");
  await check.getByRole("button", { name: "Save before checking" }).click();
  await expect(check).toContainText("Saved v1");
  await page.getByRole("button", { name: "Tap a rhythm" }).click();
  await page.getByRole("button", { name: "Step 1 · 1", exact: true }).click();
  await expect(check).toContainText("First used after v1 · tap a rhythm");
  await check.getByRole("button", { name: "Check by ear" }).click();
  await check.getByRole("button", { name: "Check this part" }).click();
  await expect(check).toContainText("Before self-check · v1");
  await pick();
  await expect(page.getByText(/earlier take stays/)).toBeVisible();
  await expect(page.getByTestId("projects")).toContainText("v1 before self-check");
  const second = await begin();
  expect(second).not.toBe(first);
  const fresh = (await api<TranscriptionDetail>(page, "GET", `/transcriptions/${second}`)).body;
  expect(fresh.versions).toHaveLength(0);
  expect(fresh.settings?.firstCheck).toBeUndefined();
  expect(fresh.settings?.listeningTools).toBeUndefined();
  // Hearing the tuning note is help even without opening Find one note.
  const key = page.getByTestId("pitch-match");
  await key.locator("summary").click();
  await key.getByRole("button", { name: "Hear A4", exact: true }).click();
  await expect
    .poll(async () =>
      (
        await api<TranscriptionDetail>(page, "GET", `/transcriptions/${second}`)
      ).body.settings?.listeningTools?.map((item) => item.tool),
    )
    .toEqual(["pitch"]);
  expect(
    (await api<TranscriptionDetail>(page, "GET", `/transcriptions/${first}`)).body.versions[0]?.code,
  ).toBe(code);
});

test("counting first still lets a novice hear a saved melody before a hold-only revision", async ({
  page,
}) => {
  test.setTimeout(95000);
  const p = await open(page, "duo");
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  const version = async () =>
    (await api<TranscriptionDetail>(page, "GET", `/transcriptions/${p.id}`)).body.settings?.firstCheck;
  await click("Check by ear");
  await click("Check my count");
  await expect.poll(version).toMatchObject({ afterVersion: 0, aids: ["pulse"] });
  const first = 'melody: note("<[c4 e4 g4@2] [a4 g4 f4@2] [d4 ~ e4 d4] [c4@2 ~ ~]>")';
  await editor(page).click();
  await page.keyboard.insertText(first);
  await click("Save before checking");
  await expect(page.getByTestId("versions")).toContainText("v1");
  await click("Check this part");
  await expect
    .poll(version)
    .toMatchObject({ afterVersion: 0, aids: ["pulse", "part"], parts: { melody: { version: 1 } } });
  await check.locator("summary").filter({ hasText: "Before self-check" }).click();
  await expect(check).toContainText("First saved checks · melody v1");
  const progress = page.getByTestId("part-review");
  await progress.getByRole("button", { name: "What matches so far?" }).click();
  await expect(progress).toContainText("same draft as v1");
  await progress.getByRole("button", { name: "What matches so far?" }).click();
  await click("Select note and rest");
  await page.keyboard.insertText("c4@3 ~");
  await expect(editor(page)).toHaveText(first.replace("c4@2 ~ ~", "c4@3 ~"));
  await click("Check this part");
  const report = page.getByTestId("part-review");
  await report.getByRole("button", { name: "What matches so far?" }).click();
  await expect(report).toContainText("v1 was the first saved draft checked for melody.");
  await expect(report).toContainText("Lengths · 1 newly matched");
  await expect(report.getByRole("row", { name: /Exact pitches/ }).getByRole("cell")).toHaveText([
    "10/10",
    "10/10",
  ]);
  await click("v1 then now · bar 4");
  await expect(check).toContainText("First saved melody check · v1 · bar 4");
  await expect(check).toContainText("Your draft · bar 4");
  await click("Stop");
  await page.getByTestId("save-version").click();
  await expect(page.getByTestId("versions")).toContainText("v2");
  await page.reload();
  await click("Check by ear");
  await click("Check this part");
  await expect(check.getByRole("button", { name: "v1 then mine" })).toBeVisible();
  expect(await version()).toMatchObject({ afterVersion: 0, parts: { melody: { version: 1 } } });
});

test("follow a quiet bass as the band comes back without opening the written part", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 720 });
  const p = await open(page, "band");
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  await click("Check by ear");
  await check.getByLabel("Part to compare").selectOption("bass");
  const bars = check.getByLabel("Bars to hear");
  await bars.selectOption("2");
  await click("Follow the bass");
  for (const step of ["Solo", "Quiet backing", "Full mix"]) {
    await expect(check).toContainText(`${step} · bar 2 · follow the bass`, { timeout: 11000 });
  }
  await click("Stop");
  await expect(bars).toHaveValue("2");
  const through = check.getByLabel("Follow through bar");
  await through.selectOption("3");
  await expect(check).toContainText("Tap each start in bars 2–3");
  await click("Follow the bass");
  for (const step of ["Solo", "Quiet backing", "Full mix"]) {
    for (const n of [2, 3])
      await expect(check).toContainText(`${step} · bar ${n} · follow the bass`, { timeout: 11000 });
  }
  await click("Stop");
  await expect(through).toHaveValue("3");
  await bars.selectOption("4");
  await expect(through).toHaveValue("4");
  await expect(editor(page)).toHaveText("");
  await expect(check.locator("pre")).toHaveCount(0);
  const review = (await api<TranscriptionDetail>(page, "GET", `/transcriptions/${p.id}`)).body;
  expect(review.settings?.firstCheck?.aids).toEqual(["solo"]);
});

test("re-barring the same bass from six 6/8 bars to four 9/8 bars retains all nine starts", async ({
  page,
}) => {
  await page.goto("/transcribe");
  await page.getByText("No file? Try an Oak recording").click();
  await page.getByLabel("Pick by title").selectOption("ear.mica");
  await page.getByRole("button", { name: "New blank take" }).click();
  await expect(page).toHaveURL(/\/transcribe\/tr/, { timeout: 30000 });
  const path = `/transcriptions/${page.url().split("/").pop()}`;
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  const write = async (meter: string, pattern: string) => {
    expect((await api(page, "PATCH", path, { bpm: 72, meter, downbeatS: 0 })).status).toBe(200);
    await page.reload();
    await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
    await editor(page).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`bass: note("${pattern}").s("upright")`);
    await page.getByTestId("save-version").click();
    await expect(page.getByTestId("versions")).toContainText(meter === "6/8" ? "v1" : "v2");
    await click("Check by ear");
    await check.getByLabel("Part to compare").selectOption("bass");
    await click("Check this part");
    await check.getByRole("button", { name: "What matches so far?" }).click();
  };
  await write("6/8", "<[g2 d3] [e3 b2] [~ c3] [g2 a2] [d3 g2] ~>");
  const review = check.getByTestId("part-review");
  await expect(check.getByTestId("reading-count")).toContainText("Comparing by beat across 6 of your bars");
  await expect(check).toContainText("In your draft, bar 1");
  const matches = (label: string) => review.getByRole("row", { name: new RegExp(label) }).getByRole("cell");
  await expect(matches("Starts found")).toHaveText(["9/9"]);
  await expect(matches("Lengths")).toHaveText(["8/9"]);
  await click("Compare first notes");
  await expect(check).toContainText("Both bass notes play an octave higher");
  await expect(check).toContainText("Source · first note twice");
  await expect(check).toContainText("Your draft · first note twice");
  await click("Stop first notes");
  await expect(editor(page)).toContainText("[g2 d3]");
  await expect(check).not.toContainText("bb2");
  await click("Show Oak’s count");
  await expect(check).toContainText("1 la li, 2 la li, 3 la li");
  await write("9/8", "<[g2 d3 e3] [b2 ~ c3] [g2 a2 d3] [g2 ~ ~]>");
  await expect(check.getByTestId("reading-count")).toHaveCount(0);
  await expect(matches("Starts found")).toHaveText(["9/9", "9/9"]);
  await expect(matches("Lengths")).toHaveText(["8/9", "8/9"]);
  await expect(review).not.toContainText("newly matched");
});

test("find the first two pitches in a blank editor before choosing a count, then work on the rhythm", async ({
  page,
}) => {
  await open(page, "duo");
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  const focus = check.getByLabel("Listen for");
  const write = async (notes: string) => {
    await editor(page).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(`melody: note("${notes}").s("guitar")`);
  };
  await write("c4 d4");
  await click("Save before checking");
  await expect(check).toContainText("Saved v1");
  await click("Check by ear");
  await focus.selectOption({ label: "First two pitches" });
  await click("Check first two");
  await expect(check).toContainText("The first pitch matches");
  await click("Compare this jump");
  await expect(check).toContainText("Source · opening pair");
  await expect(check).toContainText("Your draft · opening pair");
  await click("Stop first notes");
  await click("Select in draft");
  await page.keyboard.insertText("e4");
  await expect(editor(page)).toContainText("c4 e4");
  await expect(check.getByRole("button", { name: "Compare this jump" })).toHaveCount(0);
  await click("Check first two");
  await expect(check).toContainText("Both opening pitches match");
  await expect(check).not.toContainText("All 4 bars match");
  await click("Check first two starts");
  await expect(focus).toHaveValue("firstStarts");
  await expect(check.getByLabel("Bars to hear")).toHaveValue("1");
  await expect(check).toContainText("Bar 1, beat 2");
  await expect(editor(page)).toContainText("c4 e4");
  await write("<[c4 e4 ~ ~] ~ ~ ~>");
  await click("Check first two starts");
  await expect(check).toContainText("Both opening notes start on time");
  await click("Work on the whole rhythm");
  await expect(focus).toHaveValue("starts");
  await expect(check).toContainText("every start across all 4 bars");
  await click("Check this part");
  await expect(check).toContainText("Bar 1, beat 3");
});

test("the second low note can start in bar two while Solo stays on bar one", async ({ page }) => {
  await page.goto("/transcribe");
  await page.getByText("No file? Try an Oak recording").click();
  await page.getByLabel("Pick by title").selectOption("ear.bell-rope");
  await page.getByRole("button", { name: "New blank take" }).click();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  const check = page.getByTestId("by-ear");
  const click = async (name: string) => check.getByRole("button", { name, exact: true }).click();
  await editor(page).click();
  await page.keyboard.insertText('bass: note("<a2 d3 ~ ~>").s("upright")');
  await click("Save before checking");
  await expect(check).toContainText("Saved v1");
  await click("Check by ear");
  await check.getByLabel("Part to compare").selectOption("bass");
  await check.getByLabel("Listen for").selectOption("opening");
  await click("Check first two");
  await click("Check first two starts");
  await expect(check).toContainText("Both opening notes start on time");
  await expect(check.getByLabel("Bars to hear")).toHaveValue("1");
  await click("Source then mine");
  for (const name of ["Source", "Your draft"]) {
    if (name === "Your draft")
      await expect(check).toContainText("One silent bar · Your draft is next", { timeout: 15000 });
    for (const n of [1, 2]) await expect(check).toContainText(`${name} · bar ${n}`, { timeout: 15000 });
  }
  await expect(check.getByRole("button", { name: "Solo", exact: true })).toBeVisible();
  await expect(check.getByLabel("Bars to hear")).toHaveValue("1");
});

test("compare a single revision with the preceding take without replacing the editor or losing the first attempt", async ({
  page,
}) => {
  const p = await open(page, "duo");
  const check = page.getByTestId("by-ear");
  const click = (name: string) => check.getByRole("button", { name, exact: true }).click();
  const write = async (code: string) => {
    await editor(page).click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText(code);
    await expect(editor(page)).toHaveText(code);
  };
  const last = 'melody: note("<[c4 e4 g4@2] [a4 g4 f4@2] [d4 ~ e4 d4] [c4@3 ~]>")';
  const middle = last.replace("a4 g4", "b4 g4");
  const first = middle.replace("c4 e4", "d4 e4");
  await write(first);
  await click("Save before checking");
  await expect(check).toContainText("Saved v1");
  await click("Check by ear");
  await click("Check this part");
  await expect(check).toContainText("Before self-check · v1");
  for (const [i, draft] of [middle, last].entries()) {
    await write(draft);
    await page.getByTestId("save-version").click();
    await expect(page.getByTestId("versions")).toContainText(`v${i + 2}`);
  }
  await click("Check this part");
  await expect(check).toContainText("All 4 bars match");
  const report = page.getByTestId("part-review");
  await report.getByRole("button", { name: "What matches so far?" }).click();
  const exact = report.getByRole("row", { name: /Exact pitches/ }).getByRole("cell");
  await expect(exact).toHaveText(["8/10", "10/10"]);
  const choice = check.getByLabel("Compare edits with");
  await choice.selectOption({ label: "Saved take · v2" });
  await expect(report).toContainText("v2 compared using the current key and count");
  await expect(exact).toHaveText(["9/10", "10/10"]);
  await click("v2 then now · bar 2");
  await expect(check).toContainText("Saved take · v2 · bar 2");
  await expect(check).toContainText("Your draft · bar 2");
  await click("Stop");
  await choice.selectOption({ label: "Before self-check · v1" });
  await expect(exact).toHaveText(["8/10", "10/10"]);
  await expect(editor(page)).toHaveText(last);
  const project = (await api<TranscriptionDetail>(page, "GET", `/transcriptions/${p.id}`)).body;
  expect(project.settings?.firstCheck?.afterVersion).toBe(1);
  expect(project.versions.map((v) => v.code)).toEqual([first, middle, last]);
});
