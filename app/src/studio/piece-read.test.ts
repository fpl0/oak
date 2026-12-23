// Oak 2.0 W3 stage 0: the worker's reading saved with every Studio version (`analysisForSave` never throws and never
// holds a save up), the defaults moved to @oak/content-kit (re-exported by model.ts unchanged),
// and the notes that mark a free sketch as a copy of Oak's code (the habits mirror skips those).
import { describe, expect, test } from "bun:test";
import { isDescriptive as kitIsDescriptive, OAK_DEFAULTS, OAK_START_NOTES } from "@oak/api";
import { strudel } from "../../../packages/grader/src/analyze/__support__/fixtures.ts";
import { atEditorTempo } from "../lib/meter.ts";
import { toolSketchBody } from "../toolbox/model.ts";
import * as M from "./model.ts";
import {
  ANALYSIS_SAVE_TIMEOUT_MS,
  analysisForSave,
  analysisOfNormalized,
  withTimeout,
} from "./piece-read.ts";
import { blankStartBody } from "./starts.ts";
import { STARTER_SONGS, templateSketchBody } from "./templates.ts";

const fromOak = (note: string | null): boolean => OAK_START_NOTES.some((p) => (note ?? "").startsWith(p));

describe("OAK_START_NOTES match the notes Oak's starts write", () => {
  test("a learning kit and a toolbox demo are Oak's code", () => {
    const song = STARTER_SONGS[0];
    if (!song) throw new Error("no starter song");
    expect(fromOak(templateSketchBody(song, "x", null).note)).toBe(true);
    expect(fromOak(toolSketchBody({ code: ".rev()" }, 's("bd sd").rev()').note)).toBe(true);
  });

  test("Oak's Blank and a sketch from scraps are the learner's", () => {
    const blank = blankStartBody(null, { title: "x", sessionId: null, bpm: 90, meter: "4/4" });
    expect(fromOak(blank.note)).toBe(false);
    expect(fromOak("From scraps")).toBe(false);
  });
});

describe("the defaults moved to @oak/content-kit", () => {
  test("model.ts re-exports the same objects", () => {
    expect(M.OAK_DEFAULTS).toBe(OAK_DEFAULTS);
    expect(M.DEFAULT_KEY).toBe(OAK_DEFAULTS.key);
    expect(M.OAK_DEFAULTS.lines).toContain(M.START_LINES.drums);
    expect(M.overBandStart("4/4").code).toBe(M.OVER_BAND_CODE);
    expect(M.BLANK_CODE.startsWith("setcpm(90/4)")).toBe(true);
  });

  test("@oak/content-kit provides isDescriptive", () => {
    expect(kitIsDescriptive("hh plays in drums.")).toBe(true);
    expect(kitIsDescriptive("You should add hats")).toBe(false);
  });
});

