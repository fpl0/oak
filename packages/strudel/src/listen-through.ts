// Oak 2.0 W1 (PLAN S4, listen-through): hear the mix as from another room, on a small speaker, or very quietly. A
// stage on the master bus after `volume` and before the speakers only, so the analyser, the meters and the record
// tap never hear it (master-bus.ts). It changes what is heard, never the code, and is off (a plain pass-through)
// unless the learner turns it on.
import type { ListenThroughMode } from "./types.ts";

export interface ListenThroughSetting {
  /** A lowpass at this frequency, or none. */
  lowpassHz: number | null;
  /** A highpass at this frequency, or none. */
  highpassHz: number | null;
  /** Level change in dB. */
  gainDb: number;
}

/**
 * Oak's call, loose, never shown as numbers: "muffled" is a wall away (only the low end gets through), "small
 * speaker" a phone or laptop speaker (no low bass, no air, a bit quieter), "quiet" the same mix turned well down.
 */
export const LISTEN_THROUGH: Readonly<Record<ListenThroughMode, Readonly<ListenThroughSetting>>> = {
  muffled: { lowpassHz: 700, highpassHz: null, gainDb: 0 },
  "small-speaker": { lowpassHz: 4000, highpassHz: 400, gainDb: -6 },
  quiet: { lowpassHz: null, highpassHz: null, gainDb: -24 },
};

export interface ListenStage {
  readonly input: AudioNode;
  readonly output: AudioNode;
  /** `null`: pass-through (unity gain, no filter in the path). */
  set(mode: ListenThroughMode | null): void;
  readonly mode: ListenThroughMode | null;
  dispose(): void;
}

const dbToGain = (db: number): number => 10 ** (db / 20);
/** Web Audio's lowpass/highpass `Q` is in dB; −10·log10(2) ≈ −3.01 dB gives a flat 2nd-order Butterworth (Q_lin = 1/√2). */
const BUTTERWORTH_Q_DB = -10 * Math.log10(2);
/** Exponential smoothing time constant (seconds) for click-free mode crossfades. */
const RAMP_TAU = 0.015;

/**
 * Parallel dry / muffled / small-speaker branches feeding `output`. Branches stay connected for the
 * lifetime of the stage and crossfade smoothly via `setTargetAtTime(..., 0.015)` so toggling modes
 * while music is playing never clicks or drops a live filter node.
 */
export function listenStage(ctx: BaseAudioContext): ListenStage {
  const input = new GainNode(ctx, { gain: 1 });
  const output = new GainNode(ctx, { gain: 1 });
  const dryGain = new GainNode(ctx, { gain: 1 });
  const muffledLp = new BiquadFilterNode(ctx, {
    type: "lowpass",
    frequency: LISTEN_THROUGH.muffled.lowpassHz ?? 700,
    Q: BUTTERWORTH_Q_DB,
  });
  const muffledGain = new GainNode(ctx, { gain: 0 });
  const smallLp = new BiquadFilterNode(ctx, {
    type: "lowpass",
    frequency: LISTEN_THROUGH["small-speaker"].lowpassHz ?? 4000,
    Q: BUTTERWORTH_Q_DB,
  });
  const smallHp = new BiquadFilterNode(ctx, {
    type: "highpass",
    frequency: LISTEN_THROUGH["small-speaker"].highpassHz ?? 400,
    Q: BUTTERWORTH_Q_DB,
  });
  const smallGain = new GainNode(ctx, { gain: 0 });

  input.connect(dryGain);
  dryGain.connect(output);

  input.connect(muffledLp);
  muffledLp.connect(muffledGain);
  muffledGain.connect(output);

  input.connect(smallLp);
  smallLp.connect(smallHp);
  smallHp.connect(smallGain);
  smallGain.connect(output);

  let mode: ListenThroughMode | null = null;

  const unplug = (node: AudioNode): void => {
    try {
      node.disconnect();
    } catch {
      // not connected
    }
  };

  const apply = (): void => {
    const now = ctx.currentTime;
    const dryTarget = mode === null ? 1 : mode === "quiet" ? dbToGain(LISTEN_THROUGH.quiet.gainDb) : 0;
    const muffledTarget = mode === "muffled" ? dbToGain(LISTEN_THROUGH.muffled.gainDb) : 0;
    const smallTarget = mode === "small-speaker" ? dbToGain(LISTEN_THROUGH["small-speaker"].gainDb) : 0;
    dryGain.gain.setTargetAtTime(dryTarget, now, RAMP_TAU);
    muffledGain.gain.setTargetAtTime(muffledTarget, now, RAMP_TAU);
    smallGain.gain.setTargetAtTime(smallTarget, now, RAMP_TAU);
  };

  return {
    input,
    output,
    get mode() {
      return mode;
    },
    set(next) {
      if (next !== null && !(next in LISTEN_THROUGH)) return;
      mode = next;
      apply();
    },
    dispose() {
      for (const node of [input, dryGain, muffledLp, muffledGain, smallLp, smallHp, smallGain, output]) {
        unplug(node);
      }
    },
  };
}
