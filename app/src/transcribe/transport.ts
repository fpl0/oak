// One transport over the source and the learner's pattern (ux §9 Transcription Studio: the mixer's
// "V original ⇄ mine", "O overlay"; wave4.md §3.4 `AbSwitch`). Switching sides keeps the musical position:
// both sides run together on one clock and the switch only changes what is heard.
//
//  - Pattern sources (ladder items): the reference (rebuilt from its events, `stimulus-code.ts`) and the
//    learner's code are ONE pattern in one hidden pattern player; a side is a mute of the other's tracks on the
//    playing pattern. Rate is a cps scale, transposition a live `note` shift, the A–B loop `.ribbon()` in bars.
//  - Own audio: the stretch engine plays the file; the learner's code plays in a hidden pattern player that
//    starts at a bar line, and the file is scheduled to start exactly when that bar sounds
//    (`timeOfCycle`, architecture §6.8 step 5). A side is the engine's gain or the pattern's mutes.
//
// Everything here takes its audio parts as arguments, so the rules are unit-tested with fakes.
import type { LintContext } from "@oak/content-kit";
import type { RealismSpec } from "@oak/strudel";
import type { SourceEngine } from "./engine.ts";
import {
  type BarGrid,
  barsOfLoop,
  clampRate,
  cycleAt,
  type Loop,
  loopInBars,
  loopOf,
  loopOfBars,
  onBarLines,
  snapLoop,
} from "./grid.ts";
import type { RecordingFocus } from "./recording-focus.ts";
import { combinedCode, REF_PREFIX, type StimulusCode } from "./stimulus-code.ts";

export type Side = "source" | "mine" | "both";

export type MineStatus =
  | { kind: "none" }
  | { kind: "loading" }
  | { kind: "ok" }
  | { kind: "error"; message: string }
  /** The code ran but has no labelled tracks the transport can switch to. */
  | { kind: "silent" };

export interface TransportState {
  kind: "audio" | "pattern";
  ready: boolean;
  playing: boolean;
  side: Side;
  /** Source seconds (pattern: bars · bar seconds). */
  time: number;
  durationS: number;
  rate: number;
  semitones: number;
  /** Own recordings only, a temporary comparison that moves only the draft. */
  draftShift?: number;
  /** Audition only. Source and Mine by themselves retain their usual level. */
  recordingMix?: number;
  /** While comparing a personal recording, Mine may temporarily be an earlier version. */
  reading?: string | null;
  /** Temporary filter on an imported recording only. */
  recordingFocus?: RecordingFocus;
  /** A temporary two-beat audition. Only loop belongs to the project. */
  beatPreview?: Loop | null;
  /** `null` for a pattern source: fine-tune is disabled there (contracts §6.12). */
  cents: number | null;
  loop: Loop | null;
  mine: MineStatus;
  /** Why "mine" cannot be heard now, when it cannot ("Set the tempo and the first downbeat …"). */
  mineBlocked: string | null;
  /** The realism the pattern source plays at (`null` for own audio); `realismApplied` false: played clean. */
  realism: number | null;
  realismApplied: boolean;
  /**
   * Wave 5: the reference's tracks (pattern sources; `[]` for own audio) and those muted for listening — "bass
   * only", "without melody" (song.ts `listenMutes`). Absent on a transport built before Wave 5.
   */
  sourceTracks?: readonly string[];
  sourceMuted?: readonly string[];
}

export interface TranscribeTransport {
  readonly kind: "audio" | "pattern";
  readonly state: TransportState;
  readonly canSeek: boolean;
  subscribe(cb: (s: TransportState) => void): () => void;
  play(): Promise<void>;
  pause(): void;
  toggle(): Promise<void>;
  seek(s: number): void;
  setRate(r: number): void;
  setSemitones(st: number): void;
  setDraftShift?(delta: number): void;
  setRecordingMix?(gain: number): void;
  setCents(c: number): void;
  setLoop(loop: Loop | null): void;
  setSide(side: Side): void;
  /** Wave 5: mute these reference tracks while the source plays (pattern sources; own audio ignores it). */
  setSourceMutes(tracks: readonly string[]): void;
  setRecordingFocus?(part: RecordingFocus): void;
  /** The learner's code to compare with; reloaded on the next play (and at once while playing). */
  setMineCode(code: string): Promise<void>;
  /** Own recordings only. An audition borrows the same clock, without changing the saved loop or editor. */
  hearReading?(trial: {
    loop: Loop;
    label: string;
    code: string | null;
    beats?: boolean;
  }): Promise<string | null>;
  finishReading?(): void;
  /** Own audio: the bar grid from the tempo and the first downbeat changed (the next play uses it). */
  setGrid(grid: BarGrid | null): void;
  dispose(): void;
}

