import { expect, test } from "bun:test";
import type { MeterId } from "@oak/content-kit";
import { eventsToAudioPlan } from "@oak/drills";
import { evaluateForGrading } from "@oak/grader";
import { loadLessons } from "../../../content/lib/load.bun.ts";
import { authoredEvents } from "./authored-audio.ts";
import { earAfterPlan } from "./ear-after.ts";
import { comparisonCards, partsOf } from "./model.ts";

const lessons = (await loadLessons()).lessons;

async function hear(code: string, bars: number, meter: MeterId) {
  const result = await evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter });
  if (!result.ok) throw Error(result.error.message);
  return eventsToAudioPlan(authoredEvents(result), result.cps, { bars, authoredControls: true });
}

async function stimulus(lesson: string, step: string) {
  const def = lessons.find((x) => x.def.id === lesson)?.def;
  const ex = def?.steps.find((s) => s.id === step)?.exercise;
  if (!def || ex?.kind !== "identify" || ex.stimulus.src !== "code") throw Error(lesson);
  return hear(ex.stimulus.code, ex.stimulus.bars, ex.meter ?? def.meter);
}

test("swing keeps the delayed hats, sample choice and chord together with the intended gain", async () => {
  const plan = await hear(
    `setcpm(30)
hats: s("hh:2*8").bank("RolandTR808").gain(.5).velocity(.7).postgain(.5).swingBy(1/3, 4)
keys: note("[c4,e4,g4] ~").s("rhodes").lpf(600)`,
    1,
    "4/4",
  );
  const hats = plan.events.filter((e) => e.value.s === "hh");
  expect(hats.map((e) => e.at)).toEqual([0, 1 / 3, 1 / 2, 5 / 6, 1, 4 / 3, 3 / 2, 11 / 6]);
  expect(hats[1]).toMatchObject({
    dur: 0.25,
    value: { s: "hh", bank: "RolandTR808", n: 2, gain: 0.5, velocity: 0.7, postgain: 0.5 },
  });
  const keys = plan.events.filter((e) => e.value.s === "rhodes");
  expect(keys.map((e) => [e.at, e.dur, e.value.note, e.value.cutoff])).toEqual([
    [0, 1, 60, 600],
    [0, 1, 64, 600],
    [0, 1, 67, 600],
  ]);
});

test("each pass of One note raised plays natural then harmonic minor and the augmented chord", async () => {
  const ex = lessons.find((x) => x.def.id === "U10.L06")?.def.steps.find((s) => s.id === "S3")?.example;
  if (!ex) throw Error("missing the scale comparison");
  const plan = await hear(ex.code, ex.bars * 2, "4/4");
  const tune = plan.events.filter((e) => e.value.s === "piano");
  expect(tune.filter((_, i) => i % 8 === 6).map((e) => e.value.note)).toEqual([67, 68, 67, 68]);
  const chords = plan.events.filter((e) => e.value.s === "rhodes");
  expect(chords.map((e) => e.value.note)).toEqual([48, 52, 56, 48, 52, 56]);
});

test("the funk backing keeps soft snare and hat strokes on their own velocity layers", async () => {
  const ex = lessons.find((x) => x.def.id === "R1.L03")?.def.steps.find((s) => s.id === "S2")?.exercise;
  if (ex?.kind !== "tap" || ex.stimulus.src !== "code") throw Error("missing the funk groove");
  const plan = await hear(ex.stimulus.code, 1, "4/4");
  const snare = plan.events.filter((e) => e.value.s === "sd");
  expect(snare.map((e) => e.value.velocity)).toEqual([1, 0.3, 0.3, 0.3, 1, 0.3]);
  expect(snare.every((e) => e.value.gain === 0.8)).toBe(true);
  const hats = plan.events.filter((e) => e.value.s === "hh");
  expect(hats.slice(0, 4).map((e) => e.value.velocity)).toEqual([1, 0.5, 0.8, 0.5]);
  expect(hats.every((e) => e.value.gain === 0.5)).toBe(true);
  expect((await hear('lead: note(63.25).s("sine")', 1, "4/4")).events[0]?.value.note).toBe(63.25);
});

test("the ending gets quieter all the way to the last hat in the fade", async () => {
  const plan = await stimulus("U09.L06", "S6");
  const hats = plan.events.filter((e) => e.value.s === "hh");
  expect(hats).toHaveLength(64);
  const levels = hats.slice(-5).map((e) => Number(e.value.gain));
  expect(levels[4]).toBeCloseTo(0.0125, 5);
  expect(levels.every((v, i) => !i || v < Number(levels[i - 1]))).toBe(true);
});

