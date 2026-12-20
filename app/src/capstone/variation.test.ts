import { describe, expect, test } from "bun:test";
import { ROOM } from "./e2e/variation-piece.ts";
import { analysePiece, capstone } from "./test-support.ts";
import {
  checkVariation,
  type Spot,
  tryVariation,
  type VariationProject,
  variationClip,
  variationMix,
  variationProject,
  variationSpots,
} from "./variation.ts";

function patch(code: string, spot: Spot, input: string) {
  const change = tryVariation(code, spot, input);
  if ("code" in change) return change.code;
  throw new Error(change.error);
}

async function example(id: VariationProject, source?: string) {
  const answer = capstone(id).brief?.tests.find((t) => t.expect === "pass")?.response;
  if (!answer || !("code" in answer)) throw new Error(id);
  const code = source ?? answer.code;
  const { n, bars } = await analysePiece(id, code);
  const spots = variationSpots(id, code, n.all);
  const spot = spots[0];
  if (!spot) throw new Error(`No editable part in ${id}`);
  return { code, bars, n, spots, spot };
}

describe("optional revision by ear", () => {
  test("opens at the melody session of C2–3 and on real pitched material in C4–6", () => {
    for (const id of ["C2", "C3"]) {
      expect(variationProject(id, 0)).toBeNull();
      expect(variationProject(id, 1)).toBe(id);
    }
    for (const id of ["C4", "C5", "C6"]) expect(variationProject(id, 0)).toBe(id);
    for (const id of ["C0", "C1", "C7", "CF-A", "__proto__"]) expect(variationProject(id, 2)).toBeNull();
    expect(variationSpots("C4", "", [])).toEqual([]);
  });

  test("C2 Room to Land accepts a new, syncopated last bar and preserves every other layer", async () => {
    const { n, spot, bars, spots } = await example("C2", ROOM);
    expect(spot).toMatchObject({ track: "mel", kind: "note", bar: 8, bars: [8] });
    expect(variationClip(spot, bars)).toEqual({ fromBar: 6, bars: 2 });
    const code = patch(ROOM, spot, "g5 [e5 d5] c5 ~");
    expect(code).toBe(ROOM.replace("[e5 d5 c5 ~]", "[g5 [e5 d5] c5 ~]"));
    const out = await analysePiece("C2", code);
    expect(out.bars).toBe(bars);
    expect(out.n.bpm).toBe(96);
    expect(out.n.byTrack.mel?.slice(-4).map((e) => e.midi)).toEqual([79, 76, 74, 72]);
    expect(checkVariation(spot, n.all, out.n.all)).toBeNull();
    expect(checkVariation(spot, n.all, n.all)).toContain("same");
    const bass = spots.find((s) => s.track === "bass");
    if (!bass) throw new Error("Missing bass");
    const newBass = await analysePiece("C2", patch(ROOM, bass, "c2 ~ g1 c2"));
    expect(checkVariation(bass, n.all, newBass.n.all)).toBeNull();
    expect(checkVariation(spot, n.all, newBass.n.all)).toContain("outside");
    expect(variationMix("solo", bass.track)).toEqual({ solo: "bass", muted: new Set() });
    expect(variationMix("backing", bass.track)).toEqual({ solo: null, muted: new Set(["bass"]) });
    expect(variationMix("all", bass.track)).toEqual({ solo: null, muted: new Set() });
    for (const bad of ["~ ~ ~", "[d4", "e4 d5]", "x", "d4*1000", 'c5").gain(10)//']) {
      expect(tryVariation(ROOM, spot, bad)).toHaveProperty("error");
    }
  });

  test("C3 goes to the last chorus and discloses every return of that phrase", async () => {
    const { code, spot, spots, n, bars } = await example("C3");
    expect(spot).toMatchObject({ kind: "n", track: "mel", bar: 40, bars: [12, 16, 28, 32, 36, 40] });
    expect(variationClip(spot, bars)).toEqual({ fromBar: 38, bars: 2 });
    const first = spots.find((s) => s.from === spot.from && s.bar === 12);
    if (!first) throw new Error("Cannot listen to the first chorus");
    expect(variationClip(first, bars)).toEqual({ fromBar: 10, bars: 2 });
    const answer = "4 [~ 3] 2 0";
    expect(patch(code, first, answer)).toBe(patch(code, spot, answer));
    const out = await analysePiece("C3", patch(code, spot, answer));
    expect(out.bars).toBe(bars);
    expect(checkVariation(spot, n.all, out.n.all)).toBeNull();
    expect(checkVariation({ ...spot, bars: [40] }, n.all, out.n.all)).toContain("outside");
  });

  for (const id of ["C4", "C5", "C6"] as const)
    test(`${id} changes one written pitch, retaining its rhythm and each repeat`, async () => {
      const { code, spot, n, bars } = await example(id);
      expect(spot.ending).toBe(false);
      expect(spot.track).toBe("mel");
      const input = spot.kind === "n" ? "3" : "d4";
      expect(tryVariation(code, spot, `${input} ${input}`)).toHaveProperty("error");
      const out = await analysePiece(id, patch(code, spot, input));
      expect(out.bars).toBe(bars);
      expect(checkVariation(spot, n.all, out.n.all)).toBeNull();
      const before = n.byTrack.mel ?? [],
        after = out.n.byTrack.mel ?? [];
      expect(after.map((e) => [e.onset, e.dur])).toEqual(before.map((e) => [e.onset, e.dur]));
      const moved = after.filter((e, i) => e.midi !== before[i]?.midi);
      expect(moved.map((e) => 1 + Math.floor(e.onset[0] / e.onset[1]))).toEqual(spot.bars);
      expect(checkVariation(spot, n.all, after)).toContain("outside");
    });

  test("the single-pitch edit allows a chromatic neighbour and rejects changes to a second pitch or the rhythm", async () => {
    const source = 'mel: n("4 5 6 7").scale("A4:minor").s("piano")';
    const { spot, n } = await example("C4", source);
    const check = async (text: string) =>
      checkVariation(spot, n.all, (await analysePiece("C4", source.replace("4 5", text))).n.all);
    expect(await check("4# 5")).toBeNull();
    expect(await check("4# 6")).toContain("outside");
    expect(await check("4#@2 5")).toContain("outside");
    expect(await check("99 5")).toContain("heard");
  });

  test("a shared source is never quietly edited across tracks", async () => {
    const code = 'const shared = note("a3 b3 c4 d4")\nmel: shared.s("piano")\nbass: shared.s("ebass")';
    const { n } = await analysePiece("C2", code);
    expect(n.byTrack.mel?.length).toBeGreaterThan(0);
    expect(n.byTrack.bass?.length).toBeGreaterThan(0);
    expect(variationSpots("C2", code, n.all)).toEqual([]);
    expect(variationSpots("C5", code, n.all)).toEqual([]);
  });
});
