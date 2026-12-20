// Real, unrevealed Oak studies, using the same learner-facing Strudel editor as a recording.
import { expect, type Page, test } from "@playwright/test";
import { api, seed } from "./support.ts";

test.beforeEach(async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
});
const editor = (page: Page) => page.locator(".cm-content").first();
const ready = async (page: Page) => {
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  await expect(editor(page)).toHaveText("");
};
const open = async (page: Page, title: string) => {
  await page.goto("/transcribe");
  const row = page.getByTestId("song-picker").getByTestId("song-row").filter({ hasText: title });
  await expect(row).toContainText("Blank editor");
  await row.getByRole("button", { name: "Start", exact: true }).click();
  await ready(page);
  await expect(page.getByTestId("study-comparison")).toHaveCount(0);
};
const write = async (page: Page, code: string) => {
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(code);
};
const audible = async (page: Page) => {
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
};

test("a blank first loop is available before songs open, with the starter still in reach", async ({
  page,
}) => {
  await seed(page, "ladder L3");
  await page.goto("/transcribe");
  const route = page.getByTestId("study-route");
  await route.locator("summary").click();
  await expect(route).toContainText("Towpath");
  await expect(route).toContainText("Blue Stair");
  await page.getByTestId("ladder-blank").click();
  await ready(page);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Restore starter" }).click();
  await expect(editor(page)).toContainText("bass:");
  await page.reload();
  await expect(editor(page)).toContainText("bass:");
  await page.getByRole("button", { name: "Start blank" }).click();
  await page.reload();
  await ready(page);
  await expect(editor(page)).toHaveText("");
  await write(page, 'bass: note("c2")');
  await page.reload();
  await expect(editor(page)).toContainText('bass: note("c2")');
});

test("write by ear, compare the checked phrase, predict the reply and carry the tune to another meter", async ({
  page,
}) => {
  await seed(page, "ladder L5");
  await open(page, "Towpath");
  const play = page.getByTestId("transport-play");
  await play.click();
  await audible(page);
  await play.click();
  await expect(page.getByTestId("check")).toBeDisabled();
  await page.getByRole("button", { name: "Add empty bars" }).click();
  await expect(editor(page)).toContainText('melody: note("<~ ~ ~ ~ ~ ~ ~ ~>")');
  const first =
    'setcpm(88/4)\nmelody: note("<[c4 e4 [g4 a4] g4] [e4 d4 e4 ~] [g4 g4 a4 e4] [d4 ~] ~ ~ ~ ~>").s("piano")';
  await write(page, first);
  await page.getByTestId("check").click();
  const phrases = page.getByTestId("phrase-map").locator("button");
  await expect(phrases.nth(0)).toHaveAttribute("data-status", "passed");
  await expect(phrases.nth(1)).toHaveAttribute("data-status", "open");
  await expect(page.getByTestId("bar-marks")).toHaveCount(0);
  await expect(page.getByTestId("study-notes")).toBeVisible();
  await expect(page.getByTestId("study-notes")).not.toHaveAttribute("open", "");
  await expect(page.getByTestId("reference")).not.toBeVisible();
  await expect(page.getByTestId("study-source")).toHaveCount(0);
  const review = page.getByTestId("study-comparison");
  const loop = page.getByTestId("loop-label");
  const before = await loop.textContent();
  for (const name of ["Hear source", "Hear my draft", "Hear bars 5–8"]) {
    await review.getByRole("button", { name, exact: true }).click();
    await expect(play).toHaveAccessibleName(/Pause/);
    await expect(loop).toHaveText(name === "Hear bars 5–8" ? "bars 5–8" : "bars 1–4");
    await audible(page);
  }
  await expect(review.getByRole("button", { name: "Stop and return" })).toBeVisible();
  await review.getByRole("button", { name: "Stop and return" }).click();
  await expect(loop).toHaveText(before ?? "");
  await expect(editor(page)).toContainText("[d4 ~] ~ ~ ~ ~");
  await write(page, first.replace("~ ~ ~ ~>", "[c4 e4 [g4 a4] g4] [a4 g4 e4 ~] [d4 e4 [g4 e4] d4] c4>"));
  await page.getByTestId("check").click();
  await expect(page.getByTestId("song-done")).toHaveText("Done");
  await expect(page.getByTestId("study-source")).toBeVisible();
  await expect(page.getByTestId("transcription-variation")).toContainText("bars 5–8");
  await page.getByLabel("Recheck a part").selectOption({ label: "Phrase 1 · bars 1–4" });
  await expect(page.getByTestId("check")).toHaveText("Check phrase 1");
  await page.getByLabel("Recheck a part").selectOption("");
  await expect(page.getByTestId("next-item")).toHaveText("Try Ferry Light");
  await page.getByTestId("next-item").click();
  await ready(page);
  await expect(page.getByTestId("given")).toContainText("3/4");
  await expect(page.getByTestId("study-comparison")).toHaveCount(0);
  await play.click();
  await audible(page);
  await play.click();
  await page.getByTestId("reveal").click();
  await page.getByTestId("reveal-confirm").click();
  await expect(page.getByTestId("study-notes")).toHaveAttribute("open", "");
  await expect(page.getByTestId("reference")).toBeVisible();
  await expect(phrases.nth(0)).toHaveAttribute("data-status", "revealed");
  await expect(page.getByTestId("study-source")).toHaveCount(0);
});

