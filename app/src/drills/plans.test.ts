import { describe, expect, test } from "bun:test";
import type { Answer, DrillSession, FamilyDef, Trial } from "@oak/api";
import { createRegistry, DEFAULT_PROFILE } from "@oak/drills";
import { evalHeadless } from "@oak/grader/testing";
import { degreeSemitones } from "@oak/theory";
import { families } from "../../../content/families.ts";
import {
  mixedLevelText,
  promptOf,
  readyPrompt,
  resolutionSummary,
  resolutionText,
  sungRetryText,
} from "./copy.ts";
import { bassPlan, isHarmonyTrial } from "./harmony.ts";
import {
  debriefTrials,
  gridDifference,
  optionLabel,
  planDrillSet,
  rhythmGridText,
  sungResolutionOf,
} from "./model.ts";
import {
  answerPlan,
  clicksPlan,
  comparePlan,
  cuePlan,
  gridTakePlan,
  homeSemitones,
  pitchLineTime,
  presentationPlan,
  resolutionOf,
  sequence,
  stagingOf,
  targetMidisOf,
} from "./plans.ts";
import { quietSingText } from "./wave7.ts";

const registry = createRegistry(families, []);
const def = (id: string) => families.find((f) => f.id === id) as FamilyDef;
function trialsOf(familyId: string, level = 1): Trial[] {
  const d = def(familyId);
  const s = {
    setId: `s-${familyId}`,
    levels: { [familyId]: level },
    openCategories: { [familyId]: d.levels[level - 1]?.categories ?? [] },
    trialsPlanned: 4,
  } as unknown as DrillSession;
  return planDrillSet(registry.family(familyId as never), s, null, DEFAULT_PROFILE).trials.map(
    (t) => t.trial,
  );
}

