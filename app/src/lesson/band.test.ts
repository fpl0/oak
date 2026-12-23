import { describe, expect, test } from "bun:test";
import type { LessonDef, StepDef } from "@oak/api";
import { lintStrict } from "@oak/grader";
import { bandById } from "../../../content/bands/index.ts";
import u10l09 from "../../../content/core/U10/L09/lesson.ts";
import { songBandOf } from "../song/model.ts";
import {
  bandMutesOf,
  bandSetupOf,
  checkpointMakeBand,
  makeMinimumBars,
  savedMakeBand,
  songBandSetupOf,
} from "./band.ts";
import { songMakeOf } from "./song-make.ts";

const C = { tonic: "C", mode: "major" } as const;
const jazz = (at: string | null) =>
  bandSetupOf({ band: "band.two-chord-vamp" } as never, {
    flavour: "flavour.jazz-soul" as never,
    key: C,
    bpm: 96,
    at: at as never,
  })?.code;

describe("the Band a lesson plays (contracts §5.10 stages)", () => {
  test("jazz-soul plays its first stage before U03 and its staged chords from U03 on", () => {
    const first = (bandById.get("band.two-chord-vamp")?.code["flavour.jazz-soul" as never] ?? "")
      .replaceAll("{{key}}", "C4:major")
      .replaceAll("{{bpm}}", "96");
    expect(jazz("U02.L01")).toBe(first);
    expect(jazz(null)).toBe(first);
    expect(jazz("U03.L05")).not.toBe(first);
    expect(jazz("U03.L05")).toBe(jazz("U04.L02"));
  });

  test("a checkpoint's Make plays the Band content names for it", () => {
    expect(checkpointMakeBand("U03.CP", null)?.band).toBe("band.phrase-8bar");
    expect(checkpointMakeBand("U99.CP", { steps: [] })).toBeNull();
  });

  test("a harmonic minor Band code colon-normalizes its scale and lints cleanly", () => {
    const def = u10l09 as unknown as LessonDef;
    const s5 = def.steps.find((s) => s.id === "S5") as StepDef;
    const key = s5.exercise?.key ?? def.key;
    expect(key).toEqual({ tonic: "A", mode: "harmonic minor" });
    for (const flavour of ["flavour.pop", "flavour.jazz-soul"] as const) {
      const setup = bandSetupOf({ band: "band.two-chord-vamp" } as never, {
        flavour,
        key,
        bpm: def.bpm,
        at: "U10.L09",
      });
      expect(setup).not.toBeNull();
      expect(setup?.code).toContain("A4:harmonic:minor");
      expect(setup?.code).not.toContain("harmonic minor");
      expect(lintStrict(`setcpm(${def.bpm}/4)\n\n${setup?.code ?? ""}`)).toEqual([]);
    }
  });
});

describe("the Band a Make's sketch keeps", () => {
  test("a short learner loop keeps one complete pass through the audible backing within the brief", () => {
    const waltz = { bandId: "band.waltz-vamp", mutes: ["drums"] } as const;
    expect(makeMinimumBars([1, 4], waltz)).toBe(2);
    expect(makeMinimumBars([1, 4], { ...waltz, mutes: ["drums", "bass", "chords"] })).toBe(1);
    expect(makeMinimumBars([1, 4], null)).toBe(1);
    expect(makeMinimumBars([1, 4], { ...waltz, song: {} })).toBe(1);
    expect(makeMinimumBars([4, 8], { bandId: "band.two-five-one" })).toBe(4);
    expect(makeMinimumBars([4, 8], { bandId: "band.blues-12bar" })).toBe(8);
  });

  test("a U13 song keeps its own style and ordered takes even with no standalone Band", () => {
    const make = songMakeOf("U13.L01");
    if (!make) throw new Error("Missing take step");
    const song = songBandOf(make.def, null, { flavour: "flavour.funk", live: make.step });
    const take = { setup: songBandSetupOf(null, song), unitId: make.def.unit, takeIds: [42, 71] };
    expect(savedMakeBand(null, take)).toEqual({
      bandId: "band.unit-song",
      flavour: "flavour.funk",
      mutes: [],
      song: { unitId: "U13", takeIds: [42, 71] },
    });
    expect(savedMakeBand(null, null)).toBeNull();
    const plain = bandSetupOf(
      { band: "band.axis-4bar", tracks: ["drums"] },
      { key: C, bpm: 96, flavour: "flavour.pop" },
    );
    expect(savedMakeBand(plain, { ...take, setup: songBandSetupOf(plain, song) })).toMatchObject({
      bandId: "band.axis-4bar",
      flavour: "flavour.funk",
      mutes: ["bass", "chords"],
    });
  });

  test("parts the step leaves out are muted in the sketch, so Studio plays what the lesson played", () => {
    const drumsOnly = bandSetupOf({ band: "band.axis-4bar", tracks: ["drums"] } as never, {
      flavour: "flavour.pop" as never,
      key: C,
      bpm: 96,
      at: "U06.L06" as never,
    });
    expect(drumsOnly && bandMutesOf(drumsOnly)).toEqual(["bass", "chords"]);
    const whole = bandSetupOf({ band: "band.axis-4bar" } as never, {
      flavour: "flavour.pop" as never,
      key: C,
      bpm: 96,
      at: "U06.L06" as never,
    });
    expect(whole && bandMutesOf(whole)).toEqual([]);
    const mix = new Set(["bass", "band.chords", "band.drums"]);
    expect(savedMakeBand(whole, null, mix)?.mutes).toEqual(["drums", "chords"]);
    expect(savedMakeBand(drumsOnly, null, mix)?.mutes).toEqual(["drums", "bass", "chords"]);
    expect(savedMakeBand(null, null, mix)).toBeNull();
  });
});
