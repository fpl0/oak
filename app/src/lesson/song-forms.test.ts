import { beforeAll, expect, test } from "bun:test";
import { type EvalResult, evaluateForGrading, harmonyView, initRealm, normalize } from "@oak/grader";
import { songBandToWire } from "@oak/strudel/song-compose";
import chorus from "../../../content/advanced/A2/L02/lesson.ts";
import styles from "../../../content/advanced/A2/L06/lesson.ts";
import pickup from "../../../content/core/U07/L08/lesson.ts";
import answer from "../../../content/core/U09/L01/lesson.ts";
import verse from "../../../content/core/U09/L02/lesson.ts";
import bridge from "../../../content/core/U09/L03/lesson.ts";
import build from "../../../content/core/U09/L04/lesson.ts";
import intro from "../../../content/core/U09/L05/lesson.ts";
import outro from "../../../content/core/U09/L06/lesson.ts";
import carve from "../../../content/core/U09/L07/lesson.ts";
import lift from "../../../content/core/U17/L02/lesson.ts";
import changeKey from "../../../content/core/U17/L03/lesson.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { songBandOf } from "../song/model.ts";
import { testTake } from "../song/test-song.ts";
import { pieceSpan } from "../workbench/piece-span.ts";
import { songMakeOf, songPreviewOf, songTakeBody, todayLoopOf } from "./song-make.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});

test("form previews start at the brief, grow for a longer arrangement and leave ordinary takes alone", () => {
  const opening = [
    [pickup, 5],
    [verse, 16],
    [bridge, 16],
    [intro, 12],
    [outro, 16],
    [carve, 16],
    [lift, 12],
    [changeKey, 8],
    [chorus, 8],
    [styles, 8],
  ] as const;
  for (const [lesson, bars] of opening) {
    const song = songMakeOf(lesson.id);
    const make = lesson.steps.at(-1)?.exercise;
    if (!song || make?.kind !== "code-make") throw new Error(lesson.id);
    const preview = songPreviewOf(song.step, make);
    expect(preview?.bars).toBe(bars);
    expect(preview?.note).toContain(song.step.today);
    expect(preview?.note).toContain("Today’s code");
    if (lesson.id === carve.id) {
      const extended = make.tests.find(
        (t) => t.expect === "pass" && "code" in t.response && t.response.code.includes("Verse2"),
      );
      if (!extended || !("code" in extended.response)) throw new Error("Missing longer carve");
      expect(pieceSpan(extended.response.code, bars)).toBe(20);
    }
  }
  const ordinary = songMakeOf(answer.id);
  const make = answer.steps.at(-1)?.exercise;
  if (!ordinary || make?.kind !== "code-make") throw new Error(answer.id);
  expect(songPreviewOf(ordinary.step, make)).toBeNull();
  expect(answer.steps.at(-1)?.ui.loopBars).toBe(8);
  expect(build.steps.at(-1)?.ui.loopBars).toBe(12);
});

test("the 16-bar lead sheet spells every chord like the piano with the root bass in the editor", async () => {
  const page = bridge.steps.find((s) => s.id === "S4");
  const ex = page?.exercise;
  const chart = page?.ui.leadSheet?.chords;
  if (ex?.kind !== "code-modify" || !chart || typeof chart === "string" || !("chart" in chart))
    throw new Error("No page");
  const ctx = { meter: bridge.meter, key: bridge.key, bars: 16 };
  for (const code of [ex.code.starter, ...ex.reference.solutions]) {
    const r = await evaluateForGrading(code.replace(/[⟪⟫]/g, ""), {
      mode: "lesson",
      bars: 16,
      meter: bridge.meter,
      lint: null,
    });
    if (!r.ok) throw new Error("The page did not play");
    const slots = harmonyView(normalize(r, ctx), ctx).slots;
    expect(slots).toHaveLength(16);
    expect(chart.chart).toEqual(slots.map((s, i) => ({ bar: i + 1, beat: 1, symbol: s.symbol })));
  }
});

test("the live and saved song both place B B A in bars 37–48 without altering the written A A B A", async () => {
  const song = songMakeOf(bridge.id);
  const ex = bridge.steps.at(-1)?.exercise;
  const answer = ex?.tests.find(
    (t) => t.expect === "pass" && "code" in t.response && t.response.code.includes("bass:"),
  );
  if (!song || !answer || !("code" in answer.response)) throw new Error("Expected an AABA with bass");
  const { def, step } = song;
  const code = answer.response.code.replace("112/4", "100/4");
  const opts = { mode: "lesson", meter: def.meter, lint: null } as const;
  const sketch = await evaluateForGrading(code, { ...opts, bars: 16 });
  const body = await songTakeBody((source, bars) => evaluateForGrading(source, { ...opts, bars }), {
    def,
    step,
    lessonId: step.lesson,
    meter: def.meter,
    unitId: def.unit,
    songBpm: def.bpm,
    code,
    sketchId: "sk_a",
    sketchVersion: 1,
  });
  const take = testTake(1, step.lesson, code, body.cells, { bpm: body.bpm, labels: body.labels });
  const flavour = "flavour.pop";
  const live = songBandOf(def, null, { flavour, live: step });
  const saved = songBandOf(def, { flavour, takes: [take] }, { flavour });
  const notes = (r: EvalResult, from: number, bars: number, prefix = "") => {
    if (!r.ok) throw new Error("Song did not play");
    expect(r.bpm).toBe(100);
    return r.events
      .filter(
        (e) =>
          e.track.startsWith(prefix) &&
          ["mel", "bass", "chords"].includes(e.track.slice(prefix.length)) &&
          e.beginF >= from &&
          e.beginF < from + bars,
      )
      .map((e) => [e.track.slice(prefix.length), e.beginF - from, e.endF - from, e.midi, e.gain]);
  };
  const a = notes(sketch, 0, 4);
  const b = notes(sketch, 8, 4);
  expect(a.length).toBeGreaterThan(0);
  expect(b.length).toBeGreaterThan(0);
  expect(b).not.toEqual(a);
  expect(notes(sketch, 4, 4)).toEqual(a);
  expect(notes(sketch, 12, 4)).toEqual(a);
  expect(todayLoopOf(def, step)).toEqual({ from: 36, bars: 12 });
  for (const band of [live, saved]) {
    const prefix = band.live ? "" : `band.take.${step.lesson}.`;
    const r = await evaluateForGrading(band.live ? code : "", {
      ...opts,
      bars: 64,
      song: songBandToWire(band),
    });
    expect(notes(r, 0, 36, prefix)).toEqual([]);
    expect(notes(r, 36, 4, prefix)).toEqual(b);
    expect(notes(r, 40, 4, prefix)).toEqual(b);
    expect(notes(r, 44, 4, prefix)).toEqual(a);
    expect(notes(r, 48, 16, prefix)).toEqual([]);
  }
});
