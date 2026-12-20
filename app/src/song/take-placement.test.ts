import { beforeAll, expect, test } from "bun:test";
import type { SketchVersion } from "@oak/api";
import { evaluateForGrading, initRealm } from "@oak/grader";
import { songBandToWire } from "@oak/strudel/song-compose";
import lift from "../../../content/core/U17/L02/lesson.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { songMakeOf, songTakeBody } from "../lesson/song-make.ts";
import { previewOfSketch } from "../session/sketch-preview.ts";
import { songBandOf, songViewOf } from "./model.ts";
import { detailUpTo, grewSentence, grewView } from "./surfaces-model.ts";
import { takeParts } from "./take-parts.ts";
import { testDetail, testTake } from "./test-song.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});

function sketch(lessonId: string, code: string) {
  const song = songMakeOf(lessonId);
  if (!song) throw new Error(lessonId);
  const { def } = song;
  const version: SketchVersion = {
    sketchId: "sk_1",
    version: 1,
    code,
    meter: def.meter,
    key: def.key,
    bpm: def.bpm,
    band: {
      bandId: "band.unit-song",
      flavour: "flavour.pop",
      mutes: [],
      song: { unitId: def.unit, takeIds: [] },
    },
    analysis: null,
    note: null,
    tutorAssisted: false,
    flags: { lockedTools: [], previewTools: [] },
    createdAt: "2026-11-18T18:00:00.000Z",
  };
  const preview = previewOfSketch(version, { recap: true, song: { ...song, takes: [] } });
  if (preview.kind !== "ready") throw new Error(preview.kind);
  return { ...song, preview };
}

async function save(lessonId: string, code: string) {
  const { def, step, preview } = sketch(lessonId, code);
  const opts = { meter: def.meter, mode: "lesson", lint: null } as const;
  const body = await songTakeBody((source, bars) => evaluateForGrading(source, { ...opts, bars }), {
    def,
    step,
    unitId: def.unit,
    lessonId: step.lesson,
    meter: def.meter,
    songBpm: def.bpm,
    code,
    sketchId: "sk_1",
    sketchVersion: 1,
  });
  const take = testTake(1, step.lesson, code, body.cells, { bpm: body.bpm, labels: body.labels });
  const detail = testDetail([take], { unitId: def.unit, flavour: "flavour.pop" });
  return { def, take, preview, opts, detail };
}

test("U17.L02: hear the final key change, and credit the strings only in their chorus", async () => {
  const ex = lift.steps.at(-1)?.exercise;
  const rich = ex?.tests.find(
    (t) => t.expect === "pass" && "code" in t.response && t.response.code.includes("pad:"),
  );
  if (!rich || !("code" in rich.response)) throw new Error("Missing arranged lift");
  const code = rich.response.code.replace("112/4", "108/4");
  const { def, take, preview, opts, detail } = await save(lift.id, code);
  const view = songViewOf(def, detail, new Set(["term.chorus", "term.verse"]));
  const { played, rests } = takeParts(def, take);
  expect(rests.has("pad@verse1")).toBe(true);
  expect(rests.has("pad@chorus1")).toBe(true);
  expect(rests.has("pad@chorus2")).toBe(false);
  const grown = grewView(view, take.cells, played);
  expect([...grown.fresh].filter((c) => c.startsWith("pad@"))).toEqual(["pad@chorus2"]);
  const sentence = grewSentence(view, take.cells, played);
  expect(sentence).toContain("Listen for your held chords only in the chorus at bar 45.");
  expect(preview).toMatchObject({
    fromBar: 44,
    bars: 8,
    draft: { lessonCtx: { defaultBpm: 108, loopBars: 60 } },
  });
  const live = preview.draft.band?.song;
  if (!live) throw new Error("Missing the stored song");
  for (const band of [live, songBandOf(def, detail, { flavour: detail.flavour })]) {
    const r = await evaluateForGrading(band.live ? code : "", {
      ...opts,
      bars: 60,
      song: songBandToWire(band),
    });
    if (!r.ok) throw new Error("Could not play the song");
    const prefix = band.live ? "" : "band.take.U17.L02.";
    const strings = r.events.filter((e) => e.track === `${prefix}pad`);
    expect(strings.length).toBeGreaterThan(0);
    expect(strings.every((e) => e.beginF >= 44 && e.beginF < 52 && e.gain === 0.5)).toBe(true);
    for (const part of ["mel", "bass", "chords"]) {
      const notes = (start: number) =>
        r.events
          .filter((e) => e.track === prefix + part && e.beginF >= start && e.beginF < start + 8)
          .map((e) => e.midi);
      const c = notes(12);
      expect(c.length).toBeGreaterThan(0);
      if (part === "chords") {
        // Octave doublings can change with voicing. Check each chord at every attack.
        const chords = (start: number, shift: number) =>
          new Set(
            r.events
              .filter((e) => e.track === prefix + part && e.beginF >= start && e.beginF < start + 8)
              .map((e) => `${e.beginF - start}:${(Number(e.midi) + shift) % 12}`),
          );
        expect(chords(44, 0)).toEqual(chords(12, 2));
      } else expect(notes(44)).toEqual(c.map((n) => Number(n) + 2));
    }
  }
});

