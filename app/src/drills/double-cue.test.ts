import { expect, test } from "bun:test";
import { createRegistry, DEFAULT_PROFILE, generateTrial } from "@oak/drills";
import type { SungTarget } from "@oak/pitch";
import { families } from "../../../content/families.ts";
import { readyPrompt } from "./copy.ts";
import { singCuePlan } from "./harmony.ts";
import { auditionPlan } from "./listen.ts";
import { listenFor } from "./listen-for.ts";
import { levelNews } from "./model.ts";
import { presentationPlan, stagingOf, targetMidisOf } from "./plans.ts";
import { quietSingText } from "./wave7.ts";

const registry = createRegistry(families, []);
const low = { ...DEFAULT_PROFILE, comfLow: 42, comfHigh: 58 };
const high = { ...DEFAULT_PROFILE, comfLow: 63, comfHigh: 79 };
const captured = { taps: null, answer: null };

test("a listening break invites silent recall and an echo explains the change of support", () => {
  const family = families.find((f) => f.id === "fam.mel.echo");
  if (!family) throw new Error("Missing echo");
  expect(listenFor(family)).toContain("in your head");
  expect(listenFor(family)).not.toContain("before you sing");
  expect(levelNews(family, 3)).toContain("six notes");
  expect(levelNews(family, 4)).toContain("rhythm");
  for (let level = 1; level <= 6; level++) {
    const trial = draw(family.id, level);
    const count = (trial.params.singTargets as SungTarget[]).length;
    const intro = readyPrompt(trial, false);
    expect(intro).toContain(`${count} notes`);
    expect(intro).toContain(`${Math.round(trial.cps * 240)} BPM`);
    expect(intro).toContain(level === 1 ? "guide" : "by ear");
    expect(intro).toContain("one quiet beat");
  }
});

function draw(id: string, level: number, profile = low, seed = 419) {
  const family = families.find((f) => f.id === id);
  if (!family) throw new Error(id);
  const open = family.levels.slice(0, level).flatMap((l) => l.categories);
  const category = family.levels[level - 1]?.categories[0] ?? open[0];
  if (!category) throw new Error("Missing level");
  return generateTrial(
    registry.family(family.id),
    { index: 0, family: family.id, level, category, seed },
    profile,
    open,
  );
}

for (const id of ["fam.deg.sing", "fam.deg.resolve", "fam.mel.echo"]) {
  test(`${id} opens with one comfortable cadence, then only its prompt and a quiet beat`, () => {
    for (const profile of [low, high]) {
      for (const level of id === "fam.mel.echo" ? [1, 2, 4, 6] : [1, 4]) {
        const trial = draw(id, level, profile);
        const original = structuredClone(trial);
        const targets = trial.params.singTargets as SungTarget[];
        const heard = id === "fam.deg.sing" ? [] : id === "fam.deg.resolve" ? targets.slice(0, 1) : targets;
        const st = stagingOf(trial, profile);
        const play = presentationPlan(st);
        const ref = singCuePlan(trial, profile);
        expect(st.cue).toEqual(ref);
        const beat = ref?.events.find((e) => e.at > 0)?.at as number;
        expect(new Set(ref?.events.map((e) => e.at)).size).toBe(4);
        expect(play.events.length).toBe((ref?.events.length ?? 0) + heard.length);
        expect(st.stimulusAt).toBeCloseTo(6 * beat, 6);
        expect(st.stimulus?.events.map((e) => e.value.note) ?? []).toEqual(heard.map((t) => t.midi));
        if (heard.length === 0) expect(st.stimulus).toBeNull();
        for (const [i, t] of heard.entries()) {
          expect(st.stimulus?.events[i]?.at).toBeCloseTo(t.on, 6);
          expect(st.stimulus?.events[i]?.value.s).toBe(trial.events.find((e) => e.track === "mel")?.s);
        }
        expect(st.responseAt).toBeCloseTo(6 * beat + (heard.length ? (heard.at(-1)?.off ?? 0) + beat : 0), 6);
        expect(st.responseSec).toBeCloseTo(Math.max(...targets.map((t) => t.off)) + 0.6, 6);
        expect(st.endAt).toBeCloseTo(st.responseAt + st.responseSec + 0.3, 6);
        const gateEnd = Math.max(...play.events.map((e) => e.at + e.dur + Number(e.value.release ?? 0)));
        expect(st.responseAt - gateEnd).toBeGreaterThan(0.3);
        expect(auditionPlan(trial, "again", captured, profile)?.events).toEqual(play.events);
        expect(auditionPlan(trial, "cue", captured, profile)).toEqual(ref);
        expect(targetMidisOf(trial)).toEqual(targets.map((t) => t.midi));
        expect(trial).toEqual(original);
      }
    }
  });

  test(`${id} describes the pause before singing, including silent rehearsal`, () => {
    const trial = draw(id, 1);
    expect(readyPrompt(trial, false)).toContain("one quiet beat");
    expect(quietSingText(trial)).toContain("in your head");
    expect(quietSingText(trial)).not.toContain("while it plays");
  });
}

for (const id of ["fam.deg.resolve", "fam.mel.echo"]) {
  test(`${id} keeps the real rhythm and register in Answer and both halves of Compare`, () => {
    const trial = draw(id, 4);
    const targets = trial.params.singTargets as SungTarget[];
    const sung = targets.map((t) => ({ midi: t.midi + 1, cents: 100, credit: 0 }));
    const answer = auditionPlan(trial, "answer", captured, low);
    const compare = auditionPlan(trial, "compare", { ...captured, sung }, low);
    const length = Math.max(...targets.map((t) => t.off));
    expect(answer?.durationSec).toBeCloseTo(length, 6);
    expect(compare?.events).toHaveLength(2 * targets.length);
    for (const [i, t] of targets.entries()) {
      expect(answer?.events[i]?.at).toBeCloseTo(t.on, 6);
      expect(answer?.events[i]?.value.note).toBe(t.midi);
      expect(compare?.events[i]?.at).toBeCloseTo(t.on, 6);
      expect(compare?.events[i]?.value.note).toBe(t.midi + 1);
      expect(compare?.events[i + targets.length]?.at).toBeCloseTo(length + 0.6 + t.on, 6);
    }
  });
}
