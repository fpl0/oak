import { describe, expect, test } from "bun:test";
import { METERS } from "@oak/theory";
import { getClickVolume, setClickVolume } from "../lib/settings.ts";
import { Metronome } from "./metronome.ts";

describe("Metronome oscillator cleanup", () => {
  test("stop() stops pending oscillators before disconnecting them and tolerates stop() errors", () => {
    const events: string[] = [];
    let oscIndex = 0;

    const fakeOak = {
      ctx: {
        currentTime: 0,
        createOscillator() {
          const id = ++oscIndex;
          return {
            type: "sine",
            frequency: { value: 0 },
            onended: null as (() => void) | null,
            connect(dest: unknown) {
              return dest;
            },
            start() {},
            stop(when?: number) {
              if (when === undefined) {
                events.push(`stop:${id}`);
                if (id === 1) throw new Error("already stopped");
              }
            },
            disconnect() {
              events.push(`disconnect:${id}`);
            },
          };
        },
        createGain() {
          return {
            gain: {
              setValueAtTime() {},
              linearRampToValueAtTime() {},
              exponentialRampToValueAtTime() {},
            },
            connect(dest: unknown) {
              return dest;
            },
            disconnect() {},
          };
        },
      },
      master: { input: {} },
      recorder: { recording: false },
      transport: {
        get: () => ({ playing: true, activeEditorId: "ed1" }),
        subscribe: () => () => {},
        cps: () => 0.5,
        timeOfCycle: (c: number) => c * 2,
      },
    };

    const met = new Metronome(fakeOak as never, METERS["4/4"]);
    met.start();
    expect(oscIndex).toBeGreaterThan(0);

    met.stop();
    // Every scheduled oscillator received stop() before disconnect(), even when osc #1 threw on stop().
    for (let id = 1; id <= oscIndex; id++) {
      const stopIdx = events.indexOf(`stop:${id}`);
      const discIdx = events.indexOf(`disconnect:${id}`);
      expect(stopIdx).toBeGreaterThanOrEqual(0);
      expect(discIdx).toBeGreaterThan(stopIdx);
    }
  });

  test("routes clicks to master.monitorInput when present and scales gain by clickVolume", () => {
    const prevVol = getClickVolume();
    try {
      const destinations: unknown[] = [];
      const peaks: number[] = [];
      const monitorInput = { id: "monitorInput" };
      const mainInput = { id: "mainInput" };
      const makeOak = () => ({
        ctx: {
          currentTime: 0,
          createOscillator() {
            return {
              type: "sine",
              frequency: { value: 0 },
              onended: null as (() => void) | null,
              connect(dest: unknown) {
                return dest;
              },
              start() {},
              stop() {},
              disconnect() {},
            };
          },
          createGain() {
            return {
              gain: {
                setValueAtTime() {},
                linearRampToValueAtTime(v: number) {
                  peaks.push(v);
                },
                exponentialRampToValueAtTime() {},
              },
              connect(dest: unknown) {
                destinations.push(dest);
                return dest;
              },
              disconnect() {},
            };
          },
        },
        master: { input: mainInput, monitorInput },
        recorder: { recording: false },
        transport: {
          get: () => ({ playing: true, activeEditorId: "ed1" }),
          subscribe: () => () => {},
          cps: () => 0.5,
          timeOfCycle: (c: number) => c * 2,
        },
      });

      setClickVolume(0.5);
      const met = new Metronome(makeOak() as never, METERS["4/4"]);
      met.start();
      met.stop();
      expect(destinations.length).toBeGreaterThan(0);
      expect(destinations.every((d) => d === monitorInput)).toBe(true);
      // Downbeat clickValue(true).gain = 0.5 -> peak = 0.5 * 0.25 * 0.5 = 0.0625.
      expect(peaks[0]).toBeCloseTo(0.5 * 0.25 * 0.5, 9);

      // Click volume 0 suppresses oscillator creation completely.
      destinations.length = 0;
      peaks.length = 0;
      setClickVolume(0);
      const silentMet = new Metronome(makeOak() as never, METERS["4/4"]);
      silentMet.start();
      silentMet.stop();
      expect(destinations).toHaveLength(0);
      expect(peaks).toHaveLength(0);
    } finally {
      setClickVolume(prevVol);
    }
  });
});
