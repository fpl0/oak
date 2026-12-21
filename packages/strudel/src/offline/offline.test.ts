import { describe, expect, test } from "bun:test";
import { PieceRenderError, renderFailure } from "./errors.ts";
import { effectivePickupStart, offlineDefaultBpm } from "./frame.ts";
import { MAX_TAIL_S, renderLength, trimAndMeasure } from "./math.ts";
import { localUrl, validateRequest } from "./request.ts";
import { encodeWav } from "./wav.ts";

describe("PCM WAV", () => {
  test("stereo header, interleaving, asymmetric endpoints and clipping", () => {
    const data = encodeWav(
      [new Float32Array([-2, -0.5, 0, 0.5, 2]), new Float32Array([1, 0, -1, 0, 1])],
      48000,
    );
    const v = new DataView(data);
    const text = (at: number, n: number) => new TextDecoder().decode(data.slice(at, at + n));
    expect(data.byteLength).toBe(64);
    expect([text(0, 4), text(8, 4), text(12, 4), text(36, 4)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect([v.getUint32(4, true), v.getUint32(16, true), v.getUint32(40, true)]).toEqual([56, 16, 20]);
    expect([v.getUint16(20, true), v.getUint16(22, true), v.getUint16(34, true)]).toEqual([1, 2, 16]);
    expect([v.getUint32(24, true), v.getUint32(28, true), v.getUint16(32, true)]).toEqual([48000, 192000, 4]);
    expect(Array.from({ length: 10 }, (_, i) => v.getInt16(44 + 2 * i, true))).toEqual([
      -32768, 32767, -16384, 0, 0, -32768, 16383, 0, 32767, 32767,
    ]);
  });
  test("mono and empty PCM have correct lengths", () => {
    const wav = new DataView(encodeWav([new Float32Array([-0.25, 0.25])], 44100));
    expect(wav.byteLength).toBe(48);
    expect(wav.getUint16(22, true)).toBe(1);
    expect(wav.getUint32(28, true)).toBe(88200);
    expect(encodeWav([new Float32Array()], 48000).byteLength).toBe(44);
  });
  test("rejects malformed channels, rates and non-finite PCM", () => {
    for (const channels of [[], [new Float32Array(1), new Float32Array(2)], [new Float32Array([NaN])]])
      expect(() => encodeWav(channels, 48000)).toThrow(PieceRenderError);
    expect(() => encodeWav([new Float32Array(1)], 0)).toThrow(PieceRenderError);
  });
});

describe("form and tail", () => {
  test("96 seconds from 40 bars at 100 BPM; frame counts always round up", () => {
    expect(renderLength(40, 100 / 240, 48000)).toEqual({
      seconds: 96,
      pieceFrames: 4608000,
      frames: 6048000,
    });
    const length = renderLength(1, 7 / 60, 44100);
    expect(length.pieceFrames / 44100).toBeGreaterThanOrEqual(length.seconds);
    expect(length.frames / 44100).toBeGreaterThanOrEqual(length.seconds + MAX_TAIL_S);
  });
  test("128 bars is accepted; excess, ambiguous length and unusable tempos are typed failures", () => {
    expect(renderLength(128, 0.5, 48000).seconds).toBe(256);
    for (const [bars, cps, code] of [
      [129, 0.5, "too-long"],
      [0, 0.5, "length"],
      [1.5, 1, "length"],
      [1, 0, "invalid-request"],
      [1, NaN, "invalid-request"],
      [1, 0.001, "too-long"],
    ] as const) {
      try {
        renderLength(bars, cps, 48000);
        throw new Error("expected rejection");
      } catch (error) {
        expect(error).toBeInstanceOf(PieceRenderError);
        expect((error as PieceRenderError).code).toBe(code);
      }
    }
  });
  test("measured pickup padding is a fraction of the first cycle, never a guess from silence", () => {
    const source = { code: 'mel: note("~ ~ ~ c4")', loopBars: 9 };
    expect(validateRequest(source).pickupStart).toBeUndefined();
    expect(validateRequest({ ...source, pickupStart: 0.75 }).pickupStart).toBe(0.75);
    const cps = 108 / 240;
    expect(renderLength(9, cps, 48000, 0.75).seconds).toBeCloseTo(18 + 1 / 3);
    expect(renderLength(9, cps, 48000).seconds).toBeCloseTo(20);
    for (const pickupStart of [-0.25, 1, 2, NaN, Infinity]) {
      expect(() => validateRequest({ ...source, pickupStart })).toThrow(PieceRenderError);
      expect(() => renderLength(9, cps, 48000, pickupStart)).toThrow(PieceRenderError);
    }
    // Mirror editor.ts: drop [0, pickupStart) only when the lead-in has no note onset.
    const emptyLeadIn = { queryArc: () => [] };
    const filledLeadIn = {
      queryArc: () => [{ hasOnset: () => true, whole: { begin: { valueOf: () => 0.25 } } }],
    };
    const onsetAtBoundary = {
      queryArc: () => [{ hasOnset: () => true, whole: { begin: { valueOf: () => 0.75 } } }],
    };
    expect(effectivePickupStart(emptyLeadIn as never, 0.75, 9)).toBe(0.75);
    expect(effectivePickupStart(onsetAtBoundary as never, 0.75, 9)).toBe(0.75);
    expect(effectivePickupStart(filledLeadIn as never, 0.75, 9)).toBe(0);
    expect(effectivePickupStart(emptyLeadIn as never, undefined, 9)).toBe(0);
  });

  test("retains intentional ending rests, measures both channels and trims only the tail", () => {
    const left = new Float32Array(14000);
    const right = new Float32Array(14000);
    left[0] = 0.5;
    let out = trimAndMeasure(left, right, 2000, 1000);
    expect(out.left.length).toBe(2000);
    expect(out.rms).toBeCloseTo(Math.sqrt(0.25 / 4000), 10);
    right[2999] = 0.01;
    right[9000] = 0.0001; // below −60 dBFS
    out = trimAndMeasure(left, right, 2000, 1000);
    expect(out.left.length).toBe(3050);
    expect(out.peak).toBe(0.5);
  });
  test("rejects silence, invalid output and an unsettled tail", () => {
    const x = new Float32Array(14000);
    expect(() => trimAndMeasure(x, x, 2000, 1000)).toThrow(PieceRenderError);
    x[13999] = 0.01;
    expect(() => trimAndMeasure(x, x, 2000, 1000)).toThrow("30-second");
    x[0] = NaN;
    expect(() => trimAndMeasure(x, x, 2000, 1000)).toThrow("non-finite");
  });
});

describe("requests and errors", () => {
  test("defaults and mutes are a private snapshot", () => {
    const muted = new Set(["band.bass"]);
    const request = validateRequest({ code: "mel: silence", mutes: { muted, solo: null } });
    muted.clear();
    expect(request.sampleRate).toBe(48000);
    expect(request.muted).toEqual(["band.bass"]);
    expect(request.soundsRoot).toBe("/sounds/v5");
    // No walkthrough fields unless asked for: an export's request is what it always was.
    expect("extra" in request || "cycles" in request).toBe(false);
  });
  test("a walkthrough render carries its scope and a whole cycle count", () => {
    const extra = {
      publicRoot: "/api/walkthroughs/wt.x/files/",
      sampleMaps: [],
      helperSource: null,
      helperStubs: [],
    };
    const request = validateRequest({ code: "mel: s('bd')", cycles: 8, extra });
    expect(request.cycles).toBe(8);
    expect(request.extra).toEqual(extra);
    for (const cycles of [0, -2, 1.5, NaN])
      expect(() => validateRequest({ code: "silence", cycles })).toThrow(PieceRenderError);
  });
  test("empty code, bad sample rates and timeouts fail before creating a realm", () => {
    expect(() => validateRequest({ code: " " })).toThrow(PieceRenderError);
    const code = 'kick: s("bd")';
    expect(validateRequest({ code, defaultCps: 0.6 })).toMatchObject({ code, defaultCps: 0.6 });
    expect(validateRequest({ code, defaultCps: 84 / 180, meter: "3/4" })).toMatchObject({
      code,
      defaultCps: 84 / 180,
      meter: "3/4",
    });
    expect(() => validateRequest({ code, meter: "99/9" as never })).toThrow(PieceRenderError);
    expect(offlineDefaultBpm({ defaultCps: 84 / 180, meter: "3/4", band: null })).toBe(84);
    expect(offlineDefaultBpm({ defaultCps: 90 / 240, band: null })).toBe(90);
    expect(offlineDefaultBpm({ defaultCps: 96 / 120, meter: "6/8", band: null })).toBe(96);
    expect(offlineDefaultBpm({ band: null })).toBe(120);
    for (const defaultCps of [0, -1, NaN, Infinity])
      expect(() => validateRequest({ code, defaultCps })).toThrow(PieceRenderError);
    for (const sampleRate of [0, 44100.5, NaN, Infinity, 192000])
      expect(() => validateRequest({ code: "silence", sampleRate })).toThrow(PieceRenderError);
    for (const timeoutMs of [0, -1, NaN, 300001])
      expect(() => validateRequest({ code: "silence", timeoutMs })).toThrow(PieceRenderError);
  });
  test("frame and pack URLs stay same-origin", () => {
    expect(localUrl("/sounds/v3", "http://localhost:9592/test")).toBe("http://localhost:9592/sounds/v3");
    for (const url of ["https://elsewhere.test/", "//elsewhere.test/x", "data:text/html,x", "javascript:0"])
      expect(() => localUrl(url, "http://localhost:9592/")).toThrow(PieceRenderError);
  });
  test("errors survive the frame boundary with code, explanation and missing names", () => {
    const error = new PieceRenderError("missing-sound", "A sound could not load.", ["piano"]);
    expect(error).toBeInstanceOf(Error);
    expect(renderFailure(error)).toEqual({
      code: "missing-sound",
      message: "A sound could not load.",
      missingSounds: ["piano"],
    });
    expect(renderFailure("broken").code).toBe("engine");
    for (const code of ["aborted", "timeout", "evaluation", "silent"] as const)
      expect(new PieceRenderError(code, code).toJSON().code).toBe(code);
  });
});
