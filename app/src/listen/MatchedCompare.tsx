// Oak 2.0 W4 F5: the one A/B compare every learner-made comparison uses (AC1's two versions, Studio's version compare,
// the F2 nudge). Each side is rendered once offline with its own Band and key, then played at matched loudness: every
// side is turned down to the quietest one, never up (`matchedSideGains`). A switch keeps the place in the tune (the
// bar, not the second: the tempi may differ). Blind (the F2 nudge): the sides are "1" and "2" in `blindOrder(seed)`'s
// order until the caller reveals them. Only what is heard changes: no `.gain()` in the code is read or written.
// Moved from AC1's `CompareAB` (Versions.tsx), its behaviour and test ids unchanged.
import type { KeySpec, MeterId } from "@oak/content-kit";
import type { BandSetup } from "@oak/strudel";
import { PieceRenderError, renderPiece } from "@oak/strudel/offline";
import { bpmToCps } from "@oak/theory";
import { clsx } from "clsx";
import { Headphones, Square } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { exportErrorText, pieceLength, renderableCode } from "../capstone/export.ts";
import { matchedText, samePlaceIn } from "../capstone/tracks.ts";
import { analyzeCode } from "../lib/grader-client.ts";
import { stopAllAudio } from "../lib/oak.ts";
import { type NowPlaying, useShell } from "../lib/shell-store.ts";
import { Button } from "../ui/kit/Button.tsx";
import { useWorkbenchServices } from "../workbench/services.tsx";
import {
  type ComparisonAudio,
  comparisonAudio,
  levelDbOf,
  matchedSideGains,
  sideLabels,
  switchLoopAt,
  versionLoop,
} from "./matched.ts";

export interface MatchedSide {
  id: string;
  label: string;
  code: string;
  band: BandSetup | null;
  key: KeySpec | null;
  meter?: MeterId;
  loopBars?: number;
  defaultBpm?: number;
  fromBar?: number;
  /** Crop the finished performance for a local comparison without restarting patterns at bar one. */
  passageBars?: number;
  pickupStart?: number;
}

/** The two buttons, by place: the first is `compare-a`, the second `compare-b` (AC1's test ids). */
const PLACES = ["a", "b"] as const;

