// Release, cover and export need to agree on the whole audible phrase. Exercise
// the real headless Strudel and the offline renderer’s source and length checks.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import * as grader from "@oak/grader";
import { capstones } from "../../../content/capstones.ts";
import { registries } from "../../../content/index.ts";
import { checkSource } from "../../../packages/strudel/src/offline/bounds.ts";
import { AC2_BALLAD, JC1_BALLAD, JC3_AABA, RC2_CLAVE } from "./e2e/w7-pieces.ts";
import {
  exportBandOf,
  muteMapOf,
  pieceLength,
  renderRequestOf,
  renderSource,
  statedBars,
  versionBandOf,
} from "./export.ts";
import { analysePiece, ensureRealm } from "./test-support.ts";

setDefaultTimeout(60_000);
const analyze = async (code: string, opts: grader.EvalOptions) => {
  await ensureRealm();
  return grader.evaluateForGrading(code, opts);
};
async function notes(code: string, bars: number): Promise<string[]> {
  const ev = await analyze(code, { mode: "capstone", bars, lint: null, meter: "4/4" });
  if (!ev.ok) throw new Error(ev.error.message);
  return grader
    .normalize(ev, { meter: "4/4" })
    .all.map(
      (e) => `${e.track}|${e.onset.join("/")}|${e.midi ?? e.s}|${e.dur.join("/")}|${e.gain.toFixed(3)}`,
    )
    .sort();
}

describe("one complete performance", () => {
  test.each([
    ['note("a4").gain("<.5 .3 .2 .8>")', 4],
    ['note("a4").clip("<0.25 1>")', 2],
    ['note("a4").lpf("<200 800>")', 2],
    ['note("<60 60.4>")', 2],
    ['note("a4").gain(.6)', 1],
  ] as const)("the check and export keep a change in %s", async (pattern, bars) => {
    const code = `setcpm(120/4)\nlead: ${pattern}`;
    const ev = await analyze(code, { mode: "capstone", bars: 128, lint: null, meter: "4/4" });
    if (!ev.ok) throw new Error(ev.error.message);
    expect(ev.totalBars).toBe(bars);
    expect(await pieceLength(code, analyze)).toBe(bars);
    const { analysis } = await analysePiece("AC2", code);
    expect(analysis.bars).toBe(bars);
    expect(analysis.durationSec).toBe(2 * bars);
  });
  test.each([
    ["JC1_BALLAD", 16],
    ["RC2_CLAVE", 8],
    ["AC2_BALLAD", 8],
  ] as const)(
    "%s: the loop's length, every note the same, a length the renderer reads",
    async (name, bars) => {
      const code = { AC2_BALLAD, JC1_BALLAD, RC2_CLAVE }[name];
      expect(statedBars(code)).toBeNull();
      expect(await pieceLength(code, analyze)).toBe(bars);
      const out = await renderSource({ code }, analyze);
      expect(checkSource(out.code, false, true, out.loopBars)).toBe(bars);
      expect(await notes(out.code, out.loopBars)).toEqual(await notes(code, bars));
    },
  );
  test("the player’s multiline expression, semicolon and trailing comment survive rendering", async () => {
    const code =
      'setcpm(90/4)\n\nchords: chord("<C F>")\n  .voicing()\n  .s("piano");\nbass: note("<c2 f2>").s("ebass") // hold the pulse';
    const out = await renderSource({ code }, analyze);
    expect(out.code).toBe(code);
    expect(checkSource(out.code, false, true, out.loopBars)).toBe(2);
    expect(await notes(out.code, out.loopBars)).toEqual(await notes(code, 2));
  });
  test("a piece with its own arrangement is left as it is", async () => {
    expect(statedBars(JC3_AABA)).toBe(32);
    const out = await renderSource({ code: JC3_AABA, loopBars: 8 }, analyze);
    expect(out.code).toBe(JC3_AABA);
    expect(checkSource(out.code, false, true, out.loopBars)).toBe(32);
    expect(await pieceLength(JC3_AABA, analyze)).toBe(32);
  });
  test("separate section boundaries can share a playback length", async () => {
    const code = 'lead: arrange([2,note("a4")], [2,note("a4")])\nbass: arrange([4,note("c3")])';
    expect(statedBars(code)).toBe(4);
    expect(await pieceLength(code, analyze)).toBe(4);
    expect(checkSource(code)).toBe(4);
  });
  test("an explicit span keeps repeated bars and never covers up a broken arrangement", async () => {
    const score = await renderSource({ code: 's("bd*4")', loopBars: 8 }, analyze);
    expect(checkSource(score.code, false, true, score.loopBars)).toBe(8);
    const broken = 'lead: arrange([2,note("a4 b4")]).slow(2)';
    const out = await renderSource({ code: broken }, analyze);
    expect(statedBars(broken)).toBeNull();
    expect(() => checkSource(out.code, false, true, out.loopBars)).toThrow(/after arrange/);
  });
});

