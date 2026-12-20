import { expect, test } from "bun:test";
import { evaluateForGrading } from "@oak/grader";
import {
  firstDifference,
  matchDifference,
  phraseEvents,
  replyDifference,
  rhythmDifference,
} from "./compare.ts";
import { pitchPair } from "./pitch-pair.ts";
import { firstRevision } from "./revision.ts";

async function hear(code: string, bars = 1) {
  const ev = await evaluateForGrading(code, { mode: "lesson", bars, lint: null, meter: "4/4" });
  if (!ev.ok) throw Error(ev.error.message);
  return phraseEvents(ev, "4/4");
}
const melody = 'note("f3 b3").s("piano")';
const band = { bars: 1, bpm: 92, band: [] };

test("the full pitch check rejects tuned drums and noise, but a rhythm check can use their starts", async () => {
  const target = await hear(melody);
  for (const name of ["bd", "white", "hh"]) {
    const mine = await hear(`note("f3 b3").s("${name}")`);
    expect(firstDifference(target, mine)?.issue, name).toBe("drum");
    expect(rhythmDifference(target, mine, "4/4"), name).toBeNull();
    expect(replyDifference(target, mine)?.issue).toBe("drum");
  }
  const drums = await hear('s("lt snap")');
  expect(firstDifference(drums, await hear('s("ht snap")'))?.issue).toBe("drum");
  expect(firstDifference(drums, await hear('s("lt cb")'))?.issue).toBe("drum");
  expect(firstDifference(await hear('s("sd hh")'), await hear('s("snare ch")'))).toBeNull();
});

test("judge and replay the pitch heard after sampling, keeping synth pitch and valid alternatives", async () => {
  const target = await hear(melody);
  const match = await hear('note("f4 b4").s("piano").speed(.5)');
  expect(firstDifference(target, match)).toBeNull();
  expect(firstRevision(target, match, band)).toBeNull();
  expect(firstDifference(target, await hear('note("f3 b3").s("sine").speed(2)'))).toBeNull();
  const shifted = await hear(`${melody}.speed(2)`);
  const miss = firstDifference(target, shifted);
  expect(miss?.issue).toBe("pitch");
  expect(miss?.cue).toContain("octave");
  if (!miss) throw Error("No pitch difference");
  const pair = pitchPair(target, shifted, miss);
  if (!pair) throw Error("No comparison");
  expect((await hear(pair.code, 2)).map((n) => n.midi)).toEqual([53, 53, 65, 65]);
  expect(firstRevision(shifted, target, band)?.note).toContain("F4 → F3");
  expect(firstDifference(await hear("note(60)"), await hear("note(60.35)"))?.cue).toContain("higher");
  expect(firstDifference(await hear("note(60)"), await hear("note(59.65)"))?.cue).toContain("lower");
});

test("silent samples cannot supply attacks, alter a reply or count as extra sounds", async () => {
  for (const source of [melody, 's("rim sd")']) {
    const target = await hear(source);
    for (const modifier of [".gain(0)", ".velocity(0)", ".postgain(0)", ".clip(0)", ".speed(0)"]) {
      const muted = await hear(source + modifier);
      expect(firstDifference(target, muted)?.issue, modifier).toBe("silent");
      expect(rhythmDifference(target, muted, "4/4")?.issue, modifier).toBe("silent");
      const doubled = await hear(`stack(${source},${source}${modifier})`);
      expect(firstDifference(target, doubled), modifier).toBeNull();
      expect(replyDifference(target, doubled), modifier).toBeNull();
    }
    expect(firstDifference(target, await hear(`${source}.gain(.12)`))).toBeNull();
    expect(firstDifference(target, await hear(`${source}.gain("1 .02")`))?.issue).toBe("missing");
    expect(firstDifference(target, await hear(`stack(${source},${source})`))?.issue).toBe("extra");
  }
});

test("a silent layer cannot mask the audible quiet part before matching", async () => {
  const target = await hear(melody);
  for (const edit of [".speed(0)", ".clip(0)", ".gain(0)"]) {
    const mine = await hear(`stack(${melody}.gain(.04), s("bd").gain(1)${edit})`);
    expect(firstDifference(target, mine), edit).toBeNull();
  }
});

test("same-time voices compare as a group, including repeated pitches with different holds or accents", async () => {
  for (const [voice, detail] of [
    ['note("g3")', "length"],
    ['s("sd")', "gain"],
  ] as const) {
    const control = detail === "length" ? "clip" : detail;
    const layer = (a: number, b: number) =>
      hear(`stack(${voice}.${control}(${a}), ${voice}.${control}(${b}))`);
    const target = await layer(0.25, 0.75);
    const same = await layer(0.75, 0.25);
    expect(matchDifference(target, same, detail, "4/4", false)).toBeNull();
    expect(replyDifference(target, same, detail)).toBeNull();
    expect(matchDifference(target, await layer(0.75, 0.75), detail, "4/4", false)?.issue).toBe(detail);
    expect(firstDifference(target, await hear(voice))?.issue).toBe("missing");
  }
});