test("both blues studies start with the whole band. Checking the bass keeps the chord and melody answers hidden", async ({
  page,
}) => {
  await seed(page, "ladder L6");
  for (const [title, roots] of [
    ["Last Tram", "c2 f2 c2 c2 f2 f2 c2 c2 g2 f2 c2 g2"],
    ["After Rain", "f2 f2 f2 f2 bb1 bb1 f2 f2 c2 bb1 f2 f2"],
  ] as const) {
    await open(page, title);
    const listen = page.getByTestId("listen");
    const full = listen.getByRole("radio", { name: "Everything" });
    const bass = listen.getByRole("radio", { name: "Bass only" });
    await expect(full).toHaveAttribute("aria-checked", "true");
    const play = page.getByTestId("transport-play");
    await play.click();
    await audible(page);
    await play.click();
    await bass.click();
    await page.getByRole("button", { name: "Add empty bars" }).click();
    await expect(editor(page)).toContainText('bass: note("<~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~>")');
    const template = (await editor(page).locator(".cm-line").allTextContents()).join("\n");
    const filled = template.replace("~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~", roots);
    await write(
      page,
      title === "After Rain"
        ? filled
            .split("\n")
            .filter((line) => !line.includes("~"))
            .join("\n")
        : filled,
    );
    await page.getByTestId("check").click();
    await expect(page.getByTestId("stages").locator("li").first()).toHaveAttribute("data-status", "passed");
    await expect(full).toHaveAttribute("aria-checked", "true");
    const review = page.getByTestId("study-comparison");
    await expect(review.locator("option")).toHaveCount(1);
    await expect(review.locator("option")).toContainText("Bass");
    await expect(page.getByTestId("study-source")).toHaveCount(0);
    await bass.click();
    await review.getByRole("button", { name: "Hear source", exact: true }).click();
    await expect(full).toHaveAttribute("aria-checked", "true");
    await audible(page);
    await review.getByRole("button", { name: "Stop and return" }).click();
    await expect(bass).toHaveAttribute("aria-checked", "true");
    if (title === "After Rain") {
      await page.getByRole("button", { name: "Add empty chart" }).click();
      await expect(editor(page)).toContainText(roots);
    }
    await expect(page.getByTestId("changes-chart")).toBeVisible();
    const chords =
      title === "After Rain" ? "F F F7 F7 Bb7 Bb7 F7 F C7 Bb7 F F" : "C7 F7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7";
    const music = filled.replace(/chords:.*/, `chords: chord("<${chords}>").voicing().s("piano").gain(.6)`);
    if (title === "After Rain") {
      const earlier = music.replace(chords, "F7 Bb7 F7 F7 Bb7 Bb7 F7 F7 C7 Bb7 F7 F7");
      await write(page, earlier);
      await page.getByTestId("check").click();
      await expect(page.getByTestId("check-result")).toContainText("If the root matches");
      await expect(page.getByTestId("bar-marks")).toBeVisible();
    }
    await write(page, music);
    if (title === "After Rain") {
      await expect(page.getByTestId("earlier-check")).toContainText("Draft changed");
      await expect(page.getByTestId("bar-marks")).toHaveCount(0);
    }
    await expect(page.getByTestId("changes-chart")).toContainText("F7");
    await page.getByTestId("check").click();
    await expect(page.getByTestId("stages").locator("li").nth(1)).toHaveAttribute("data-status", "passed");
    if (title === "After Rain") {
      const tune =
        'melody: note("<[[~ c4 f4] a4] [g4 [f4 ~ c4]] [[f4 a4 c5] [eb5 c5 a4]] [f4 ~] [[~ f4 bb4] d5] [c5 [bb4 ~ f4]] [[a4 c5 eb5] [d5 c5 a4]] [f4 ~] [[g4 ~ c5] bb4] [[ab4 g4 f4] d4] [[c4 f4 a4] [g4 ~ e4]] f4>").s("piano")';
      await write(page, music.replace(/melody:.*/, tune));
      for (let n = 0; n < 3; n++) {
        await page.getByTestId("check").click();
        await expect(page.getByTestId("phrase-map").locator("button").nth(n)).toHaveAttribute(
          "data-status",
          "passed",
        );
      }
      await expect(page.getByTestId("song-done")).toHaveText("Done");
      const card = page.getByTestId("transcription-variation");
      await expect(card).toContainText("bars 5–8");
      const source = page.url();
      await card.getByRole("button", { name: "Write in Studio" }).click();
      await expect(page).toHaveURL(/\/studio\/[^/?]+$/);
      await expect(editor(page)).toContainText(roots);
      await expect(page.getByTestId("variation-source")).toContainText("bars 5–8");
      const sketch = await api<{ versions: unknown[] }>(
        page,
        "GET",
        `/sketches/${page.url().split("/").at(-1)}`,
      );
      expect(sketch.body.versions[0]).toMatchObject({
        code: music.replace(/melody:.*/, tune),
        meter: "6/8",
        bpm: 58,
        analysis: { bars: 12 },
        flags: { previewTools: ["tb.meter.compound"] },
      });
      await expect(page.getByTestId("locked-hints").filter({ hasText: "Compound Meter" })).toHaveCount(0);
      await page.getByTestId("variation-source").getByRole("link").click();
      await expect(page).toHaveURL(source);
      await expect(page.getByTestId("song-done")).toHaveText("Done");
      const revision = page.getByLabel("Recheck a part");
      const shifted = tune.replace(
        "[g4 [f4 ~ c4]] [[f4 a4 c5] [eb5 c5 a4]] [f4 ~]",
        "[g4 [f4 ~ ~]] [c4 f4 a4 c5 d5 c5] [a4 f4@3 ~ ~]",
      );
      await write(page, music.replace(/melody:.*/, shifted));
      await expect(page.getByTestId("song-done-text")).toBeHidden();
      await revision.selectOption({ label: "Line 1 · bars 1–4" });
      await page.getByTestId("check").click();
      await expect(page.getByTestId("check-result")).toContainText("Trace the melody across the bar line");
      await expect(page.getByTestId("song-done")).toHaveText("Done");
      await expect(page.getByTestId("verdict")).toContainText("bar 2 on 2li");
      await expect(page.getByTestId("practice-bars")).toContainText("Loop bar 2");
      await expect(page.getByTestId("check-result")).toContainText("1-la-li, 2-la-li");
      const pair = page.getByTestId("hear-both");
      await expect(pair).toContainText("bars 2–3");
      await pair.getByRole("button", { name: "Compare on one sound" }).click();
      await expect(pair).toContainText("Source · bar 2");
      await audible(page);
      await expect(pair).toContainText("Your draft · bar 2");
      await audible(page);
      await pair.getByRole("button", { name: "Stop comparison" }).click();
      await expect(editor(page)).toContainText(shifted);
      const better = music.replace(/melody:.*/, tune.replace('s("piano")', 's("triangle")'));
      await write(page, better);
      await expect(page.getByTestId("check")).toHaveText("Check line 1");
      await expect(page.getByTestId("next-item")).toBeHidden();
      await page.getByTestId("check").click();
      await expect(page.getByTestId("verdict")).toContainText("100%");
      await expect(page.getByTestId("result-line")).toBeVisible();
      await expect(card).not.toContainText("Check again to include");
      await page.reload();
      await expect(editor(page)).toContainText('s("triangle")');
      await revision.selectOption({ label: "Changes · whole tune" });
      await expect(page.getByTestId("check")).toHaveText("Check the changes");
      await revision.selectOption({ label: "Bass · whole tune" });
      await expect(page.getByTestId("check")).toHaveText("Check the bass");
      await page.getByTestId("phrase-map").locator("button").nth(1).click();
      await expect(page.getByTestId("check")).toHaveText("Check line 2");
    }
  }
});

