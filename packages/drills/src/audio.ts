// AudioPlans: trial events as values handed straight to `superdough()` (internal control names), with
// times in seconds relative to the plan start. `@oak/strudel` plays them with `playEvents` after
// preloading `preload`.
import type { KeySpec, MeterId, NEvent, Trial } from "@oak/content-kit";
import { R } from "@oak/content-kit";
import { METERS } from "@oak/theory";
import { codeChoiceNotes } from "./gen/code.ts";
import { tonicMidi } from "./kernel.ts";
import { drumKey } from "./pools.ts";
import type { AudioPlan, SuperdoughValue } from "./types.ts";

/** Events to an AudioPlan at `cps`. `fromBar`/`bars` cut a window; `rate` slows (<1) or speeds playback. */
export function eventsToAudioPlan(
  events: readonly NEvent[],
  cps: number,
  opts: {
    gain?: number;
    rate?: number;
    transpose?: number;
    fromBar?: number;
    bars?: number;
    /** Authored examples and their isolated tracks keep the sound controls
     * normalized from the Strudel score. Generated drills supply their own
     * per-bar controls and sometimes deliberately change the instrument. */
    authoredControls?: boolean;
    /**
     * Sound controls per bar (superdough's internal names: `cutoff`, `resonance`, `attack`, `release`,
     * `room`, `delay`, …), indexed by the event's bar from 0; applied to every event of that bar.
     */
    controlsByBar?: readonly (Readonly<Record<string, number | string>> | null)[];
  } = {},
): AudioPlan {
  const rate = opts.rate ?? 1;
  const from = opts.fromBar ?? 0;
  const to = opts.bars !== undefined ? from + opts.bars : Number.POSITIVE_INFINITY;
  const out: AudioPlan["events"] = [];
  const preload = new Set<string>();
  let end = 0;
  for (const e of events) {
    const onset = R.toNum(e.onset);
    if (onset < from || onset >= to) continue;
    const at = (onset - from) / cps / rate;
    const dur = R.toNum(e.clipDur ?? e.dur) / cps / rate;
    const sound = opts.authoredControls ? e.controls : undefined;
    // Grading uses effective gain. Restore these controls to their own places
    // in the signal path without applying them twice. Velocity also selects
    // the softer sample layer of a drum kit.
    const level = Number(sound?.velocity ?? 1) * Number(sound?.postgain ?? 1);
    const gain = (level > 0 ? e.gain / level : e.gain) * (opts.gain ?? 1);
    const value: SuperdoughValue = {
      ...sound,
      // Strudel plays bare note() values on its triangle oscillator. Drills use a piano by default.
      s: e.s ?? (opts.authoredControls ? "triangle" : "piano"),
      gain: opts.authoredControls ? gain : Math.round(gain * 1000) / 1000,
    };
    if (e.midi !== null)
      value.note = e.midi + (opts.transpose ?? 0) + (opts.authoredControls ? (e.cents ?? 0) / 100 : 0);
    const controls = opts.controlsByBar?.[Math.floor(onset)];
    if (controls) Object.assign(value, controls);
    if (e.bank) value.bank = e.bank;
    if (e.sampleN !== undefined) value.n = e.sampleN;
    out.push({ at, dur, value });
    preload.add(e.midi === null ? drumKey(value.s, e.bank) : value.s);
    end = Math.max(end, at + dur);
  }
  out.sort((a, b) => a.at - b.at);
  const windowSec =
    opts.bars !== undefined
      ? opts.bars / cps / rate
      : Math.ceil(events.reduce((m, e) => Math.max(m, R.toNum(R.add(e.onset, e.dur))), 0) - from) /
        cps /
        rate;
  return {
    events: out,
    durationSec: Math.max(end, windowSec, 0),
    preload: [...preload].sort(),
    cps: cps * rate,
  };
}

/** A click track: `bars` of the meter's tempo units, accented on beat 1. */
export function clickPlan(bars: number, cps: number, unitsPerBar: number): AudioPlan {
  const events: AudioPlan["events"] = [];
  const unit = 1 / cps / unitsPerBar;
  for (let b = 0; b < bars; b++)
    for (let u = 0; u < unitsPerBar; u++)
      events.push({
        at: (b * unitsPerBar + u) * unit,
        dur: unit / 2,
        value: { s: "rim", gain: u === 0 ? 0.9 : 0.5 },
      });
  return { events, durationSec: bars / cps, preload: ["rim"], cps };
}

