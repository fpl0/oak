import type { FamilyId } from "@oak/api";
import type { OakStrudel } from "@oak/strudel";
import { expect, test } from "@playwright/test";
import { DAY, fixturePlan, warmItem } from "../../session/fixtures.ts";

type Probe = { __oakStrudel: OakStrudel; preview: Promise<{ cue: number; pitches: number[] }> };

test("Just listen sounds each sung reference after the chord or starting pitch without starting an assessment", async ({
  page,
}) => {
  const { warmup } = fixturePlan();
  const starts: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().includes("/api/drills/sessions")) starts.push(req.url());
  });
  let familyId = "fam.deg.sing" as FamilyId;
  await page.route(/\/api\/srs\/due(\?.*)?$/, (route) => {
    warmup.items = [warmItem(`${DAY}:w:0`, { kind: "blocked-intro", familyId, cardIds: [familyId] })];
    return route.fulfill({ json: warmup });
  });
  for (const [family, count, copy] of [
    ["fam.deg.sing", 1, /named degree on its own/],
    ["fam.deg.resolve", 2, /whole line/],
    ["fam.int.sing", 1, /up or down/],
    ["fam.mel.echo", 3, /in your head/],
  ] as const) {
    familyId = family as FamilyId;
    await page.goto("/practice/review");
    const preview = page.getByTestId("listen-block");
    await expect(preview.getByTestId("listen-for")).toContainText(copy, { timeout: 40_000 });
    const stop = preview.getByRole("button", { name: "Stop" });
    await stop.click({ timeout: 25_000 });
    await page.evaluate(
      ({ count }) => {
        const probe = globalThis as unknown as Probe;
        const oak = probe.__oakStrudel;
        const play = oak.playEvents.bind(oak);
        const meter = oak.ctx.createAnalyser();
        meter.fftSize = 4096;
        oak.master.analyser.connect(meter);
        const samples = new Float32Array(meter.fftSize);
        // Measure the scheduled note's fundamental or first two overtones in
        // the actual output, rather than relying on a plan or a ringing cue.
        function amplitude(midi: number) {
          meter.getFloatTimeDomainData(samples);
          const f0 = 440 * 2 ** ((midi - 69) / 12);
          return Math.max(
            ...[1, 2, 3].map((h) => {
              const radians = (2 * Math.PI * f0 * h) / oak.ctx.sampleRate;
              let x = 0,
                y = 0;
              for (const [i, sample] of samples.entries()) {
                x += sample * Math.cos(i * radians);
                y += sample * Math.sin(i * radians);
              }
              return (Math.hypot(x, y) * 2) / samples.length;
            }),
          );
        }
        probe.preview = new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error("Missing sung example")), 9000);
          oak.playEvents = (plan, opts) => {
            oak.playEvents = play;
            const h = play(plan, opts);
            const targets = plan.events.slice(-count);
            if (targets[0]?.at === 0) throw new Error("Missing leading cue");
            let cue = 0;
            const pitches = targets.map(() => 0);
            const read = () => {
              const elapsed = oak.ctx.currentTime - h.startTime;
              const start = targets[0]?.at ?? 0;
              if (elapsed > 0 && elapsed < start) cue = Math.max(cue, oak.master.level().rms);
              for (const [i, e] of targets.entries()) {
                if (elapsed >= e.at + 0.14 && elapsed <= e.at + 0.4)
                  pitches[i] = Math.max(pitches[i] ?? 0, amplitude(Number(e.value.note)));
              }
              if (elapsed < (targets.at(-1)?.at ?? 0) + 0.41) return setTimeout(read, 18);
              oak.master.analyser.disconnect(meter);
              clearTimeout(timeout);
              resolve({ cue, pitches });
            };
            read();
            return h;
          };
        });
      },
      { count },
    );
    await page.keyboard.press("r");
    const heard = await page.evaluate(() => (globalThis as unknown as Probe).preview);
    expect(heard.cue).toBeGreaterThan(0.001);
    expect(heard.pitches).toHaveLength(count);
    for (const level of heard.pitches) expect(level).toBeGreaterThan(0.001);
    await stop.click();
  }
  expect(starts).toEqual([]);
});