test("a standard leaves the editor blank after its form, with optional silent section lines", async ({
  page,
}) => {
  await seed(page, "ladder L8");
  await open(page, "Blue Stair");
  await page.getByTestId("transport-play").click();
  await audible(page);
  await page.getByTestId("transport-play").click();
  await open(page, "Night Window");
  await page.getByTestId("transport-play").click();
  await audible(page);
  await page.getByTestId("transport-play").click();
  for (const bar of [9, 17, 25]) await page.locator(`[data-testid="form-line"][data-bar="${bar}"]`).click();
  for (const [i, name] of [..."AABA"].entries()) await page.getByTestId("form-name").nth(i).fill(name);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("write-skeleton")).toBeVisible();
  await expect(editor(page)).toHaveText("");
  await expect(page.getByTestId("study-comparison")).toHaveCount(0);
  await page.getByTestId("write-skeleton").click();
  await expect(editor(page)).toContainText("bass:");
  await expect(editor(page)).toContainText("~ ~ ~ ~");
  const cells = Array.from(
    ((await editor(page).textContent()) ?? "").matchAll(/\bn(?:ote)?\("([^"]*)"\)/g),
    (m) => m[1],
  );
  expect(cells).toEqual(Array(6).fill("<~ ~ ~ ~ ~ ~ ~ ~>"));
  await expect(page.getByTestId("check")).toBeDisabled();
});

