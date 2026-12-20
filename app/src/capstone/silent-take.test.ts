// A silent take is never released (review): every part muted, or a bank that did not load, records silence.
import { describe, expect, test } from "bun:test";
import type { EditorHandle, OakStrudel, Recording } from "@oak/strudel";
import { isSilentTake, recordPerformance, SILENT_TAKE } from "./record.ts";

function fakes(peak: number) {
  let cancelled = 0;
  let stopped = 0;
  const take: Recording = { blob: new Blob(["x"]), mime: "audio/webm", durationS: 4 };
  let playing = false;
  const oak = {
    stopAll: () => {},
    coordinator: { get: () => ({ activeId: playing ? "take" : null }), subscribe: () => () => {} },
    createPatternPlayer: () => ({
      get playing() {
        return playing;
      },
      setEnd: () => {},
      load: async () => ({ ok: true, diagnostics: [] }),
      play: async () => {
        playing = true;
      },
      dispose: () => void stopped++,
    }),
    unlock: async () => {},
    master: { level: () => ({ rms: peak / 2, peak }) },
    recorder: {
      recording: false,
      record: () => new Promise<Recording>((r) => setTimeout(() => r(take), 120)),
      cancel: () => void cancelled++,
    },
  } as unknown as OakStrudel;
  const handle = {
    disposed: false,
    recordingSource: () => ({
      code: 'kick: s("bd")',
      band: null,
      lessonCtx: { defaultBpm: 120, meter: "4/4" },
    }),
  } as unknown as EditorHandle;
  return { oak, handle, take, counts: () => ({ cancelled, stopped }) };
}

describe("silent takes", () => {
  test("the threshold is −70 dBFS", () => {
    expect(isSilentTake(0)).toBe(true);
    expect(isSilentTake(Number.NaN)).toBe(true);
    expect(isSilentTake(0.0002)).toBe(true);
    expect(isSilentTake(0.001)).toBe(false);
    expect(isSilentTake(0.5)).toBe(false);
  });

  test("a silent take is refused with a way forward, and the transport stops", async () => {
    const f = fakes(0);
    await expect(recordPerformance(f.oak, f.handle, 4)).rejects.toThrow(SILENT_TAKE);
    expect(f.counts().stopped).toBe(1);
  });

  test("a take with sound is returned as recorded", async () => {
    const f = fakes(0.4);
    expect(await recordPerformance(f.oak, f.handle, 4)).toBe(f.take);
    expect(f.counts()).toEqual({ cancelled: 0, stopped: 1 });
  });

  test("the take has its own clock and full-length arrangement, unaffected by editor practice", async () => {
    const f = fakes(0.5);
    const calls: unknown[] = [];
    const create = f.oak.createPatternPlayer;
    f.oak.createPatternPlayer = () => ({
      ...create(),
      get playing() {
        return true;
      },
      setEnd: (bar) => calls.push(bar),
      load: (code, opts) => {
        calls.push([code, opts]);
        return create().load(code, opts);
      },
    });
    await recordPerformance(f.oak, f.handle, 56);
    expect(calls).toEqual([
      56,
      ['kick: s("bd")', { band: null, bars: 56, lessonCtx: { defaultBpm: 120, meter: "4/4" }, cps: 0 }],
    ]);
  });

  test("Stop during sample preparation cannot start the recorder after leaving", async () => {
    const f = fakes(0.5);
    const controller = new AbortController();
    const create = f.oak.createPatternPlayer;
    let stopped = false;
    f.oak.createPatternPlayer = () => ({
      ...create(),
      stop: () => {
        stopped = true;
      },
      load: async (code, opts) => {
        controller.abort();
        return create().load(code, opts);
      },
    });
    f.oak.recorder.record = () => {
      throw new Error("recording started after Stop");
    };
    await expect(recordPerformance(f.oak, f.handle, 4, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
    expect(stopped).toBe(true);
    expect(f.counts()).toEqual({ cancelled: 0, stopped: 1 });
  });
});
