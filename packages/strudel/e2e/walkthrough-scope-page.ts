// The page of walkthrough-scope.pw.ts: Oak's U01 unit song, rendered offline window after window in ONE
// OfflineAudioContext (superdough's pools cannot switch contexts, and the gain curve and defaults are this page's module
// state), entering a walkthrough's scope before one window and leaving it before the next. The same haps (the same bars
// of the song) play in each window, separated by silence long enough for every tail to die, so the windows before and
// after the scope hear exactly the same song through whatever state the scope left behind. Played as the song harness plays a song (songs-render.ts:
// prepareBandFor → evaluatePreparedBand → finalizePattern, the ordered mix, the seeded worklets, the step-wise
// scheduling), with the master limiter in place.
import * as core from "@strudel/core";
import { transpiler } from "@strudel/transpiler";
import * as webaudio from "@strudel/webaudio";
import { prepareBandFor } from "../src/band.ts";
import {
  evaluatePreparedBand,
  finalizePattern,
  installTrackWrapper,
  newSession,
  songCps,
} from "../src/evaluation.ts";
import { missingSoundOf } from "../src/logs.ts";
import { checkSource } from "../src/offline/bounds.ts";
import { prerollFrames } from "../src/offline/frame.ts";
import { attachOfflineMaster } from "../src/offline/master.ts";
import { orderedMix } from "../src/offline/mix.ts";
import { seedRandom, seedWorklet } from "../src/offline/random.ts";
import { type HapValue, prebake } from "../src/pack.ts";
import { warmAll } from "../src/preload.ts";
import { type SongBandWire, songBandFromWire, songBandTracks } from "../src/song-compose.ts";
import type { BandSetup } from "../src/types.ts";
import {
  enterWalkthroughScope,
  scopeFingerprint,
  setWalkthroughTempo,
  type WalkthroughScopeSpec,
} from "../src/walkthrough-scope.ts";
import { SOUNDS_ROOT } from "./pack-root.ts";

export interface ScopeCheckInput {
  song: SongBandWire;
  fromBar: number;
  toBar: number;
  /** Silence after each window (s): the tails of one window die before the next starts. */
  gapSec: number;
  sampleRate: number;
  spec: WalkthroughScopeSpec;
  /** Windows rendered, and the window the scope is entered before and left before (-1: never). */
  windows: number;
  enterAt: number;
  leaveAt: number;
}

export interface ScopeCheckResult {
  /** RMS of each window, dBFS (both channels). */
  rmsDb: number[];
  haps: number;
  missing: string[];
  fingerprintBefore: string;
  fingerprintInside: string;
  fingerprintAfter: string;
  /** Inside the scope: the helper's method evaluates, her curve and default apply, her pack is registered. */
  inside: {
    acidenv: boolean;
    curveAtHalf: number;
    gainDefault: unknown;
    packSound: boolean;
    foo: unknown;
  } | null;
  /** The song repl's tempo (cps), the scope's tempo control: before entering, inside, after leaving. */
  tempo: { before: number; inside: number; after: number };
  ms: number;
}

interface OfflineRepl {
  evaluate(code: string, autostart: boolean): Promise<Strudel.Pattern | undefined>;
  setCps(cps: number): void;
  scheduler: { cps: number };
}

async function songHaps(wire: SongBandWire, fromBar: number, toBar: number) {
  const song = songBandFromWire(wire);
  const band: BandSetup = {
    band: "band.unit-song" as BandSetup["band"],
    flavour: song.flavour,
    code: "",
    followsLearnerKey: false,
    tracks: songBandTracks(song),
    song,
  };
  const session = newSession();
  const mutes = { muted: new Set<string>(), solo: null };
  const repl = core.repl({
    id: "oak_wtscope_",
    getTime: () => 0,
    transpiler,
    beforeEval: async () => {
      installTrackWrapper(session, () => mutes);
      const prepared = prepareBandFor(band, { key: song.def.key, defaultBpm: 120, learnerCode: "silence" });
      if (prepared.kind !== "song") throw new Error("not a song");
      repl.setCps(songCps(prepared.song));
      await evaluatePreparedBand(prepared, session, (code, who) => {
        checkSource(code, who === "oak", false);
        return true;
      });
    },
    editPattern: (pattern: Strudel.Pattern) => finalizePattern(pattern, { session, mutes: () => mutes }),
    onEvalError: (error: unknown) => {
      session.error = error;
    },
  }) as OfflineRepl;
  const pattern = await repl.evaluate("silence", false);
  if (session.error || !pattern) throw new Error(`evaluation: ${String(session.error ?? "no pattern")}`);
  const cps = repl.scheduler.cps;
  const haps: Strudel.Hap[] = [];
  for (let bar = fromBar; bar < toBar; bar++)
    for (const hap of pattern.queryArc(bar, bar + 1, { _cps: cps, cyclist: "cyclist" }))
      if (hap.hasOnset()) haps.push(hap);
  haps.sort((a, b) => Number(a.whole?.begin.valueOf()) - Number(b.whole?.begin.valueOf()));
  for (const hap of haps) (hap as unknown as { ensureObjectValue(): void }).ensureObjectValue();
  return { haps, cps, repl };
}

function rmsDb(buffer: AudioBuffer, from: number, to: number): number {
  let sum = 0;
  let n = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = from; i < to; i++) {
      const v = data[i] as number;
      sum += v * v;
      n++;
    }
  }
  return 10 * Math.log10(sum / n);
}

