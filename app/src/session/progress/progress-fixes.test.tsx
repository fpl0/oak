import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AlbumResponse, AlbumTrack } from "@oak/api";

mock.module(new URL("../../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [] }),
  useContent: () => ({ data: undefined }),
}));

const { milestoneAlbumTarget, rhythmSummaryLine } = await import("./ProgressPage.tsx");
const { fixtureStreak } = await import("../fixtures.ts");

const fakeTrack = (id: string, title: string, capstoneId: string): AlbumTrack =>
  ({
    id,
    title,
    kind: "capstone",
    capstoneId,
    unitId: null,
    flavour: null,
    version: 1,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  }) as unknown as AlbumTrack;

const fakeAlbum = (tracks: AlbumTrack[]): AlbumResponse =>
  ({ tracks, shelf: [] }) as unknown as AlbumResponse;

describe("ProgressPage milestone album target & layout fixes", () => {
  test("multi-capstone milestones (Side A / full course) link to /album rather than the first Intro track", () => {
    const tracks = [
      fakeTrack("trk_c1", "Intro", "C1"),
      fakeTrack("trk_c2", "Chorus sketch", "C2"),
      fakeTrack("trk_cf", "Finale", "CF"),
    ];
    const album = fakeAlbum(tracks);
    // ms.07 (Side A) and ms.28 (You have completed Oak) span many capstones -> link to /album, not Intro.
    expect(milestoneAlbumTarget("ms.07", album)).toEqual({ kind: "album" });
    expect(milestoneAlbumTarget("ms.28", album)).toEqual({ kind: "album" });
    // Single-capstone milestone (ms.03 -> C2) links directly to its own track.
    expect(milestoneAlbumTarget("ms.03", album)).toEqual({ kind: "track", track: tracks[1] });
    // No matching released track -> null.
    expect(milestoneAlbumTarget("ms.03", fakeAlbum([tracks[0] as AlbumTrack]))).toBeNull();
  });

  test("ProgressPage includes sticky sidebar, items-start grid, amber/issue fading tone, #ledger anchor, rhythm legend, and peak minutes", () => {
    const page = readFileSync(resolve(import.meta.dirname, "ProgressPage.tsx"), "utf8");
    const wave7 = readFileSync(resolve(import.meta.dirname, "ProgressWave7.tsx"), "utf8");
    expect(page).toContain('fading: "issue"');
    expect(page).toContain("items-start");
    expect(page).toContain("@[52rem]:sticky");
    expect(page).toContain("@[52rem]:overflow-y-auto");
    expect(page).toContain('id="ledger"');
    expect(page).toContain("scroll-mt-6");
    expect(page).toContain('data-testid="rhythm-legend"');
    expect(page).toContain('data-testid="time-peak"');
    // Track checkpoints render clickable Link to /checkpoint/$unitId for non-locked entries.
    expect(wave7).toContain('to="/checkpoint/$unitId"');
    expect(wave7).toContain("progress-checkpoint-");
  });

  test("rhythmSummaryLine avoids duplicating Longest run when streakLine already includes it", () => {
    const restarted = fixtureStreak({ weeks: 0, longestWeeks: 4, bankedRests: 1 });
    expect(rhythmSummaryLine(restarted, null)).toBe(
      "A new phrase begins. Longest run: 4 weeks. · 1 rest banked",
    );
    const active = fixtureStreak({ weeks: 3, longestWeeks: 5, bankedRests: 0 });
    expect(rhythmSummaryLine(active, null)).toBe("3 weeks in a row · longest 5");
    const first = fixtureStreak({ weeks: 0, longestWeeks: 0, bankedRests: 0 });
    expect(rhythmSummaryLine(first, null)).toBe("First week · longest 0");
  });
});
