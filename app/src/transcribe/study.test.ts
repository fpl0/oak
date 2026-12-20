import { describe, expect, test } from "bun:test";
import type { LadderSong } from "@oak/api";
import { lintOak, meterTool } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import toolbox from "../../../content/toolbox.ts";
import { changesOfCode, type SongGiven } from "./song.ts";
import { addStudyChart, companionStudy, type Study, studyFrame } from "./study.ts";

const after: SongGiven = {
  songId: "study.after-rain",
  title: "After Rain",
  year: 2026,
  bpm: 58,
  meter: "6/8",
  key: { tonic: "F", mode: "major" },
  pickupBeats: null,
  bars: 12,
  phrases: [
    [1, 4],
    [5, 8],
    [9, 12],
  ],
  swing: false,
  form: "12-bar blues",
};
describe("when listening from blank", () => {
  test("silent frames give the named parts, tempo and bar positions, never the first note", async () => {
    for (const [level, given] of [
      [5, { ...after, meter: "3/4", bpm: 102 }],
      [6, after],
    ] as const) {
      const code = studyFrame(level, given);
      const played = await evalHeadless(code, 12);
      expect(played.cps).toBeCloseTo(given.bpm / 60 / (level === 5 ? 3 : 2));
      expect(played.events).toHaveLength(0);
      expect(code).toContain("melody:");
      expect(changesOfCode(code, 12, false)).toEqual(level === 6 ? Array(12).fill("") : null);
      const local = lintOak(
        code,
        {
          meter: given.meter,
          profile: "graded",
          key: given.key,
          unlocked: new Set([meterTool(given.meter)]),
          allowPreview: false,
        },
        toolbox,
      );
      expect(local.used).toContain(meterTool(given.meter));
      expect(local.locked).not.toContain(meterTool(given.meter));
      expect(local.locked).toContain("tb.note");
    }
  });
  test("starting with bass alone does not cut off the chart or replace any code", () => {
    const draft =
      'setcpm(58/2)\nbass: note("<f2 f2 f2 f2 bb1 bb1 f2 f2 c2 bb1 f2 f2>").s("ebass") // first pass';
    const added = addStudyChart(draft, 12);
    expect(added).toStartWith(draft);
    expect(changesOfCode(added ?? "", 12, false)).toEqual(Array(12).fill(""));
    for (const extra of ["chords: silence", "comp: n(0)", 'keys: chord("Eb7").voicing()'])
      expect(addStudyChart(`${draft}\n${extra}`, 12)).toBeNull();
  });
  test("the other study is named accurately and never opens a locked or unrelated tune", () => {
    const info = { style: "Blues", listenFor: "Hum the low note." };
    const song: LadderSong = {
      songId: "study.last-tram",
      title: "Last Tram",
      level: 6,
      year: 2026,
      study: info,
      phrases: after.phrases,
      status: "open",
      lockedReason: null,
      passedStages: [],
      passedPhrases: [],
    };
    const study: Study = { ...info, phrases: after.phrases, passed: ["bass"], shown: ["changes"] };
    const here = { songId: after.songId, ladderLevel: 6, gymId: null, study };
    const fresh = { ...song, title: "Matchbox", songId: "study.matchbox" };
    expect(companionStudy([{ ...song, started: true }, fresh], here)?.label).toBe("Try Matchbox");
    expect(
      companionStudy(
        [
          { ...song, status: "done" },
          { ...fresh, started: true },
        ],
        here,
      )?.label,
    ).toBe("Continue Matchbox");
    expect(companionStudy([song], here)?.label).toBe("Try Last Tram");
    expect(companionStudy([{ ...song, started: true }], here)?.label).toBe("Continue Last Tram");
    expect(companionStudy([{ ...song, status: "done" }], here)?.label).toBe("Practise Last Tram");
    expect(
      companionStudy(
        [
          { ...song, level: 5 },
          { ...song, status: "locked" },
          { ...song, songId: after.songId ?? "" },
        ],
        here,
      ),
    ).toBeUndefined();
    expect(companionStudy([song], { ...here, gymId: "gym" })).toBeUndefined();
  });
});
