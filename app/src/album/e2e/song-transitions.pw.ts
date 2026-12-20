import { expect, test } from "@playwright/test";

test("one new section leaves earlier takes and the backing intact in playback and the released WAV", async ({
  page,
}) => {
  await page.routeWebSocket(/.*/, () => {});
  await page.goto("/practice");
  await page.getByRole("button", { name: "Follow a melody", exact: true }).waitFor();
  const out = await page.evaluate(async () => {
    const p = "/src/album/e2e/song-transitions.ts";
    return ((await import(p)) as typeof import("./song-transitions.ts")).inspect();
  });
  expect
    .soft(out.failure)
    .toMatchObject({ started: false, phase: "idle", message: "The song did not load." });
  expect.soft(out.fallback).toBe(true);
  for (const live of [out.full, out.alternate]) {
    expect.soft(live.tempo).toBe(144);
    expect(live.cps).toBeCloseTo(0.8);
    expect(live.after).toBe(0);
    expect(live.events).toHaveLength(12);
    expect(live.events.filter((e) => e.track?.startsWith("band.take."))).toEqual([
      { track: "band.take.U01.L01.mel#1", bar: 1, sound: "sine", note: "A4" },
      { track: "band.take.U01.L01.mel", bar: 3, sound: "sine", note: "B4" },
    ]);
  }
  expect(out.full.phase).toBe("idle");
  expect(out.full.events.filter((e) => e.track === "band.oak.mel").map((e) => e.sound)).toEqual([
    "triangle",
    "triangle",
  ]);
  expect(out.alternate.events).toEqual(
    out.full.events.map((e) => (e.track === "band.oak.mel" ? { ...e, sound: "sine" } : e)),
  );
  expect(out.transposed.map((e) => e.note)).toEqual([null, 50, 74, null, 57, 71, null, 55, 79, null, 52, 73]);
  expect(out.piece.cps).toBeCloseTo(0.8);
  expect(out.piece.seconds).toBeCloseTo(5);
  expect(out.piece.length).toBeGreaterThan(5);
  expect(out.piece.length).toBeLessThan(5.25);
  expect(out.piece.bars).toBe(4);
  expect(out.piece.peak).toBeLessThan(1);
  for (const [lead, bass, other] of [...out.full.levels, ...out.piece.levels]) {
    expect(lead).toBeGreaterThan(0.005);
    expect(bass).toBeGreaterThan(0.005);
    expect(other).toBeLessThan(0.003);
  }
  for (const [bar, levels] of out.full.levels.entries()) {
    for (const [index, sample] of levels.entries())
      expect(out.piece.levels[bar]?.[index]).toBeCloseTo(sample, 3);
  }
});
