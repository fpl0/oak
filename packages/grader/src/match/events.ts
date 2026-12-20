// The events matcher: exact comparison of normalized events (the curriculum's "haps" check). Events are
// paired by onset, then by pitch (per `PitchMode`) and sound; durations count when asked.
import type { Diagnostic, DrumRole, KeySpec, Matcher, NEvent } from "@oak/content-kit";
import { R } from "@oak/content-kit";
import { degreeOf } from "@oak/theory";
import { effectiveDur, locAt, locOf, mod12, ratKey, sortEvents } from "../analyze/events.ts";
import { soundingNotes } from "../analyze/instrument-pitch.ts";
import { keyOf } from "../analyze/key.ts";
import { lineWord, selectTracks } from "../analyze/tracks.ts";
import { diag } from "../feedback/catalog.ts";
import type { MatchResult, NormalizeContext, Normalized } from "../types.ts";
import { alignFeel, clampScore, f1, keyAtOnset, noteValueLabel, pitchLabel } from "./common.ts";
import { pitchClassOfKey, stepIndex } from "./melody.ts";

export type EventsMatcher = Extract<Matcher, { m: "events" }>;
/** Onsets closer than this (cycles) are one onset: below any written value, far below what an ear can tell. */
const SNAP = 1 / 192;

const DRUM_WORDS: Readonly<Record<DrumRole, string>> = {
  kick: "kick",
  snare: "snare",
  clap: "clap",
  rim: "rimshot",
  hatClosed: "hi-hat",
  hatOpen: "open hi-hat",
  tom: "tom",
  crash: "crash",
  ride: "ride",
  shaker: "shaker",
  perc: "percussion",
};
const drumWord = (role: DrumRole): string => DRUM_WORDS[role] ?? role;

const soundKey = (e: NEvent, mode: EventsMatcher["sound"]): string =>
  mode === "s" ? (e.s ?? "") : mode === "drum-role" ? (e.drum ?? (e.midi === null ? (e.s ?? "") : "")) : "";

