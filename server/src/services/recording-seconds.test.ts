import { describe, expect, test } from "bun:test";
import { C2_SONG, recordingSeconds } from "./dev-seed.ts";
import { RC1_FUNK } from "./seed-wave7.ts";

describe("recordingSeconds", () => {
  test("computes arranged piece durations from arrange() bar totals instead of inner cycle length", () => {
    const sixtyBars = `setcpm(100/4)
const v = chord("<C Am F G>").voicing()
const c = chord("<F G Em Am F G C C>").voicing()
chords: arrange([8, v], [8, c], [8, v], [8, c], [8, v], [8, c], [8, c], [4, v]).s("piano")`;
    // 60 bars at 100 BPM in 4/4 = 60 * 2.4 s = 144 s (2:24)
    expect(recordingSeconds(sixtyBars)).toBe(144);
  });

  test("computes short 1-bar vamps accurately without inflating to 4 s", () => {
    // 1 bar at 100 BPM in 4/4 = 2.4 s (0:02)
    expect(recordingSeconds(RC1_FUNK)).toBe(2.4);
  });

  test("preserves existing C2_SONG duration", () => {
    expect(recordingSeconds(C2_SONG)).toBe(20);
  });
});