test("U17.L02: eight bars of literal rests place a four-bar string part twice in the last chorus", async () => {
  const first = lift.steps.at(-1)?.exercise?.tests.find((t) => t.expect === "pass");
  if (!first || !("code" in first.response)) throw Error("Missing twelve-bar song");
  const code = `${first.response.code.replace("112/4", "96/4")}
pad: note("<~!8 [a3,fs4] [a3,e4] [b3,d4] [b3,g4]>").s("strings").gain(.32)`;
  const { def, take, detail, opts, preview } = await save(lift.id, code);
  const view = songViewOf(def, detail, new Set(["term.chorus", "term.verse"]));
  const { played } = takeParts(def, take);
  const grown = grewView(view, take.cells, played);
  expect([...grown.fresh].filter((c) => c.startsWith("pad@"))).toEqual(["pad@chorus2"]);
  expect(grewSentence(view, take.cells, played)).toBe(
    "The song now plays your melody, chords and bass in the verse at bar 5 and both choruses. Listen for your held chords only in the chorus at bar 45. Your take leaves the second line silent.",
  );
  // If a later revision replaces the last chorus, the older take still
  // owns the quiet blocks, but there is no string entrance left to name.
  expect(grewSentence(view, ["pad@verse1", "pad@chorus1"], played)).toBe(
    "Your take leaves the held chords silent in the verse at bar 5 and the chorus at bar 13.",
  );
  expect(preview).toMatchObject({ fromBar: 44, bars: 8 });
  const live = preview.draft.band?.song;
  if (!live) throw Error("No live arrangement");
  for (const band of [live, songBandOf(def, detail, { flavour: detail.flavour })]) {
    const r = await evaluateForGrading(band.live ? code : "", {
      ...opts,
      bars: 60,
      song: songBandToWire(band),
    });
    if (!r.ok) throw Error(r.error.message);
    const strings = r.events.filter((e) => e.track === (band.live ? "pad" : "band.take.U17.L02.pad"));
    expect(strings.map((e) => e.beginF + 1)).toEqual([
      45, 45, 46, 46, 47, 47, 48, 48, 49, 49, 50, 50, 51, 51, 52, 52,
    ]);
    expect(strings.every((e) => e.gain === 0.32 && e.s === "strings")).toBe(true);
    expect(strings.slice(0, 8).map((e) => e.midi)).toEqual(strings.slice(8).map((e) => e.midi));
    expect(r.events.some((e) => e.track === "band.oak.pad" && e.beginF >= 4 && e.beginF < 20)).toBe(false);
  }
});

test("a second line on the same row can fill a written rest", () => {
  const code = `const melVerse = note("g4")
const melChorus = note("e4")
mel: arrange([4, silence], [4, melChorus]).s("vibes")
mel2: arrange([4, melVerse], [4, silence]).s("rhodes")`;
  const { def } = sketch(lift.id, code);
  expect(takeParts(def, { code, labels: { mel: "lead", mel2: "lead" } }).rests.size).toBe(0);
});

test("a source can repeat, hand off between lines and leave part of a section empty", () => {
  const plan = `const bassVerse = note("g2")
const bassChorus = note("e2")
const bassChorus2 = note("a2")
bass: arrange([4, bassVerse], [4, bassChorus], [4, bassChorus2])`;
  const { def } = sketch(lift.id, plan);
  const rest = (extra: string, together = false) =>
    takeParts(def, {
      code: `${plan}\n${extra}`,
      labels: { bass: "bass", pad: "pad", ...(together ? { pad2: "pad" } : {}) },
    }).rests;
  const literal = 'const notes = "<~@4 [~ ~] ~!2 [c4,e4]>"\npad: note(notes).s("strings")';
  const gaps = rest(literal);
  expect(gaps.has("pad@verse1")).toBe(true);
  expect(gaps.has("pad@chorus1")).toBe(false);
  expect(gaps.has("pad@chorus2")).toBe(true);
  expect(rest(`${literal}\npad2: note("<c4!4 ~!4>")`, true).size).toBe(0);
  expect(rest(`${literal}.slow(2)`).size).toBe(0);
  expect(rest('pad: note("<~!999999999 c4>")').size).toBe(0);
  const mask = 'pad: note("[a3,fs4]").s("strings").mask("<0!8 1!4>")';
  expect(rest(mask).has("pad@chorus1")).toBe(true);
  expect(rest(mask).has("pad@chorus2")).toBe(false);
  expect(rest(`${mask}.early(1)`).size).toBe(0);
  expect(rest('pad: n("<0!8 1!4>").scale("C4:major")').size).toBe(0);
});

