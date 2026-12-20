// "Hear it in another key" (the circle of fifths and the key-signature panel, Wave 3): the learner's code with
// every `.scale()` key moved plays through the adapter's hidden PatternPlayer, the editor untouched. "Use this
// key" is the one explicit edit: the moved arguments go into the editor as a single undoable change (the next
// Run plays and, in the Studio, saves it). Nothing here edits code by itself.
import type { KeySpec, LintContext } from "@oak/content-kit";
import type { BandSetup, EditorHandle, EvalOutcome, MuteMap, OakStrudel, PatternPlayer } from "@oak/strudel";
import { useCallback, useEffect, useRef, useState } from "react";
import { onAudioStop } from "../lib/oak.ts";
import { liftCode, liftProblem } from "./key-extras.ts";
import { keyName, moveKey, scaleTokens } from "./key-tools.ts";
import { stopSource } from "./stop-source.ts";

export interface KeyPreviewOptions {
  oak: OakStrudel;
  handle: EditorHandle | null;
  /** The key the piece is in now (its first `.scale()` key). */
  pieceKey: KeySpec | null;
  bars: number;
  cps: number;
  rate?: number;
  lint: LintContext;
  readOnly: boolean;
  /** Compare the same bar in each chosen key without playing the rest of a changing key plan. */
  firstBarOnly?: boolean;
  /**
   * The Band under the code (Wave 4, wave4.md §3.5): the preview plays it too, following the moved key, through
   * `PatternPlayer.load({ band })`. Until the pattern player takes a Band, the preview plays the learner's tracks.
   */
  band?: BandSetup | null;
  /** The mute and solo chips: a muted track stays muted in the preview. */
  mutes?: MuteMap;
}

export interface KeyPreview {
  /** The key being heard now (null: nothing previews). */
  playing: KeySpec | null;
  /** A preview is loading. */
  pending: KeySpec | null;
  /** The code can move key here (it has a string `.scale()` argument). */
  movable: boolean;
  /** Why not, in a sentence, when `movable` is false. */
  why: string | null;
  /** The last thing that went wrong, said plainly. */
  error: string | null;
  /** The last preview played the Band as well (false: the learner's tracks only). */
  withBand: boolean;
  canUse: boolean;
  preview(key: KeySpec): void;
  stop(): void;
  /** Writes the key into the `.scale()` arguments (one undoable edit), then plays the edited code. */
  use(key: KeySpec): void;
  /**
   * Wave 6 (U17.L02, a direct modulation): hears the piece once as written and once lifted by a half step (1) or
   * a whole step (2), on a loop; the code is untouched. `lifting` is the lift heard now, `liftWhy` says why the
   * code cannot be lifted here (`null`: it can), `liftPlan` the `.scale()` argument that writes the lift heard.
   */
  lifting: 1 | 2 | null;
  liftPending: 1 | 2 | null;
  liftWhy: string | null;
  liftPlan: string | null;
  lift(semitones: 1 | 2): void;
}