test("the riff changes bit depth in the intended bars and FM retains its non-integer ratio", async () => {
  const guided = await stimulus("A1.L05", "S5");
  const notes = guided.events.filter((e) => e.value.s === "square").map((e) => e.value);
  expect(notes.map((v) => v.note)).toEqual([67, 64, 60, 67, 64, 60]);
  expect(notes.map((v) => v.crush)).toEqual([16, 16, 16, 4, 4, 4]);
  const blind = await stimulus("A1.L05", "S6");
  const riff = blind.events.filter((e) => e.value.s === "square");
  expect(riff.length).toBe(24);
  expect(riff.every((e) => e.value.crush === (e.at < blind.durationSec / 2 ? 16 : 4))).toBe(true);
  expect(riff.every((e) => e.value.delay === 0.4 && e.value.orbit === 2)).toBe(true);
  const bell = (await stimulus("A1.L07", "S6")).events.find((e) => e.value.s === "sine");
  expect(bell?.value).toMatchObject({ fmi: 3, fmh: 3.5, decay: 0.4, sustain: 0 });
});

test("each authored comparison has distinct sounding performances of equal duration", async () => {
  let pairs = 0;
  for (const { def } of lessons)
    for (const step of def.steps) {
      if (!step.exercise) continue;
      for (const ex of partsOf(step.exercise)) {
        if (
          ex.kind !== "identify" ||
          ex.answer.ui !== "choice" ||
          ex.answer.layout !== "audio-cards" ||
          ex.stimulus.src !== "code"
        )
          continue;
        const variants = new Set<string>();
        const duration = new Set<number>();
        for (const option of ex.answer.options) {
          if (!option.audio || !option.audioBars) throw Error(def.id);
          const plan = await hear(option.audio, option.audioBars, ex.meter ?? def.meter);
          duration.add(plan.durationSec);
          const audible = plan.events.filter((e) => e.dur > 0 && Number(e.value.gain) > 0);
          expect(audible.length).toBeGreaterThan(0);
          variants.add(JSON.stringify(audible.map((e) => JSON.stringify(e)).sort()));
        }
        expect({ id: def.id, versions: variants.size, lengths: duration.size }).toEqual({
          id: def.id,
          versions: ex.answer.options.length,
          lengths: 1,
        });
        pairs++;
      }
    }
  expect(pairs).toBeGreaterThan(45);
}, 15000);

test("post-answer solos play the changing line and preserve separate reference phrases", async () => {
  let explicit = 0;
  for (const { def } of lessons)
    for (const step of def.steps) {
      if (!step.exercise) continue;
      for (const ex of partsOf(step.exercise)) {
        if (ex.kind !== "identify" || ex.stimulus.src !== "code") continue;
        const cards = comparisonCards(ex, "review");
        if (!ex.reviewPart && !cards) continue;
        if (ex.reviewPart) explicit++;
        if (def.id === "U06.L06" && ex.id === "the-swerve") {
          expect(comparisonCards(ex)).toBeNull();
          expect(cards).toHaveLength(2);
        }
        const meter = ex.meter ?? def.meter;
        const solos: string[] = [];
        for (const clip of cards?.map((c) => c.stimulus) ?? [ex.stimulus]) {
          const result = await evaluateForGrading(clip.code, {
            mode: "lesson",
            bars: clip.bars,
            lint: null,
            meter,
          });
          if (!result.ok) throw Error(result.error.message);
          const plan = earAfterPlan(
            { ...ex, stimulus: clip },
            { trial: null, tracks: result.tracks, trialAlone: false },
          );
          const alone = plan?.alone;
          if (alone?.from !== "code") continue;
          const part = eventsToAudioPlan(
            authoredEvents(result).filter((e) => alone.tracks.includes(e.track)),
            result.cps,
            {
              bars: clip.bars,
              authoredControls: true,
            },
          );
          const sounding = part.events.filter((e) => e.dur > 0 && Number(e.value.gain) > 0);
          expect(sounding.length).toBeGreaterThan(0);
          solos.push(JSON.stringify(sounding.map((e) => JSON.stringify(e)).sort()));
        }
        // A noise bed added to just one card has only one sound to isolate.
        if (ex.reviewPart)
          expect({ id: ex.id, audible: solos.length > 0 }).toEqual({ id: ex.id, audible: true });
        expect({ id: ex.id, variants: new Set(solos).size }).toEqual({ id: ex.id, variants: solos.length });
      }
    }
  expect(explicit).toBeGreaterThan(25);
}, 15000);
