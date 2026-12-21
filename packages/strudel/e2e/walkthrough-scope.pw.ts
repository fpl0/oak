// The walkthrough scope in a real page (spec docs/superpowers/specs/2026-11-26-walkthroughs-design.md §5.4): Oak's own
// playback is identical before entering a walkthrough and after leaving it. Oak's U01 unit song (four bars of its verse)
// is rendered offline before entering, inside and after leaving one OfflineAudioContext (walkthrough-scope-page.ts);
// the helper sets a gain curve, a default and the tempo (the song's repl is the scope's tempo control), registers a
// method, puts a name on `window` and labels a silent line with `$:`, and the scope loads a
// one-sound sample map served at the walkthrough's files route. Before and after must agree within 0.1 dB RMS; inside
// must sound different (her settings apply), or the check proves nothing.
//
// Run alone (ports moved with a shift; never the standard ones while other stacks run):
//   OAK_E2E_SHIFT=500 bun x playwright test -c packages/strudel/e2e/playwright.config.ts \
//     packages/strudel/e2e/walkthrough-scope.pw.ts --project autoplay
import { expect, test } from "@playwright/test";
import { U01_SONG } from "../../../content/unit-songs/U01.ts";
import type { WalkthroughScopeSpec } from "../src/walkthrough-scope.ts";
import { FLAVOURS, songWire } from "./songs-fixtures.ts";
import type { ScopeCheckInput, ScopeCheckResult } from "./walkthrough-scope-page.ts";

const ROOT = "/api/walkthroughs/wt.e2e/files/";
const SPEC: WalkthroughScopeSpec = {
  publicRoot: ROOT,
  sampleMaps: [{ json: "deps/pack/strudel.json", base: "deps/pack/" }],
  helperSource: [
    "register('acidenv', (x, pat) => pat.lpf(x * 2000).lpq(12));",
    "setGainCurve(x => x ** 2);",
    "setDefault('gain', 1);",
    "window.foo = 1;",
    "midi('IAC Driver');",
    "audioin();",
    // What strudel.cc's REPL gives a prebake: a top-level tempo, a labelled line; a stub written as the call.
    "samples('http://localhost:5432');",
    "setCpm(140 / 4);",
    '$: s("white").clip(0).gain(0);',
  ].join("\n"),
  helperStubs: ["midi", "audioin", "samples('http://localhost:5432')"],
};

/** A 10 ms 440 Hz mono WAV (16-bit PCM): the pack's one sound. */
function wav(): Buffer {
  const rate = 22050;
  const n = Math.round(rate / 100);
  const out = Buffer.alloc(44 + n * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + n * 2, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++)
    out.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / rate)), 44 + i * 2);
  return out;
}

test("Oak's U01 song renders the same before entering a walkthrough's scope and after leaving it", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  const served: string[] = [];
  await page.route(`**${ROOT}**`, async (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname.slice(ROOT.length));
    served.push(path);
    if (path === "deps/pack/strudel.json")
      return route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({ _base: "https://github.example/pack/", wtkick: ["kick/0.wav"] }),
      });
    if (path === "deps/pack/kick/0.wav") return route.fulfill({ contentType: "audio/wav", body: wav() });
    return route.fulfill({ status: 404, body: "not here" });
  });
  await page.goto("/walkthrough-scope.html");
  await page.waitForFunction(() => "oakScopeCheck" in window);

  // The harness's own state settles over the first windows (measured without a scope: -21.0621, -20.4879, -20.3085,
  // then -20.2759 dB in every window after): three windows warm it up, then before (3), inside (4), after (5).
  const input: ScopeCheckInput = {
    song: songWire(U01_SONG, FLAVOURS[0] as (typeof FLAVOURS)[number]) as unknown as ScopeCheckInput["song"],
    fromBar: 4,
    toBar: 8,
    gapSec: 6,
    sampleRate: 44100,
    spec: SPEC,
    windows: 6,
    enterAt: 4,
    leaveAt: 5,
  };
  const result = await page.evaluate(
    (i) =>
      (window as unknown as { oakScopeCheck(i: ScopeCheckInput): Promise<ScopeCheckResult> }).oakScopeCheck(
        i,
      ),
    input,
  );
  const [before, inside, after] = result.rmsDb.slice(3) as [number, number, number];
  console.log(
    `U01 bars ${input.fromBar}-${input.toBar} (${FLAVOURS[0]}), ${result.haps} haps, ${result.ms} ms; RMS by window ${result.rmsDb.map((v) => v.toFixed(4)).join(" ")} dB: before ${before.toFixed(4)}, inside ${inside.toFixed(4)}, after ${after.toFixed(4)} (after − before ${(after - before).toFixed(4)} dB)`,
  );
  expect(errors).toEqual([]);
  expect(result.missing).toEqual([]);
  expect(served).toContain("deps/pack/strudel.json");

  // Inside: the helper and the pack apply, and the song sounds different under her gain settings.
  expect(result.inside).toEqual({
    acidenv: true,
    curveAtHalf: 0.25,
    gainDefault: 1,
    packSound: true,
    foo: 1,
  });
  expect(result.fingerprintInside).not.toBe(result.fingerprintBefore);
  expect(Math.abs(inside - before)).toBeGreaterThan(1);

  // After leaving: the page's state and Oak's playback are exactly what they were.
  expect(result.fingerprintAfter).toBe(result.fingerprintBefore);
  expect(Number.isFinite(before)).toBe(true);
  expect(Math.abs(after - before)).toBeLessThanOrEqual(0.1);
  // Her tempo inside; the song's own tempo back after leaving.
  expect(result.tempo.inside).toBeCloseTo(140 / 4 / 60, 9);
  expect(result.tempo.after).toBe(result.tempo.before);
  expect(result.tempo.before).not.toBeCloseTo(result.tempo.inside, 3);
});
