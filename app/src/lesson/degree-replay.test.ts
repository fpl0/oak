import { expect, test } from "bun:test";
import { type Answer, type Degree, type Exercise, rotatesListening, type Trial } from "@oak/api";
import { type AudioPlan, eventsToAudioPlan } from "@oak/drills";
import { evaluateForGrading, normalize } from "@oak/grader";
import { degreeSemitones, pcOf } from "@oak/theory";
import U0302 from "../../../content/core/U03/L02/lesson.ts";
import U0310 from "../../../content/core/U03/L10/lesson.ts";
import U0805 from "../../../content/core/U08/L05/lesson.ts";
import U1004 from "../../../content/core/U10/L04/lesson.ts";
import U1501 from "../../../content/core/U15/L01/lesson.ts";
import U1505 from "../../../content/core/U15/L05/lesson.ts";
import { earAfterAnswer } from "../drills/listen.ts";
import { keyOfTrial } from "../drills/plans.ts";
import { degreeReplay } from "./degree-replay.ts";
import { familyTrial, NEUTRAL_PROFILE, openCategories, stimulusTrial } from "./grading.ts";
import { withTrialOptions } from "./model.ts";
import { extraReplays, recordTargetPlay } from "./replays.ts";

const notes = (plan: AudioPlan) => plan.events.map((e) => Number(e.value.note));
const shape = (plan: AudioPlan) => plan.events.map((e) => ({ ...e, value: { ...e.value, note: null } }));
const wrong = (ds: Degree[]): Degree[] => ds.map((d) => (d === "1" ? "2" : "1"));
function submitted(t: Trial, answer: Degree[]) {
  const target = earAfterAnswer(t).alone?.plan,
    key = keyOfTrial(t);
  if (!target || !key) throw Error(t.family);
  const options = { bass: t.family === "fam.har.bass" };
  const source = structuredClone(target);
  const pair = degreeReplay(target, key, answer, options);
  if (!pair) throw Error(JSON.stringify([t.family, t.expected, answer, notes(target)]));
  expect(shape(pair.yours)).toEqual(shape(target));
  expect(pair.yours.preload).toEqual(target.preload);
  expect(pair.yours.durationSec).toBe(target.durationSec);
  expect(notes(pair.yours).map((n) => (n - pcOf(key.tonic) + 12) % 12)).toEqual(answer.map(degreeSemitones));
  const firstHalf = pair.yours.events.map((e) =>
    pair.yours.events.length === 1 && e.value.release === undefined
      ? { ...e, value: { ...e.value, release: 0.06 } }
      : e,
  );
  expect(pair.compare.events.slice(0, answer.length)).toEqual(firstHalf);
  expect(pair.compare.events.slice(answer.length)).toEqual(
    target.events.map((e) => ({ ...e, at: e.at + pair.targetAt })),
  );
  expect(pair.targetAt).toBeGreaterThan(target.durationSec);
  expect(target).toEqual(source);
  expect(degreeReplay(target, key, (t.expected as Answer).degrees ?? [], options)).toBeNull();
  return { pair, target };
}
test("a single degree comparison leaves the standalone and target samples untouched", () => {
  for (const shape of [{}, { release: 0.26 }]) {
    const target: AudioPlan = {
      events: [{ at: 0, dur: 1.2, value: { s: "piano", note: 64, ...shape } }],
      durationSec: 1.4,
      preload: ["piano"],
    };
    const pair = degreeReplay(target, { tonic: "C", mode: "major" }, ["4"]);
    expect(pair?.compare.events[0]?.value.release).toBe(shape.release ?? 0.06);
    expect(pair?.yours.events[0]?.value.release).toBe(shape.release);
    expect(pair?.compare.events[1]?.value.release).toBe(shape.release);
    expect(target.events[0]?.value.release).toBe(shape.release);
  }
});
test("a stepwise tune a degree high keeps the actual rhythm, sound and register of the fresh draw", () => {
  const ex = U0310.steps.find((s) => s.id === "S2")?.exercise;
  if (ex?.kind !== "dictation" || ex.stimulus.src !== "generator") throw Error("missing tune");
  expect(rotatesListening(ex)).toBeTrue();
  const lengths = new Set<number>(),
    keys = new Set<string>();
  const categories = openCategories(ex.stimulus.family, U0310.id, () => true);
  for (let n = 0; n < 40; n++) {
    const t = stimulusTrial(ex, U0310.id, n, NEUTRAL_PROFILE, categories);
    if (!t) throw Error(ex.id);
    const ds = (t.expected as Answer).degrees ?? [];
    const delta = ds.includes("5") ? -1 : 1;
    const value = ds.map((d) => String(Number(d) + delta) as Degree);
    const { pair, target } = submitted(t, value);
    expect(notes(pair.yours)).toEqual(
      notes(target).map((m, i) => m - degreeSemitones(ds[i] as Degree) + degreeSemitones(value[i] as Degree)),
    );
    lengths.add(ds.length);
    keys.add(keyOfTrial(t)?.tonic ?? "");
  }
  expect(lengths).toEqual(new Set([3, 4]));
  expect(keys.size).toBeGreaterThan(1);
});

