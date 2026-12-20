import type { OakStrudel } from "@oak/strudel";
import { createSourceEngine, type SourceEngine } from "./engine.ts";
import type { CountPlan } from "./recording-count.ts";
import type { RecordingFocus } from "./recording-focus.ts";
import { recordingStudy } from "./recording-study.ts";

const tones = {
  down: [1397, 0.19],
  group: [1047, 0.145],
  beat: [784, 0.125],
  division: [523, 0.06],
} as const;

/** Only feed the stretch player these one or two bars, never the whole
 * upload. A little silence before the first attack lets it fade in. */
const PRE_ROLL = 0.1;
function excerpt(ctx: AudioContext, buffer: AudioBuffer, plan: CountPlan) {
  const hz = buffer.sampleRate;
  const offset = Math.round(plan.start * hz);
  const pre = Math.round(PRE_ROLL * hz);
  const bars = plan.frames.length - plan.lead;
  const size = Math.round(plan.sec * plan.rate * hz * (plan.repeat ? 1 : bars));
  const short = ctx.createBuffer(buffer.numberOfChannels, pre + size * (plan.repeat ? 2 : 1), hz);
  for (let channel = 0; channel < short.numberOfChannels; channel++) {
    const data = short.getChannelData(channel);
    buffer.copyFromChannel(data.subarray(pre, pre + size), channel, offset);
    if (plan.repeat) data.copyWithin(pre + size, pre, pre + size);
  }
  return short;
}

/** One clock for the sound, clicks and labels. Keep this short audition
 * separate from the learner's position, A–B loop and draft. */
export function auditionCount(
  oak: OakStrudel,
  buffer: AudioBuffer,
  plan: CountPlan,
  draw: (bar: number, tick: number) => void,
  ended: () => void,
  failed: () => void,
  rhythm?: {
    focus: RecordingFocus;
    // Absent while the learner supplies the answer. Present for playback.
    starts?: readonly number[];
    clock(read: () => number): void;
  },
) {
  const { ctx } = oak;
  const { sec, rate, frames, lead, repeat } = plan;
  let frame = 0;
  let stopped = false;
  let engine: SourceEngine | null = null;
  return recordingStudy(
    oak,
    buffer,
    "transcribe-count",
    rhythm ? "Tap a rhythm" : "Count over recording",
    rhythm?.focus ?? "full",
    0,
    0,
    () => {
      stopped = true;
      engine?.dispose();
      cancelAnimationFrame(frame);
      ended();
    },
    ({ sources, levels, input, stop }) => {
      const envelope = ctx.createGain();
      levels.push(envelope);
      envelope.connect(input);
      const schedule = async () => {
        if (rate !== 1) {
          const loaded = await createSourceEngine(ctx, envelope, excerpt(ctx, buffer, plan));
          if (stopped) return loaded.dispose();
          engine = loaded;
          engine.setRate(rate);
        }
        const pre = engine ? PRE_ROLL / rate : 0;
        const start = ctx.currentTime + 0.06 + Math.max(0, pre - lead * sec);
        const enter = start + lead * sec;
        const end = start + frames.length * sec;
        // A slightly late tap can catch the following downbeat. Leave a
        // short breath at the cut, bounded by the last subdivision.
        const lastTick = frames.at(-1)?.ticks.at(-1)?.at ?? 0;
        const tail = Math.min(0.065 / rate, (1 - lastTick) * sec * 0.5);
        const fade = (from: number, to: number) => {
          envelope.gain.setValueAtTime(0, from);
          envelope.gain.linearRampToValueAtTime(0.9, from + 0.003);
          envelope.gain.setValueAtTime(0.9, to - tail);
          envelope.gain.linearRampToValueAtTime(0, to - tail * 0.75);
        };
        if (repeat) {
          fade(enter, enter + sec);
          if (!rhythm || rhythm.starts) fade(enter + sec, end);
        } else fade(enter, end);
        if (engine) {
          engine.subscribe((state) => {
            if (!state.playing && state.time >= state.durationS) stop();
          });
          await engine.play({ at: enter - pre, fromS: 0 });
          if (stopped) return;
        } else {
          const clip = ctx.createBufferSource();
          sources.push(clip);
          clip.buffer = buffer;
          clip.connect(envelope);
          if (repeat) {
            clip.loop = true;
            clip.loopStart = plan.start;
            clip.loopEnd = plan.start + sec;
          }
          clip.onended = stop;
          clip.start(enter, plan.start);
          clip.stop(end);
        }
        const hit = (at: number, hz: number, level: number, tapped = false) => {
          const click = ctx.createOscillator();
          if (tapped) click.type = "triangle";
          sources.push(click);
          click.frequency.value = hz;
          const gain = ctx.createGain();
          levels.push(gain);
          gain.gain.setValueAtTime(0, at);
          gain.gain.linearRampToValueAtTime(level, at + 0.001);
          gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.042);
          click.connect(gain).connect(oak.master.input);
          click.start(at);
          click.stop(at + 0.045);
        };
        for (const [bar, { ticks }] of frames.entries()) {
          for (const [i, tick] of ticks.entries()) {
            const [hz, level] = tones[tick.accent];
            const at = start + (bar + tick.at) * sec;
            const response = bar === frames.length - 1;
            // Keep the response pulse light and leave the subdivisions
            // free for the learner. Replay only their chosen attacks.
            if (!rhythm || !response) hit(at, hz, level);
            else if (rhythm.starts) {
              if (rhythm.starts.includes(i)) hit(at, 392, 0.35, true);
            } else if (tick.accent !== "division") hit(at, hz, level * 0.7);
          }
        }
        const position = () => (ctx.currentTime - (ctx.outputLatency || 0) - start) / sec;
        rhythm?.clock(() => position() - (frames.length - 1));
        let lastBar = -1;
        let lastIndex = -1;
        const step = () => {
          const pos = position();
          const bar = Math.floor(pos);
          const index = frames[bar]?.ticks.findLastIndex((t) => t.at <= pos - bar);
          if (index !== undefined && index >= 0 && (lastBar !== bar || lastIndex !== index)) {
            lastBar = bar;
            lastIndex = index;
            draw(bar, index);
          }
          frame = requestAnimationFrame(step);
        };
        step();
      };
      void schedule().catch(() => {
        if (stopped) return;
        failed();
        stop();
      });
    },
  );
}