export function MatchedCompare({
  sides,
  blind,
  testId = "matched-compare",
  title = "Compare",
  loopVersions = false,
  onListen,
}: {
  /** Two sides. Blind: `sides[0]` is the earlier draft, `sides[1]` the current one. */
  sides: readonly MatchedSide[];
  blind?: { seed: string; revealed: boolean };
  testId?: string;
  title?: string;
  loopVersions?: boolean;
  /** A blind vote needs two whole passages. Switching part way through is still practice. */
  onListen?(id: string): void;
}) {
  const { oak } = useWorkbenchServices();
  const playId = `matched-compare-${useId()}`;
  const [phase, setPhase] = useState<"idle" | "rendering" | "ready" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState(0);
  const repeat = loopVersions && !blind && !onListen;
  const passage = !!blind && sides.some((s) => s.passageBars);
  const [playing, setPlaying] = useState<string | null>(null);
  const renders = useRef<{
    key: string;
    pieces: Record<string, ComparisonAudio>;
    gains: Record<string, number>;
    quiet: boolean;
  } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const owner = useRef<NowPlaying | null>(null);
  const node = useRef<{
    src: AudioBufferSourceNode;
    gain: GainNode;
    side: string;
    startedAt: number;
    offset: number;
  } | null>(null);

  const shown = sideLabels(sides, {
    blind: blind !== undefined,
    revealed: blind?.revealed ?? false,
    seed: blind?.seed ?? "",
  });
  // The meter, stage-specific Band code and song takes can all change without
  // changing a single character in the learner's editor.
  const key =
    String(repeat) +
    JSON.stringify(
      sides.map((s) => {
        const song = s.band?.song;
        return [
          s.id,
          s.code,
          s.key,
          s.meter,
          s.loopBars,
          s.defaultBpm,
          s.fromBar,
          s.passageBars,
          s.pickupStart,
          s.band?.band,
          s.band?.flavour,
          s.band?.tracks,
          s.band?.code,
          song && [
            song.def.id,
            song.def.version,
            song.bpm,
            song.sources.map((t) => t.sourceId),
            song.live?.sections,
          ],
        ];
      }),
    );
  const fresh = renders.current?.key === key;

  const release = () => {
    oak.coordinator.release(playId);
    if (owner.current && useShell.getState().nowPlaying === owner.current)
      useShell.getState().setNowPlaying(null);
    owner.current = null;
  };
  const stopNode = () => {
    const n = node.current;
    node.current = null;
    if (n) {
      n.src.onended = null;
      try {
        n.src.stop();
      } catch {
        /* already stopped */
      }
      n.gain.disconnect();
    }
    setPlaying(null);
  };
  const stop = () => {
    abort.current?.abort();
    release();
    stopNode();
  };
  useEffect(() => {
    renders.current = null;
    setPhase("idle");
    return stop;
  }, [key]);

  const prepare = async (): Promise<boolean> => {
    if (fresh) return true;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setPhase("rendering");
    setError(null);
    setProgress(0);
    try {
      // A loop is rendered for its own length (the renderer takes only a piece that says where it ends).
      const code = async (src: string) => renderableCode(src, await pieceLength(src, analyzeCode));
      const pieces: Record<string, ComparisonAudio> = {};
      for (const [i, s] of sides.entries()) {
        const piece = await renderPiece({
          ...(s.meter && s.defaultBpm ? { defaultCps: bpmToCps(s.defaultBpm, s.meter) } : {}),
          ...(s.meter
            ? { code: s.code, loopBars: s.loopBars ?? (await pieceLength(s.code, analyzeCode, s.meter)) }
            : { code: await code(s.code) }),
          ...(s.pickupStart && { pickupStart: s.pickupStart }),
          band: s.band,
          key: s.key,
          signal: ctrl.signal,
          onProgress: (p) => {
            if (!ctrl.signal.aborted) setProgress((i + p) / sides.length);
          },
        });
        if (ctrl.signal.aborted) return false;
        const excerpt = repeat
          ? versionLoop(piece, s.fromBar, s.loopBars)
          : comparisonAudio(piece, s.fromBar, s.passageBars ?? s.loopBars);
        if (!excerpt.left.length) {
          setError("This passage is outside one of the drafts. Choose an earlier bar.");
          setPhase("error");
          return false;
        }
        pieces[s.id] = excerpt;
      }
      // Replaying or typing a private note must not recompute the loudness of either piece.
      const levels = sides.map((s) => levelDbOf(pieces[s.id] as ComparisonAudio));
      const matched = matchedSideGains(levels);
      const gains = Object.fromEntries(sides.map((s, i) => [s.id, matched[i] ?? 1]));
      renders.current = { key, pieces, gains, quiet: levels.some((level) => !Number.isFinite(level)) };
      setPhase("ready");
      return true;
    } catch (e) {
      if (abort.current !== ctrl) return false;
      if (e instanceof PieceRenderError && e.code === "aborted") {
        setPhase("idle");
        return false;
      }
      setError(exportErrorText(e));
      setPhase("error");
      return false;
    }
  };

  useEffect(() => {
    if (!(passage || repeat) || !playing) return;
    const id = setInterval(() => {
      const now = node.current;
      if (now) {
        const elapsed = now.offset + oak.ctx.currentTime - now.startedAt;
        const span = renders.current?.pieces[now.side]?.durationS;
        setPosition(repeat && span ? elapsed % span : elapsed);
      }
    }, 100);
    return () => clearInterval(id);
  }, [passage, repeat, playing, oak]);
  const play = async (side: string, fromStart = false) => {
    if (playing === side && !fromStart) return stop();
    if (!node.current) stopAllAudio();
    const own = { label: title, stop };
    owner.current = own;
    useShell.getState().setNowPlaying(own);
    oak.coordinator.claim({ id: playId, kind: "external", stop });
    if (!(await prepare())) {
      if (owner.current === own) release();
      return;
    }
    const r = renders.current;
    if (!r || r.key !== key || owner.current !== own) {
      if (owner.current === own) release();
      return;
    }
    const unlocked = await oak.unlock();
    if (owner.current !== own) return;
    if (!unlocked) {
      stop();
      setError("Try starting the sound again.");
      setPhase("error");
      return;
    }
    const ctx = oak.ctx as AudioContext;
    const was = node.current;
    const piece = r.pieces[side] as ComparisonAudio;
    // The same bar of the tune in the other render (the tempi may differ).
    const at =
      was && !fromStart && !onListen
        ? repeat
          ? switchLoopAt(
              was.offset + ctx.currentTime - was.startedAt,
              r.pieces[was.side] as ComparisonAudio,
              piece,
            )
          : samePlaceIn(
              was.offset + (ctx.currentTime - was.startedAt),
              (r.pieces[was.side] as ComparisonAudio).cps,
              piece.cps,
              piece.durationS,
            )
        : 0;
    stopNode();
    const buffer = ctx.createBuffer(2, piece.left.length, piece.sampleRate);
    buffer.copyToChannel(piece.left as Float32Array<ArrayBuffer>, 0);
    buffer.copyToChannel(piece.right as Float32Array<ArrayBuffer>, 1);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = repeat;
    const gain = ctx.createGain();
    gain.gain.value = r.gains[side] ?? 1;
    src.connect(gain).connect(oak.master.input);
    src.onended = () => {
      if (node.current?.src === src) {
        node.current = null;
        gain.disconnect();
        if (owner.current === own) release();
        setPlaying(null);
        if (at === 0) onListen?.(side);
      }
    };
    src.start(0, at);
    node.current = { src, gain, side, startedAt: ctx.currentTime, offset: at };
    setPlaying(side);
    setPosition(at);
  };

  const buttonText = (i: number, s: { shown: string }) =>
    blind
      ? blind.revealed
        ? `${i + 1}: ${s.shown}`
        : s.shown
      : `${(PLACES[i] ?? "").toUpperCase()}: ${s.shown}`;
  const r = renders.current;
  const note = (() => {
    if (phase === "error") return error;
    if (passage) {
      if (fresh && r?.quiet)
        return "One passage is too quiet to match levels. Can you hear where a part drops out?";
      return onListen
        ? "Each button plays the marked passage from the start at matched volume."
        : "Oak matches the volume of these bars. Switch to keep your place, or stop to start at the beginning.";
    }
    if (fresh && r && shown.length === 2) {
      const g = r.gains;
      const [x, y] = shown as [{ id: string; shown: string }, { id: string; shown: string }];
      const gx = g[x.id] ?? 1;
      const gy = g[y.id] ?? 1;
      const louder = gx < 1 ? "a" : gy < 1 ? "b" : null;
      const db = louder === null ? 0 : -20 * Math.log10(louder === "a" ? gx : gy);
      return `${matchedText({ a: gx, b: gy, db, louder }, { a: x.shown, b: y.shown })} ${repeat ? "A and B loop. Switch versions to hear the same beat." : "A switch keeps your place in the tune."}`;
    }
    return blind
      ? "Both drafts are rendered once, then 1 and 2 play at the same loudness; a switch keeps your place in the tune."
      : repeat
        ? "Each version is rendered once. A and B loop at matched volume. Switch to hear the same beat."
        : "Each version is rendered once. A and B play at the same loudness. A switch keeps your place in the tune.";
  })();

  return (
    <div
      className="flex flex-col gap-1.5"
      data-testid={testId}
      data-blind={blind ? (blind.revealed ? "revealed" : "on") : undefined}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Headphones aria-hidden className="size-4 text-text-3" />
        <span className="font-medium">{title}</span>
        {shown.map((s, i) => (
          <Button
            key={s.id}
            size="sm"
            variant={playing === s.id ? "primary" : "secondary"}
            aria-pressed={playing === s.id}
            loading={phase === "rendering" && playing === null}
            onClick={() => void play(s.id)}
            data-testid={`compare-${PLACES[i]}`}
          >
            {buttonText(i, s)}
          </Button>
        ))}
        {playing && (passage || repeat) && (
          <Button size="sm" variant="ghost" onClick={() => void play(playing, true)}>
            Hear from start
          </Button>
        )}
        {playing && (
          <Button size="sm" variant="ghost" icon={<Square aria-hidden className="size-3.5" />} onClick={stop}>
            Stop
          </Button>
        )}
        {phase === "rendering" && (
          <span
            className="flex items-center gap-2 text-text-3 tabular-nums"
            role="status"
            data-testid="compare-progress"
          >
            Rendering both, {Math.round(progress * 100)}%
            <Button size="sm" variant="ghost" onClick={stop}>
              Cancel
            </Button>
          </span>
        )}
      </div>
      {playing && (passage || repeat) && r?.pieces[playing] && (
        <div className="flex items-center gap-2 text-xs tabular-nums text-text-2">
          <progress
            aria-label={repeat ? "Version playback" : "Passage playback"}
            value={position}
            max={r.pieces[playing].durationS}
            className="h-1 min-w-0 flex-1 accent-accent"
          />
          <span>
            {Math.min(position, r.pieces[playing].durationS).toFixed(1)} /{" "}
            {r.pieces[playing].durationS.toFixed(1)} s
          </span>
        </div>
      )}
      <p
        className={clsx("text-text-2", phase === "error" && "text-issue")}
        data-testid="compare-note"
        role={phase === "error" ? "alert" : undefined}
      >
        {note}
      </p>
    </div>
  );
}