describe("staging a trial in time", () => {
  for (const id of [
    "fam.rhy.echo",
    "fam.rhy.read",
    "fam.rhy.pulse",
    "fam.rhy.dictation",
    "fam.deg.fet-major",
    "fam.har.sing-bass",
  ]) {
    test(`${id} schedules the reference, example and response together at the intended offsets`, () => {
      for (const trial of trialsOf(id)) {
        const st = stagingOf(trial);
        const plan = presentationPlan(st);
        const layers = [
          [st.cue, 0],
          [st.stimulus, st.stimulusAt],
          [st.windowClick, st.responseAt],
        ] as const;
        const expected = layers
          .flatMap(([p, offset]) => p?.events.map((e) => ({ ...e, at: e.at + offset })) ?? [])
          .sort((a, b) => a.at - b.at);
        expect(plan.events).toEqual(expected);
        expect(plan.events.length).toBeGreaterThan(0);
        for (const [part, t] of layers)
          if (part) {
            expect(plan.durationSec).toBeGreaterThanOrEqual(t + part.durationSec);
            for (const s of part.preload) expect(plan.preload).toContain(s);
          }
      }
    });
  }
  test("the grid, recap and tutor name counts in the student's own meter", () => {
    const trial = trialsOf("fam.rhy.dictation")[0] as Trial;
    const answer = { choice: ["0", "2", "3"] };
    expect(rhythmGridText(trial, answer)).toBe("beat 1, beat 2, the & of 2");
    expect(
      rhythmGridText(
        { ...trial, params: { ...trial.params, stepsPerBar: 12, meter: "12/8", gridBars: 2 } },
        { choice: ["1", "5", "15"] },
      ),
    ).toBe("bar 1, the la of 1, bar 1, the li of 2, bar 2, beat 2");
    const record = { idx: 0, correct: false, response: { answer: { choice: ["3"] } } };
    expect(debriefTrials([{ ...trial, expected: answer }], [record as never])).toEqual([
      { n: 1, asked: "answer beat 1, beat 2, the & of 2", answered: "the & of 2", ok: false },
    ]);
    expect(
      debriefTrials(
        [{ ...trial, params: { ui: "code" }, expected: {} }],
        [{ ...record, response: { answer: { text: ['s("bd ~ hh ~")'] } } } as never],
      )[0]?.answered,
    ).toBe('s("bd ~ hh ~")');
    expect(optionLabel("0+4+6", "rhythm-dictation")).toBe("beat 1, beat 3, beat 4");
    expect(optionLabel("12/8:0+1+2", "rhythm-dictation")).toBe("beat 1, the la of 1, the li of 1");
    expect(optionLabel("c14", "rhythm-syncopation")).toBe("the & of 4");
    expect(gridDifference("rhythm-dictation", "0+2+4+6|0+4+6")?.summary).toBe("Missed a hit on beat 2");
    expect(gridDifference("rhythm-dictation", "12/8:0+2|12/8:0+1+2")?.question).toContain(
      "added a hit on the la of 1",
    );
    const compared = comparePlan(
      { ...trial, expected: answer },
      { taps: null, answer: { choice: ["3"] } },
      null,
    );
    expect(compared?.events.filter((e) => e.value.s === "cp")).toHaveLength(4);
    expect(compared?.durationSec).toBeCloseTo(2 / trial.cps + 0.65);
    const take = gridTakePlan(trial, [false, true, false, true], 8, 1);
    expect(take.durationSec).toBeCloseTo(1 / trial.cps);
    expect(take.events.filter((e) => e.value.s === "hh")).toHaveLength(4);
    expect(take.events.filter((e) => e.value.s === "cp").map((e) => e.at)).toEqual([
      1 / 8 / trial.cps,
      3 / 8 / trial.cps,
    ]);
  });
  test("tap along: the groove from t0, taps measured from its start, no extra click", () => {
    const t = trialsOf("fam.rhy.pulse")[0] as Trial;
    const st = stagingOf(t);
    expect(st.cue).toBeNull();
    expect(st.stimulusAt).toBe(0);
    expect(st.responseAt).toBe(0);
    expect(st.windowClick).toBeNull();
    const targets = t.params.tapTargets as number[];
    expect(st.responseSec).toBeGreaterThan(targets[targets.length - 1] as number);
  });

  test("echo: count-in, the bar, then the response window over a click", () => {
    const t = trialsOf("fam.rhy.echo")[0] as Trial;
    const st = stagingOf(t);
    expect(st.cue).not.toBeNull();
    const bar = 1 / t.cps;
    expect(st.stimulusAt).toBeCloseTo(bar, 6);
    expect(st.responseAt).toBeCloseTo(bar + (t.params.responseAt as number), 6);
    expect(st.windowClick?.events.length).toBeGreaterThan(0);
    expect(st.endAt).toBeGreaterThan(st.responseAt + st.responseSec);
  });

  test("reading: the rhythm is shown, not played; taps start after the count-in", () => {
    const t = trialsOf("fam.rhy.read")[0] as Trial;
    const st = stagingOf(t);
    expect(readyPrompt(t, false)).toContain("reading the rhythm");
    expect(st.stimulus).toBeNull();
    expect(st.responseAt).toBeCloseTo(1 / t.cps, 6);
    expect(st.windowClick).not.toBeNull();
  });

  test("sight singing prepares the learner for a written melody after the count-in", () => {
    const trial = trialsOf("fam.mel.sight")[0] as Trial;
    expect(stagingOf(trial).stimulus).toBeNull();
    expect(readyPrompt(trial, false)).toContain("count-in, then sing the written notes");
    expect(readyPrompt(trial, false)).toContain("four-click count-in");
    expect(readyPrompt(trial, false)).toContain(`${Math.round(240 * trial.cps)} BPM`);
  });

  test("an FET trial plays its cadence bar, then the target", () => {
    const t = trialsOf("fam.deg.fet-major")[0] as Trial;
    const st = stagingOf(t);
    expect(st.cue).not.toBeNull();
    expect(st.stimulus).not.toBeNull();
    expect(st.responseAt).toBeCloseTo(st.stimulusAt + (st.stimulus?.durationSec ?? 0), 6);
    // The cadence bar sounds before the target bar (I–IV–V–I, then the degree).
    expect(cuePlan(t)?.events.length).toBeGreaterThan(3);
  });

  test("degree cadences connect the chords but leave the target note on its own", () => {
    for (const id of ["fam.deg.fet-major", "fam.deg.fet-minor", "fam.deg.fet-chromatic"]) {
      for (const t of trialsOf(id)) {
        const { cue, stimulusAt, stimulus } = stagingOf(t);
        if (!cue || !stimulus) throw new Error("Missing degree cue");
        expect(cue.durationSec).toBeCloseTo(1 / t.cps);
        expect(stimulusAt).toBeCloseTo(cue.durationSec);
        expect(cuePlan(t)).toEqual(cue);
        const slots = [...new Set(cue.events.map((e) => e.at))];
        for (const { at, dur, value } of cue.events) {
          expect(value.release).toBeGreaterThan(0.06);
          const next = slots.find((start) => start > at);
          const end = at + dur + Number(value.release);
          if (next !== undefined) {
            expect(end).toBeGreaterThanOrEqual(next - 0.001);
            expect(end).toBeLessThan(next + 0.18);
          } else {
            expect(end).toBeLessThan(stimulusAt - 0.06);
            expect(end).toBeGreaterThan(stimulusAt - 0.18);
          }
        }
      }
    }
  });

  test("degree sequences start in the clear while the advanced backing loop stays connected", () => {
    for (const level of [5, 6, 7]) {
      const t = trialsOf("fam.deg.fet-major", level).find((t) => t.level === level);
      if (!t) throw new Error("Missing degree level");
      const { cue, stimulusAt, stimulus } = stagingOf(t);
      if (!cue || !stimulus) throw new Error("Missing degree cue");
      if (level === 7) {
        expect(cue.events.every((e) => e.value.release === undefined)).toBe(true);
        expect(stimulus.events.filter((e) => e.at === 0).length).toBeGreaterThan(1);
        expect(stimulusAt).toBeCloseTo(2 / t.cps);
      } else {
        const ends = cue.events.map((e) => e.at + e.dur + Number(e.value.release));
        expect(Math.max(...ends)).toBeLessThan(stimulusAt - 0.06);
        expect(stimulus.events).toHaveLength(level - 3);
        expect(stimulus.events[0]?.at).toBe(0);
      }
    }
  });

  test("a sung degree or interval is found from a cue, not repeated back", () => {
    expect(readyPrompt(trialsOf("fam.deg.sing")[0] as Trial, false)).toContain("sing the degree shown");
    expect(readyPrompt(trialsOf("fam.int.sing")[0] as Trial, false)).toContain("starting note");
    expect(readyPrompt(trialsOf("fam.deg.resolve")[0] as Trial, false)).toContain("sing the notes shown");
  });

  test("the sung trace uses the same window centre and latency as the graded note", () => {
    expect(pitchLineTime(0.55 + 1024 / 48000, 48000, 50)).toBeCloseTo(0.5, 6);
    expect(pitchLineTime(1024 / 44100, 44100, Number.NaN)).toBeCloseTo(0, 6);
    expect(pitchLineTime(0.55 + 2048 / 96000, 96000, 50)).toBeCloseTo(0.5, 6);
  });

  test("pitch match distinguishes singing along from echoing after a gap", () => {
    const id = "fam.pit.match";
    for (const level of [1, 2, 3, 4]) {
      const t = trialsOf(id, level).find((trial) => trial.level === level) as Trial;
      const stage = stagingOf(t);
      expect(t.params.liveTrace).toBe(level === 1);
      expect(stage.responseAt - stage.stimulusAt).toBeCloseTo(level === 1 ? 0 : level === 2 ? 2 : 3);
      expect(readyPrompt(t, false)).toContain(level === 1 ? "Sing with the note" : "sing it back");
      expect(promptOf(t, def(id))).toContain(level === 1 ? "Sing with" : "Listen, then");
      if (level > 2) expect(readyPrompt(t, false)).toContain("one second");
    }
  });

  test("pitch match sings over a window as long as its target, plus a margin", () => {
    const t = trialsOf("fam.pit.match")[0] as Trial;
    const st = stagingOf(t);
    const off = Math.max(...(t.params.singTargets as { off: number }[]).map((x) => x.off));
    expect(st.responseSec).toBeCloseTo(off + 0.6, 6);
  });

  test("bass echoes add chords then drums, leaving a silent turn before the sung answer can be replayed", () => {
    for (const level of [1, 2, 3, 4]) {
      const t = trialsOf("fam.har.sing-bass", level).find((t) => t.level === level) as Trial;
      const bass = t.events.filter((e) => e.track === "bass");
      const targets = t.params.singTargets as { midi: number; on: number }[];
      const st = stagingOf(t);
      expect(t.params.mode).toBe("sing");
      expect(quietSingText(t)).toContain("in your head");
      expect(st.cue).not.toBeNull();
      expect(st.responseAt).toBeCloseTo(st.stimulusAt + (st.stimulus?.durationSec ?? 0), 6);
      expect(st.windowClick).toBeNull();
      expect(st.responseSec).toBeCloseTo(bass.length / (2 * t.cps) + 0.6, 6);
      expect(isHarmonyTrial(t)).toBe(level >= 3);
      expect(t.events.some((e) => e.track === "kick")).toBe(level === 4);
      if (level >= 3) {
        const pitches = bass.map((e) => {
          if (e.midi === null) throw new Error("Missing pitch in bass echo");
          return e.midi;
        });
        expect(bassPlan(t)?.events.map((e) => e.value.note)).toEqual(pitches);
      }
      const replay = answerPlan(t);
      expect(replay.events.map((e) => e.value.note)).toEqual(targets.map((t) => t.midi));
      for (const [i, event] of replay.events.entries())
        expect(event.at).toBeCloseTo(targets[i]?.on as number, 6);
    }
  });
});

