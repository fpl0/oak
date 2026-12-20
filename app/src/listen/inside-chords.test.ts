import { beforeAll, expect, test } from "bun:test";
import { R, rat } from "@oak/content-kit";
import { evaluateForGrading, initRealm, normalize } from "@oak/grader";
import { insideWriting } from "./inside-chords.ts";
import { puzzles } from "./rebuild/puzzles.ts";
import { inBar, pc, pitch, time } from "./write/answer-notes.ts";
import { matchDifference, replyDifference } from "./write/compare.ts";
import { writingSong } from "./write/phrase.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

// Each edit plays the experiment over the same bass. The other ways to
// answer the call remain open to the learner.
const replies: Record<string, [string, string][]> = {
  "U05.L02": [
    ["[f3,ab3,c4]", "[f3,[a3 ab3],c4]"],
    ["[ab3,c4,f4]", "[[a3 ab3],c4,f4]"],
    ["[a3,c4,f4]", "[[ab3 a3],c4,f4]"],
    ["[c4,f4,ab4]", "[c4,f4,[a4 ab4]]"],
    ["[f3,c4,a4]", "[f3,c4,[ab4 a4]]"],
    ["[ab3,f4,c5]", "[[a3 ab3],f4,c5]"],
  ],
  "U12.L02": [
    ["[c#4,f#4]", "[c4,f#4]"],
    ["[f#3,c4]", "[f#3,c#4]"],
    ["[f#3,c#4]", "[f#3,c4]"],
    ["[f#3,c4]", "[f#3,c#4]"],
    ["[c3,f#3]", "[c#3,f#3]"],
    ["[c#3,f#4]", "[c3,f#4]"],
  ],
  "U16.L03": [
    ["[e3,bb3]", "[[f3 e3],bb3]"],
    ["[bb3,e4]", "[bb3,[c4 e4]]"],
    ["[bb3,e4]", "[bb3,[f4 e4]]"],
    ["[bb3,e4]", "[bb3,[d4 e4]]"],
    ["[bb3,e4]", "[bb3,[f4 e4]]"],
    ["[e3,bb3]", "[[g3 e3],bb3]"],
  ],
};

for (const study of insideWriting) {
  const { unit } = study;
  test(`${unit} · hear the moving voice and play a reply against the same bass`, async () => {
    const band = puzzles.get(unit);
    const edits = replies[unit];
    if (!band || !edits) throw Error(unit);
    expect(edits).toHaveLength(study.lines.length);
    for (const [i, [from, to]] of edits.entries()) {
      const line = study.lines[i];
      if (!line?.includes(from)) throw Error(`${unit} take ${i + 1}`);
      const { code, bars, meter } = writingSong(band, study, line, { reply: line.replace(from, to) });
      const result = await evaluateForGrading(code, { meter, bars, lint: null, mode: "lesson" });
      if (!result.ok) throw Error(result.error.message);
      expect(result.truncated).toBe(false);
      const { byTrack } = normalize(result, { meter });
      const part = byTrack[unit === "U16.L03" ? "chords" : "keys"] ?? [];
      const call = part.filter((e) => time(e) < band.bars);
      const reply = part.slice(call.length).map((e) => ({ ...e, onset: R.sub(e.onset, rat(band.bars)) }));
      const one = inBar(call, 0).sort((a, b) => pitch(a) - pitch(b));
      const two = inBar(call, 1).sort((a, b) => pitch(a) - pitch(b));
      expect(one).toHaveLength(unit === "U05.L02" ? 3 : 2);
      expect(two).toHaveLength(one.length);
      const steps = two.map((e, n) => Math.abs(pitch(e) - pitch(one[n])));
      expect(steps.filter((step) => step !== 0)).toEqual([1]);
      const moved = steps.indexOf(1);
      const pitches = new Set([pc(one[moved]), pc(two[moved])]);
      expect(pitches).toEqual(new Set(unit === "U05.L02" ? [8, 9] : unit === "U12.L02" ? [0, 1] : [1, 2]));

      // Repeating bar one instead of hearing the change should send the ear
      // to the right voice even when the third or seventh is on top.
      const repeat = two.map((e, n) => ({ ...e, midi: pitch(one[n]) }));
      const miss = matchDifference(two, repeat, undefined, meter, false);
      expect(miss).toMatchObject({ issue: "pitch", at: 1 });
      expect(miss?.cue).toContain(moved === 0 ? "lowest" : moved === one.length - 1 ? "highest" : "inner");
      const difference = replyDifference(call, reply, undefined, meter);
      expect(difference?.at).toBe(unit === "U16.L03" ? 2.5 : 1);
      if (unit === "U05.L02") {
        expect(one.map(pc)).toEqual(expect.arrayContaining([0, 5]));
        expect(reply.filter((e) => time(e) === 1.5).map(pitch)).toEqual([pitch(two[moved])]);
      } else if (unit === "U12.L02") {
        expect(one.map(pc)).toContain(6);
        expect(
          inBar(reply, 1)
            .map(pitch)
            .sort((a, b) => a - b),
        ).toEqual(one.map(pitch));
      } else {
        expect(inBar(call, 2).map(time)).toEqual([2, 2, 2.5, 2.5]);
        expect(reply.filter((e) => time(e) === 2.75).map(pc)).toEqual([4]);
      }
    }
  });
}
