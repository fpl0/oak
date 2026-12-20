import { expect, type Page, test } from "@playwright/test";
import { api, seed } from "./support.ts";

async function open(page: Page, level: 6 | 8, title: string) {
  await page.routeWebSocket(/.*/, () => {});
  await seed(page, `ladder L${level}`);
  await api(page, "PUT", "/voice/quiet", { quiet: true, scope: "today" });
  await page.goto("/transcribe");
  const row = page.getByTestId("song-picker").getByTestId("song-row").filter({ hasText: title });
  await row.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByTestId("transport-play")).toBeEnabled({ timeout: 30000 });
  await expect(page.getByTestId("chord-colour")).toHaveCount(0);
}

// Measure only the isolated note that reaches the learner's speakers.
async function pitch(page: Page) {
  return page.evaluate(() => {
    const analyser = (globalThis as { __oakStrudel?: { master: { analyser: AnalyserNode } } }).__oakStrudel
      ?.master.analyser;
    if (!analyser) throw Error("No sound");
    const wave = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(wave);
    const crossings: number[] = [];
    for (let i = 1; i < wave.length; i++) {
      const a = wave[i - 1] ?? 0,
        b = wave[i] ?? 0;
      if (a <= 0 && b > 0) crossings.push(i - a / (b - a));
    }
    const width = Number(crossings.at(-1)) - Number(crossings[0]);
    return ((crossings.length - 1) * analyser.context.sampleRate) / width;
  });
}

test("a blind colour comparison after charting stays separate from a passed blues and a working draft", async ({
  page,
}) => {
  await open(page, 6, "Last Tram");
  const card = page.getByTestId("chord-colour");
  const button = (name: string) => card.getByRole("button", { name, exact: true });
  const editor = page.locator(".cm-content").first();
  const music =
    'setcpm(104/4)\nbass: note("<c2 f2 c2 c2 f2 f2 c2 c2 g2 f2 c2 g2>").s("ebass")\nchords: chord("<C7 F7 C7 C7 F7 F7 C7 C7 G7 F7 C7 G7>").voicing().s("piano")';
  await editor.click();
  await page.keyboard.insertText(music);
  const check = page.getByTestId("check");
  const stages = page.getByTestId("stages").locator("li");
  await check.click();
  await expect(stages.first()).toHaveAttribute("data-status", "passed");
  await expect(card).toHaveCount(0);
  await check.click();
  await expect(stages.nth(1)).toHaveAttribute("data-status", "passed");
  await button("Try by ear").click();
  const play = button("Play source, A, B");
  await play.click();
  await expect(card).toContainText("Playing · Source");
  await button("Stop").click();
  await expect(button("Choose A")).toHaveCount(0);
  await play.click();
  await expect(card).toContainText("Playing · A");
  await expect(card).toContainText("Playing · B");
  await expect(button("Choose A")).toBeVisible();
  await expect(card).not.toContainText(/bar \d+|[CFG]7|sing |hum /i);
  await button("Choose A").press("Enter");
  await expect(card).toContainText("You tried it in the chord.");
  const first = (await card.textContent())?.match(/matches bar (\d+)/)?.[1];
  expect(first).toBeTruthy();
  await button("Try another bar").press("Enter");
  await expect(play).toBeFocused();
  await expect(card).not.toContainText(/bar \d+|[CFG]7|matches bar/);
  await expect(button("Choose A")).toHaveCount(0);
  await play.click();
  await button("Hear just the thirds").click();
  const pitches: number[] = [];
  for (const name of ["Source", "A", "B"]) {
    await expect(card).toContainText(`Third alone · ${name}`);
    await page.waitForTimeout(330);
    pitches.push(await pitch(page));
  }
  const [ref, a, b] = pitches as [number, number, number];
  expect(ref).toBeGreaterThan(200);
  expect(Math.abs(12 * Math.log2(a / b))).toBeCloseTo(1, 1);
  const matching = Math.abs(a - ref) < Math.abs(b - ref) ? "A" : "B";
  await button(`Choose ${matching}`).click();
  await expect(card).toContainText("You matched it.");
  await expect(card).toContainText("You used the isolated note.");
  await expect(card).not.toContainText(new RegExp(`matches bar ${first} ·`));
  await expect(card).toContainText(/Choice [AB] lowers [A-G] to [A-G]♭, making [CFG]m7/);
  const second = (await card.textContent())?.match(/matches bar (\d+)/)?.[1];
  await button("Hear source, A and B in the band").click();
  for (const stage of ["Source", "A", "B"]) await expect(card).toContainText(`In the band · ${stage}`);
  await button("Bring out the third").click();
  await expect(card).toContainText("Third brought forward · Source");
  await expect(card).toContainText("Third brought forward · A");
  await expect(card).toContainText("Third brought forward · B");
  await button("Retry full chords").click();
  await expect(play).toBeFocused();
  await expect(card).not.toContainText(/matches bar|[CFG]m?7/);
  await expect(button("Choose A")).toHaveCount(0);
  await play.click();
  await button("Choose A").click();
  await expect(card).toContainText(`matches bar ${second} ·`);
  await expect(card).toContainText("You heard the full chords again.");
  await button("Hear source").click();
  await expect(card).toContainText("Playing · Source");
  await button("Close practice").click();
  await expect(card).not.toContainText("Playing");
  await expect(stages.nth(1)).toHaveAttribute("data-status", "passed");
  await expect(page.getByTestId("study-source")).toHaveCount(0);
  expect((await editor.locator(".cm-line").allTextContents()).join("\n")).toBe(music);
});

test("Turnstile offers the four-bar opening alone once its changes have been shown", async ({ page }) => {
  await open(page, 8, "Turnstile");
  const card = page.getByTestId("chord-colour");
  const reveal = async () => {
    await page.getByTestId("reveal").click();
    await page.getByTestId("reveal-confirm").click();
  };
  await reveal();
  await expect(page.getByTestId("write-skeleton")).toBeVisible();
  for (let n = 1; n <= 5; n++) {
    await reveal();
    await expect(page.getByTestId("study-comparison").locator("option")).toHaveCount(n);
    await expect(card).toHaveCount(0);
  }
  await reveal();
  await card.getByRole("button", { name: "Try by ear" }).click();
  await card.getByRole("button", { name: "Play source, A, B" }).click();
  await card.getByRole("button", { name: "Choose B" }).click();
  await expect(card).toContainText(/matches bar [1-4] · (G|Am7|D7)\./);
  await expect(page.getByTestId("study-source")).toHaveCount(0);
  await expect(page.getByTestId("study-comparison").locator("option")).toHaveCount(6);
});