export function useKeyPreview(o: KeyPreviewOptions): KeyPreview {
  const [playing, setPlaying] = useState<KeySpec | null>(null);
  const [pending, setPending] = useState<KeySpec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [withBand, setWithBand] = useState(false);
  const [lifting, setLifting] = useState<1 | 2 | null>(null);
  const [liftPending, setLiftPending] = useState<1 | 2 | null>(null);
  const [liftPlan, setLiftPlan] = useState<string | null>(null);
  const player = useRef<PatternPlayer | null>(null);
  const seq = useRef(0);
  const request = useRef<AbortController | null>(null);
  const ref = useRef(o);
  ref.current = o;

  const code = o.handle && !o.handle.disposed ? o.handle.getCode() : "";
  const movable = o.pieceKey !== null && scaleTokens(code).length > 0;
  const why = movable
    ? null
    : o.pieceKey === null
      ? "The code has no key yet: write the notes with n() and .scale() to move them."
      : "This code names its notes with letters; only notes written as n() with .scale() can move key here.";

  const stop = useCallback(() => {
    seq.current++;
    request.current?.abort();
    request.current = null;
    stopSource(ref.current.oak, player.current);
    setPlaying(null);
    setPending(null);
    setLifting(null);
    setLiftPending(null);
  }, []);

  // Panic or another transport can silence the hidden player without pressing this panel's Stop.
  // Clear the preview label on an ownership change, without polling or cancelling a newer request.
  useEffect(() => {
    if (!playing && !lifting) return;
    const sync = () => {
      if (player.current?.playing) return;
      setPlaying(null);
      setLifting(null);
    };
    const unsubscribe = o.oak.coordinator.subscribe(sync);
    sync();
    return unsubscribe;
  }, [o.oak, playing, lifting]);

  useEffect(() => {
    if (!playing && !lifting) return;
    player.current?.setRate(o.rate ?? 1);
    if (o.mutes) player.current?.setMutes(o.mutes);
  }, [playing, lifting, o.rate, o.mutes]);

  const lift = useCallback(
    (semitones: 1 | 2) => {
      const cur = ref.current;
      if (!cur.handle || cur.handle.disposed) return;
      const lifted = liftCode(cur.handle.getCode(), cur.pieceKey, cur.bars, semitones);
      if (!lifted) return;
      stop();
      const my = seq.current;
      const ctl = new AbortController();
      request.current = ctl;
      onAudioStop(ctl, stop);
      setLiftPending(semitones);
      setError(null);
      void (async () => {
        try {
          await cur.oak.unlock();
          if (my !== seq.current) return;
          player.current ??= cur.oak.createPatternPlayer();
          const p = player.current;
          p.setLoop(null);
          const base = { bars: lifted.bars, cps: cur.cps, lint: cur.lint };
          let out: EvalOutcome;
          if (cur.band) {
            try {
              out = await p.load(lifted.code, { ...base, band: cur.band });
            } catch (e) {
              if ((e as { code?: string } | null)?.code !== "strudel_not_built") throw e;
              out = await p.load(lifted.code, base);
            }
          } else out = await p.load(lifted.code, base);
          if (my !== seq.current) return;
          if (cur.mutes) p.setMutes(cur.mutes);
          p.setRate(cur.rate ?? 1);
          if (!out.ok) {
            setLiftPending(null);
            setError("The lift did not play: the code has an error to fix first.");
            return;
          }
          stopSource(cur.oak, cur.handle);
          await p.play();
          if (my !== seq.current) {
            stopSource(cur.oak, p);
            return;
          }
          setLifting(semitones);
          setLiftPlan(lifted.plan || null);
          setLiftPending(null);
        } catch (e) {
          if (my !== seq.current) return;
          setLiftPending(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      })();
    },
    [stop],
  );

  const preview = useCallback(
    (key: KeySpec) => {
      const cur = ref.current;
      if (!cur.handle || cur.handle.disposed || !cur.pieceKey) return;
      const moved = moveKey(cur.handle.getCode(), cur.pieceKey, key);
      if (!moved.code) return;
      stop();
      const my = seq.current;
      const ctl = new AbortController();
      request.current = ctl;
      onAudioStop(ctl, stop);
      setPending(key);
      setError(null);
      void (async () => {
        try {
          await cur.oak.unlock();
          if (my !== seq.current) return;
          player.current ??= cur.oak.createPatternPlayer();
          const p = player.current;
          p.setLoop(cur.firstBarOnly ? { fromBar: 0, bars: 1 } : null);
          const base = { bars: Math.max(1, cur.bars), cps: cur.cps, lint: cur.lint };
          let out: EvalOutcome;
          let banded = false;
          if (cur.band) {
            try {
              out = await p.load(moved.code as string, { ...base, band: cur.band });
              banded = true;
            } catch (e) {
              // The pattern player cannot take a Band yet (StrudelNotBuiltError): the learner's tracks alone.
              if ((e as { code?: string } | null)?.code !== "strudel_not_built") throw e;
              out = await p.load(moved.code as string, base);
            }
          } else out = await p.load(moved.code as string, base);
          if (my !== seq.current) return;
          if (cur.mutes) p.setMutes(cur.mutes);
          p.setRate(cur.rate ?? 1);
          setWithBand(banded);
          if (!out.ok) {
            setPending(null);
            setError(`${keyName(key)} did not play: the code has an error to fix first.`);
            return;
          }
          stopSource(cur.oak, cur.handle);
          await p.play();
          if (my !== seq.current) {
            stopSource(cur.oak, p);
            return;
          }
          setPlaying(key);
          setPending(null);
        } catch (e) {
          if (my !== seq.current) return;
          setPending(null);
          setError(e instanceof Error ? e.message : String(e));
        }
      })();
    },
    [stop],
  );

  const use = useCallback(
    (key: KeySpec) => {
      const cur = ref.current;
      const h = cur.handle;
      if (!h || h.disposed || !cur.pieceKey || cur.readOnly) return;
      const moved = moveKey(h.getCode(), cur.pieceKey, key);
      if (!moved.code || moved.changes.length === 0) return;
      const wasPreviewing = player.current?.playing ?? false;
      stop();
      h.view.dispatch({ changes: moved.changes, userEvent: "input.key" });
      if (wasPreviewing) void h.play();
    },
    [stop],
  );

  useEffect(
    () => () => {
      seq.current++;
      request.current?.abort();
      request.current = null;
      stopSource(ref.current.oak, player.current);
      player.current?.dispose();
      player.current = null;
    },
    [],
  );

  return {
    playing,
    pending,
    movable,
    why,
    error,
    withBand,
    canUse: movable && !o.readOnly,
    preview,
    stop,
    use,
    lifting,
    liftPending,
    liftWhy: liftProblem(code, o.pieceKey),
    liftPlan: lifting ? liftPlan : null,
    lift,
  };
}
