// A short, non-exclusive preview of the text at the cursor. Evaluate just
// the selected statement + its dependencies. Never call the playing REPL,
// publish a Run, inherit the Band, or put expanded code in the document.
import { type CodeRange, type LintContext, lineAt, scrapCode } from "@oak/content-kit";
import type { AudioPlan } from "@oak/drills";
import { inspectPattern } from "./draft.ts";
import { collectTracks } from "./evaluation.ts";
import { friendlyEvalError } from "./friendly.ts";
import { sortLiveHaps, toLiveHap } from "./haps.ts";
import { runLint } from "./lint-bridge.ts";
import { isMuted } from "./mutes.ts";
import { scopeRequests } from "./pack.ts";
import { playPreview } from "./preview-output.ts";
import type { Runtime } from "./runtime.ts";
import type { Audition, LiveHap, MuteMap, PlaybackHandle, PreviewTimeline } from "./types.ts";

export function auditionSource(code: string, range: CodeRange) {
  const line = lineAt(code, range.from);
  if (!line || range.to > line.to) return { text: code, offset: 0 };
  const text = scrapCode(code, line) ?? code;
  // scrapCode always places the source statement last.
  return { text, offset: line.from - (text.length - line.text.length) };
}

function touches({ start, end }: LiveHap["locations"][number], r: CodeRange) {
  return r.from === r.to ? start <= r.from && end >= r.from : start < r.to && end > r.from;
}

type Preview = AudioPlan & Pick<PreviewTimeline, "cues" | "variation">;

// One scheduled plan keeps the downbeats exactly one bar apart, including
// the case where the first pass ends in a rest or the next begins with one.
export function compareBars(original: Preview, variation: Preview, cps: number): Preview {
  const at = 1 / cps;
  return {
    ...original,
    durationSec: 2 * at,
    events: [...original.events, ...variation.events.map((ev) => ({ ...ev, at: ev.at + at }))],
    variation: { at, cues: variation.cues },
  };
}

export function previewPlan(haps: LiveHap[], range: CodeRange, spec: Audition): Preview {
  const cps = spec.cps;
  const start = spec.bar ?? 0;
  let notes = spec.line ? haps : haps.filter((h) => h.locations.some((loc) => touches(loc, range)));
  const wholeBar = spec.line || (!notes.length && range.from === range.to && !spec.atom);
  if (wholeBar) {
    notes = haps.filter((h) => h.begin >= start && h.begin < start + 1);
  } else if (range.from === range.to || spec.atom) {
    // A repeated token is one gesture. Sound its entire chord once.
    const first =
      notes.find((h) => spec.onset !== undefined && Math.abs(h.begin - spec.onset) < 1e-6)?.begin ??
      notes.find((h) => h.begin >= start)?.begin ??
      notes[0]?.begin;
    notes = notes.filter((h) => h.begin === first);
    if (spec.onset !== undefined && notes.length) {
      // One grid button represents the complete simultaneous attack on
      // its own track, including a chord written as [c4,e4,g4].
      const track = notes[0]?.track;
      notes = haps.filter((h) => h.begin === first && h.track === track);
    }
  } else {
    // Keep written repetitions inside the phrase, but don't play the
    // same selection once for every bar of a longer backing track.
    // A paged phrase can repeat over different scales. Prefer that pass
    // unless the selection also covers earlier, distinct alternatives.
    if (start > 0) {
      const later = notes.filter((h) => h.begin >= start);
      const offsets = new Set(later.flatMap((h) => h.locations.map((loc) => loc.start)));
      if (notes.every((h) => h.locations.every((loc) => !touches(loc, range) || offsets.has(loc.start))))
        notes = later;
    }
    const seen = new Set<number>();
    let through = 0;
    for (const note of notes) {
      for (const loc of note.locations) {
        if (!touches(loc, range) || seen.has(loc.start)) continue;
        seen.add(loc.start);
        through = Math.floor(note.begin) + 1;
      }
    }
    notes = notes.filter((h) => h.begin < through);
  }
  const first = wholeBar ? start : (notes[0]?.begin ?? 0);
  const events: AudioPlan["events"] = [];
  const cues: PreviewTimeline["cues"] = [];
  let durationSec = 0;
  for (const hap of notes) {
    const at = (hap.begin - first) / cps;
    if (at >= 8 || events.length >= 128) break;
    const dur = Math.min(8 - at, Math.max(0.025, Math.min(1.5, (hap.end - hap.begin) / cps)));
    const s = typeof hap.value.s === "string" ? hap.value.s : "sine";
    events.push({ at, dur, value: { ...hap.value, s } });
    for (const loc of hap.locations) {
      if (loc.start >= range.from && loc.end <= range.to && loc.end > loc.start)
        cues.push({ from: loc.start - range.from, to: loc.end - range.from, at, end: at + dur });
    }
    durationSec = Math.max(durationSec, at + dur);
  }
  return { events, durationSec, preload: [], cps, cues };
}