describe("the Band of an exported version", () => {
  const { bands } = registries;
  const c0 = capstones.find((c) => c.id === "C0");
  if (!c0) throw new Error("C0 missing");
  const stored = { bandId: "band.axis-4bar", flavour: "flavour.pop", mutes: [] };
  test("a capstone's stored Band plays only the roles its brief leaves to the Band, in the piece's key", () => {
    const band = exportBandOf(stored, { tonic: "D", mode: "major" }, { bands, capstone: c0 });
    expect(band?.band).toBe("band.axis-4bar");
    expect(band?.tracks).toEqual(["bass", "chords"]);
    expect(band?.code).toContain("D4:major");
    expect(band?.code).not.toContain("{{key}}");
  });
  test("a promoted sketch's Band plays every role it has", () => {
    const band = exportBandOf(stored, { tonic: "A", mode: "minor" }, { bands, capstone: null });
    expect(band?.tracks).toEqual(["drums", "bass", "chords"]);
    expect(band?.code).toContain("A4:minor");
  });
  test("no Band, an unknown Band, and a BandSetup already built", () => {
    expect(exportBandOf(null, null, { bands, capstone: null })).toBeNull();
    expect(
      exportBandOf({ bandId: "band.nope", flavour: "flavour.pop", mutes: [] }, null, {
        bands,
        capstone: null,
      }),
    ).toBeNull();
    const ready = {
      band: "band.x",
      flavour: "flavour.pop",
      code: "x",
      followsLearnerKey: false,
      tracks: ["drums"],
    };
    expect(exportBandOf(ready, null, { bands, capstone: null })).toBe(ready as never);
  });
  test("a muted Band role is the renderer's band.<role>; a learner label stays as it is", () => {
    const m = muteMapOf({ drums: true, bass: false, lead: true });
    expect([...m.muted].sort()).toEqual(["band.drums", "lead"]);
  });
  test("the render request carries the built Band", () => {
    const req = renderRequestOf(
      { code: 'mel: note("c4")', band: stored, key: { tonic: "C", mode: "major" }, mutes: { chords: true } },
      { bands, capstone: c0 },
    );
    expect(req.band?.tracks).toEqual(["bass", "chords"]);
    expect([...(req.mutes?.muted ?? [])]).toEqual(["band.chords"]);
  });
  // review:studio: the album page's live code (and so "Record another take") played no Band at all, so a take of a
  // Band-backed track lost its bass and chords while Export kept them. It now plays the release's Band, less the
  // roles the release muted.
  test("the album page's live Band: the release's Band, the muted roles left out, nothing when all are muted", () => {
    expect(versionBandOf(stored, { tonic: "D", mode: "major" }, { bands, capstone: c0 })?.tracks).toEqual([
      "bass",
      "chords",
    ]);
    const muted = { ...stored, mutes: ["bass"] };
    const live = versionBandOf(muted, { tonic: "D", mode: "major" }, { bands, capstone: c0 });
    expect(live?.tracks).toEqual(["chords"]);
    expect(live?.code).toContain("D4:major");
    expect(versionBandOf({ ...stored, mutes: ["bass", "chords"] }, null, { bands, capstone: c0 })).toBeNull();
    expect(versionBandOf(null, null, { bands, capstone: c0 })).toBeNull();
  });
});

describe("the Band of an exported capstone whose brief leaves it no role", () => {
  test("JC1 (the learner writes every part): no Band, whatever was stored", () => {
    const jc1 = capstones.find((c) => c.id === "JC1");
    expect(
      exportBandOf({ bandId: "band.axis-4bar", flavour: "flavour.pop", mutes: [] }, null, {
        bands: registries.bands,
        capstone: jc1 ?? null,
      }),
    ).toBeNull();
  });
});