/** The part of @oak/strudel's `PatternPlayer` the transport drives (a structural copy, for fakes). */
export interface PatternPlayerPort {
  load(
    code: string,
    opts: { bars: number; cps: number; lint?: LintContext },
  ): Promise<{ ok: boolean; tracks: string[]; diagnostics: { message: string }[] }>;
  play(): Promise<void>;
  stop(): void;
  setRate(rate: number): void;
  setTranspose(semitones: number): void;
  setLoop(loop: { fromBar: number; bars: number; untilBar?: number } | null): void;
  setEnd(bar: number | null): void;
  setMutes(mutes: { muted: ReadonlySet<string>; solo: string | null }): void;
  setRealism(spec: RealismSpec): void;
  position(): number;
  readonly playing: boolean;
  dispose(): void;
}

/** The file is scheduled at least this far ahead of the clock. */
const START_MARGIN_SEC = 0.03;
/** Source seconds the stretch starts before the bar (`@oak/audio` `AB_PRE_ROLL_SEC`). */
const PRE_ROLL_SEC = 0.1;
/**
 * How often a start that came too late for the pattern's first bar is taken again (d10) before the file joins
 * the pattern part-way: both sides then begin at bar 0 together, a little later, instead of the recording
 * coming in after its own first beat.
 */
export const LATE_START_RETRIES = 2;

/**
 * Where the stretch starts so that `fromS` sounds on time: `pre` source seconds before it. Inside a loop the run-up
 * is the loop's own end (the stretch wraps from it into the loop start), never the audio before the loop: the
 * stretch would move such a start to the loop start and play the whole pass `pre / rate` early.
 */
export function preRoll(want: number, fromS: number, loop: Loop | null): { pre: number; from: number } {
  if (!loop) {
    const pre = Math.max(0, Math.min(want, fromS));
    return { pre, from: fromS - pre };
  }
  const len = loop.endS - loop.startS;
  const pre = Math.max(0, Math.min(want, len / 2));
  const from = fromS - pre;
  return { pre, from: from >= loop.startS - 1e-9 ? from : loop.endS - (loop.startS - from) };
}

const mutes = (muted: Iterable<string>) => ({ muted: new Set(muted), solo: null });
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function store(initial: TransportState) {
  let state = initial;
  const subs = new Set<(s: TransportState) => void>();
  return {
    get: () => state,
    set(patch: Partial<TransportState>) {
      state = { ...state, ...patch };
      for (const cb of [...subs]) cb(state);
    },
    subscribe(cb: (s: TransportState) => void) {
      subs.add(cb);
      cb(state);
      return () => {
        subs.delete(cb);
      };
    },
    clear: () => subs.clear(),
  };
}

/** One player has a single mutable pattern. Coalesce Play and edits during sample
 * loading, then evaluate the newest revision before unblocking any caller. */
function revisionLoader(run: (current: () => boolean) => Promise<void>) {
  let requested = 0;
  let loaded = -1;
  let loading: Promise<void> | null = null;
  const load = () => {
    loading ??= Promise.resolve().then(async () => {
      try {
        while (loaded !== requested) {
          const revision = requested;
          await run(() => revision === requested);
          loaded = revision;
        }
      } finally {
        loading = null;
      }
    });
    return loading;
  };
  return {
    load,
    changed() {
      requested++;
    },
  };
}

const firstMessage = (d: { message: string }[]) => d[0]?.message ?? "The code didn't run.";

// --- pattern sources -----------------------------------------------------------------------------------

export interface PatternTransportDeps {
  player: PatternPlayerPort;
  ref: StimulusCode;
  bars: number;
  /** The item's tempo at rate 1. */
  cps: number;
  realism?: RealismSpec | null;
  /** Position polling while playing, ms. Default 50. */
  pollMs?: number;
  setInterval?: (cb: () => void, ms: number) => unknown;
  clearInterval?: (t: unknown) => void;
  /** How the hidden player lints the code it plays (default: the player's own). */
  lint?: LintContext;
  /** Stops the pattern player and silences ringing voices (default: `p.stop()`). */
  stopPlayer?: (p: PatternPlayerPort) => void;
}

/**
 * The player loop that keeps bar `bar` sounding at scheduler cycle `cycle` and continues bar by bar to `lengthBars`:
 * offset `bar − cycle` (a whole number: a loop's bars are whole), long enough never to repeat before the item ends.
 * `null` when the two already agree (the item played through from bar 0).
 */
