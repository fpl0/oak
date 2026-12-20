import { afterEach, expect, test } from "bun:test";
import { beginVoiceTake, clearRecheck, recheckNow, reportBleed, reportTake } from "./recheck.ts";

afterEach(clearRecheck);

test("a fresh attempt replaces the prior no-voice, high-floor or noisy warning", () => {
  for (const [floorDb, reason] of [
    [-60, "none"],
    [-40, "none"],
    [-60, "noisy"],
  ] as const) {
    reportTake({ diagnostics: [{ id: "sing.no-voice", params: { reason } }], floorDb });
    expect(recheckNow()).not.toBeNull();
    beginVoiceTake();
    expect(recheckNow()).toBeNull();
  }
});

test("a second failed take can still report a new issue, and playback bleed stays actionable", () => {
  beginVoiceTake();
  reportTake({ diagnostics: [{ id: "sing.no-voice" }], floorDb: -60 });
  expect(recheckNow()?.kind).toBe("no-voice");
  reportBleed();
  beginVoiceTake();
  expect(recheckNow()?.kind).toBe("bleed");
});

test("a host reporting only the finished take clears a stale warning when it captures a clear voice", () => {
  const floorDb = -60;
  reportTake({ diagnostics: [{ id: "sing.no-voice" }], floorDb });
  reportTake({ diagnostics: [], frames: [], floorDb });
  expect(recheckNow()?.kind).toBe("no-voice");
  const frames = Array.from({ length: 60 }, (_, i) => ({ t: i / 100, hz: 310, clarity: 0.99, rms: 0.05 }));
  reportTake({ diagnostics: [{ id: "sing.flat" }], frames, floorDb });
  expect(recheckNow()).toBeNull();
});