describe("analysisOfNormalized", () => {
  test("entrances measure actual first attacks, leaving silence out and ties intact", async () => {
    const code = [
      'mel: note("~ ~ ~ a4").s("piano")',
      'chords: note("c4").s("piano").gain(0)',
      'bass: note("a1 ~ ~ ~").s("ebass")',
      'drums: s("bd ~ sd ~")',
    ].join("\n");
    const a = analysisOfNormalized(await strudel(code, 1), { code, meter: "4/4", key: null, bars: 1 });
    expect(a.entrances?.sort((a, b) => a.track.localeCompare(b.track))).toEqual([
      { track: "bass", onset: [0, 1] },
      { track: "drums", onset: [0, 1] },
      { track: "mel", onset: [3, 4] },
    ]);
  });

  test("a blank follows eight bars of layered number patterns even when individual parts repeat sooner", async () => {
    const code = [
      "setcpm(120/4)",
      'mel: n("<[1 [0 3] 5 0]!3 [0 0 2 3] [1 [0 3] 5 0]!3 [0 0 2 1]>").scale("C4:major").s("sine")',
      'bass: note("<g2 c2 e2 d2>").s("triangle")',
      'drums: s("<[bd ~ hh ~]!2 [bd ~ hh bd] [bd bd hh ~]>")',
    ].join("\n");
    const n = await strudel(code, 16);
    const opts = { code, meter: "4/4" as const, key: null, bars: 4 };
    expect(analysisOfNormalized(n, { ...opts, followPhrase: true })).toMatchObject({
      bars: 8,
      durationSec: 16,
    });
    expect(analysisOfNormalized(n, { ...opts, keepLength: true }).bars).toBe(4);
  });
  test("a beginner blank follows the whole audible phrase, even across a silent bar", async () => {
    for (const [notes, bars] of [
      ["c4 e4", 1],
      ["<[c4 e4] [f4 d4]>", 2],
      ["<c4 c4 ~ c4>", 4],
      ["<c4 ~ d4>", 3],
    ] as const) {
      const code = `mel: note("${notes}").s("piano")`;
      const n = await strudel(code, 16);
      const opts = { code, meter: "4/4" as const, key: null, bars: 1 };
      expect(analysisOfNormalized(n, { ...opts, followPhrase: true }).bars).toBe(bars);
      expect(analysisOfNormalized(n, opts).bars).toBe(1);
    }
  });
  test("a three-bar sketch can answer two identical bars with a full bar of silence", async () => {
    const code = 'mel: note("<c4 c4 ~>").s("piano")';
    const n = await strudel(code, 3);
    const a = analysisOfNormalized(n, { code, meter: "4/4", key: null, bars: 3 });
    expect(a.bars).toBe(3);
  });

  test("a three-beat bar inherits the editor pulse until a tempo expression overrides it", async () => {
    const code = 'mel: note("f4 a4 c5").s("piano")';
    const options = { meter: "3/4" as const, key: null, bars: 3, keepLength: true, defaultBpm: 108 };
    const fallback = atEditorTempo(
      { ...(await strudel(code, 3)), cpsSet: false },
      options.meter,
      options.defaultBpm,
    );
    const a = analysisOfNormalized(fallback, { ...options, code });
    expect(a.bpm).toBe(108);
    expect(a.durationSec).toBeCloseTo(5, 1);
    const explicit = `setcpm(96/4)\n${code}`;
    const set = atEditorTempo({ ...(await strudel(explicit, 3)), cpsSet: true }, "4/4", options.defaultBpm);
    const b = analysisOfNormalized(set, { ...options, meter: "4/4", code: explicit });
    expect(b.bpm).toBe(96);
  });

  test("the analysis of an Aeolian loop names schema.aeolian", async () => {
    const code = 'chords: note("<[a2,c3,e3] [f2,a2,c3] [c3,e3,g3] [g2,b2,d3]>").s("piano")';
    const a = analysisOfNormalized(await strudel(code, 4), {
      code,
      meter: "4/4",
      key: { tonic: "A", mode: "minor" },
      bars: 4,
    });
    expect(a.schemas.map((s) => s.schema)).toContain("schema.aeolian");
    expect(a.bars).toBe(4);
  });

  test("with no key chosen, the key is read from the notes", async () => {
    const code = 'chords: note("<[a2,c3,e3] [f2,a2,c3] [c3,e3,g3] [g2,b2,d3]>").s("piano")';
    const a = analysisOfNormalized(await strudel(code, 4), { code, meter: "4/4", key: null, bars: 4 });
    expect(a.key.length).toBeGreaterThan(0);
  });

  test("a five-cycle pickup phrase survives a five-to-nine-bar lesson brief", async () => {
    const code =
      'setcpm(101/4)\nmel: n("<[~ ~ ~ -3] [2 2 1 1] [2 2 0@2] [-3 -3 [-1 -1] ~] [0@4]>").scale("A4:harmonic:minor").s("piano")';
    const a = analysisOfNormalized(await strudel(code, 18), {
      code,
      meter: "4/4",
      key: null,
      bars: 9,
      minimumBars: 5,
      pickup: { units: [1, 1] },
    });
    expect(a).toMatchObject({ bars: 5, bpm: 101, durationSec: 10.1, pickup: { units: [1, 1] } });
  });

  test("a four-to-eight-bar Make keeps the second pass when only its expression changes", async () => {
    const line = 'mel: note("<d5 b4 e5 a4>").s("vibes")';
    const read = async (control: string) => {
      const code = line + control;
      return analysisOfNormalized(await strudel(code, 16), {
        code,
        meter: "4/4",
        key: null,
        bars: 8,
        minimumBars: 4,
      }).bars;
    };
    expect(await read("")).toBe(4);
    expect(await read('.gain("<.6!4 .3!4>")')).toBe(8);
    expect(await read('.lpf("<500!4 2000!4>")')).toBe(8);
  });

  test("new music in the lead-in turns a pickup into a complete opening bar", async () => {
    const read = async (lead: string) => {
      const code = `setcpm(120/4)\nmel: note("<[${lead}] f4 g4 c4>").s("triangle")`;
      return analysisOfNormalized(await strudel(code, 4), {
        code,
        meter: "4/4",
        key: null,
        bars: 4,
        keepLength: true,
        pickup: { units: [1, 1] },
      });
    };
    expect(await read("~ ~ ~ [~ e4]")).toMatchObject({
      bars: 4,
      durationSec: 6.5,
      pickup: { units: [1, 1] },
    });
    const full = await read("~ ~ d4 e4");
    expect(full).toMatchObject({ bars: 4, durationSec: 8 });
    expect(full.pickup).toBeUndefined();
  });

  test("silence in the final bar is still part of the phrase", async () => {
    const code = 'drums: s("<bd sd cp ~>")';
    const a = analysisOfNormalized(await strudel(code, 8), {
      code,
      meter: "4/4",
      key: null,
      bars: 4,
      minimumBars: 1,
    });
    expect(a.bars).toBe(4);
  });

  test("a drums-only piece has no key", async () => {
    const code = 'drums: s("bd ~ sd ~")';
    const a = analysisOfNormalized(await strudel(code, 4), { code, meter: "4/4", key: null, bars: 4 });
    expect(a.key).toEqual([]);
  });
});

describe("analysisForSave gives null after the timeout and never throws", () => {
  test("withTimeout", async () => {
    expect(await withTimeout(new Promise(() => {}), 10)).toBeNull();
    expect(await withTimeout(Promise.reject(new Error("x")), 10)).toBeNull();
    expect(await withTimeout(Promise.resolve(1), 10)).toBe(1);
  });

  test("a grader host that cannot start gives null, not an error", async () => {
    const t0 = performance.now();
    expect(
      await analysisForSave('drums: s("bd sd")', {
        meter: "4/4",
        key: null,
        bars: 4,
        loadHost: () => Promise.reject(new Error("worker failed to start")),
      }),
    ).toBeNull();
    expect(performance.now() - t0).toBeLessThan(ANALYSIS_SAVE_TIMEOUT_MS);
  });

  test("the save waits at most a few seconds (Oak's call)", () => {
    expect(ANALYSIS_SAVE_TIMEOUT_MS).toBe(3000);
  });
});
