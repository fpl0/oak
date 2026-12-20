import { expect, test } from "@playwright/test";

test("the cadence clears before an in-key pair and a melodic interval leaves only its second note", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/src/answers/dev/gallery.html?state=idle&pin=1");
  const readings = await page.evaluate(async () => {
    const sound = "/src/lib/oak.ts";
    const audio = "/src/lesson/audio.ts";
    const generators = "/src/lesson/grading.ts";
    const { getOak }: typeof import("../../lib/oak.ts") = await import(sound);
    const { playStimulus }: typeof import("../../lesson/audio.ts") = await import(audio);
    const { familyTrial, NEUTRAL_PROFILE }: typeof import("../../lesson/grading.ts") = await import(
      generators
    );
    const oak = await getOak();
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 32768;
    oak.master.analyser.connect(meter);
    const time = new Float32Array(meter.fftSize);
    // Measure a fundamental on the actual master output with a Hann window.
    const read = async (position: number, midis: number[]) => {
      const rate = oak.ctx.sampleRate;
      const n = Math.round(0.17 * rate);
      while (oak.ctx.currentTime < position + 0.19) await new Promise((resolve) => setTimeout(resolve, 10));
      meter.getFloatTimeDomainData(time);
      const from = time.length - Math.round((oak.ctx.currentTime - position) * rate);
      if (from < 0 || from + n > time.length) throw new Error("Missing audio window");
      return midis.map((midi) => {
        const step = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / rate;
        let a = 0;
        let b = 0;
        for (let i = 0; i < n; i++) {
          const x = (time[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
          a += x * Math.cos(i * step);
          b += x * Math.sin(i * step);
        }
        return (4 * Math.hypot(a, b)) / n;
      });
    };
    const pair = familyTrial("fam.int.in-key", 5, "i5", 6689, NEUTRAL_PROFILE);
    const targets = pair.params.midis as number[];
    const cue = pair.events.filter((e) => e.track === "chords" && e.onset[0] / e.onset[1] > 0.6);
    const bass = Math.min(...cue.map((e) => Number(e.midi)));
    if (!(bass < Math.min(...targets) - 8)) throw new Error("Need a distinct low cue");
    const call = await playStimulus({ trial: pair, bars: 2, key: null, meter: "4/4" });
    const before = await read(call.startAt - 0.42, [bass]);
    const after = await read(call.startAt + 0.1, [bass, ...targets]);
    await call.done;
    const solo = await playStimulus({
      trial: pair,
      bars: 2,
      key: null,
      meter: "4/4",
      span: { fromBar: 0, bars: 1 },
    });
    const control = await read(solo.startAt + 0.1, [bass, ...targets]);
    await solo.done;
    const line = familyTrial("fam.int.isolated", 1, "P5", 6655, NEUTRAL_PROFILE);
    const notes = line.events.map((e) => Number(e.midi));
    const melody = await playStimulus({ trial: line, bars: 1, key: null, meter: "2/4" });
    const first = await read(melody.startAt + 0.1, notes);
    const second = await read(melody.startAt + 0.5 / line.cps + 0.1, notes);
    await melody.done;
    meter.disconnect();
    return { before, after, first, second, control };
  });
  const { before, after, first, second, control } = readings;
  expect(before[0]).toBeGreaterThan(0.001);
  expect(after.slice(1)).toHaveLength(2);
  expect(Math.min(...after.slice(1))).toBeGreaterThan(0.001);
  expect(first[0]).toBeGreaterThan(0.001);
  expect(second[1]).toBeGreaterThan(0.001);
  // The target samples themselves have a little energy at the bass frequency.
  // Compare to an identical pair played without its cadence on the same adapter.
  expect(Math.abs(Number(after[0]) - Number(control[0]))).toBeLessThan(Number(before[0]) / 100);
  for (const i of [1, 2]) {
    expect(Math.abs(Number(after[i]) - Number(control[i]))).toBeLessThan(Number(control[i]) * 0.05);
  }
  expect(second[0]).toBeLessThan(Number(first[0]) / 100);
});

test("practice labels the pair and both lines after a wide leap, then clears the guide", async ({ page }) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    Object.assign(window, {
      __oakDrillOpenAll: true,
      __oakDrillForce: { 0: { level: 4, category: "i7" } },
    });
  });
  await page.goto("/practice/fam.int.in-key");
  await page.getByRole("spinbutton", { name: "Start at level" }).fill("4", { timeout: 45000 });
  await page.getByTestId("start-set").click();
  const result = page.getByTestId("interval-description");
  const stage = page.getByTestId("stage-text");
  const listen = page.getByRole("button", { name: /Hear the pair, then each down to do/ });
  await expect(stage).toContainText("Your turn", { timeout: 55000 });
  await expect(result).toHaveCount(0);
  await expect(listen).toHaveCount(0);
  await page.keyboard.press("2");
  await page.keyboard.press("2");
  await expect(result).toContainText("a 7th lower");
  await expect(listen).toBeVisible();
  await page.keyboard.press("a");
  for (const phase of ["The pair", "First note", "Second note"]) {
    await page.waitForFunction(
      (label) => document.querySelector('[data-testid="stage-text"]')?.textContent === label,
      phase,
      { timeout: 8500 },
    );
  }
  await page.getByTestId("next-trial").click();
  await expect(result).toHaveCount(0);
  await expect(stage).not.toContainText("Second note");
});