export function playOnWindow(
  bar: number,
  cycle: number,
  lengthBars: number,
): { fromBar: number; bars: number } | null {
  if (!Number.isFinite(bar) || !Number.isFinite(cycle)) return null;
  const fromBar = Math.round(bar - cycle);
  if (fromBar === 0) return null;
  return { fromBar, bars: Math.max(1, Math.ceil(lengthBars - fromBar) + 1) };
}

export async function createPatternTransport(d: PatternTransportDeps): Promise<TranscribeTransport> {
  const stopPlayer = d.stopPlayer ?? ((p: PatternPlayerPort) => p.stop());
  const barSec = 1 / d.cps;
  const grid: BarGrid = { downbeatS: 0, barSec };
  const st = store({
    kind: "pattern",
    ready: false,
    playing: false,
    side: "source",
    time: 0,
    durationS: d.bars * barSec,
    rate: 1,
    semitones: 0,
    cents: null,
    loop: null,
    mine: { kind: "none" },
    mineBlocked: "Write some code first: A/B compares it with the source.",
    realism: d.realism?.level ?? 0,
    realismApplied: true,
    sourceTracks: d.ref.tracks,
    sourceMuted: [],
  });
  const si = d.setInterval ?? ((cb: () => void, ms: number) => setInterval(cb, ms));
  const ci = d.clearInterval ?? ((t: unknown) => clearInterval(t as ReturnType<typeof setInterval>));
  let mineTracks: string[] = [];
  let mineCode: string | null = null;
  let startId = 0;
  let starting = false;
  let timer: unknown = null;
  let playOn: { fromBar: number; bars: number } | null = null;
  let disposed = false;

  const applyMutes = () => {
    const side = st.get().side;
    const refMuted = side === "mine" ? d.ref.tracks : (st.get().sourceMuted ?? []);
    const mineMuted = side === "source" ? mineTracks : [];
    d.player.setMutes(mutes([...refMuted, ...mineMuted]));
  };

  /** Loads the reference with the learner's code; when the learner's code fails, the reference alone. */
  const { load, changed } = revisionLoader(async (current) => {
    if (disposed) return;
    const want = mineCode?.trim() ? combinedCode(d.ref, mineCode) : d.ref.code;
    if (mineCode !== null) st.set({ mine: { kind: "loading" } });
    const opts = { bars: d.bars, cps: d.cps, ...(d.lint ? { lint: d.lint } : {}) };
    let out = await d.player.load(want, opts);
    if (disposed || !current()) return;
    if (!out.ok && want !== d.ref.code) {
      const message = firstMessage(out.diagnostics);
      out = await d.player.load(d.ref.code, opts);
      if (disposed || !current()) return;
      mineTracks = [];
      st.set({
        mine: { kind: "error", message },
        mineBlocked: "Your code didn't run, so only the source plays.",
      });
    } else {
      mineTracks = out.tracks.filter((t) => !t.startsWith(REF_PREFIX));
      if (mineCode === null || !mineCode.trim())
        st.set({
          mine: { kind: "none" },
          mineBlocked: "Write some code first: A/B compares it with the source.",
        });
      else if (mineTracks.length === 0)
        st.set({
          mine: { kind: "silent" },
          mineBlocked: "Name your lines (kick: …, bass: …) so A/B can switch to them.",
        });
      else st.set({ mine: { kind: "ok" }, mineBlocked: null });
    }
    if (!out.ok) throw new Error(firstMessage(out.diagnostics));
    if (st.get().mineBlocked !== null && st.get().side !== "source") st.set({ side: "source" });
    applyMutes();
  });

  const stopPolling = () => {
    if (timer !== null) ci(timer);
    timer = null;
  };
  const poll = () => {
    if (!d.player.playing) {
      if (playOn) {
        playOn = null;
        d.player.setLoop(null);
      }
      stopPolling();
      if (st.get().playing) st.set({ playing: false });
      return;
    }
    const bar = d.player.position();
    // Once through, then the item ends at its last bar (an A–B loop plays until it is stopped). The next play
    // starts again from bar 1.
    if (st.get().loop === null && (bar >= d.bars || (playOn !== null && bar < 0))) {
      pause();
      st.set({ time: 0 });
      return;
    }
    st.set({ time: clamp(bar * barSec, 0, st.get().durationS) });
  };

  async function play(): Promise<void> {
    if (disposed || starting || st.get().playing) return;
    const id = ++startId;
    starting = true;
    try {
      await load();
      if (disposed || id !== startId) return;
      await d.player.play();
      if (disposed || id !== startId) {
        if (!starting && !st.get().playing) stopPlayer(d.player);
        return;
      }
      st.set({ playing: true });
      stopPolling();
      timer = si(poll, d.pollMs ?? 50);
    } finally {
      if (id === startId) starting = false;
    }
  }
  function pause(): void {
    ++startId;
    starting = false;
    if (playOn) {
      playOn = null;
      d.player.setLoop(null);
    }
    stopPlayer(d.player);
    stopPolling();
    st.set({ playing: false });
  }

  // The hidden pattern repeats for as long as it runs: past the item's last bar nothing more is sent.
  d.player.setEnd(d.bars);
  await load();
  if (d.realism && d.realism.level > 0) {
    try {
      d.player.setRealism(d.realism);
    } catch {
      // Realism layers are the sound engineer's (wave4.md §3.5); until they land the item plays clean.
      st.set({ realismApplied: false });
    }
  }
  st.set({ ready: true });

  return {
    kind: "pattern",
    canSeek: false,
    get state() {
      return st.get();
    },
    subscribe: st.subscribe,
    play,
    pause,
    async toggle() {
      if (st.get().playing || starting) pause();
      else await play();
    },
    seek() {},
    setRate(r) {
      const rate = clampRate(r);
      d.player.setRate(rate);
      st.set({ rate });
    },
    setSemitones(s) {
      const semitones = Math.round(clamp(s, -12, 12));
      d.player.setTranspose(semitones);
      st.set({ semitones });
    },
    setCents() {},
    setLoop(loop) {
      if (!loop) {
        if (st.get().playing && st.get().loop) {
          const bar = d.player.position();
          d.player.setLoop(null);
          const cycle = d.player.position();
          playOn = playOnWindow(bar, cycle, d.bars);
          // Loop bounds use scheduler cycles. The release can follow many repeats.
          if (playOn) d.player.setLoop({ ...playOn, untilBar: d.bars - playOn.fromBar });
        } else if (!st.get().playing || !playOn) {
          playOn = null;
          d.player.setLoop(null);
        }
        st.set({ loop: null, ...(!st.get().playing ? { time: 0 } : {}) });
        return;
      }
      playOn = null;
      const b = snapLoop(loop, grid);
      const bars = Math.min(b.bars, d.bars - Math.min(b.fromBar, d.bars - 1));
      const fromBar = Math.min(b.fromBar, d.bars - 1);
      d.player.setLoop({ fromBar, bars });
      const next = loopOfBars(grid, fromBar, bars);
      // The next Play starts at the selected bar. Show that position even
      // when the learner has not started the transport yet.
      st.set({ loop: next, ...(!st.get().playing ? { time: next.startS } : {}) });
    },
    setSide(side) {
      if (disposed) return;
      st.set({ side: st.get().mineBlocked !== null ? "source" : side });
      applyMutes();
    },
    setSourceMutes(tracks) {
      const known = new Set(d.ref.tracks);
      st.set({ sourceMuted: tracks.filter((t) => known.has(t)) });
      applyMutes();
    },
    async setMineCode(code) {
      if (disposed) return;
      if (mineCode !== code) changed();
      mineCode = code;
      // Read the tracks now (and swap the playing pattern), so the A/B switch knows whether it can play "mine".
      await load().catch(() => {});
    },
    setGrid() {},
    dispose() {
      if (disposed) return;
      disposed = true;
      pause();
      d.player.dispose();
      st.clear();
    },
  };
}