describe("hear the answer, compare", () => {
  test("the target of a degree trial is the last bar's melody note, which the code also plays", async () => {
    const t = trialsOf("fam.deg.fet-major")[0] as Trial;
    const [target] = targetMidisOf(t);
    const key = t.params.key as { tonic: string };
    const expected = (t.expected as Answer).degrees?.[0] as string;
    // The generated code plays that note in its second bar.
    const { events } = await evalHeadless(t.code, 2);
    const mel = events.filter((e) => e.onset >= 1 && e.midi !== null && e.track === "mel").map((e) => e.midi);
    expect(mel).toContain(target as number);
    // And it is the expected degree above the key's tonic (mod 12).
    const tonicPc = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[key.tonic[0] as "C"] as number;
    const alt = key.tonic.includes("#") ? 1 : key.tonic.includes("b") ? -1 : 0;
    expect(((((target as number) - tonicPc - alt) % 12) + 12) % 12).toBe(degreeSemitones(expected as never));
  });

  test("compare plays your degree, then the right one, in the trial's own register", () => {
    const t = trialsOf("fam.deg.fet-major")[0] as Trial;
    const expected = (t.expected as Answer).degrees?.[0] as string;
    const wrong = expected === "5" ? "3" : "5";
    const plan = comparePlan(t, { taps: null, answer: { degrees: [wrong as never] } }, null);
    expect(plan).not.toBeNull();
    for (const p of [plan, resolutionOf(t).plan]) {
      if (!p) throw new Error("Missing degree feedback");
      const last = p.events.at(-1);
      if (!last) throw new Error("Empty degree feedback");
      expect(last.value.release).toBeGreaterThan(0);
      expect(last.at + last.dur + Number(last.value.release)).toBeLessThanOrEqual(p.durationSec + 1e-6);
    }
    const notes = (plan?.events ?? [])
      .filter((e) => e.value.s === "piano" && e.at > (cuePlan(t)?.durationSec ?? 0))
      .map((e) => e.value.note);
    const [target] = targetMidisOf(t);
    const tonic = (target as number) - degreeSemitones(expected as never);
    // Yours, then it, each walking home (ux §4.2): the wrong degree starts the first path, the target the last.
    const homeOf = (d: string) => homeSemitones(d as never).map((x) => tonic + x);
    expect(notes.slice(-(homeOf(wrong).length + homeOf(expected).length))).toEqual([
      ...homeOf(wrong),
      ...homeOf(expected),
    ]);
    expect(homeOf(expected)[0]).toBe(target);
    // Nothing to compare when the answer was right.
    expect(comparePlan(t, { taps: null, answer: { degrees: [expected as never] } }, null)).toBeNull();
  });

  test("compare on a tap trial plays your taps, then the rhythm", () => {
    const t = trialsOf("fam.rhy.echo")[0] as Trial;
    const targets = t.params.tapTargets as number[];
    const plan = comparePlan(t, { taps: [0.05, 0.6], answer: null }, null);
    expect(plan?.events.filter((e) => e.value.s === "rim")).toHaveLength(2 + targets.length);
    const pulse = plan?.events.filter((e) => e.value.s === "hh") ?? [];
    expect(pulse.length).toBeGreaterThanOrEqual(8);
    expect(plan?.events.find((e) => e.value.s === "rim")?.at).toBeCloseTo(0.05);
    const early = comparePlan(t, { taps: [-0.12, 0.49], answer: null }, null);
    expect(early?.events[0]?.at).toBe(0);
    expect(early?.events.find((e) => e.value.s === "hh")?.at).toBeCloseTo(0.12);
    expect(early?.events.filter((e) => e.value.s === "hh").at(pulse.length / 2)?.at).toBeCloseTo(
      ((early?.durationSec ?? 0) + 0.65) / 2 + 0.12,
    );
  });

  test("find the tonic compares the two candidate notes; hear the answer ends on the tonic", () => {
    const t = trialsOf("fam.deg.tonic")[0] as Trial;
    const right = (t.expected as Answer).choice?.[0] as string;
    const options = t.params.options as string[];
    const wrong = options.find((o) => o !== right) as string;
    const plan = comparePlan(t, { taps: null, answer: { choice: [wrong] } }, null);
    expect(plan?.events).toHaveLength(2);
    const answer = answerPlan(t);
    const last = answer.events[answer.events.length - 1];
    const tonicAudio = (t.params.choiceAudio as { id: string; audio: string }[]).find((c) => c.id === right);
    expect(String(last?.value.note)).toBe(/note\((\d+)\)/.exec(tonicAudio?.audio ?? "")?.[1] as string);
  });

  test("hear the answer of a sung trial plays its targets", () => {
    const t = trialsOf("fam.pit.match")[0] as Trial;
    const plan = answerPlan(t);
    expect(plan.events.map((e) => e.value.note)).toEqual(
      (t.params.singTargets as { midi: number }[]).map((x) => x.midi),
    );
  });

  test("a silent or partly voiced resolution cannot earn blanket praise or point to a hidden trace", () => {
    const gap = { midi: null, cents: null, credit: 0 };
    const hit = { midi: 60, cents: 6, credit: 1 };
    const miss = { midi: 59, cents: -74, credit: 0.5 };
    expect(resolutionText({ notes: [gap], passed: false }, false)).toContain("No steady note");
    expect(resolutionText({ notes: [hit, gap], passed: false }, false)).toContain("Note 2 was missing");
    expect(resolutionText({ notes: [hit, miss, hit, hit], passed: false }, false)).toContain(
      "Try note 2 higher",
    );
    expect(resolutionText({ notes: [hit, hit], passed: true }, false)).toBe("Sung home, in tune.");
    expect(resolutionText({ notes: [hit, hit], passed: true }, true)).toContain("leaned");
    const silent = {
      sungResolution: sungResolutionOf(
        ["1"],
        true,
        { kind: "sung", notes: [gap], passed: false, credit: 0 },
        50,
      ),
    };
    const clear = {
      sungResolution: sungResolutionOf(
        ["1"],
        true,
        { kind: "sung", notes: [hit], passed: true, credit: 1 },
        50,
      ),
    };
    const partly = {
      sungResolution: sungResolutionOf(
        ["2", "1"],
        true,
        { kind: "sung", notes: [miss, hit], passed: false, credit: 0.75 },
        50,
      ),
    };
    expect(resolutionSummary([silent])).toBeNull();
    expect(resolutionSummary([silent, clear, partly])).toBe(
      "Heard your voice on 2 trials. You matched every note on 1.",
    );
  });

  test("a missed opening note doesn't hide the rest of the take or round away a flat pitch", () => {
    const t = trialsOf("fam.har.sing-bass")[0] as Trial;
    const target = (t.expected as Answer).midi?.[1] as number;
    const gap = { midi: null, cents: null, credit: 0 };
    const flat = { midi: target, cents: -44, credit: 0.5 };
    expect(sungRetryText([gap, gap], true)).toBe("No voice heard.");
    expect(sungRetryText([gap, flat], true)).toContain("Note 1 was missing");
    expect(sungRetryText([flat], false)).toContain("higher");
    expect(sungRetryText([{ ...flat, cents: 44 }], false)).toContain("lower");
    const replay = comparePlan(t, { answer: null, taps: null }, [gap, flat]);
    expect(replay?.events[0]?.value.note).toBeCloseTo(target - 0.44, 6);
    expect(replay?.events[0]?.at).toBeCloseTo(0.5 / t.cps, 6);
  });

  test("FET resolutions: levels 1–2 play the path first, from level 3 the learner sings first", () => {
    const l1 = trialsOf("fam.deg.fet-major", 1)[0] as Trial;
    expect(resolutionOf(l1).playFirst).toBe(true);
    const l3 = trialsOf("fam.deg.fet-major", 3)[0] as Trial;
    expect(resolutionOf(l3).playFirst).toBe(false);
    expect(resolutionOf(l1).plan?.events.length).toBeGreaterThan(0);
  });

  test("sequence and clicks keep time", () => {
    const a = clicksPlan([0, 0.5]);
    const b = clicksPlan([0, 0.25]);
    const s = sequence([a, null, b], 0.5);
    expect(s.events.map((e) => e.at)).toEqual([0, 0.5, a.durationSec + 0.5, a.durationSec + 0.75]);
  });
});
test("a lower-level review in a set is distinct from a change of level", () => {
  expect(mixedLevelText(2, 1)).toBe("This trial reviews level 1.");
  expect(mixedLevelText(4, 3)).toBe("This trial reviews level 3.");
  expect(mixedLevelText(1, 1)).toBeNull();
  expect(mixedLevelText(2, 3)).toBeNull();
});

