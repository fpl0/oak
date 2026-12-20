// U09. The section labels say where Oak will play each part. Listen there too.
// Never let the Band supply a missing part or a second verse hide a silent first one.
import { type NEvent, R, type Rat, rat } from "@oak/content-kit";
import { parseChordSymbol } from "@oak/theory";
import { chordSlots, unclustered, withBrokenBars } from "../analyze/chords.ts";
import { inCycles, locAt, mean, mod12, onsets, pitched } from "../analyze/events.ts";
import { melodyLine } from "../analyze/melody.ts";
import { sectionsFromAst } from "../analyze/sections.ts";
import { selectTrack } from "../analyze/tracks.ts";
import { arrangedTracks, parseProgram, programInfo, sectionsFromProgram } from "../lint/ast.ts";
import type { Normalized } from "../types.ts";
import { soundsAsTriad } from "./colour-phrase.ts";
import type { RubricContext } from "./context.ts";
import { type CorrectionEval, type CorrectionRule, isDrumSound } from "./corrections-rules.ts";
import { usesMethodOnTracks } from "./oak2-pitch.ts";

const trio = ["chords", "bass", "mel"];
const audible = (e: NEvent) => e.gain > 0 && R.lt(rat(0), e.clipDur ?? e.dur);
const moving = (events: NEvent[]) => new Set(melodyLine(events).map((e) => mod12(e.midi))).size >= 2;

// Listen for the change within a part, not just a difference in overall energy.
// Eight hats that get louder should count even when the bass and chords stay level.
// Compare equal windows, so a repeating one-bar saw never makes a four-bar rise.
function lifts(n: Normalized, from: number, to: number, bars: number) {
  for (const [name, events] of Object.entries(n.byTrack)) {
    if (name.startsWith("band.")) continue;
    const before = inCycles(events, from, from + bars).filter(audible);
    const after = inCycles(events, to, to + bars).filter(audible);
    const hits = onsets(after, { dedupe: true }).length;
    if (hits < 2) continue;
    const previous = onsets(before, { dedupe: true }).length;
    if (!previous) {
      // A new line should extend beyond one isolated hit or flam.
      if (new Set(after.map((e) => R.floor(e.onset))).size >= 2) return true;
      continue;
    }
    if (hits >= previous * 1.25) return true;
    const gain = mean(before.map((e) => e.gain));
    const rise = mean(after.map((e) => e.gain)) - gain;
    if (rise >= Math.min(0.1, gain * 0.25) - 1e-8) return true;
    // Do not mistake the move between the verse's root notes for a rising line.
    if (name === "bass" || name === "chords") continue;
    const a = melodyLine(before),
      b = melodyLine(after);
    if (a.length && b.length && mean(b.map((e) => e.midi)) - mean(a.map((e) => e.midi)) >= 3) return true;
  }
  return false;
}

type Task = "verse" | "bridge" | "build" | "intro" | "outro" | "carve";
const plans = {
  verse: ["verse", "chorus", "verse", "chorus"],
  bridge: ["a", "a", "b", "a"],
  build: ["verse", "build", "chorus"],
  intro: ["intro", "verse", "chorus"],
  carve: ["intro", "verse", "chorus"],
};