// --- own audio -------------------------------------------------------------------------------------------

export interface AudioTransportDeps {
  engine: SourceEngine;
  /** A hidden pattern player for the learner's code (created on first use). */
  createMine: () => PatternPlayerPort;
  /** AudioContext time at which cycle `c` of the playing pattern sounds (`OakStrudel.transport.timeOfCycle`). */
  timeOfCycle: (cycle: number) => number;
  /** The active pattern's position in cycles (`OakStrudel.transport.cycle`). */
  cycle: () => number;
  now: () => number;
  grid: BarGrid | null;
  /**
   * A wait between the pattern's start and reading its clock, for a scheduler whose clock is not set by the time
   * `play()` resolves. Oak's is (the first tick runs inside `start()`), so the app passes none: any wait here is
   * time a busy page can stretch past the pattern's first bar (d10).
   */
  settle?: () => Promise<void>;
  /** How the hidden player lints the learner's code (default: the player's own). */
  lint?: LintContext;
  /** Position polling while playing, ms (the engine reports changes, not the running playhead). Default 50. */
  pollMs?: number;
  setInterval?: (cb: () => void, ms: number) => unknown;
  clearInterval?: (t: unknown) => void;
  /** Stops the pattern player and silences ringing voices (default: `p.stop()`). */
  stopPlayer?: (p: PatternPlayerPort) => void;
  /** Debounce ms before restarting Strudel to re-align with the stretch engine during speed slider drags. Default 120. */
  rateDebounceMs?: number;
  setTimeout?: (cb: () => void, ms: number) => unknown;
  clearTimeout?: (t: unknown) => void;
  /**
   * Oak's playback coordinator: only one source plays (ux §2.1). The file alone claims as an external source; with
   * the pattern beside it the pattern player holds the claim, and anything else taking it (an editor's Play, the
   * panic key) stops the file too.
   */
  coordinator?: {
    claim(source: { id: string; kind: "external"; stop(): void }): () => void;
    get(): { activeId: string | null };
    subscribe(cb: (s: { activeId: string | null }) => void): () => void;
  };
}