/** A tonic triad around middle C for one bar: the cue of trials whose context is a tonic chord but which carry none. */
function tonicCue(key: KeySpec, cps: number): AudioPlan {
  const root = tonicMidi(key.tonic, 3);
  const minor = /minor|dorian|phrygian|locrian/.test(key.mode);
  const fifth = key.mode === "locrian" ? 6 : 7;
  const notes = [root, root + (minor ? 3 : 4), root + fifth];
  return {
    events: notes.map((note) => ({ at: 0, dur: 1 / cps, value: { s: "piano", note, gain: 0.5 } })),
    durationSec: 1 / cps,
    preload: ["piano"],
    cps,
  };
}

/** Count it needs distinct ticks, including the tick immediately after the clap. The long
 * 808 and 909 samples ring out over several sixteenths unless a release is set explicitly.
 * The trims bring the v5 kits' attacks closer together while retaining every hat accent. */
function articulateCount(plan: AudioPlan): void {
  for (const e of plan.events) {
    const bank = e.value.bank;
    if (e.value.s === "cp") {
      e.dur = Math.min(e.dur, 0.065);
      e.value.release = 0.015;
      e.value.gain = (e.value.gain ?? 1) * (!bank ? 0.26 : bank === "LinnDrum" ? 0.68 : 0.48);
    } else if (e.value.s === "hh") {
      e.dur = Math.min(e.dur, 0.045);
      e.value.release = 0.015;
      const trim = !bank || bank === "AkaiLinn" ? 1.5 : bank === "RolandTR808" ? 1 : 1.15;
      e.value.gain = (e.value.gain ?? 1) * trim;
    }
  }
}

/** The two versions of a sound phrase. Slowing the pulse spaces the onsets,
 * keeping the gate, envelope and echoes in seconds so the effect stays the same. */
export function soundContrast(
  trial: Trial<unknown>,
  order: "both" | "changed" | "reversed",
  rate = 1,
): AudioPlan {
  const controlsByBar = Array.isArray(trial.params.controlsByBar) ? trial.params.controlsByBar : [];
  const barSec = 1 / trial.cps / rate;
  const bar = (index: number) => {
    const plan = eventsToAudioPlan(trial.events, trial.cps, { fromBar: index, bars: 1, controlsByBar });
    for (const e of plan.events) e.at /= rate;
    plan.durationSec = barSec;
    return plan;
  };
  const changed = bar(1);
  const last = changed.events.at(-1);
  const end = last ? last.at + last.dur : 0;
  // Wait for the salient part of the tail, even on a full fourth beat.
  // Use the level, never the chosen effect, so the button time gives no clue.
  const tail = trial.level >= 5 ? 1.8 : trial.level === 4 ? 1.2 : trial.level === 3 ? 0.9 : 0.05;
  changed.durationSec = Math.max(barSec, end + tail);
  if (order === "changed") return changed;
  const plain = bar(0);
  // Only a reversed comparison has a wet bar flowing into the dry one.
  // Allow the quieter repeats to decay too, especially delay over a long release.
  if (order === "reversed" && trial.level >= 3)
    changed.durationSec = Math.max(changed.durationSec, end + tail + (trial.level >= 4 ? 0.75 : 0.15));
  const [a, b] = order === "reversed" ? [changed, plain] : [plain, changed];
  return {
    events: [...a.events, ...b.events.map((e) => ({ ...e, at: e.at + a.durationSec }))],
    durationSec: a.durationSec + b.durationSec,
    preload: [...new Set([...a.preload, ...b.preload])].sort(),
    cps: trial.cps,
  };
}

/** End each sample at its written boundary. Simultaneous notes keep their full shared duration. */
function articulateNotes(plan: AudioPlan): void {
  for (const note of plan.events) {
    if (note.value.note === undefined || note.value.release !== undefined) continue;
    const release = Math.min(0.06, note.dur / 4);
    note.dur -= release;
    note.value.release = release;
  }
}

/** Keep piano tails out of rests. Without a marked downbeat a cyclic shift
 * sounds just like the unshifted motif. All the motif choices get the same tick. */
function articulateCode(trial: Trial<unknown>, plan: AudioPlan): void {
  articulateNotes(plan);
  if (!trial.params.motif) return;
  for (let bar = 0; bar < Number(trial.params.bars); bar++)
    plan.events.push({ at: bar / trial.cps, dur: 0.075, value: { s: "rim", gain: 0.38 } });
  plan.preload.push("rim");
  plan.events.sort((a, b) => a.at - b.at);
}

