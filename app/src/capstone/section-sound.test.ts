// Run the actual brief pieces in the same Strudel grader as the workspace.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { evalHeadless } from "@oak/grader/testing";
import { anchorsOf } from "./anchors.ts";
import { checklistOf } from "./checklist.ts";
import { capstone, gradePiece } from "./test-support.ts";
import { rowExtras } from "./wave5.ts";

setDefaultTimeout(30_000);

function song(id: string) {
  const first = capstone(id).brief?.tests.find((t) => t.expect === "pass");
  if (!first || !("code" in first.response)) throw new Error(`No reference for ${id}`);
  return first.response.code;
}

function mask(code: string, bars: string, pitchesOnly = false) {
  const tracks = pitchesOnly ? /^(mel|bass|chords): .*$/gm : /^\w+: .*$/gm;
  return code.replace(tracks, `$&.mask("<${bars}>")`);
}

async function onlyMiss(id: string, code: string, rule: string) {
  const r = await gradePiece(id, code);
  expect(r.status).toBe("fail");
  expect(r.score).toBeLessThan(1);
  const open = r.rubric?.filter((x) => x.required && !x.ok);
  expect(open?.map((x) => x.ruleId)).toEqual([rule]);
  return r;
}

describe("C3 hears the returns as well as reading their lengths", () => {
  const demo = song("C3");
  const quietVerse = mask(demo, "1!16 0!8 1!16");
  const pedal = `${quietVerse}\npad: note("<~!16 c4@8 ~!16>").s("sine")`;

  test("96 seconds on paper does not cover 24 empty bars, a last hit or a drum loop", async () => {
    const silent = mask(demo, "1!16 0!24");
    const { events } = await evalHeadless(silent, 40);
    expect(events.some((e) => e.onset >= 16)).toBe(false);
    await onlyMiss("C3", silent, "duration");
    await onlyMiss("C3", mask(demo, "1!16 0!23 1"), "duration");
    await onlyMiss("C3", mask(demo, "1!16 0!24", true), "duration");
    await onlyMiss("C3", `${silent}\npad: note("c3").s("bd")`, "duration");
  });

  test("a drum sample with MIDI data cannot stand in for each of the opening parts", async () => {
    // Turning a pitched track into a drum sample removes its sounding notes, failing `parts`
    // (and any downstream rule that listens to that track's pitches).
    for (const [track, expected] of [
      ["mel", ["contrast", "parts", "leadsheet"]],
      ["bass", ["parts", "groove-lock"]],
      ["chords", ["parts"]],
    ] as const) {
      const r = await gradePiece("C3", demo.replace(new RegExp(`^${track}: .*`, "m"), '$&.s("bd")'));
      expect(r.status).toBe("fail");
      expect(r.score).toBeLessThan(1);
      expect(r.rubric?.filter((x) => x.required && !x.ok).map((x) => x.ruleId)).toEqual([...expected]);
    }
  });

  test("a long note can fill both halves and two players can trade sparse phrases", async () => {
    expect((await gradePiece("C3", pedal)).status).toBe("pass");
    const handoff = `${quietVerse}
pad: note("<~!17 c4 ~!22>").s("sine")
lead: note("<~!22 g4 ~!17>").s("sine")`;
    expect((await gradePiece("C3", handoff)).status).toBe("pass");
    await onlyMiss("C3", `${pedal}.gain(0)`, "duration");
  });

  test("a clipped hold ends on the boundary. The open row links to the missing second half", async () => {
    const r = await onlyMiss("C3", `${pedal}.clip(.5)`, "duration");
    const rules = capstone("C3").brief?.rubric ?? [];
    const detail = checklistOf(rules, r).find((x) => x.id === "duration")?.detail;
    expect(detail).toContain("verse, bars 21–24");
    const anchors = anchorsOf(rules, new Set(["duration"]), null, 40, { duration: detail });
    expect(anchors.duration).toEqual({ from: 21, to: 24 });
    const extras = rowExtras(rules, r, { bars: 40, bpm: 100, durationSec: 96, meter: "4/4", form: null });
    // A note accompanies the bar-specific feedback. A duration row would hide it.
    expect(extras.duration).toEqual({ kind: "note", text: "1:36 of at least 1:30 (40 bars at 100 BPM)." });
    const blankChorus = await onlyMiss("C3", mask(demo, "1!32 0!8"), "duration");
    expect(checklistOf(rules, blankChorus).find((x) => x.id === "duration")?.detail).toContain(
      "chorus, bars 33–40",
    );
  });
});

describe("C7 and CF-A let the groove carry a return", () => {
  for (const [id, part, bars] of [
    ["C7", "bars", "1!16 0!8 1!16"],
    ["CF-A", "duration", "1!16 0!8 1!36"],
    ["CF-A", "duration", "1!40 0!8 1!12"],
  ] as const) {
    test(`${id} hears a drum break and catches an empty section under ${bars}`, async () => {
      const piece = song(id);
      await onlyMiss(id, mask(piece, bars), part);
      expect((await gradePiece(id, mask(piece, bars, true))).status).toBe("pass");
    });
  }

  test("a bass entrance, three full bars of rest and a staggered outro stay legal", async () => {
    const intro = song("CF-A")
      .replace("const ", 'const bassIntro = n("0").mask("<1 0!3>")\nconst ')
      .replace("arrange([8, bassVerse]", "arrange([4, bassIntro], [8, bassVerse]")
      .replace(/arrange\(\[8, (?=chordsVerse|melVerse)/g, "arrange([4, silence], [8, ")
      .replaceAll("!48 ", "!52 ")
      .replace(/^(kick|snare|hats): .*$/gm, '$&.mask("<0!4 1!60>")');
    const { events } = await evalHeadless(intro, 64);
    expect(events.some((e) => e.onset >= 1 && e.onset < 4)).toBe(false);
    expect((await gradePiece("CF-A", intro)).status).toBe("pass");
  });
});