test("a cold two-step can use the recording tempo and the learner's own instrument", async ({ page }) => {
  await seed(page, "ladder L5");
  await api(page, "PUT", "/voice/quiet", { quiet: false, scope: "today" });
  await open(page, "Rowan Steps");
  await expect(page.getByTestId("study-start")).toContainText("The recording sets the tempo");
  const play = page.getByTestId("transport-play");
  await play.click();
  await audible(page);
  await play.click();
  const code =
    'melody: n("<[0@2 2 4] [3 2 0@2] [~ -1 0 1] [2 ~] [0@2 2 4] [5 4 3@2] [~ 2 1 -1] [0 ~]>").scale("E4:minor").s("marimba")';
  await write(page, `setcpm("88/2")\n${code}`);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("pattern-draft")).toContainText("Saved v1 · Check didn’t run");
  await write(page, code);
  await page.getByTestId("check").click();
  const phrases = page.getByTestId("phrase-map").locator("button");
  await expect(phrases.nth(0)).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId("pattern-draft")).toContainText("Checked v2");
  await expect(editor(page)).not.toContainText("setcpm");
  const difference = page.getByTestId("hear-difference");
  await expect(difference).toContainText("bar 3");
  const pair = page.getByTestId("hear-both");
  await pair.getByRole("button", { name: "Compare on one sound" }).click();
  await audible(page);
  await expect(pair).toContainText("Your draft");
  await page.getByTestId("practice-bars").getByRole("button", { name: "Loop bar 3" }).click();
  await audible(page);
  await expect(page.getByTestId("check-lines")).toHaveCount(0);
  const control = page.getByTestId("practice-bar-control");
  await control.getByRole("button", { name: "Hear my draft" }).click();
  await expect(control.getByRole("button", { name: "Hear source" })).toBeVisible();
  await control.getByRole("button", { name: /Stop|Finish/ }).click();
  await page.getByTestId("check").click();
  await expect(phrases.nth(1)).toHaveAttribute("data-status", "passed");
  await expect(difference).toContainText("bar 6");
  await page.reload();
  const back = page.getByTestId("resume-check");
  await expect(back).toContainText("Last check · bar 6");
  await expect(back.getByTestId("check-lines")).toHaveCount(0);
  await back.getByRole("button", { name: "Compare on one sound" }).click();
  await audible(page);
  await page.getByTestId("hear-both").getByRole("button", { name: "Stop comparison" }).click();
  const card = page.getByTestId("transcription-variation");
  await card.getByLabel("Add a three-step goal for this sketch").check();
  await card.getByRole("button", { name: "Write in Studio" }).click();
  const goal = page.getByTestId("sketch-goal");
  const source = page.getByTestId("variation-source");
  await expect(goal).toContainText("Sing the opening phrase");
  await expect(source).toContainText("sing your own reply first");
  await api(page, "PUT", "/voice/quiet", { quiet: true, scope: "today" });
  await page.reload();
  await expect(goal).toContainText("Trace the opening phrase");
  await expect(source).toContainText("tap the rhythm of your own reply first");
  await expect(editor(page)).toContainText("marimba");
  await api(page, "PUT", "/voice/quiet", { quiet: false, scope: "today" });
  await page.reload();
  await expect(goal).toContainText("Sing the opening phrase");
  await expect(source).toContainText("sing your own reply first");
});