export function createAudioTransport(d: AudioTransportDeps): TranscribeTransport {
  const stopPlayer = d.stopPlayer ?? ((p: PatternPlayerPort) => p.stop());
  const stTimeout = d.setTimeout ?? ((cb: () => void, ms: number) => setTimeout(cb, ms));
  const ctTimeout = d.clearTimeout ?? ((t: unknown) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const rateDebounceMs = d.rateDebounceMs ?? 120;
  let rateTimer: unknown = null;
  const clearRateTimer = () => {
    if (rateTimer !== null) ctTimeout(rateTimer);
    rateTimer = null;
  };
  let grid = d.grid;
  const e = d.engine;
  const noGrid = "Set the tempo and the first downbeat (Tap tempo) so your bars line up with the recording.";
  const st = store({
    kind: "audio",
    ready: e.state.loaded,
    recordingFocus: "full",
    playing: false,
    side: "source",
    time: e.state.time,
    durationS: e.state.durationS,
    rate: e.state.rate,
    semitones: e.state.semitones,
    draftShift: 0,
    recordingMix: 1,
    cents: e.state.cents,
    loop: e.state.loop,
    mine: { kind: "none" },
    mineBlocked: grid ? "Write some code first: A/B compares it with the recording." : noGrid,
    realism: null,
    realismApplied: true,
    sourceTracks: [],
    sourceMuted: [],
  });
  let mine: PatternPlayerPort | null = null;
  let mineCode: string | null = null;
  let returnTo = 0;
  let reading: { loop: Loop; label: string; code: string | null } | null = null;
  const activeCode = () => (reading ? reading.code : mineCode);
  let starting = false;
  let mineTracks: string[] = [];
  let mineRunning = false;
  let wantLoop: Loop | null = e.state.loop;
  let disposed = false;
  let generation = 0;

  const offEngine = e.subscribe((s) => {
    const patch: Partial<TransportState> = {
      time: s.time,
      durationS: s.durationS,
      rate: s.rate,
      semitones: s.semitones,
      cents: s.cents,
      ready: s.loaded,
    };
    st.set(patch);
  });
  const si = d.setInterval ?? ((cb: () => void, ms: number) => setInterval(cb, ms));
  const ci = d.clearInterval ?? ((t: unknown) => clearInterval(t as ReturnType<typeof setInterval>));
  let poller: unknown = null;
  let startsAt: { ctx: number; fromS: number } | null = null;
  const stopPoll = () => {
    if (poller !== null) ci(poller);
    poller = null;
  };
  const startPoll = () => {
    stopPoll();
    poller = si(() => {
      const s = e.state;
      if (!s.playing && st.get().playing) {
        // The file ended (no loop), or someone else took the speakers: stop the pattern too.
        stopAll();
        st.set({ playing: false, time: s.time });
        return;
      }
      // Until the file sounds, the playhead waits where it will start (never a time before it).
      st.set({ time: startsAt && d.now() < startsAt.ctx ? startsAt.fromS : s.time });
    }, d.pollMs ?? 50);
  };

  const blockedReason = (): string | null => {
    if (!grid) return noGrid;
    const m = st.get().mine;
    if (m.kind === "error") return "Your code didn't run, so only the recording plays.";
    if (m.kind === "silent") return "Name your lines (bass: …, melody: …) so A/B can switch to them.";
    if (!activeCode()?.trim()) return "Write some code first: A/B compares it with the recording.";
    return null;
  };

  const mineLoad = revisionLoader(async (current) => {
    if (disposed) return;
    const code = activeCode();
    if (!grid || !code?.trim()) {
      st.set({ mine: { kind: "none" } });
      return;
    }
    mine ??= d.createMine();
    st.set({ mine: { kind: "loading" } });
    const out = await mine.load(code, {
      bars: 1024,
      cps: 1 / grid.barSec,
      ...(d.lint ? { lint: d.lint } : {}),
    });
    if (disposed || !current()) return;
    if (!out.ok) {
      // The player may still hold the previous valid pattern. Its track names
      // must stay muted when a bad edit sends playback back to the recording.
      st.set({ mine: { kind: "error", message: firstMessage(out.diagnostics) } });
    } else {
      mineTracks = out.tracks;
      st.set({ mine: mineTracks.length ? { kind: "ok" } : { kind: "silent" } });
    }
    st.set({ mineBlocked: blockedReason() });
  });
  const loadMine = async (): Promise<boolean> => {
    await mineLoad.load();
    return !disposed && st.get().mine.kind === "ok";
  };

  const applySide = () => {
    const { side, recordingMix = 1 } = st.get();
    e.setGain(side === "mine" ? 0 : side === "both" ? recordingMix : 1);
    mine?.setMutes(mutes(side === "source" ? mineTracks : []));
  };

  /**
   * The loop the engine plays: the one the learner marked (half a beat stays half a beat). With the pattern beside
   * it, the pattern loops the same span in (fractional) bars, so both sides wrap together; a loop on the bar lines
   * (within `ON_LINE_SEC`) is played on exactly those lines by both, so the two passes have one length.
   */
  const engineLoop = (withMine: boolean): Loop | null => {
    if (reading) return reading.loop;
    if (!wantLoop || !withMine || !grid || !onBarLines(wantLoop, grid)) return wantLoop;
    const b = barsOfLoop(wantLoop, grid);
    return loopOfBars(grid, b.fromBar, b.bars);
  };

  const stopAll = () => {
    clearRateTimer();
    generation++;
    starting = false;
    stopPoll();
    owner = null;
    const r = release;
    release = null;
    r?.();
    mineRunning = false;
    if (mine) stopPlayer(mine);
    e.pause();
  };

  const start = async (): Promise<void> => {
    if (disposed) return;
    const gen = ++generation;
    starting = true;
    try {
      await startAligned(gen);
    } finally {
      if (gen === generation) starting = false;
    }
  };
  const startAligned = async (gen: number): Promise<void> => {
    // A late resolution may belong to a paused or replaced take. Never stop
    // a newer take that already owns this same player.
    const cancelled = () => {
      if (!disposed && gen === generation) return false;
      if (!starting && !st.get().playing && !disposed) {
        if (mine?.playing) stopPlayer(mine);
        if (e.state.playing) e.pause();
      }
      return true;
    };
    const withMine = (await loadMine()) && grid !== null;
    if (gen !== generation || disposed) return;
    // Match the source engines’ end-of-file replay rule *before* snapping
    // to bars or adding the stretch run-up. Otherwise the pattern starts on
    // a fifth bar after a four-bar file and only the final fade is heard.
    const { time, durationS } = e.state;
    const from = !wantLoop && !reading && time >= durationS - 0.001 ? 0 : time;
    if (!withMine || !grid || !mine) {
      st.set({ side: "source" });
      applySide();
      e.setLoop(engineLoop(false));
      await e.play({ fromS: from });
      if (cancelled()) return;
      release = d.coordinator?.claim({ id: "transcribe-source", kind: "external", stop: halt }) ?? null;
      owner = "transcribe-source";
      st.set({ playing: true });
      startPoll();
      return;
    }
    // The pattern starts at a bar line; the file is scheduled to sound that same bar at the same moment.
    const loop = engineLoop(true);
    // A personal reading may start exactly a bar before the first downbeat. Keep that negative
    // offset, and the same fractional ends as the file, even inside the usual bar snapping tolerance.
    const lb = loop ? loopInBars(loop, grid, !!reading) : null;
    // For a pickup the first complete source bar aligns with code cycle 1.
    // Earlier source material stays in the lead-in. File times, labels,
    // loop edges and sections never move when the draft offset changes.
    const lead = grid.pickupFraction ?? 0;
    const codeOffset = lead > 0 ? 1 : 0;
    let bar0 =
      lead > 0 && from + 0.0005 < grid.downbeatS
        ? -Math.min(lead, grid.downbeatS / grid.barSec)
        : Math.max(0, cycleAt(grid, from));
    if (lb && (bar0 < lb.fromBar || bar0 >= lb.fromBar + lb.bars)) bar0 = lb.fromBar;
    mine.setRate(st.get().rate);
    mine.setTranspose(st.get().semitones + (st.get().draftShift ?? 0));
    // The scheduler looks ahead of the stop poll. At a natural ending it
    // must not send the first note of another pass. Count only the bars left
    // from this start, allowing a fractional pickup and a partial last bar.
    const left = (durationS - grid.downbeatS) / grid.barSec - bar0;
    mine.setLoop(
      lb
        ? { fromBar: codeOffset + lb.fromBar, bars: lb.bars }
        : {
            fromBar: codeOffset + bar0,
            bars: Math.max(1024, Math.ceil(left)),
            untilBar: Math.max(1e-8, left - 0.001 / grid.barSec),
          },
    );

    applySide();
    // Both sides start from ONE moment in the near future: the pattern's first bar (cycle 0, which the scheduler
    // puts its latency ahead of the clock, about 0.11 s). The file is scheduled for that moment in the same turn
    // as the pattern's start, with nothing awaited in between that could let a busy page in (d10: a 60 ms timer
    // stood here, and a page busy for longer than its slack left the file to join part-way into bar 0 without
    // its run-up). Should the moment be (nearly) gone all the same (the clock moved on while the scheduler
    // started), the pattern is started again, so the code and the recording still begin together at bar 0.
    let t0 = 0;
    for (let attempt = 0; ; attempt++) {
      await mine.play();
      if (cancelled()) return;
      mineRunning = true;
      if (d.settle) await d.settle();
      if (cancelled()) return;
      t0 = d.timeOfCycle(0);
      if (t0 - d.now() >= START_MARGIN_SEC || attempt >= LATE_START_RETRIES) break;
      mine.stop();
      mineRunning = false;
    }
    // Still late after starting again (a page that stays busy): the file joins the pattern where it is, part-way
    // into the bar, so it neither skips a bar of the recording nor lags the code for the rest of the take.
    const cycleSec = d.timeOfCycle(1) - t0;
    const earliest = d.now() + START_MARGIN_SEC;
    const c = t0 >= earliest || !(cycleSec > 0) ? 0 : (earliest - t0) / cycleSec;
    const at = c === 0 ? t0 : earliest;
    // With a loop, cycle c is loop bar (c mod bars); without, bar0 + c. (A loop of a third of a bar: 1 mod ⅓ comes
    // out a hair under ⅓ in floating point, which is the loop's start, not its end.)
    const within = lb ? ((c % lb.bars) + lb.bars) % lb.bars : 0;
    const bar = lb ? lb.fromBar + (lb.bars - within < 1e-9 ? 0 : within) : bar0 + c;
    const fromS = grid.downbeatS + bar * grid.barSec;
    e.setLoop(loop);
    // The stretch fades its first window in from silence: started a little earlier on the same line (as the A/B
    // switch of @oak/audio does), it is already running when the bar comes.
    const startAt = Math.max(at, d.now());
    const room = Math.max(0, (startAt - d.now() - 0.01) * st.get().rate);
    const run = preRoll(e.impl === "stretch" ? Math.min(PRE_ROLL_SEC, room) : 0, fromS, loop);
    await e.play({ at: startAt - run.pre / st.get().rate, fromS: run.from });
    if (cancelled()) return;
    startsAt = { ctx: at, fromS };
    owner = d.coordinator?.get().activeId ?? null;
    st.set({ playing: true, time: fromS });
    startPoll();
  };
  /** Something else took the speakers: stop where we are. */
  function halt(): void {
    stopAll();
    st.set({ playing: false });
    if (reading) {
      reading = null;
      mineLoad.changed();
      e.setLoop(wantLoop);
      e.seek(returnTo);
      st.set({ reading: null, beatPreview: null, side: "source", mine: { kind: "none" }, mineBlocked: null });
      st.set({ mineBlocked: blockedReason() });
      applySide();
    }
  }
  const finishReading = () => {
    if (reading && !disposed) halt();
  };
  const hearReading: NonNullable<TranscribeTransport["hearReading"]> = async (trial) => {
    if (disposed || !grid) return noGrid;
    if (st.get().draftShift) return "Apply or reset the pitch preview before comparing.";
    if (!reading) returnTo = e.state.time;
    stopAll();
    reading = trial;
    mineLoad.changed();
    st.set({
      reading: trial.label,
      beatPreview: trial.beats ? trial.loop : null,
      playing: false,
      side: trial.code === null ? "source" : "mine",
      mineBlocked: null,
    });
    e.setLoop(trial.loop);
    e.seek(trial.loop.startS);
    try {
      if (trial.code !== null) {
        const ok = await loadMine();
        if (reading !== trial || disposed) return null;
        if (!ok) {
          const status = st.get().mine;
          finishReading();
          return status.kind === "error"
            ? status.message
            : "Give the line a name and a sound before comparing.";
        }
      }
      await start();
      return null;
    } catch (error) {
      if (reading !== trial || disposed) return null;
      finishReading();
      return error instanceof Error ? error.message : "That reading could not play.";
    }
  };
  let release: (() => void) | null = null;
  let owner: string | null = null;
  const offCoordinator =
    d.coordinator?.subscribe((c) => {
      if (st.get().playing && owner !== null && c.activeId !== owner) halt();
    }) ?? (() => {});

  return {
    kind: "audio",
    canSeek: true,
    hearReading,
    finishReading,
    get state() {
      return st.get();
    },
    subscribe: st.subscribe,
    play: start,
    pause() {
      halt();
    },
    async toggle() {
      if (st.get().playing || starting || reading) halt();
      else await start();
    },
    seek(s) {
      finishReading();
      const was = st.get().playing;
      if (was && mineRunning) {
        stopAll();
        e.seek(s);
        void start();
      } else e.seek(s);
    },
    setRate(r) {
      const rate = clampRate(r);
      if (rate === st.get().rate) return;
      e.setRate(rate);
      mine?.setRate(rate);
      st.set({ rate });
      if (st.get().playing && mineRunning) {
        // Debounce re-alignment so dragging the speed slider does not restart Strudel on every pixel.
        clearRateTimer();
        rateTimer = stTimeout(() => {
          rateTimer = null;
          if (disposed || !st.get().playing || !mineRunning) return;
          stopAll();
          void start();
        }, rateDebounceMs);
      }
    },
    setSemitones(s) {
      const semitones = Math.round(clamp(s, -12, 12));
      // A shared shift and a draft-only comparison are mutually exclusive.
      e.setSemitones(semitones);
      mine?.setTranspose(semitones);
      st.set({ semitones, draftShift: 0 });
    },
    setRecordingMix(gain) {
      if (disposed || !Number.isFinite(gain)) return;
      const recordingMix = clamp(gain, 0.1, 1);
      st.set({ recordingMix });
      if (st.get().side === "both") e.setGain(recordingMix);
    },
    setDraftShift(delta) {
      if (disposed || st.get().semitones !== 0 || st.get().cents || !Number.isFinite(delta)) return;
      finishReading();
      const draftShift = Math.round(clamp(delta, -12, 12));
      mine?.setTranspose(draftShift);
      st.set({ draftShift });
    },
    setCents(c) {
      const cents = clamp(c, -50, 50);
      // Fine-tuning the recording hides the draft preview controls. Leave
      // no hidden transposition blocking Save or changing what plays as Mine.
      if (cents && st.get().draftShift) {
        mine?.setTranspose(st.get().semitones);
        st.set({ draftShift: 0 });
      }
      e.setCents(cents);
      st.set({ cents });
    },
    setLoop(loop) {
      if (disposed) return;
      finishReading();
      const dur = st.get().durationS;
      const clamped = loop ? (dur > 0 ? loopOf(loop.startS, loop.endS, dur) : loop) : null;
      wantLoop = clamped;
      st.set({ loop: clamped });
      if (st.get().playing && mineRunning) {
        stopAll();
        if (clamped) e.seek(clamped.startS);
        void start();
        return;
      }
      e.setLoop(engineLoop(false));
    },
    setSide(side) {
      if (disposed) return;
      finishReading();
      const blocked = blockedReason();
      st.set({ side: blocked ? "source" : side, mineBlocked: blocked });
      if (!blocked && st.get().playing && !mineRunning && side !== "source") {
        // Playing the recording alone: bring the pattern in on the next bar.
        stopAll();
        void start();
        return;
      }
      applySide();
    },
    setSourceMutes() {},
    setRecordingFocus(part) {
      if (disposed || !e.setFocus) return;
      e.setFocus(part);
      st.set({ recordingFocus: part });
    },
    async setMineCode(code) {
      if (disposed) return;
      finishReading();
      if (code !== mineCode) mineLoad.changed();
      mineCode = code;
      st.set({ mineBlocked: blockedReason() });
      await loadMine();
      if (disposed || reading) return;
      st.set({ mineBlocked: blockedReason() });
      if (st.get().mineBlocked) st.set({ side: "source" });
      applySide();
    },
    setGrid(g) {
      const same =
        g &&
        grid &&
        g.barSec === grid.barSec &&
        g.downbeatS === grid.downbeatS &&
        g.pickupFraction === grid.pickupFraction;
      if (same || (!g && !grid)) return;
      finishReading();
      const was = st.get().playing && mineRunning;
      if (was) stopAll();
      grid = g;
      mineLoad.changed();
      const blocked = blockedReason();
      st.set({
        mineBlocked: blocked,
        ...(blocked && st.get().side !== "source" ? { side: "source" } : {}),
      });
      if (blocked) applySide();
      if (was) void start();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopAll();
      st.set({ playing: false });
      offEngine();
      offCoordinator();
      mine?.dispose();
      e.dispose();
      st.clear();
    },
  };
}
