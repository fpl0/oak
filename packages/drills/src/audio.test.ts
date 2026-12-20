import { expect, test } from "bun:test";
import type { NEvent } from "@oak/content-kit";
import { eventsToAudioPlan, trialAudio } from "./audio.ts";
import { FAMILIES } from "./catalog/families.ts";
import { createRegistry, DEFAULT_PROFILE } from "./engine.ts";
import type { Trial } from "./types.ts";

test("a bare authored note uses Strudel's triangle while a generated drill keeps its piano", () => {
  const note: NEvent = {
    id: "opening",
    track: "mel",
    onset: [0, 1],
    dur: [1, 3],
    midi: 69,
    pitchSource: "note-str",
    gain: 0.55,
    locs: [],
  };
  const written = eventsToAudioPlan([note, { ...note, s: "sine", onset: [1, 3] }], 84 / 180, {
    authoredControls: true,
  });
  expect(written.events.map((e) => e.value.s)).toEqual(["triangle", "sine"]);
  expect(written.preload).toEqual(["sine", "triangle"]);
  const drill = eventsToAudioPlan([note], 84 / 180);
  expect(drill.events[0]?.value.s).toBe("piano");
  expect(drill.preload).toEqual(["piano"]);
});

test("tonicCue plays diminished 5th for locrian and major 3rd for blues", () => {
  const trial = {
    family: "fam.deg.isolated",
    level: 1,
    seed: 1,
    cps: 0.5,
    cue: { context: "tonic", countInBars: 0 },
    params: {},
    events: [
      {
        id: "n0",
        track: "mel",
        onset: [0, 1],
        dur: [1, 1],
        midi: 60,
        pitchSource: "note-str",
        gain: 0.8,
        locs: [],
      },
    ],
    answer: null,
  } as unknown as Trial<unknown>;
  const cueNotes = (mode: string) =>
    trialAudio(trial, { tonic: "C", mode }).cue?.events.map((e) => e.value.note);
  expect(cueNotes("locrian")).toEqual([48, 51, 54]);
  expect(cueNotes("blues")).toEqual([48, 52, 55]);
  expect(cueNotes("minor")).toEqual([48, 51, 55]);
  expect(cueNotes("major")).toEqual([48, 52, 55]);
});

test("fam.snd.params omits from===0 effect controls from dry bar 1, sustains two-changes modulation, and carries cps", () => {
  const reg = createRegistry(FAMILIES, []);
  const fam = reg.family("fam.snd.params");
  const modLevel = fam.def.levels.findIndex((l) => l.categories.includes("modulation")) + 1;
  const modParams = fam.def.levels[modLevel - 1];
  expect(modLevel).toBeGreaterThan(0);
  if (!modParams) throw new Error("missing modulation level");
  const allOpen = fam.def.levels.flatMap((l) => l.categories);
  const seenMod = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const t = fam.generate(
      {
        next: () => ((seed * 37) % 100) / 100,
        int: (a, b) => a + (seed % (b - a + 1)),
        pick: <T>(xs: readonly T[]) => xs[seed % xs.length] as T,
        weighted: <T>(xs: readonly T[]) => xs[seed % xs.length] as T,
        shuffle: <T>(xs: readonly T[]) => [...xs],
        seed,
      },
      modParams,
      modLevel,
      DEFAULT_PROFILE,
      { category: "modulation", openCategories: allOpen },
    );
    const choice = (t.expected as { choice?: string[] }).choice?.[0] ?? "";
    seenMod.add(choice);
    const [bar1, bar2] = t.params.controlsByBar as [Record<string, unknown>, Record<string, unknown>];
    expect(bar1.tremolosync).toBeUndefined();
    expect(bar1.tremolodepth).toBeUndefined();
    expect(bar1.phaserrate).toBeUndefined();
    expect(bar1.phaserdepth).toBeUndefined();
    expect(bar1.vib).toBeUndefined();
    expect(bar1.vibmod).toBeUndefined();
    if (choice === "tremolo") {
      expect(bar2.tremolosync).toBe(4);
      expect(bar2.tremolodepth).toBe(0.8);
    }
    if (choice === "phaser") {
      expect(bar2.phaserrate).toBe(2);
      expect(bar2.phaserdepth).toBe(0.75);
    }
    const audio = trialAudio(t);
    expect(audio.stimulus.cps).toBe(t.cps);
  }
  expect([...seenMod].sort()).toEqual(["phaser", "tremolo", "vibrato"]);

  // two-changes containing a modulation change must sustain its notes (clip 1.8) instead of 270ms.
  const twoLevel = fam.def.levels.findIndex((l) => l.categories.includes("two-changes")) + 1;
  const twoParams = fam.def.levels[twoLevel - 1];
  if (!twoParams) throw new Error("missing two-changes level");
  let checkedTwoMod = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const t = fam.generate(
      {
        next: () => ((seed * 17) % 100) / 100,
        int: (a, b) => a + (seed % (b - a + 1)),
        pick: <T>(xs: readonly T[]) => xs[seed % xs.length] as T,
        weighted: <T>(xs: readonly T[]) => xs[seed % xs.length] as T,
        shuffle: <T>(xs: readonly T[]) => {
          const copy = [...xs];
          const rot = seed % copy.length;
          return [...copy.slice(rot), ...copy.slice(0, rot)];
        },
        seed,
      },
      twoParams,
      twoLevel,
      DEFAULT_PROFILE,
      { category: "two-changes", openCategories: ["modulation", "cutoff", "two-changes"] },
    );
    const chosen = (t.expected as { choice?: string[] }).choice ?? [];
    if (chosen.some((id) => id === "vibrato" || id === "tremolo" || id === "phaser")) {
      checkedTwoMod++;
      expect(t.code).toContain(".clip(1.8)");
      const [bar1] = t.params.controlsByBar as [Record<string, unknown>, Record<string, unknown>];
      expect(bar1.tremolosync).toBeUndefined();
      expect(bar1.tremolodepth).toBeUndefined();
      expect(bar1.phaserrate).toBeUndefined();
      expect(bar1.phaserdepth).toBeUndefined();
    }
  }
  expect(checkedTwoMod).toBeGreaterThan(0);
});