test("a partial chorus skips Oak's verse and an unmatched bridge plays as a standalone sketch", () => {
  const chorus = sketch(lift.id, 'const melChorus = note("f4 g4")\nmel: arrange([4, melChorus])');
  expect(chorus.preview).toMatchObject({ fromBar: 12, bars: 8, draft: { lessonCtx: { loopBars: 60 } } });
  const separate = sketch(
    lift.id,
    'setcpm(101/4)\nconst melBridge = note("f4 g4")\nmel: arrange([2, melBridge])',
  );
  expect(separate.preview).toMatchObject({
    fromBar: 0,
    bars: 2,
    savedBand: null,
    draft: { band: null, lessonCtx: { defaultBpm: 101, loopBars: 2 } },
  });
});

test("U01.L01: a shared drum line with no hats starts on the first beat and keeps the learner’s tempo", async () => {
  const code = 'setcpm(101/4)\ndrums: s("bd cp [bd bd] rim").gain(.65)';
  const { def, preview, opts, detail } = await save("U01.L01", code);
  expect(preview).toMatchObject({ fromBar: 0, bars: 4, draft: { lessonCtx: { defaultBpm: 101 } } });
  const band = preview.draft.band?.song;
  if (!band) throw new Error("Missing song");
  const saved = songViewOf(def, detail, new Set());
  expect(saved.cells.find((c) => c.section === "intro" && c.part === "hats")?.rests).toBe(true);
  for (const arrangement of [band, songBandOf(def, detail, { flavour: detail.flavour })]) {
    const r = await evaluateForGrading(arrangement.live ? code : "", {
      ...opts,
      bars: 4,
      song: songBandToWire(arrangement),
    });
    if (!r.ok) throw new Error("Missing beat");
    expect(r.bpm).toBe(101);
    const drums = r.events.filter((e) => e.track.endsWith("drums") && e.beginF < 1);
    expect(drums.map((e) => e.s)).toEqual(["bd", "cp", "bd", "bd", "rim"]);
    expect(drums.map((e) => e.beginF)).toEqual([0, 0.25, 0.5, 0.625, 0.75]);
    expect(drums.every((e) => e.gain === 0.65)).toBe(true);
    expect(r.events.some((e) => e.track === "band.oak.hats")).toBe(false);
  }
});

test("the later U07 chorus replaces both lines while How it grew can still play the original", async () => {
  const first = await save(
    "U07.L02",
    'setcpm(96/4)\nmel: n("<[4 ~ 2 0] [8 ~ 6 4] [9 ~ 7 5] [7 ~ 5 3]>").scale("C4:major").s("piano")',
  );
  const code = `setcpm(92/4)
mel: n("0 2 4@2 3 1 ~ ~").scale("C4:major").s("piano")
vox: n("~ 0 2 4@2 3 1 ~").scale("C4:major").s("rhodes").gain(.7)`;
  const { def, take, opts } = await save("U07.L11", code);
  const second = { ...take, id: 2, sketchId: "sk_2" };
  const { flavour } = first.detail;
  const history = { flavour, takes: [first.take, second] };
  const earlier = songBandOf(def, detailUpTo(history, first.take.id), { flavour });
  const together = songBandOf(def, history, { flavour });
  const live = songBandOf(def, first.detail, { flavour, live: songMakeOf("U07.L11")?.step ?? null });
  for (const band of [live, together, earlier]) {
    const r = await evaluateForGrading(band.live ? code : "", {
      ...opts,
      bars: 20,
      song: songBandToWire(band),
    });
    if (!r.ok) throw new Error("Missing first chorus");
    const melody = r.events.filter((e) => e.track === "band.take.U07.L02.mel");
    const prefix = band.live ? "" : "band.take.U07.L11.";
    const lead = r.events.filter((e) => e.track === `${prefix}mel`);
    const echo = r.events.filter((e) => e.track === `${prefix}vox`);
    if (band !== earlier) {
      expect(melody).toHaveLength(0);
      expect(r.bpm).toBe(92);
      expect(lead).toHaveLength(40);
      expect(lead[0]?.beginF).toBe(12);
      expect(echo.map((e) => [e.beginF, e.midi])).toEqual(lead.map((e) => [e.beginF + 0.125, e.midi]));
    } else {
      expect(r.bpm).toBe(96);
      expect(melody).toHaveLength(24);
      expect(melody[0]).toMatchObject({ beginF: 12, midi: 67 });
      expect([...lead, ...echo]).toHaveLength(0);
    }
  }
});