export function makeAuditioner(
  rt: Runtime,
  editor: { code(): string; lint(): LintContext; mutes(): MuteMap; disposed(): boolean },
) {
  let seq = 0;
  let active: PlaybackHandle | undefined;
  const stop = () => {
    seq++;
    active?.stop();
    active = undefined;
  };
  async function hear(spec: Audition): Promise<string> {
    stop();
    const mine = seq;
    const stopSignal = rt.coordinator.stopSignal;
    const code = editor.code();
    const owner = rt.coordinator.get();
    const stale = () =>
      mine !== seq ||
      editor.disposed() ||
      stopSignal.aborted ||
      editor.code() !== code ||
      rt.coordinator.get() !== owner;
    const { from, to } = spec.range;
    const bar = Math.max(0, Math.min(63, Math.floor(spec.bar ?? 0)));
    if (!(spec.cps > 0 && Number.isFinite(spec.cps))) return "Check the tempo.";
    if (spec.compareBar && (owner.activeId || spec.replacement === undefined))
      return "Stop playback to compare the two bars.";
    const ready = rt.unlock();
    const mutes = editor.mutes();
    const render = async (replacement?: string): Promise<Preview | string> => {
      const source = replacement === undefined ? code : code.slice(0, from) + replacement + code.slice(to);
      const end = replacement === undefined ? to : from + replacement.length;
      const { text, offset } = spec.compareBar
        ? { text: source, offset: 0 }
        : auditionSource(source, { from, to: end });
      const range = { from: from - offset, to: end - offset };
      const checked = runLint(rt.lint, text, editor.lint());
      if (!checked.ok) return checked.diagnostic.message;
      const problem = checked.result.diagnostics.find((d) => d.severity === "error");
      if (!checked.result.ok || problem) return problem?.message ?? "Check this line.";
      const tracks = await collectTracks(text, { neutralTempo: true });
      const haps: LiveHap[] = [];
      for (const track of tracks) {
        if (spec.compareBar && isMuted(track.label, mutes)) continue;
        const result = inspectPattern(
          text,
          track.pattern,
          Math.max(bar + 1, Math.min(16, spec.bars)),
          spec.cps,
        );
        if (!result.ok) return result.diagnostic.message;
        for (const hap of result.haps) {
          if (!hap.hasOnset()) continue;
          const h = toLiveHap(hap);
          if (spec.compareBar && (h.begin < bar || h.begin >= bar + 1)) continue;
          haps.push({ ...h, track: track.label });
        }
      }
      if (spec.compareBar && (haps.length > 128 || 1 / spec.cps > 8))
        return "This bar is too long or dense. Hear the two phrases separately.";
      const plan = previewPlan(sortLiveHaps(haps), range, {
        ...spec,
        line: spec.compareBar || !!spec.line,
        bar,
      });
      if (spec.compareBar && !plan.cues.length)
        return "Select a phrase that sounds in this bar. Check mute and solo too.";
      return plan;
    };
    try {
      const plan = await rt.mutex.run(async () => {
        if (stale()) return "";
        await rt.prebake();
        if (stale()) return "";
        const panels = [...scopeRequests];
        try {
          if (!spec.compareBar) return await render(spec.replacement);
          const original = await render();
          if (stale()) return "";
          if (typeof original === "string") return original;
          const changed = await render(spec.replacement);
          return typeof changed === "string" ? changed : compareBars(original, changed, spec.cps);
        } finally {
          scopeRequests.clear();
          for (const panel of panels) scopeRequests.add(panel);
        }
      });
      if (stale()) return "";
      if (typeof plan === "string") return plan;
      if (!plan.events.length) return "No notes here. Try a note or select a phrase.";
      // Never hold the evaluation mutex through sample decoding.
      const [ok, report] = await Promise.all([ready, rt.preloadValues(plan.events.map((e) => e.value))]);
      if (stale()) return "";
      if (!ok) return "Press Play to enable audio.";
      if (report.missing.length) return `Couldn’t load ${report.missing.join(", ")}. Choose Hear to retry.`;
      active = playPreview(rt, plan);
      const start = active.startTime;
      spec.onStart?.({
        cues: plan.cues,
        ...(plan.variation && { variation: plan.variation }),
        now: () =>
          rt.ctx.currentTime -
          start -
          (rt.ctx.outputLatency ?? 0) -
          (rt.ctx.baseLatency ?? 0) -
          rt.transport.visualOffsetMs() / 1000,
      });
      await active.done;
      return "";
    } catch (e) {
      return stale() ? "" : friendlyEvalError(String(e), code).message;
    }
  }
  return { hear, stop };
}
