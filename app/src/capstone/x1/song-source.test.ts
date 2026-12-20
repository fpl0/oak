import { describe, expect, mock, test } from "bun:test";
import type { SongDef } from "@oak/api";

mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [], skills: { nodes: [] } }),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({ toolbox: [], skills: { nodes: [] } }) },
  useContent: () => ({ data: { toolbox: [], skills: { nodes: [] } } }),
}));

const { songRealism, songStimulus } = await import("./SongSource.tsx");

const STANDARD = {
  id: "song.five-foot-two",
  meter: "4/4",
  swing: { subdivision: 8, amount: 1 / 3 },
  answerKey: {
    bars: 32,
    code: "",
    layers: {
      drums: 's("bd ~ bd ~, ~ sd ~ sd, rd*8").gain(.4)',
      bass: 'n("<0 4>").scale("C2:major").s("upright")',
      chords: 'note("<[c3,e3,g3]>").struct("~ x ~ x").s("jazzgtr").gain(.5)',
      melody: 'n("<2 4>").scale("C4:major").s("piano")',
    },
  },
} as unknown as SongDef;

describe("songStimulus and songRealism", () => {
  test("songStimulus includes ref_drums when drums layer exists and never appends piano to drums", () => {
    const full = songStimulus(STANDARD, ["melody", "bass", "chords", "drums"]);
    expect(full.tracks).toEqual(["ref_mel", "ref_bass", "ref_chords", "ref_drums"]);
    expect(full.code).toContain('ref_drums: s("bd ~ bd ~, ~ sd ~ sd, rd*8").gain(.4)');
    expect(full.code).not.toContain('rd*8").gain(.4).s("piano")');

    // Auto-includes drums when band layers are requested without naming drums explicitly.
    const band = songStimulus(STANDARD, ["melody", "bass", "chords"]);
    expect(band.tracks).toContain("ref_drums");

    // Melody-only request (X1.S1) does not pull in drums.
    const melOnly = songStimulus(STANDARD, ["melody"]);
    expect(melOnly.tracks).toEqual(["ref_mel"]);
  });

  test("songRealism applies songSwing from R0 and supports CF-T fixed R2 realism", () => {
    const r0 = songRealism(STANDARD, 0);
    expect(r0.level).toBe(0);
    expect(r0.songSwing).toEqual({ amount: 1 / 3, unitsPerBar: 4 });
    expect(r0.swing).toBeNull();
    expect(r0.timingMs).toBe(0);

    const cft = songRealism(STANDARD, 2);
    expect(cft.level).toBe(2);
    expect(cft.songSwing).toEqual({ amount: 1 / 3, unitsPerBar: 4 });
    expect(cft.timingMs).toBe(15);
    expect(cft.velocity).toBe(0.1);
    expect(cft.room).toBe(0.3);
    expect(cft.buried).toBeNull();
    expect(cft.leadSound).toBeNull();
  });
});