async function check(input: ScopeCheckInput): Promise<ScopeCheckResult> {
  const t0 = performance.now();
  seedRandom();
  const missing = new Set<string>();
  webaudio.setLogger((message: unknown) => {
    const name = missingSoundOf(String(message));
    if (name) missing.add(name);
  });
  await prebake(SOUNDS_ROOT);
  const { haps, cps, repl } = await songHaps(input.song, input.fromBar, input.toBar);
  // The song's scheduler is the tempo the helper's `setCpm` drives inside the scope.
  setWalkthroughTempo({ get: () => repl.scheduler.cps, set: (v) => repl.setCps(v) });
  const tempo = { before: repl.scheduler.cps, inside: 0, after: 0 };

  const rate = input.sampleRate;
  const preroll = prerollFrames(rate);
  const windowFrames = Math.ceil(((input.toBar - input.fromBar) / cps) * rate);
  const strideFrames = windowFrames + Math.ceil(input.gapSec * rate);
  const total = preroll + input.windows * strideFrames;
  const ctx = new OfflineAudioContext(2, total, rate);
  webaudio.setAudioContext(ctx);
  webaudio.setSuperdoughAudioController(null);
  await seedWorklet(ctx);
  const mix = orderedMix(ctx);
  await webaudio.initAudio({ maxPolyphony: 128 });
  attachOfflineMaster(ctx);
  const warmed = await warmAll(haps.map((h) => ({ s: "sine", ...(h.value as HapValue) })));
  for (const name of warmed.missing) missing.add(name);

  // The three windows' events, in time order: window k starts at preroll + k * stride.
  const plan = Array.from({ length: input.windows }, (_, w) => w).flatMap((w) =>
    haps.map((hap) => ({
      w,
      hap,
      time: (preroll + w * strideFrames) / rate + (Number(hap.whole?.begin.valueOf()) - input.fromBar) / cps,
    })),
  );
  // Read right before entering and right after leaving: the render itself adds page state of its own on first use.
  let fingerprintBefore = "";
  let fingerprintInside = "";
  let fingerprintAfter = "";
  let at = 0;
  let inside: ScopeCheckResult["inside"] | null = null;
  let leave: (() => void) | null = null;
  const waitForReverb = async () => {
    const orbits = Object.values(webaudio.getSuperdoughAudioController().nodes ?? {}) as {
      reverbNode?: ConvolverNode;
    }[];
    const deadline = performance.now() + 5000;
    while (orbits.some((o) => o.reverbNode && !o.reverbNode.buffer)) {
      if (performance.now() > deadline) throw new Error("the reverb never finished loading");
      await new Promise<void>((resolve) => setTimeout(resolve, 1));
    }
  };
  const schedule = async (until: number) => {
    while (at < plan.length) {
      const { w, hap, time } = plan[at] as (typeof plan)[number];
      if (time >= until) break;
      if (w === input.enterAt && !leave) {
        fingerprintBefore = scopeFingerprint();
        leave = await enterWalkthroughScope(input.spec);
        fingerprintInside = scopeFingerprint();
        tempo.inside = repl.scheduler.cps;
        let acidenv = false;
        try {
          const { pattern } = (await core.evaluate('s("x").acidenv(0.5)', transpiler)) as {
            pattern: unknown;
          };
          acidenv = core.isPattern(pattern);
        } catch {
          acidenv = false;
        }
        inside = {
          acidenv,
          curveAtHalf: webaudio.applyGainCurve(0.5),
          gainDefault: webaudio.getDefaultValue("gain"),
          packSound: "wtkick" in webaudio.soundMap.get(),
          foo: (globalThis as Record<string, unknown>).foo,
        };
      }
      if (w === input.leaveAt && leave) {
        leave();
        leave = () => undefined;
        fingerprintAfter = scopeFingerprint();
        tempo.after = repl.scheduler.cps;
      }
      if (!hap.context.onSchedule || !hap.context.dominantSchedule)
        await webaudio.webaudioOutput(hap, time, cps);
      if (typeof hap.context.onSchedule === "function") await hap.context.onSchedule(hap, time, cps);
      at++;
      if (at % 32 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    await waitForReverb();
  };
  const step = prerollFrames(rate);
  let boundary = Math.min(step, total);
  await schedule(boundary / rate);
  mix.flush();
  let suspended = boundary < total ? ctx.suspend(boundary / rate) : null;
  const rendering = ctx.startRendering();
  void rendering.catch(() => undefined);
  while (suspended) {
    await suspended;
    boundary = Math.min(boundary + step, total);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    await schedule(boundary / rate);
    mix.flush();
    suspended = boundary < total ? ctx.suspend(boundary / rate) : null;
    await ctx.resume();
  }
  const buffer = await rendering;
  mix.restore();
  if (!inside && input.enterAt >= 0) throw new Error("the scope was never entered");
  const windowRms = (w: number) =>
    rmsDb(buffer, preroll + w * strideFrames, preroll + w * strideFrames + windowFrames);
  return {
    rmsDb: Array.from({ length: input.windows }, (_, w) => windowRms(w)),
    haps: haps.length,
    missing: [...missing].sort(),
    fingerprintBefore,
    fingerprintInside,
    fingerprintAfter,
    inside,
    tempo,
    ms: Math.round(performance.now() - t0),
  };
}

(window as unknown as { oakScopeCheck: typeof check }).oakScopeCheck = check;
