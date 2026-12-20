// The whole record (Wave 7, wave7.md §5.5): Side A then Side B, played straight through with a breath between
// tracks, and the album's own heading once the whole course is complete (every lesson, checkpoint and capstone of
// the core and the three tracks: twenty tracks, both sides). It never starts by itself; a track without a
// recording is skipped and the line says so. Keyboard: the one button plays and stops; Escape is not needed.
import type { WholeCourse } from "@oak/api";
import { Play, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDate } from "../lib/format.ts";
import { albumAudioUrl } from "../lib/queries.ts";
import { Button } from "../ui/kit/Button.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { claimAlbumAudio } from "./audio-claim.ts";
import {
  atTrackEnd,
  runtime,
  TRACK_GAP_MS,
  type WholeRecord,
  wholeNowPlaying,
  wholeRecord,
} from "./model.ts";
import { pauseOtherAudio, useSideRecord } from "./SideARecord.tsx";

/** Both sides as one queue, from the album's tracks. `null` while they load. */
export function useWholeRecord(): {
  record: WholeRecord | null;
  sideTotals: Record<"A" | "B", number>;
  /** True while any released track's detail (Side A or Side B) is still loading. */
  detailsPending: boolean;
} {
  const a = useSideRecord("A");
  const b = useSideRecord("B");
  const detailsPending = a.detailsPending.size > 0 || b.detailsPending.size > 0;
  if (!a.record || !b.record) return { record: null, sideTotals: { A: 12, B: 8 }, detailsPending };
  return {
    record: wholeRecord(a.record, b.record),
    sideTotals: { A: a.record.total, B: b.record.total },
    detailsPending,
  };
}

export function PlayEverything() {
  const { record, sideTotals, detailsPending } = useWholeRecord();
  const audio = useRef<HTMLAudioElement | null>(null);
  const releaseClaim = useRef<(() => void) | null>(null);
  const release = () => {
    releaseClaim.current?.();
    releaseClaim.current = null;
  };
  const audioRef = useCallback((el: HTMLAudioElement | null) => {
    if (!el && audio.current) {
      audio.current.pause();
      releaseClaim.current?.();
      releaseClaim.current = null;
    }
    audio.current = el;
  }, []);
  const gap = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadingSrc = useRef(false);
  const latest = useRef(record);
  latest.current = record;
  const [playingId, setPlayingId] = useState<string | null>(null);
  const playingIdRef = useRef<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(
    () => () => {
      if (gap.current) clearTimeout(gap.current);
      gap.current = null;
      releaseClaim.current?.();
      releaseClaim.current = null;
      audio.current?.pause();
    },
    [],
  );
  if (!record || record.queue.length === 0) return null;
  const now = playingId === null ? null : (record.queue.find((t) => t.trackId === playingId) ?? null);
  const clearGap = () => {
    if (gap.current) clearTimeout(gap.current);
    gap.current = null;
  };
  const stop = () => {
    clearGap();
    release();
    audio.current?.pause();
    playingIdRef.current = null;
    setPlayingId(null);
    setElapsed(0);
  };
  const play = (t: WholeRecord["queue"][number] | undefined) => {
    clearGap();
    const el = audio.current;
    if (!t?.trackId || t.version === null || !el) return stop();
    release();
    pauseOtherAudio(el);
    loadingSrc.current = true;
    el.src = albumAudioUrl(t.trackId, t.version);
    loadingSrc.current = false;
    const claim = claimAlbumAudio("album:everything", `Side ${t.side} · ${t.title}`, stop);
    releaseClaim.current = claim;
    playingIdRef.current = t.trackId;
    setPlayingId(t.trackId);
    setElapsed(0);
    void el.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (releaseClaim.current !== claim) return;
      release();
      playingIdRef.current = null;
      setPlayingId(null);
      toast.error("The record didn't start", "Press Play everything again.");
    });
  };
  const next = () => {
    const q = latest.current?.queue;
    const id = playingIdRef.current;
    if (!id || !q) return stop();
    const idx = q.findIndex((t) => t.trackId === id);
    const upcoming = idx >= 0 ? q[idx + 1] : undefined;
    if (!upcoming?.trackId) return stop();
    const upcomingId = upcoming.trackId;
    gap.current = setTimeout(() => {
      const fresh = latest.current?.queue.find((t) => t.trackId === upcomingId);
      play(fresh);
    }, TRACK_GAP_MS);
  };
  const skipped = record.released - record.queue.length;
  return (
    <div
      className="flex flex-col gap-1.5"
      data-testid="play-everything-box"
      data-state={now ? "playing" : "stopped"}
    >
      {/* biome-ignore lint/a11y/useMediaCaption: instrumental recordings of the learner's own pieces. */}
      <audio
        ref={audioRef}
        className="hidden"
        data-testid="everything-player"
        onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
        onPause={(e) => {
          if (loadingSrc.current || gap.current !== null) return;
          if (e.currentTarget.ended || atTrackEnd(e.currentTarget)) return next();
          release();
          playingIdRef.current = null;
          setPlayingId(null);
          setElapsed(0);
        }}
        onEnded={() => {
          if (gap.current === null) next();
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          icon={now ? <Square aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
          onClick={() => (now ? stop() : play(record.queue[0]))}
          data-testid="play-everything"
        >
          {now ? "Stop" : "Play everything"}
        </Button>
        <span className="text-sm text-text-2 tabular-nums">
          Side A, then Side B · {record.queue.length} {record.queue.length === 1 ? "recording" : "recordings"}{" "}
          · {runtime(record.seconds)}
        </span>
      </div>
      <p className="min-h-5 text-sm text-text-2 tabular-nums" aria-live="polite" data-testid="everything-now">
        {now
          ? wholeNowPlaying(now, sideTotals[now.side], elapsed)
          : !detailsPending && skipped > 0
            ? `${skipped} released ${skipped === 1 ? "track has" : "tracks have"} no recording yet; ${skipped === 1 ? "it is" : "they are"} skipped.`
            : ""}
      </p>
    </div>
  );
}

/** The album's heading once every session of the course is done (the server's `course.whole`, else both sides). */
export function CourseCompleteHeading({ whole, record }: { whole: WholeCourse | null; record: WholeRecord }) {
  const sessions = whole?.stage === "complete" ? `${whole.sessionsDone} sessions` : null;
  return (
    <div className="flex flex-col gap-1" data-testid="course-complete">
      <p className="text-sm tracking-[0.2em] text-text-3 uppercase">The whole course</p>
      <p className="max-w-[70ch] text-text-2">
        Complete{sessions ? `: ${sessions}` : ""}. {record.released} tracks of your own on two sides, Side A
        the core in the order you made it, Side B the jazz, rhythm and sound tracks in the order you released
        them.
        {whole?.completedAt ? ` Finished on ${formatDate(whole.completedAt)}.` : ""}
      </p>
    </div>
  );
}