test("a minor blues can be charted entirely by ear with the visible controls", async ({ page }) => {
  await seed(page, "ladder L6");
  await open(page, "Matchbox");
  await write(page, 'bass: note("<d2 g2 d2 d2 g2 g2 d2 d2 bb1 a1 d2 a1>")');
  await page.getByTestId("check").click();
  await page.getByRole("button", { name: "Add empty chart" }).click();
  const chart = page.getByTestId("changes-chart");
  const help = chart.getByTestId("chord-examples");
  const before = await editor(page).textContent();
  await help.locator("summary").click();
  await help.getByRole("button", { name: "C7 then Cm7" }).click();
  await audible(page);
  await expect(help.getByRole("status")).toHaveText("Playing Cm7");
  await audible(page);
  await help.locator("summary").click();
  await expect(editor(page)).toHaveText(before ?? "");
  const changes = "Dm7 Gm7 Dm7 Dm7 Gm7 Gm7 Dm7 Dm7 Bb7 A7 Dm7 A7";
  for (const [i, symbol] of changes.split(" ").entries()) {
    const quality = symbol.includes("m") ? "m7" : "7";
    await chart.getByRole("radio", { name: quality, exact: true }).click();
    const cell = chart.getByRole("group", { name: `Chords for bar ${i + 1}`, exact: true });
    await cell.locator(`button[data-chord="${symbol}"]`).click();
  }
  await expect(editor(page)).toContainText(changes);
  await page.getByTestId("check").click();
  await expect(page.getByTestId("verdict")).toContainText("100%");
  await expect(page.getByTestId("study-source")).toHaveCount(0);
});

test("uneven phrases stay the right length in a blank standard and its linked returns", async ({ page }) => {
  await seed(page, "ladder L8");
  await open(page, "Turnstile");
  const button = page.getByTestId("transport-play");
  await button.click();
  await audible(page);
  await button.click();
  for (const bar of [5, 13, 21, 29])
    await page.locator(`[data-testid="form-line"][data-bar="${bar}"]`).click();
  for (const [i, name] of [..."ABCBA"].entries()) await page.getByTestId("form-name").nth(i).fill(name);
  await page.getByTestId("check").click();
  await page.getByTestId("write-skeleton").click();
  const cells = Array.from(
    ((await editor(page).textContent()) ?? "").matchAll(/\bn(?:ote)?\("([^"]*)"\)/g),
    (m) => m[1],
  );
  expect(cells.filter((c) => c === "<~ ~ ~ ~>")).toHaveLength(3);
  expect(cells.filter((c) => c === "<~ ~ ~ ~ ~ ~ ~ ~>")).toHaveLength(6);
  for (const layer of ["bass", "chords", "mel"]) {
    await expect(editor(page)).toContainText(
      `${layer}: arrange([4, ${layer}A], [8, ${layer}B], [8, ${layer}C], [8, ${layer}B], [4, ${layer}A])`,
    );
  }
  await expect(page.getByTestId("study-source")).toHaveCount(0);
});

// Start from Turnstile's uneven form. Locked sections can be heard while the
// learner works on bar 1, but choosing an ending must never rewrite the opening.
const phrases = (page: Page) => page.getByTestId("phrase-map").getByRole("button");
const split = (page: Page) => page.getByTestId("split-section");