export function arrangementIssue(n: Normalized, ctx: RubricContext, task: Task): CorrectionEval | null {
  const fail = (track: string, bar: number, detail: string): CorrectionEval => ({
    ok: false,
    value: 0,
    target: 1,
    detail,
    where: locAt(rat(bar), ctx, { track }),
  });
  const parsed = parseProgram(ctx.code);
  const info = parsed.ok ? programInfo(parsed.ast) : null;
  if (!info) return fail("chords", 0, "Give the sections a place in arrange()");
  const arranged = arrangedTracks(info);
  const need =
    task === "bridge" ? ["chords", "mel"] : task === "verse" || task === "build" ? ["chords", "bass"] : trio;
  for (const track of need)
    if (!arranged.some((t) => t.track === track))
      return fail(track, 0, `Let ${track} play its own sections with arrange()`);
  const form = sectionsFromProgram(info);
  if (!form) return fail("chords", 0, "Give the sections a place in arrange()");
  if ("inconsistent" in form) return fail(form.inconsistent.track, 0, form.inconsistent.detail);
  const rawSections = form.sections;
  const sections =
    task === "bridge"
      ? rawSections.flatMap((s) => {
          const label = s.label === "bridge" ? "b" : s.label;
          if (label === "a" && s.bars === 8)
            return [
              { ...s, label, bars: 4 },
              { ...s, label, bars: 4, startBar: s.startBar + 4 },
            ];
          return [{ ...s, label }];
        })
      : task === "intro" &&
          rawSections[0]?.bars === 4 &&
          rawSections[0].label !== "intro" &&
          rawSections[1]?.label === "verse" &&
          rawSections[2]?.label === "chorus" &&
          (rawSections[0].label === "rest" ||
            arranged.some((t) => {
              const first = t.sections[0];
              return first?.name === "silence" || (first !== undefined && first.name === null);
            }))
        ? [{ ...rawSections[0], label: "intro" }, ...rawSections.slice(1)]
        : rawSections;
  const last = sections.at(-1);
  if (task === "outro") {
    if (last?.label !== "outro" || last.bars !== 8)
      return fail("chords", last?.startBar ?? 0, "End each arrange() with the eight bars of the outro");
  } else {
    const pattern = plans[task];
    const at = pattern.findIndex((label, i) => sections[i]?.label !== label || sections[i]?.bars !== 4);
    if (
      at !== -1 ||
      ((task === "verse" || task === "bridge" || task === "build") && sections.length !== pattern.length)
    )
      return fail(
        "chords",
        sections[at < 0 ? pattern.length : at]?.startBar ?? form.totalBars,
        `Use four bars each, in this order. ${pattern.map((s) => (s.length === 1 ? s.toUpperCase() : s)).join(" → ")}`,
      );
  }

  const notes = (track: string) => pitched(selectTrack(n, track)).filter((e) => !e.drum && audible(e));
  const bass = notes("bass"),
    mel = notes("mel");
  const slots = chordSlots(notes("chords"))
    .map(unclustered)
    .filter((s) => s.chord && new Set(s.midis.map(mod12)).size >= 3);
  const toRat = (v: number | Rat): Rat => (typeof v === "number" ? rat(v) : v);
  const harmony = (
    start: number | Rat,
    end: number | Rat = typeof start === "number" ? start + 1 : R.add(start, rat(1)),
  ) => {
    const lo = toRat(start);
    const hi = toRat(end);
    return slots.filter((s) => R.lt(s.span[0], hi) && R.lt(lo, s.span[1]));
  };
  const tune = (bar: number) => melodyLine(inCycles(mel, bar, bar + 4));

  if (task === "outro" && last) {
    const at = last.startBar;
    const end = form.totalBars;
    if (!harmony(at, end).length)
      return fail("chords", at, "Let a whole chord ring in the outro before the harmony drops out");
    for (const name of ["bass", "mel"])
      if (!inCycles(notes(name), at, end).length)
        return fail(name, at, `Bring ${name} into the outro before letting it go`);
    if (!inCycles(n.all, at, end).some((e) => e.drum && audible(e)))
      return fail("drums", at, "Play your own drums in the outro, even if they leave early");
    return null;
  }
  if (task === "carve") {
    // Keep at least one section of the original loop whole. A first-bar
    // accent everywhere else is fine, but cannot supply that whole section.
    const full = sections.some((s) => {
      const start = s.startBar;
      const end = start + s.bars;
      const middle = rat(2 * start + s.bars, 2);
      const lineSpans = (events: NEvent[]) => {
        const part = inCycles(events, start, end);
        return (
          moving(part) &&
          part.some((e) => R.lt(e.onset, middle)) &&
          part.some((e) => R.lt(middle, R.add(e.onset, e.clipDur ?? e.dur)))
        );
      };
      return (
        harmony(rat(start), middle).length &&
        harmony(middle, rat(end)).length &&
        lineSpans(bass) &&
        lineSpans(mel)
      );
    });
    if (!full)
      return fail("chords", 8, "Keep the chords, moving bass and tune in both halves of one full section");
    return null;
  }
  if (task === "intro") {
    const entered = new Map<number, string>();
    for (const track of trio) {
      const first = notes(track)[0];
      if (!first || R.floor(first.onset) > 4)
        return fail(track, 4, `Bring ${track} in by bar 5, where the verse starts`);
      const bar = R.floor(first.onset),
        other = entered.get(bar);
      if (other)
        return fail(
          track,
          bar,
          `${other} and ${track} both enter in bar ${bar + 1}. Rest one until another bar`,
        );
      entered.set(bar, track);
    }
    if (!usesMethodOnTracks(ctx.code, new Set(trio), ["mask"]))
      return fail("bass", 0, "Use .mask() to delay a part, such as the bass");
  }

  const chart = ["C", "Am", "F", "G", "F", "G", "C", "C"];
  for (const s of sections) {
    const start = s.startBar,
      end = start + s.bars;
    if (task === "intro" && s.label !== "verse" && s.label !== "chorus") continue;
    if (task !== "build" && !moving(inCycles(mel, start, end)))
      return fail(
        "mel",
        start,
        `Give the tune in bars ${start + 1}–${end} at least two different note names`,
      );
    if (task !== "bridge" && !moving(inCycles(bass, start, end)))
      return fail("bass", start, `Keep the bass moving under the chords in bars ${start + 1}–${end}`);
    if (!harmony(start, end).length)
      return fail("chords", start, `Play chords under bars ${start + 1}–${end}`);
    if (task === "build" || task === "intro") continue;
    for (let bar = start; bar < end; bar++) {
      const active = harmony(bar);
      if (!active.length) return fail("chords", bar, `Play or hold a chord in bar ${bar + 1}`);
      if (task === "verse") {
        const symbol = chart[bar % 8] as string;
        if (!soundsAsTriad(active[0], symbol))
          return fail("chords", bar, `Open bar ${bar + 1} with ${symbol} in the ${s.label}`);
        const root = bass.find(
          (e) => R.lt(e.onset, rat(bar + 1)) && R.lt(rat(bar), R.add(e.onset, e.clipDur ?? e.dur)),
        );
        if (!root || mod12(root.midi) !== parseChordSymbol(symbol)?.rootPc)
          return fail(
            "bass",
            bar,
            `Support ${symbol} with its root on the bass at the start of bar ${bar + 1}`,
          );
      } else {
        if (s.label === "a" && bar === start && !soundsAsTriad(active[0], "C"))
          return fail(
            "chords",
            bar,
            `Start A at home on C in bar ${bar + 1} so the bridge can lead back to it`,
          );
        if (bar === 8 && !["F", "Am"].some((name) => soundsAsTriad(active[0], name)))
          return fail("chords", bar, "Open the bridge away from home, on F or Am in bar 9");
        if (bar === 11 && !soundsAsTriad(active.at(-1), "G"))
          return fail("chords", bar, "End the bridge on G in bar 12 to lead back to C");
      }
    }
  }
  if (task === "bridge") {
    const a = tune(0),
      b = tune(8);
    if (
      a.length === b.length &&
      a.every((e, i) => e.midi === b[i]?.midi && R.eq(R.add(e.onset, rat(8)), b[i].onset))
    )
      return fail("mel", 8, "Give the bridge its own tune. Change a pitch or move a note in bars 9–12");
  }
  if (task === "build") {
    const focus = (bar: number) =>
      ["hats", "fx", "mel", "bass"].find((track) =>
        inCycles(n.byTrack[track] ?? [], bar, bar + 4).some(audible),
      ) ?? "chords";
    if (!lifts(n, 4, 6, 2))
      return fail(focus(4), 4, "Let a part grow through bars 5–8. Try a four-bar swell or a rising tune");
    if (!lifts(n, 0, 8, 4))
      return fail(
        focus(8),
        8,
        "Compare bar 9 with bar 1. Add a line to the chorus or lift one part with more hits, a higher tune or more gain",
      );
  }
  return null;
}
// C3 allows different keys, section lengths and part labels. Reprises can drop
// parts out. The first verse and chorus establish the material on the lead sheet.
/** Read the same backing for the first session and the final check. The tune arrives in session two. */
export function demoPartIssue(n: Normalized, code: string, stage: "backing" | "song") {
  const fail = (track: string, bar: number, detail: string) => ({ track, bar, detail });
  const form = sectionsFromAst(code);
  if (!form || "inconsistent" in form)
    return fail(
      "chords",
      0,
      "Line up the verse and chorus in each arrange() so you can hear the parts together",
    );
  const part = (name: string) => pitched(selectTrack(n, name)).filter((e) => !isDrumSound(e) && audible(e));
  const bass = part("@bass"),
    mel = part("@melody"),
    chords = part("@chords");
  // A pad doubling the keys in the chorus can win the single inferred chords
  // role. Read each played line separately, without stacking separate soloists.
  const slots = Object.keys(n.byTrack)
    .filter((t) => !t.startsWith("band."))
    .flatMap((t) => {
      const events = part(t);
      const slots = chordSlots(events).map(unclustered);
      return chords.some((e) => e.track === t) ? withBrokenBars(slots, events) : slots;
    })
    .filter((s) => s.chord && new Set(s.midis.map(mod12)).size >= 3);
  for (const name of ["verse", "chorus"]) {
    const s = form.sections.find((s) => s.label === name);
    if (!s)
      return fail("chords", 0, `Name the ${name} in arrange() so you can hear the tune over its chords`);
    const start = s.startBar,
      end = start + s.bars;
    const phrase = inCycles(mel, start, end);
    const span = (events: NEvent[]) => new Set(events.map((e) => R.floor(e.onset))).size;
    const where = `in the first ${name}, bars ${start + 1}–${end}`;
    if (stage === "song" && (!moving(phrase) || span(phrase) < Math.min(2, s.bars)))
      return fail(
        mel[0]?.track ?? "mel",
        start,
        `Give the tune ${where} a change of pitch and notes in at least two bars`,
      );
    if (span(inCycles(bass, start, end)) < Math.min(2, s.bars))
      return fail(
        bass[0]?.track ?? "bass",
        start,
        `Play bass notes ${where} in at least two bars. Listen for the kick`,
      );
    const middle = rat(2 * start + s.bars, 2);
    const active = (lo: typeof middle, hi: typeof middle) =>
      slots.some((s) => R.lt(s.span[0], hi) && R.lt(lo, s.span[1]));
    if (!active(rat(start), middle) || !active(middle, rat(end)))
      return fail(
        chords[0]?.track ?? "chords",
        start,
        `Play or hold chords through both halves of the first ${name}, bars ${start + 1}–${end}`,
      );
  }
  return null;
}

function demo(n: Normalized, ctx: RubricContext): CorrectionEval {
  const issue = demoPartIssue(n, ctx.code, "song");
  if (issue)
    return {
      ok: false,
      value: 0,
      target: 1,
      detail: issue.detail,
      where: locAt(rat(issue.bar), ctx, { track: issue.track }),
    };
  return {
    ok: true,
    value: 1,
    target: 1,
    detail: "The tune, bass and chords sound together in both the verse and the chorus",
  };
}

const heard = {
  verse: "Chords and bass turn together between verse and chorus under the tune",
  bridge: "The bridge changes the tune and leads back into A",
  build: "The build rises, then the chorus lifts above the verse",
  intro: "The parts enter one by one before the verse is underway",
};
export const arrangementGoal: CorrectionRule = (n, ctx, p) => {
  if (p.part === "demo") return demo(n, ctx);
  const task = p.part as keyof typeof heard;
  if (!Object.hasOwn(heard, task))
    return { ok: false, value: 0, target: 1, detail: "Choose the sections for this arrangement" };
  return arrangementIssue(n, ctx, task) ?? { ok: true, value: 1, target: 1, detail: heard[task] };
};