describe("FET homeSemitones delegates to @oak/drills resolutionSteps", () => {
  test("minor b6 resolves down to 1, minor raised 6 climbs la-ti-do, chromatic major degrees lean first, and modal scales resolve in-mode", () => {
    // Minor ♭6 (le) resolves down: ♭6 → 5 → 4 → ♭3 → 2 → 1.
    expect(homeSemitones("b6", "minor")).toEqual([8, 7, 5, 3, 2, 0]);
    // Minor raised 6 (la) climbs through raised 7 (ti) to tonic (do).
    expect(homeSemitones("6", "minor")).toEqual([9, 11, 12]);
    // Chromatic degrees in major lean by half step first.
    expect(homeSemitones("#1", "major")).toEqual([1, 2, 0]);
    expect(homeSemitones("#2", "major")).toEqual([3, 4, 2, 0]);
    expect(homeSemitones("b6", "major")).toEqual([8, 7, 9, 11, 12]);
    expect(homeSemitones("b7", "major")).toEqual([10, 9, 11, 12]);
    // Modal keys resolve inside their own scale (Dorian has major 6 and minor ♭7; Phrygian has ♭2).
    expect(homeSemitones("5", "dorian")).toEqual([7, 9, 10, 12]);
    expect(homeSemitones("6", "dorian")).toEqual([9, 10, 12]);
    expect(homeSemitones("b3", "dorian")).toEqual([3, 2, 0]);
    expect(homeSemitones("b2", "phrygian")).toEqual([1, 0]);
    expect(homeSemitones("b6", "phrygian")).toEqual([8, 7, 5, 3, 1, 0]);
  });
});