export function eventsMatch(
  reference: Normalized,
  answer: Normalized,
  cfg: EventsMatcher,
  ctx: NormalizeContext,
): MatchResult {
  const selected = (piece: Normalized) =>
    selectTracks(cfg.soundingVoices ? soundingNotes(piece) : piece, cfg.tracks);
  const [tEv, aEv] = alignFeel(selected(reference), selected(answer), ctx);
  const T = sortEvents(tEv);
  // Corrections gate (now-fails B, U13.L06): an onset within a 192nd of a bar of the target's is the target's onset.
  // `.swingBy(.33, 4)` puts the swung 8th at 333/800 where `.swingBy(1/3, 4)` puts it at 5/12, about a millisecond
  // apart: no ear hears it, so exact rational positions must not fail it.
  // Choose the closest onset, including an exact match. Otherwise the two
  // attacks of a flam can swap places even when the takes are identical.
  let nearest = 0;
  const A = sortEvents(aEv).map((a) => {
    const distance = (t: NEvent) => Math.abs(R.toNum(R.sub(t.onset, a.onset)));
    let near = T[nearest];
    if (!near) return a;
    for (let next = T[nearest + 1]; next && distance(next) <= distance(near); next = T[nearest + 1]) {
      near = next;
      nearest++;
    }
    return distance(near) <= SNAP && !R.eq(near.onset, a.onset) ? { ...a, onset: near.onset } : a;
  });
  const pos = { meter: ctx.meter, ...(ctx.pickup ? { pickup: ctx.pickup } : {}) };
  const tKey: KeySpec | null = keyOf(T, ctx.key ?? null);
  const aKey: KeySpec | null = keyOf(A, null) ?? tKey;
  let shift = 0;
  if (cfg.pitch === "transposition-invariant") {
    const diffs = new Map<number, number>();
    for (const t of T)
      for (const a of A)
        if (t.midi !== null && !t.drum && a.midi !== null && !a.drum && R.eq(t.onset, a.onset))
          diffs.set(t.midi - a.midi, (diffs.get(t.midi - a.midi) ?? 0) + 1);
    shift = [...diffs.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 0;
  }
  const pitchKey = (e: NEvent, side: "t" | "a"): string => {
    if (e.midi === null || e.drum) return "-";
    const m = side === "a" ? e.midi + shift : e.midi;
    if (cfg.pitch === "octave-free") return String(mod12(m));
    if (cfg.pitch === "key-relative") {
      const k = side === "t" ? tKey : aKey;
      return String(mod12(m - (k ? pitchClassOfKey(k) : 0)));
    }
    return String(m);
  };
  // When the exercise asks to move a particular voice, merging two parts
  // into one chord track or swapping them does not preserve that voice.
  const timeKey = (e: NEvent): string =>
    (cfg.soundingVoices === true ? `${e.track}|` : "") + (cfg.rhythm === "ignore" ? "" : ratKey(e.onset));
  const full = (e: NEvent, side: "t" | "a"): string =>
    `${timeKey(e)}|${pitchKey(e, side)}|${soundKey(e, cfg.sound ?? "ignore")}`;

  // `exact` is the original name of `onsets+durations`.
  const wantDur = cfg.durations || cfg.rhythm === "exact" || cfg.rhythm === "onsets+durations";
  // Reserve exact length matches first. Two voices striking a unison for
  // different lengths can be written in either order. The remaining pairs
  // still earn pitch credit and receive a length correction.
  const used = new Set<number>();
  const matches = new Map<number, number>();
  for (const byLength of wantDur ? [true, false] : [false]) {
    const key = (e: NEvent, side: "t" | "a") =>
      byLength ? `${full(e, side)}|${ratKey(effectiveDur(e))}` : full(e, side);
    const pool = new Map<string, number[]>();
    for (let j = A.length - 1; j >= 0; j--) {
      if (used.has(j)) continue;
      const k = key(A[j] as NEvent, "a");
      const list = pool.get(k) ?? [];
      list.push(j);
      pool.set(k, list);
    }
    T.forEach((t, i) => {
      if (matches.has(i)) return;
      const j = pool.get(key(t, "t"))?.pop();
      if (j === undefined) return;
      matches.set(i, j);
      used.add(j);
    });
  }
  const pairs: [number, number][] = [];
  const unT: number[] = [];
  T.forEach((_, i) => {
    const j = matches.get(i);
    if (j === undefined) unT.push(i);
    else pairs.push([i, j]);
  });
  const unA = A.map((_, j) => j).filter((j) => !used.has(j));

  // Durations: matched pairs whose (clipped) length differs.
  const diagnostics: Diagnostic[] = [];
  const wrongDuration = new Set<number>();
  if (wantDur)
    for (const [i, j] of pairs) {
      const td = effectiveDur(T[i] as NEvent);
      const ad = effectiveDur(A[j] as NEvent);
      if (!R.eq(td, ad)) {
        wrongDuration.add(j);
        diagnostics.push(
          diag(
            "rhythm.duration",
            { got: noteValueLabel(ad, ctx.meter), expected: noteValueLabel(td, ctx.meter) },
            locOf(A[j] as NEvent, pos),
            "duration",
          ),
        );
      }
    }

  // Pair what is left at the same onset: a wrong note rather than one missing and one extra.
  const overlay: NonNullable<MatchResult["overlay"]> = { answer: [], missing: [] };
  const leftA = new Set(unA);
  // Wrong pitches at the right onsets, for the index-shift test below: [target, answer, its diagnostic].
  const wrongPitch: { t: NEvent; a: NEvent; d: Diagnostic }[] = [];
  for (const i of unT) {
    const t = T[i] as NEvent;
    const j = [...leftA].find((x) => timeKey(A[x] as NEvent) === timeKey(t));
    if (j !== undefined && t.midi !== null && (A[j] as NEvent).midi !== null) {
      leftA.delete(j);
      const a = A[j] as NEvent;
      if (a.drum || t.drum || pitchKey(a, "a") === pitchKey(t, "t")) {
        const tip =
          a.drum && !t.drum
            ? 'Try a pitched instrument such as `.s("piano")` to hear the notes'
            : t.drum && !a.drum
              ? "Choose a drum sound here"
              : "Compare the instruments before you change the notes";
        diagnostics.push(
          diag("code.wrong-sound", { got: a.s || "the default sound", tip }, locOf(a, pos), "constraints"),
        );
        overlay.answer.push({ id: a.id, ok: false });
        overlay.missing.push(t);
        continue;
      }
      // With a key plan (U17) a note is named in the key in force at its bar.
      const g = pitchLabel(
        a.midi as number,
        keyAtOnset(ctx, a.onset, cfg.pitch === "key-relative" ? aKey : tKey),
      );
      const e = pitchLabel(t.midi as number, keyAtOnset(ctx, t.onset, tKey));
      const octave = cfg.pitch === "absolute" && mod12((a.midi as number) - (t.midi as number)) === 0;
      const d = octave
        ? diag(
            "melody.octave",
            { dir: (a.midi as number) > (t.midi as number) ? "higher" : "lower" },
            locOf(a, pos),
            "pitch",
          )
        : diag(
            "melody.wrong-degree",
            { got: g.name, gotSyl: g.syl, exp: e.name, expSyl: e.syl, line: lineWord(reference, t.track) },
            locOf(a, pos),
            "pitch",
          );
      diagnostics.push(d);
      if (!octave) wrongPitch.push({ t, a, d });
      overlay.answer.push({ id: a.id, ok: false });
      overlay.missing.push(t);
      continue;
    }
    overlay.missing.push(t);
    diagnostics.push(
      t.midi === null || t.drum
        ? diag(
            "rhythm.missing",
            { role: t.drum ? ` (${drumWord(t.drum)})` : "" },
            locAt(t.onset, pos, { track: t.track }),
            "rhythm",
          )
        : diag(
            "melody.missing-note",
            { exp: pitchLabel(t.midi, tKey).name },
            locAt(t.onset, pos, { track: t.track }),
            "pitch",
          ),
    );
  }
  for (const j of leftA) {
    const a = A[j] as NEvent;
    overlay.answer.push({ id: a.id, ok: false });
    diagnostics.push(
      a.midi === null || a.drum
        ? diag("rhythm.extra", { role: a.drum ? ` (${drumWord(a.drum)})` : "" }, locOf(a, pos), "rhythm")
        : diag("melody.extra-note", { got: pitchLabel(a.midi, aKey).name }, locOf(a, pos), "pitch"),
    );
  }
  for (const [, j] of pairs) overlay.answer.push({ id: (A[j] as NEvent).id, ok: !wrongDuration.has(j) });

  // The index slip (degrees typed into `n` as they are): every pitched note one scale step off in the
  // same direction, at the right times, nothing missing or extra. One finding says why, instead of a
  // wrong-degree line per note (exercises §2.6 `melody.index-shift`).
  const slip =
    cfg.pitch === "absolute" || cfg.pitch === "key-relative"
      ? indexShift(T, A, pairs, wrongPitch, tKey, cfg.pitch === "key-relative" ? aKey : tKey)
      : null;
  if (slip) {
    const drop = new Set(wrongPitch.map((w) => w.d));
    const kept = diagnostics.filter((d) => !drop.has(d));
    diagnostics.length = 0;
    diagnostics.push(slip, ...kept);
  }

  const keyF1 = f1(pairs.length, T.length, A.length);
  const dims: MatchResult["dims"] = {};
  if (T.length && T.every((e) => e.midi === null || e.drum)) {
    // The pair score already checks each drum at its own onset. A union of
    // onsets lets a steady hat hide a moved kick. Percussion has no pitch test.
    const sameCount = T.length === A.length;
    const sameTimes = sameCount && T.every((e, i) => R.eq(e.onset, (A[i] as NEvent).onset));
    const soundOnly = cfg.rhythm === "ignore" || (sameTimes && keyF1 < 1);
    // F1 is a fraction of the requested hits only for equal-sized takes.
    dims[soundOnly ? "coverage" : "rhythm"] = {
      score: keyF1,
      weight: 1,
      ...(sameCount ? { n: T.length } : {}),
    };
  } else {
    const tOn = new Set(T.map((e) => ratKey(e.onset)));
    const aOn = new Set(A.map((e) => ratKey(e.onset)));
    const onsetHits = [...tOn].filter((k) => aOn.has(k)).length;
    dims.pitch = { score: keyF1, weight: 1, n: T.length };
    dims.rhythm = {
      score: cfg.rhythm === "ignore" ? 1 : f1(onsetHits, tOn.size, aOn.size),
      weight: 0,
      n: tOn.size,
    };
  }
  let score = keyF1;
  if (wantDur) {
    const acc = pairs.length === 0 ? 1 : (pairs.length - wrongDuration.size) / pairs.length;
    dims.duration = { score: acc, weight: 0.2, n: pairs.length };
    score = keyF1 * (0.8 + 0.2 * acc);
  }
  return { score: clampScore(score), dims, diagnostics, overlay };
}

/** `melody.index-shift` when every pitched note is the same one scale step off, else null. */
function indexShift(
  T: readonly NEvent[],
  A: readonly NEvent[],
  pairs: readonly [number, number][],
  wrong: readonly { t: NEvent; a: NEvent }[],
  tKey: KeySpec | null,
  aKey: KeySpec | null,
): Diagnostic | null {
  if (!tKey || !aKey) return null;
  const pitchedT = T.filter((e) => e.midi !== null).length;
  const pitchedA = A.filter((e) => e.midi !== null).length;
  const matchedPitched = pairs.filter(([i]) => (T[i] as NEvent).midi !== null).length;
  if (matchedPitched > 0 || wrong.length < 3 || wrong.length !== pitchedT || wrong.length !== pitchedA)
    return null;
  const deltas = wrong.map((w) => stepIndex(w.a.midi as number, aKey) - stepIndex(w.t.midi as number, tKey));
  const d = deltas[0] as number;
  if (Math.abs(d) !== 1 || !deltas.every((x) => x === d)) return null;
  const first = wrong[0] as { t: NEvent };
  const deg = degreeOf(first.t.midi as number, tKey);
  return diag(
    "melody.index-shift",
    { dir: d > 0 ? "too high" : "too low", deg: deg.degree, idx: deg.num - 1 },
    undefined,
    "pitch",
  );
}