test("the way home starts on the actual single target and ends on the tonic in every register", () => {
  const heard = new Set<number>();
  for (let i = 0; i < 84; i++) {
    const trial = familyTrial("fam.deg.fet-major", 3, null, 245 + i, NEUTRAL_PROFILE);
    const { alone, resolve } = earAfterAnswer(trial);
    const key = keyOfTrial(trial);
    if (!resolve || !alone || !key) throw Error("missing the way home");
    const path = notes(resolve.plan);
    expect(path[0]).toBe(notes(alone.plan)[0]);
    expect(Number(path.at(-1)) % 12).toBe(pcOf(key.tonic));
    for (let j = 1; j < path.length; j++)
      expect([1, 2]).toContain(Math.abs(Number(path[j]) - Number(path[j - 1])));
    heard.add((Number(path[0]) + 12 - pcOf(key.tonic)) % 12);
  }
  expect(heard.size).toBe(7);
  const pair = familyTrial("fam.int.in-key", 1, null, 322, NEUTRAL_PROFILE);
  expect(earAfterAnswer(pair).resolve).toBeUndefined();
});

test("major, minor, chromatic and paired degrees replay the selected pitches, including simultaneous intervals", () => {
  for (const [family, level] of [
    ["fam.deg.fet-major", 3],
    ["fam.deg.fet-minor", 1],
    ["fam.deg.fet-chromatic", 1],
    ["fam.int.in-key", 1],
    ["fam.int.in-key", 3],
    ["fam.int.in-key", 5],
  ] as const) {
    for (let i = 0; i < 10; i++) {
      const t = familyTrial(family, level, null, 3442 + i, NEUTRAL_PROFILE);
      const { pair } = submitted(t, wrong((t.expected as Answer).degrees ?? []));
      if (level === 5)
        expect(notes(pair.yours)[0] as number).toBeLessThanOrEqual(notes(pair.yours)[1] as number);
    }
  }
});

test("four and eight bass slots cover every sounding root, approach, fifth and octave in U08 and U10", () => {
  for (const u of [U0805, U1004]) {
    const ex = u.steps.find((s) => s.id === (u === U0805 ? "S3" : "S6"))?.exercise;
    if (ex?.kind !== "identify" || ex.answer.ui !== "degree-pad" || ex.stimulus.src !== "generator")
      throw Error(u.id);
    const lengths = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const t = stimulusTrial(
        ex,
        u.id,
        i,
        NEUTRAL_PROFILE,
        openCategories(ex.stimulus.family, u.id, () => true),
      );
      if (!t) throw Error(u.id);
      const ds = (t.expected as Answer).degrees ?? [];
      const pad = withTrialOptions(ex.answer, t);
      if (pad?.ui !== "degree-pad") throw Error(u.id);
      expect(pad.sequenceLen).toBe(ds.length);
      expect(ds.every((d) => pad.set.includes(d))).toBeTrue();
      const { target } = submitted(t, wrong(ds));
      expect(notes(target)).toEqual(t.events.filter((e) => e.track === "bass").map((e) => Number(e.midi)));
      lengths.add(ds.length);
    }
    expect(lengths).toEqual(new Set([4, 8]));
    expect(ex.prompt).toMatch(u === U0805 ? /eight/i : /four/i);
  }
});

test("a repeated bass root uses both hits, without taking notes from the accompaniment", async () => {
  const ex = U1505.steps.find((s) => s.id === "S6")?.exercise;
  if (ex?.kind !== "identify" || ex.stimulus.src !== "code" || !U1505.key) throw Error("chain");
  const { code, bars } = ex.stimulus;
  const evaluation = await evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter: "4/4" });
  if (!evaluation.ok) throw Error(evaluation.error.message);
  const source = normalize(evaluation, { meter: "4/4", key: U1505.key });
  const bass = eventsToAudioPlan(
    source.all.filter((e) => e.track === "bass"),
    source.cps,
    { bars },
  );
  const answer = ex.correct.degrees ?? [];
  expect(degreeReplay(bass, U1505.key, answer, { bass: true })).toBeNull();
  const pair = degreeReplay(bass, U1505.key, ["1", "3", "6", "4", "5", "1"], { bass: true });
  if (!pair) throw Error("wrong fourth bar");
  expect(notes(pair.yours).slice(6, 8)).toEqual([41, 41]);
  expect(notes(pair.yours).slice(8)).toEqual(notes(bass).slice(8));
  expect(degreeReplay(bass, U1505.key, answer.slice(0, 5), { bass: true })).toBeNull();
  expect(degreeReplay(bass, U1505.key, [], { bass: true })).toBeNull();
  expect(degreeReplay(bass, U1505.key, wrong(answer))).toBeNull();
});

test("a comparison spends one target play when the target starts. Each part keeps its own allowance", () => {
  const ex = U1501.steps.find((s) => s.id === "S5")?.exercise;
  if (ex?.kind !== "all" || !rotatesListening(ex)) throw Error("grouped ear exercise");
  const counters = ex.parts.map(() => ({ tapStart: null, plays: 0 }));
  const first = counters[0],
    item: Exercise | undefined = ex.parts[0];
  if (!first || !item || item.kind !== "identify") throw Error("first");
  const seen: number[] = [];
  const rt = Object.assign(first, { onPlaysChange: (n: number) => seen.push(n) });
  for (let i = 0; i < item.cue.replays + 1; i++) recordTargetPlay(rt);
  expect(extraReplays(ex, counters)).toBe(0);
  recordTargetPlay(rt);
  expect(extraReplays(ex, counters)).toBe(1);
  expect(extraReplays(item, rt)).toBe(1);
  expect(seen.at(-1)).toBe(item.cue.replays + 2);
  expect(rotatesListening(U0302.steps[0]?.exercise)).toBeFalse();
});
