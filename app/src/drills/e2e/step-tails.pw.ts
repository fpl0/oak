import type { OakStrudel, PlaybackHandle } from "@oak/strudel";
import { expect, test } from "@playwright/test";

type Playback = { at: number; end: number; last: number; done: PlaybackHandle["done"] };
type Probe = { __oakStrudel: OakStrudel; plays: Playback[]; spectrum: () => number[]; peak: () => number };

test("rapid Next after comparing step sizes leaves the next pair clear and idle notes ring naturally", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    (window as Window & { __oakDrillOpenAll?: boolean }).__oakDrillOpenAll = true;
  });
  await page.goto("/practice/fam.pit.steps");
  await page.getByTestId("start-set").click({ timeout: 40_000 });
  const pick = page.getByRole("radio").first();
  await expect(pick).toBeEnabled({ timeout: 40_000 });
  await page.evaluate(async () => {
    const w = globalThis as unknown as Probe;
    const oak = w.__oakStrudel;
    const play = oak.playEvents.bind(oak);
    const comparison = [61, 62, 61, 63] as const;
    const pair = [65, 66] as const;
    await oak.preload({ sounds: [{ s: "piano", notes: [...comparison, ...pair] }] });
    w.plays = [];
    // Fix only the pitches and timbre so a random set cannot reuse the same pitch across the transition.
    // Keep the drill's actual note lengths, envelopes, scheduling, actor cleanup and UI.
    oak.playEvents = (plan, opts) => {
      const notes = plan.events.length === 4 ? comparison : pair;
      const events = plan.events.map((event, i) => ({
        ...event,
        value: { ...event.value, s: "piano", note: notes[i] as number },
      }));
      const h = play({ ...plan, events }, opts);
      w.plays.push({
        at: h.startTime,
        end: h.startTime + plan.durationSec,
        last: h.startTime + (events.at(-1)?.at ?? 0),
        done: h.done,
      });
      return h;
    };
    const meter = oak.ctx.createAnalyser();
    meter.fftSize = 8192;
    oak.master.analyser.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    w.peak = () => {
      meter.getFloatTimeDomainData(samples);
      return samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
    };
    const frequencies = [comparison[3], pair[0]].flatMap((note) => {
      const f = 440 * 2 ** ((note - 69) / 12);
      return [f, 2 * f];
    });
    w.spectrum = () => {
      meter.getFloatTimeDomainData(samples);
      // A Hann window keeps the next note's own spectrum from leaking into the bins we compare.
      return frequencies.map((hz) => {
        let x = 0,
          y = 0;
        for (let i = 0; i < samples.length; i++) {
          const phase = (i * 2 * Math.PI * hz) / oak.ctx.sampleRate;
          const sample = (samples[i] ?? 0) * (0.5 - 0.5 * Math.cos((i * 2 * Math.PI) / samples.length));
          x += sample * Math.cos(phase);
          y += sample * Math.sin(phase);
        }
        return (Math.hypot(x, y) * 4) / samples.length;
      });
    };
  });

  for (const timing of ["during", "immediately after", "idle"]) {
    await pick.click();
    await expect(page.getByTestId("next-trial")).toBeEnabled();
    await page.keyboard.press("a");
    await expect(page.getByTestId("stage-text")).toHaveText("Half step");
    const result = await page.evaluate(async (timing) => {
      const w = globalThis as unknown as Probe;
      const clock = w.__oakStrudel.ctx;
      const until = async (ready: () => boolean) => {
        const deadline = performance.now() + 7000;
        while (!ready()) {
          if (performance.now() > deadline) throw new Error("The trial did not play");
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      };
      const prior = w.plays.at(-1) as Playback;
      await until(() => clock.currentTime >= prior.last + 0.29);
      const during = w.spectrum();
      if (timing !== "during") await prior.done;
      if (timing === "idle") await until(() => clock.currentTime >= prior.end + 0.32);
      const before = w.spectrum();
      const elapsed = clock.currentTime - prior.end;
      document.querySelector<HTMLButtonElement>('[data-testid="next-trial"]')?.click();
      await until(() => w.plays.at(-1) !== prior);
      const next = w.plays.at(-1) as Playback;
      await until(() => clock.currentTime >= next.at + 0.11);
      const peak = w.peak();
      await until(() => clock.currentTime >= next.at + 0.28);
      const after = w.spectrum();
      await next.done;
      return { elapsed, during, before, after, peak };
    }, timing);
    const report = `${timing}: ${JSON.stringify(result)}`;
    const old = (v: number[]) => Math.hypot(...v.slice(0, 2));
    const fresh = Math.hypot(...result.after.slice(2));
    expect.soft(result.peak, report).toBeLessThan(1);
    expect.soft(old(result.during), report).toBeGreaterThan(0.005);
    expect.soft(fresh, report).toBeGreaterThan(0.005);
    // At least 26 dB of separation once the new piano note is established.
    expect.soft(old(result.after), report).toBeLessThan(fresh * 0.05);
    if (timing === "idle") expect.soft(old(result.before), report).toBeGreaterThan(0.001);
  }
});