/** Sound one of the displayed choices in the trial's own voice and tempo. */
export function codeChoicePlan(trial: Trial<unknown>, code: string): AudioPlan | null {
  const notes = codeChoiceNotes(trial, code);
  const voice = trial.events[0];
  if (!notes || !voice) return null;
  const s = voice.s ?? "piano";
  const plan: AudioPlan = {
    events: notes.map(({ t, dur, midi }) => ({
      at: t / trial.cps,
      dur: dur / trial.cps,
      value: { s, gain: voice.gain, note: midi },
    })),
    durationSec: Number(trial.params.bars) / trial.cps,
    preload: [s],
    cps: trial.cps,
  };
  articulateCode(trial, plan);
  return plan;
}

/** Samplers can ring for seconds beyond a written chord. Keep the chords
 * connected, then lift the last one just before the unaccompanied note or pair.
 * The cadence still fills exactly one bar on the playback clock. */
function articulateCadence(cue: AudioPlan): void {
  for (const e of cue.events) {
    if (e.value.note === undefined || e.value.release !== undefined) continue;
    const last = e.at + e.dur >= cue.durationSec - 1e-6;
    const release = Math.min(0.14, e.dur / 4);
    if (last) e.dur -= release + Math.min(0.095, e.dur / 6);
    e.value.release = release;
  }
}

/**
 * The parts of a trial as plans: the cue (the context bars at the start of the trial, else a count-in
 * click or a tonic chord), the stimulus (everything after the cue bars), and the resolution or contrast replay.
 */
export function trialAudio(
  trial: Trial<unknown>,
  key?: { tonic: string; mode: string },
): { cue: AudioPlan | null; stimulus: AudioPlan; resolution: AudioPlan | null } {
  const cueBars = typeof trial.params.cueBars === "number" ? trial.params.cueBars : 0;
  const meter = (trial.params.meter as MeterId | undefined) ?? "4/4";
  const controlsByBar = Array.isArray(trial.params.controlsByBar)
    ? (trial.params.controlsByBar as (Record<string, number | string> | null)[])
    : undefined;
  const withControls = controlsByBar ? { controlsByBar } : {};
  const bar0IsContext =
    trial.events.some((e) => e.track === "chords" && R.toNum(e.onset) < 1) &&
    trial.events.every((e) => R.toNum(e.onset) >= 1 || e.track === "chords");
  let cue: AudioPlan | null = null;
  if (cueBars > 0)
    cue = eventsToAudioPlan(trial.events, trial.cps, { fromBar: 0, bars: cueBars, ...withControls });
  else if (trial.cue.countInBars > 0)
    cue = clickPlan(trial.cue.countInBars, trial.cps, (METERS[meter] ?? METERS["4/4"]).unitsPerBar);
  else if (key && trial.cue.context !== "none" && trial.events.length > 0 && !bar0IsContext)
    cue = tonicCue(key as KeySpec, trial.cps);
  // Later levels deliberately ask for a degree over a continuous loop.
  if (
    cue &&
    cueBars > 0 &&
    trial.cue.context !== "none" &&
    (trial.family.startsWith("fam.deg.fet-") || trial.family === "fam.int.in-key")
  )
    articulateCadence(cue);
  const bars = typeof trial.params.bars === "number" ? trial.params.bars - cueBars : undefined;
  const stimulus =
    trial.family === "fam.snd.params"
      ? soundContrast(trial, "both")
      : eventsToAudioPlan(trial.events, trial.cps, {
          fromBar: cueBars,
          ...(bars !== undefined && bars > 0 ? { bars } : {}),
          ...withControls,
        });
  if (trial.family === "fam.rhy.count") articulateCount(stimulus);
  if (trial.family === "fam.code.functions") articulateCode(trial, stimulus);
  if (trial.family === "fam.int.in-key" || trial.family === "fam.int.isolated") articulateNotes(stimulus);
  if (trial.family === "fam.pit.compare") {
    // Separate the two attacks even when the timbre changes or the same key repeats.
    // Give both notes the same breath, leaving the beat and response window intact.
    for (const e of stimulus.events) {
      e.dur -= Math.min(0.08, e.dur * 0.15);
      e.value.release = 0.02;
    }
  }
  if (trial.family === "fam.pit.steps") {
    // The piano sample rings well past the plan's end. Use the sampler's 10 ms fade at the next
    // onset, including across comparisons and trials. An idle final note can still decay naturally.
    for (const { value } of stimulus.events) value.cut = "oak:pit.steps";
  }
  const resolution = trial.resolution ? eventsToAudioPlan(trial.resolution.events, trial.cps) : null;
  return { cue, stimulus, resolution };
}