async function mappedTurnstile(page: Page) {
  await seed(page, "ladder L8");
  await open(page, "Turnstile");
  const play = page.getByTestId("transport-play");
  await play.click();
  await audible(page);
  await play.click();
  for (const bar of [5, 13, 21, 29])
    await page.locator(`[data-testid="form-line"][data-bar="${bar}"]`).click();
  for (const [i, label] of [..."ABCBA"].entries()) await page.getByTestId("form-name").nth(i).fill(label);
  await page.getByTestId("check").click();
  await page.getByTestId("write-skeleton").click();
  await expect(editor(page)).toContainText("[4, melA])");
  await expect(phrases(page).last()).toHaveAttribute("data-status", "locked");
  await expect(split(page)).toBeEnabled();
}

test("looping a locked return never splits the opening", async ({ page }) => {
  await mappedTurnstile(page);
  const last = phrases(page).last();
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await expect(phrases(page).first()).toHaveAttribute("aria-current", "step");
  await expect(split(page)).toBeDisabled();
  await expect(editor(page)).not.toContainText("bassA2");
  await last.click();
  await expect(split(page)).toBeEnabled();
});

test("separating the last A follows Undo, Redo and the checked version, without changing the source", async ({
  page,
}) => {
  await mappedTurnstile(page);
  const em = editor(page);
  const section = phrases(page).last();
  // Use the ordinary guided path for the first four sections. We are testing
  // a learner's independent final phrase, without requiring four passing takes.
  for (let i = 0; i < 4; i++) {
    await page.getByTestId("reveal").click();
    await page.getByTestId("reveal-confirm").click();
    await expect(phrases(page).nth(i)).toHaveAttribute("data-status", "revealed");
  }
  await expect(section).toHaveAttribute("aria-current", "step");
  await section.click();
  await expect(section).toHaveAttribute("aria-pressed", "true");
  const source = (await em.locator(".cm-line").allTextContents()).join("\n");
  const first = 'const bassA = n("<0 2 4 0>")';
  await write(page, source.replace('const bassA = n("<~ ~ ~ ~>")', first));
  await expect(em).toContainText(first);
  await split(page).click();
  const linked = () => expect(section).toHaveAccessibleName(/^Section 5 \(A\), bars 29–32/);
  const separate = () => expect(section).toHaveAccessibleName(/^Section 5 \(A2\), bars 29–32/);
  await separate();
  await expect(phrases(page).first()).toHaveAccessibleName(/^Section 1 \(A\), bars 1–4/);
  for (const layer of ["bass", "chords", "mel"])
    await expect(em).toContainText(
      `${layer}: arrange([4, ${layer}A], [8, ${layer}B], [8, ${layer}C], [8, ${layer}B], [4, ${layer}A2])`,
    );
  await em.focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(em).not.toContainText("bassA2");
  await expect(em).toContainText(first);
  await linked();
  await expect(split(page)).toBeEnabled();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await separate();
  const separated = (await em.locator(".cm-line").allTextContents()).join("\n");
  const last = 'const bassA2 = n("<0 2 4 -1>")';
  await write(page, separated.replace('const bassA2 = n("<0 2 4 0>")', last));
  await expect(em).toContainText(first);
  await expect(em).toContainText(last);
  await page.reload();
  await separate();
  await expect(em).toContainText(first);
  await expect(em).toContainText(last);

  const id = new URL(page.url()).pathname.split("/").pop();
  const detail = async () =>
    (
      await api<{
        regions: { kind: string; label: string }[];
        versions: { code: string }[];
      }>(page, "GET", `/transcriptions/${id}`)
    ).body;
  // Check saves a version even when the learner still needs another try.
  await page.getByTestId("check").click();
  await expect.poll(async () => (await detail()).versions.at(-1)?.code).toContain(last);
  expect((await detail()).regions.filter((r) => r.kind === "section").map((r) => r.label)).toEqual([
    ..."ABCBA",
  ]);
  // A fresh tab only has the checked version. The browser's scratch text
  // and a second attempt at working out the form must not be required.
  const next = await page.context().newPage();
  try {
    await next.routeWebSocket(/.*/, () => {});
    await next.goto(page.url());
    await expect(editor(next)).toContainText(first);
    await expect(editor(next)).toContainText(last);
    await expect(phrases(next).last()).toHaveAccessibleName(/^Section 5 \(A2\), bars 29–32/);
    await expect(phrases(next).first()).toHaveAccessibleName(/^Section 1 \(A\), bars 1–4/);
  } finally {
    await next.close();
  }
});
