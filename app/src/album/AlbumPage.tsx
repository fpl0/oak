// `/album` (ux §5.3): the album as a record sleeve. The front: the newest cover with the record peeking out, the
// album's name, its length, Play all. The back: the tracklist by side, covers grown from the music, durations,
// play, liner notes; empty slots say what opens them. With no track yet, the first one is made worth earning.

import type { AlbumTrack, AlbumTrackDetail, UnitId } from "@oak/api";
import { barSeconds } from "@oak/theory";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { clsx } from "clsx";
import { ArrowRight, Check, ChevronDown, Download, Lock, Pause, Pencil, Play, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useId, useRef, useState } from "react";
import "./cover.css";
import { useCapstoneContent } from "../capstone/content.ts";
import { exportErrorText } from "../capstone/export.ts";
import { displayLiner } from "../capstone/liner-theory.ts";
import { ProjectStep } from "../goals/GoalGlance.tsx";
import { callApi } from "../lib/api.ts";
import { FLAVOUR_LABEL, formatDate } from "../lib/format.ts";
import { usePageTitle } from "../lib/nav.ts";
import {
  albumAudioUrl,
  apiQuery,
  useAlbum,
  useCoreCompletion,
  useCourseProgress,
  useWholeCourse,
} from "../lib/queries.ts";
import { usePreview } from "../lib/use-preview.ts";
import { previewOfSketch } from "../session/sketch-preview.ts";
import { AlbumSongs, takeStepsOf } from "../song/AlbumSongs.tsx";
import { useUnitSongs } from "../song/hooks.ts";
import { releaseId } from "../song/ids.ts";
import { requestSong, stopSong, useSongPlayState } from "../song/player.ts";
import { SongReleaseCover } from "../song/SongCover.tsx";
import {
  firstTrackSong,
  type SongStage,
  type SongTrackRelease,
  snapshotBand,
  snapshotSeconds,
  songTracksOf,
} from "../song/surfaces-model.ts";
import { bandReached } from "../studio/model.ts";
import { AlbumCover } from "../ui/AlbumCover.tsx";
import { Button, buttonClass, IconButton } from "../ui/kit/Button.tsx";
import { Chip, Page, Skeleton } from "../ui/kit/basics.tsx";
import { InlineCodeText } from "../ui/kit/InlineCodeText.tsx";
import { ErrorState } from "../ui/kit/QueryState.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { renderWalkthroughTrack, WalkthroughFilesError } from "../walkthrough/album-render.ts";
import { claimAlbumAudio } from "./audio-claim.ts";
import firstPressing from "./first-pressing.webp";
import {
  albumSides,
  alignLinerDuration,
  audioFileName,
  runtime,
  type SideView,
  type Slot,
  sideARecord,
  trackDuration,
  trackMetaLine,
  versionLinerNoteState,
} from "./model.ts";
import { useCoverMusic } from "./music.ts";
import { ShelfDrawer } from "./ShelfDrawer.tsx";
import { pauseOtherAudio, SideARecord, SideRecord } from "./SideARecord.tsx";
import { ALBUM_TITLE_MAX, cleanAlbumTitle, DEFAULT_ALBUM_TITLE, useAlbumTitle } from "./title.ts";
import { Vinyl } from "./Vinyl.tsx";
import { CourseCompleteHeading, PlayEverything, useWholeRecord } from "./WholeRecord.tsx";

interface Playing {
  trackId: string;
  version: number;
  title?: string;
  /** A unit-song release: it plays its frozen song through the song player, not a recording. */
  song?: SongTrackRelease;
  live?: Extract<ReturnType<typeof previewOfSketch>, { kind: "ready" }> & { title: string };
}

export function AlbumPage() {
  usePageTitle("Album");
  const album = useAlbum();
  const content = useCapstoneContent();
  const progress = useCourseProgress();
  const completion = useCoreCompletion();
  const wholeCourse = useWholeCourse();
  const whole = useWholeRecord();
  const tracks = album.data?.tracks ?? [];
  const details = useQueries({
    queries: tracks.map((t) => apiQuery("album.track", { params: { id: t.id } })),
  });
  const detailOf = new Map(details.flatMap((q) => (q.data ? [[q.data.id, q.data] as const] : [])));
  const detailErrorOf = new Set(tracks.flatMap((t, i) => (details[i]?.isError ? [t.id] : [])));
  // The album rows that are unit-song releases, and the release each one's current version is.
  const songs = useUnitSongs();
  const songTracks = songTracksOf(songs.data?.items);
  const songReleaseOf = (t: Pick<AlbumTrack, "id" | "currentVersion">): SongTrackRelease | null => {
    const s = songTracks.get(t.id);
    return s ? (s.releases.find((r) => r.version === t.currentVersion) ?? s.releases.at(-1) ?? null) : null;
  };
  const songRows = tracks.flatMap((t) => {
    const r = songReleaseOf(t);
    return r ? [{ track: t, release: r }] : [];
  });
  const snapshots = useQueries({
    queries: songRows.map(({ release: r }) => ({
      ...apiQuery("songs.snapshot", {
        params: { unitId: r.unitId as UnitId, releaseId: String(r.releaseId) },
      }),
      staleTime: Number.POSITIVE_INFINITY,
    })),
  });
  const songSeconds = new Map(
    songRows.map(({ track }, i) => {
      const snap = snapshots[i]?.data;
      return [track.id, snap ? snapshotSeconds(snap) : 0] as const;
    }),
  );

  // A B-side without a recording is still a playable performance. Read the
  // exact released sketch version, even if the Studio draft has changed.
  const unrecorded = tracks.flatMap((track) => {
    if (track.side !== "Bside" || !songs.data || songTracks.has(track.id)) return [];
    const v = detailOf.get(track.id)?.versions.find((v) => v.version === track.currentVersion);
    return v && !v.hasAudio ? [{ track, v }] : [];
  });
  const sketches = useQueries({
    queries: unrecorded.map(({ v }) => ({
      ...apiQuery("sketches.get", { params: { id: v.sketchId } }),
      staleTime: 60000,
    })),
  });
  const liveCuts = new Map<string, NonNullable<Playing["live"]>>();
  let liveSeconds = 0;
  unrecorded.forEach(({ track, v }, i) => {
    const source = sketches[i]?.data?.versions.find((s) => s.version === v.sketchVersion);
    if (!source || source.band?.song || !content.data) return;
    const cut = previewOfSketch(source, {
      recap: false,
      band: { bands: content.data.bands, capstone: null, reached: bandReached(progress.data) },
    });
    if (cut.kind !== "ready") return;
    liveCuts.set(track.id, { ...cut, title: track.title });
    const { defaultBpm, meter, pickupStart = 0 } = cut.draft.lessonCtx;
    liveSeconds += (cut.bars - pickupStart) * barSeconds(defaultBpm, meter);
  });

  // One player for the page. Play the releases in order and then the songs
  // (each plays its frozen release once through on the song player).
  const qc = useQueryClient();
  const audio = useRef<HTMLAudioElement | null>(null);
  const loadingSrc = useRef(false);
  const renderAbort = useRef<AbortController | null>(null);
  const renderAudio = useRef<HTMLAudioElement | null>(null);
  const renderUrl = useRef<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const disposeRender = () => {
    renderAbort.current?.abort();
    renderAbort.current = null;
    if (renderUrl.current) URL.revokeObjectURL(renderUrl.current);
    renderUrl.current = null;
  };
  useEffect(
    () => () => {
      renderAudio.current?.pause();
      disposeRender();
    },
    [],
  );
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
  const [playing, setPlaying] = useState<Playing | null>(null);
  // End callbacks outlive the click that installed them. Read the queue at
  // the end of each cut so a just-started playlist can reach track two.
  const queue = useRef<Playing[]>([]);
  // Stop or a new track can win the race with a snapshot read or a previous audio play() promise.
  const generation = useRef(0);
  const cancelSong = useRef<(() => void) | null>(null);
  const stopAudio = () => {
    generation.current++;
    queue.current = [];
    release();
    audio.current?.pause();
    setPlaying(null);
  };
  const advance = () => {
    const [next, ...rest] = queue.current;
    queue.current = rest;
    play(next ?? null);
  };
  const rendered = usePreview(advance);
  const renderedStopRef = useRef(rendered.stop);
  renderedStopRef.current = rendered.stop;
  useEffect(() => {
    // A shell stop or an interrupted load ends the queue. A natural ending
    // calls advance directly in the same tick.
    if (!playing?.live || rendered.playing !== null) return;
    setPlaying(null);
    queue.current = [];
    if (rendered.error) toast.error("Couldn't play this B-side", rendered.error);
  }, [playing, rendered.playing, rendered.error]);
  const play = (p: Playing | null) => {
    rendered.stop();
    disposeRender();
    setRenderError(null);
    const request = ++generation.current;
    const el = audio.current;
    const was = playing;
    release();
    setPlaying(p);
    if (was?.song && was.song !== p?.song) stopSong(releaseId(was.song.unitId, was.song.releaseId));
    if (!p) {
      el?.pause();
      return;
    }
    if (p.live) {
      pauseOtherAudio(null);
      void rendered.toggle({
        id: `album_${p.trackId}_${p.version}`,
        name: p.live.title,
        bars: p.live.bars,
        draft: p.live.draft,
      });
      return;
    }
    if (p.song) {
      pauseOtherAudio(null);
      el?.pause();
      const r = p.song;
      cancelSong.current = requestSong(releaseId(r.unitId, r.releaseId), async () => {
        const snap = await qc.fetchQuery({
          ...apiQuery("songs.snapshot", {
            params: { unitId: r.unitId as UnitId, releaseId: String(r.releaseId) },
          }),
          staleTime: Number.POSITIVE_INFINITY,
        });
        return { band: snapshotBand(snap), title: snap.title };
      });
      return;
    }
    if (!el) return;
    pauseOtherAudio(el);
    loadingSrc.current = true;
    const walkthroughId = tracks.find((t) => t.id === p.trackId)?.walkthroughId;
    if (walkthroughId) {
      renderAudio.current = el;
      el.pause();
      const ctrl = new AbortController();
      renderAbort.current = ctrl;
      let claim: (() => void) | null = null;
      void (async () => {
        const source = await callApi("album.source", { params: { id: p.trackId, v: String(p.version) } });
        ctrl.signal.throwIfAborted();
        const piece = await renderWalkthroughTrack(walkthroughId, source, { signal: ctrl.signal });
        ctrl.signal.throwIfAborted();
        if (request !== generation.current) return;
        renderUrl.current = URL.createObjectURL(piece.wavBlob());
        el.src = renderUrl.current;
        claim = claimAlbumAudio("album:page", p.title ?? "Album", stopAudio);
        releaseClaim.current = claim;
        await el.play();
        if (renderAbort.current === ctrl) renderAbort.current = null;
        loadingSrc.current = false;
      })().catch((e) => {
        loadingSrc.current = false;
        if (claim && releaseClaim.current === claim) release();
        if (!ctrl.signal.aborted && request === generation.current) {
          setRenderError(e instanceof WalkthroughFilesError ? e.message : exportErrorText(e));
          setPlaying(null);
          queue.current = [];
        }
      });
      return;
    }
    el.src = albumAudioUrl(p.trackId, p.version);
    loadingSrc.current = false;
    const claim = claimAlbumAudio("album:page", p.title ?? "Album", stopAudio);
    releaseClaim.current = claim;
    void el.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (request !== generation.current) return;
      if (releaseClaim.current === claim) release();
      queue.current = [];
      setPlaying(null);
      toast.error("Sound did not start", "Press Play again.");
    });
  };
  const playRef = useRef(play);
  playRef.current = play;
  // A song in the queue ends when the song player lets it go after its last bar; let go earlier (its Stop in the
  // shell, another ▶), it was stopped, and the queue stops with it. A song that did not start stops the queue too.
  const songPlay = useSongPlayState();
  const songOn = playing?.song ? releaseId(playing.song.unitId, playing.song.releaseId) : null;
  const songOnRef = useRef<string | null>(null);
  songOnRef.current = songOn;
  useEffect(
    () => () => {
      generation.current++;
      queue.current = [];
      releaseClaim.current?.();
      releaseClaim.current = null;
      cancelSong.current?.();
      if (songOnRef.current) stopSong(songOnRef.current);
      renderedStopRef.current();
      audio.current?.pause();
    },
    [],
  );
  const startedSong = useRef<string | null>(null);
  useEffect(() => {
    if (!songOn) {
      startedSong.current = null;
      return;
    }
    if (songPlay.id === songOn) {
      startedSong.current = songOn;
      return;
    }
    if (songPlay.error?.id === songOn) {
      startedSong.current = null;
      queue.current = [];
      setPlaying(null);
      return;
    }
    // Wait until the song player has actually claimed `songOn` before treating `id === null` as finished.
    if (startedSong.current !== songOn) return;
    startedSong.current = null;
    if (songPlay.id === null && songPlay.endedId === songOn) {
      const [next, ...rest] = queue.current;
      queue.current = rest;
      playRef.current(next ?? null);
    } else {
      queue.current = [];
      setPlaying(null);
    }
  }, [songOn, songPlay.id, songPlay.endedId, songPlay.error]);

  if (album.isError)
    return (
      <Page>
        <ErrorState error={album.error} onRetry={() => void album.refetch()} />
      </Page>
    );
  if (album.isPending || content.isPending)
    return (
      <Page>
        <div
          className="grid gap-8 md:grid-cols-[360px_1fr]"
          role="status"
          aria-busy="true"
          aria-label="Loading the album"
        >
          <Skeleton className="aspect-square w-full" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-5 w-40" />
            <Skeleton className="mt-6 h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        </div>
      </Page>
    );

  const metas = (content.data?.capstones ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    objective: c.objective,
    sessions: c.sessions,
  }));
  const shelf = album.data.shelf ?? [];
  const sides = albumSides(tracks, metas, progress.data?.capstones ?? [], new Set(songTracks.keys()), shelf);
  const ordered = sides.flatMap((s) => s.slots.flatMap((sl) => (sl.kind === "track" ? [sl.track] : [])));
  const withAudio: Playing[] = [
    ...ordered.flatMap((t) => {
      const d = detailOf.get(t.id);
      const v = d?.versions.find((x) => x.version === t.currentVersion);
      const live = liveCuts.get(t.id);
      if (v && live) return [{ trackId: t.id, version: v.version, title: t.title, live }];
      return v && (v.hasAudio || t.walkthroughId)
        ? [{ trackId: t.id, version: v.version, title: t.title }]
        : [];
    }),
    ...songRows.map(({ track, release }) => ({
      trackId: track.id,
      version: track.currentVersion,
      title: track.title,
      song: release,
    })),
  ];
  const total =
    ordered.reduce((sum, t) => {
      const v = detailOf.get(t.id)?.versions.find((x) => x.version === t.currentVersion);
      return sum + (v?.hasAudio ? (v.durationS ?? 0) : 0);
    }, liveSeconds) + [...songSeconds.values()].reduce((a, b) => a + b, 0);
  const newest = [...tracks].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  const c0 = progress.data?.capstones.find((c) => c.capstoneId === "C0");
  // Side A finished (every core track released): the album's own page is the record (content/specs/END.md).
  const finished = sideARecord(tracks, detailOf, content.data?.capstones ?? []).complete;
  const finishedAt = completion.data?.stage === "complete" ? completion.data.completedAt : null;
  // Wave 7: Side B (the track capstones) beside Side A, and the whole course complete (session 259).
  const sideB = tracks.some((t) => t.side === "B");
  const courseComplete = wholeCourse.data?.stage === "complete" || whole.record?.complete;

  return (
    <Page className="@container">
      {renderError && <p role="alert">{renderError}</p>}
      {/* biome-ignore lint/a11y/useMediaCaption: instrumental recordings of the learner's own pieces. */}
      <audio
        ref={audioRef}
        onEnded={advance}
        onPause={() => {
          // A song of the queue plays on the song player, which pauses this element when it starts.
          if (
            loadingSrc.current ||
            audio.current?.ended ||
            playing?.song ||
            playing?.live ||
            (renderAbort.current && !renderAbort.current.signal.aborted)
          )
            return;
          if (playing && audio.current?.paused) {
            release();
            queue.current = [];
            setPlaying(null);
          }
        }}
        className="hidden"
        data-testid="album-player"
      />
      {finished ? (
        <header className="mb-10" data-testid="album-finished">
          <p className="text-sm tracking-[0.2em] text-text-3 uppercase">Album</p>
          <AlbumTitleHeading />
          {courseComplete && whole.record ? (
            <div className="mt-1" data-testid="album-meta">
              <CourseCompleteHeading whole={wholeCourse.data ?? null} record={whole.record} />
            </div>
          ) : (
            <p className="mt-1 max-w-[70ch] text-text-2" data-testid="album-meta">
              Side A is complete: {tracks.filter((t) => t.side === "A").length} tracks of your own, in the
              order you made them, the single last.
              {finishedAt ? ` Finished on ${formatDate(finishedAt)}.` : ""}
              {sideB ? " Side B grows with the tracks you take on." : ""}
            </p>
          )}
          {sideB && (
            <div className="mt-4">
              <PlayEverything />
            </div>
          )}
          <div className="mt-6 rounded-card border border-border bg-surface p-5 shadow-card">
            <SideARecord />
          </div>
          {sideB && (
            <div className="mt-6 rounded-card border border-border bg-surface p-5 shadow-card">
              <SideRecord side="B" />
            </div>
          )}
        </header>
      ) : (
        <header className="mb-10 grid items-center gap-6 py-2 @[41rem]:grid-cols-[min(44%,30rem)_1fr] @[41rem]:gap-9 @[55rem]:gap-14 @[55rem]:py-4">
          <Sleeve
            newest={newest}
            spinning={playing !== null}
            detail={newest ? detailOf.get(newest.id) : undefined}
            detailError={newest ? detailErrorOf.has(newest.id) : false}
            song={newest ? songReleaseOf(newest) : null}
          />
          <div className="min-w-0">
            <p className="mb-1 text-xs font-semibold tracking-[0.2em] text-accent uppercase">Album</p>
            <AlbumTitleHeading />
            {tracks.length > 0 ? (
              <>
                <p className="mt-1 text-text-2" data-testid="album-meta">
                  {tracks.length} {tracks.length === 1 ? "track" : "tracks"}
                  {withAudio.length > 0
                    ? ` · ${runtime(total || null)}`
                    : details.some((q) => q.isPending)
                      ? ""
                      : " · no playback available"}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    icon={
                      playing ? (
                        <Pause aria-hidden className="size-4" />
                      ) : (
                        <Play aria-hidden className="size-4" />
                      )
                    }
                    disabled={withAudio.length === 0}
                    title={
                      withAudio.length === 0
                        ? "Open a track to check its recordings or review the saved code."
                        : undefined
                    }
                    onClick={() => {
                      if (playing) {
                        queue.current = [];
                        play(null);
                      } else {
                        const [first, ...rest] = withAudio;
                        queue.current = rest;
                        play(first ?? null);
                      }
                    }}
                  >
                    {playing ? "Stop" : "Play all"}
                  </Button>
                  {newest && (
                    <Link
                      to="/album/$trackId"
                      params={{ trackId: newest.id }}
                      className={buttonClass("secondary", "md", "min-w-0 max-w-full")}
                    >
                      <span className="truncate">Newest: {newest.title}</span>
                    </Link>
                  )}
                </div>
                <p className="mt-4 max-w-[52ch] text-sm text-text-2" data-testid="album-covers-line">
                  {coversLine(songRows.length, tracks.length - songRows.length)}
                </p>
              </>
            ) : (
              <FirstTrack
                c0={c0}
                shelved={shelf.some((track) => track.capstoneId === "C0")}
                song={firstTrackSong(songs.data?.items ?? [], takeStepsOf)}
              />
            )}
          </div>
        </header>
      )}

      <ProjectStep page="album" />
      <div className="flex flex-col gap-10">
        {sides.map((side) => (
          <Tracklist
            key={side.side}
            side={side}
            detailOf={detailOf}
            detailErrorOf={detailErrorOf}
            liveCuts={liveCuts}
            playing={playing}
            onPlay={(p) => {
              queue.current = [];
              play(p);
            }}
          />
        ))}
        {/* Oak 2.0 W4 F6: finished pieces kept off the album, after the sides; hidden while empty. */}
        <ShelfDrawer shelf={shelf} />
        {/* Unit songs (spec 2026-11-24 §5.5 "Album"): every unit's song, open or released, after the sides, so the
            hero and Side A stay at the top of the page. */}
        <AlbumSongs />
      </div>
    </Page>
  );
}

/** How the covers grow, said only for the kinds of track the album holds. */
function coversLine(songs: number, others: number): string {
  const tracks = "A capstone or B-side cover grows one ring per bar, with notes in their degree colours.";
  const ofSongs = "A song’s cover grows one ring per saved take, including earlier takes.";
  if (songs === 0) return tracks;
  if (others === 0) return ofSongs;
  return `${tracks} ${ofSongs}`;
}

/** The album's name, renamed in place (ux §5.3 "editable"): every cover prints the new name at once. */
function AlbumTitleHeading() {
  const album = useAlbumTitle();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(album.title);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const rename = useRef<HTMLButtonElement>(null);
  const hintId = useId();
  const back = useRef(false);
  useEffect(() => {
    if (editing) input.current?.select();
    else if (back.current) {
      back.current = false;
      rename.current?.focus();
    }
  }, [editing]);
  const close = () => {
    back.current = true;
    setEditing(false);
    setError(null);
  };
  const save = async () => {
    const next = cleanAlbumTitle(draft) ?? DEFAULT_ALBUM_TITLE;
    try {
      await album.set(next === DEFAULT_ALBUM_TITLE ? "" : next);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The name was not saved.");
    }
  };
  if (!editing)
    return (
      <div className="flex items-center gap-2">
        <h1
          className="min-w-0 font-display text-[2rem] leading-tight wrap-anywhere tracking-tight @[41rem]:text-[2.5rem] @[55rem]:text-[3.25rem]"
          data-testid="album-title"
        >
          {album.title}
        </h1>
        <IconButton
          ref={rename}
          label="Rename the album"
          icon={<Pencil aria-hidden className="size-4" />}
          onClick={() => {
            setDraft(album.title);
            setEditing(true);
          }}
          data-testid="rename-album"
        />
      </div>
    );
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h1 className="sr-only">{album.title}</h1>
      <label htmlFor="album-title-input" className="text-sm font-medium text-text-2">
        Album name
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="album-title-input"
          ref={input}
          value={draft}
          maxLength={ALBUM_TITLE_MAX}
          aria-describedby={hintId}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              close();
            }
          }}
          className="h-11 w-[min(100%,22rem)] rounded-control border border-border bg-surface px-3 font-display text-h2"
        />
        <Button
          type="submit"
          variant="primary"
          loading={album.saving}
          icon={<Check aria-hidden className="size-4" />}
        >
          Save
        </Button>
        <Button variant="ghost" icon={<X aria-hidden className="size-4" />} onClick={close}>
          Cancel
        </Button>
      </div>
      <p id={hintId} className="text-sm text-text-3">
        Printed on every cover. Leave it empty for “{DEFAULT_ALBUM_TITLE}”.
      </p>
      {error && (
        <p role="alert" className="text-sm text-issue">
          {error}
        </p>
      )}
    </form>
  );
}

function Sleeve({
  newest,
  detail,
  detailError = false,
  spinning,
  song,
}: {
  newest: AlbumTrack | null;
  detail: AlbumTrackDetail | undefined;
  detailError?: boolean;
  spinning: boolean;
  /** The newest track is a unit-song release: its cover is the song's rings, as on the shelf. */
  song: SongTrackRelease | null;
}) {
  const version = detail?.versions.find((v) => v.version === newest?.currentVersion) ?? null;
  const { music, pending } = useCoverMusic(
    version ? { sketchId: version.sketchId, sketchVersion: version.sketchVersion } : null,
    newest?.flavour ?? null,
  );
  return (
    <div className="relative mx-auto w-full max-w-[30rem]">
      <Vinyl
        spinning={spinning}
        label={
          song ? (
            <SongReleaseCover unitId={song.unitId} releaseId={song.releaseId} size="fill" />
          ) : newest ? (
            <AlbumCover
              seed={newest.coverSeed}
              title={newest.title}
              music={music}
              flavour={newest.flavour}
              loading={!detailError && (pending || !detail)}
              size={96}
              className="size-full"
              plain
            />
          ) : null
        }
      />
      {/* A song's cover has the rounded corners of its wood (8 of 64 units): the shadow follows them. */}
      <div
        className={clsx(
          "relative aspect-square w-[68%]",
          !newest ? "oak-starter-sleeve rounded-[2px]" : "shadow-overlay",
          newest && (song ? "rounded-[12.5%]" : "rounded-card"),
        )}
      >
        {!newest ? (
          <img
            alt=""
            width={1254}
            height={1254}
            src={firstPressing}
            className="size-full rounded-[inherit]"
          />
        ) : song ? (
          <SongReleaseCover
            unitId={song.unitId}
            releaseId={song.releaseId}
            size="fill"
            label={`The cover of “${newest.title}”, one ring per saved take`}
          />
        ) : (
          <AlbumCover
            seed={newest.coverSeed}
            title={newest.title}
            music={music}
            flavour={newest.flavour}
            loading={!detailError && (pending || !detail)}
            size={300}
            className="size-full"
          />
        )}
      </div>
    </div>
  );
}

function FirstTrack({
  c0,
  shelved,
  song,
}: {
  c0: { status: string; lockedReason: string | null } | undefined;
  shelved: boolean;
  /**
   * The unit song to speak of beside C0, so neither is "first" (`firstTrackSong`: a song ready to release before one
   * still growing), with where it stands.
   */
  song: { song: { title: string; unitId: UnitId; releasable: boolean }; stage: SongStage } | null;
}) {
  const open = shelved || (c0 && c0.status !== "locked");
  const released = shelved || c0?.status === "released";
  return (
    <div className="mt-4 max-w-[50ch] wrap-anywhere" data-testid="album-empty">
      <h2 className="text-h2">{shelved ? "Your intro is on the Shelf" : "Side A, track 1 is waiting"}</h2>
      <p className="mt-2 leading-relaxed text-text-2">
        {shelved ? (
          "You’ve finished C0 Intro. Put it on the album from the Shelf below whenever you’re ready."
        ) : released ? (
          "You’ve finished C0 Intro. Return to it when you’re ready to release a new version."
        ) : (
          <>
            For <strong className="font-medium text-text">C0 Intro</strong>, write four to eight bars of drums
            and finish with a fill. Release it and your music becomes the cover, one ring per bar.
          </>
        )}
      </p>
      <p className="mt-2 text-text-2">
        To record a sketch now, open it in{" "}
        <Link to="/studio" className="text-link">
          Studio
        </Link>{" "}
        and choose All tools → Make a B-side.
      </p>
      {song && (
        <p className="mt-2 text-text-2" data-testid="album-empty-song" data-stage={song.stage}>
          {song.stage === "ready" || song.stage === "off-album" ? (
            <>
              Your song{" "}
              <Link
                to="/song/$unitId"
                params={{ unitId: song.song.unitId }}
                className="text-link underline-offset-2 hover:underline"
              >
                “{song.song.title}”
              </Link>{" "}
              {song.stage === "ready"
                ? "is ready to release from its page."
                : song.song.releasable
                  ? "is off the album. Release it again from its page."
                  : "is off the album. You can still hear earlier releases on its page."}
            </>
          ) : (
            <>Your song “{song.song.title}” joins the album too, once you finish its unit and release it.</>
          )}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        {open ? (
          <Link to="/capstone/$id" params={{ id: "C0" }} className={buttonClass("primary", "lg")}>
            {released || c0?.status === "in_progress" ? "Back to C0 Intro" : "Start C0 Intro"}
          </Link>
        ) : (
          <>
            <span className="inline-flex items-center gap-2 text-sm text-text-2">
              <Lock aria-hidden className="size-4 shrink-0" />
              {c0?.lockedReason ?? "It opens after the Unit 1 checkpoint."}
            </span>
            <Link to="/oak" search={{ view: "course" }} className={buttonClass("primary", "lg")}>
              View course <ArrowRight aria-hidden className="size-4" />
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

function Tracklist({
  side,
  detailOf,
  detailErrorOf,
  liveCuts,
  playing,
  onPlay,
}: {
  side: SideView;
  detailOf: ReadonlyMap<string, AlbumTrackDetail>;
  detailErrorOf: ReadonlySet<string>;
  liveCuts: ReadonlyMap<string, NonNullable<Playing["live"]>>;
  playing: Playing | null;
  onPlay(p: Playing | null): void;
}) {
  const [expanded, setExpanded] = useState(false);
  // Only fold the locked tail. Always keep releases, work in progress and the next open piece in order.
  const last = side.slots.findLastIndex(
    (slot) => slot.kind === "track" || (slot.status !== "locked" && slot.status !== "unknown"),
  );
  const preview = Math.max(3, last + 1);
  const canFold = side.slots.length > preview + 1;
  const slots = canFold && !expanded ? side.slots.slice(0, preview) : side.slots;
  return (
    <section aria-labelledby={`side-${side.side}`} data-side={side.side}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border pb-3">
        <h2 id={`side-${side.side}`} className="font-display text-h2">
          {side.title}
        </h2>
        <span className="text-sm text-text-3">{side.sub}</span>
        {canFold && (
          <Button
            variant="ghost"
            className="ml-auto"
            aria-controls={`tracks-${side.side}`}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show fewer" : `All ${side.slots.length} tracks`}
            <ChevronDown aria-hidden className={clsx("size-4", expanded && "rotate-180")} />
          </Button>
        )}
      </div>
      <ol id={`tracks-${side.side}`}>
        {slots.map((slot) => (
          <SlotRow
            key={slot.kind === "track" ? slot.track.id : slot.capstone.id}
            slot={slot}
            live={slot.kind === "track" ? liveCuts.get(slot.track.id) : undefined}
            detail={slot.kind === "track" ? detailOf.get(slot.track.id) : undefined}
            detailError={slot.kind === "track" ? detailErrorOf.has(slot.track.id) : false}
            playing={playing}
            onPlay={onPlay}
          />
        ))}
      </ol>
    </section>
  );
}

function SlotRow({
  slot,
  live,
  detail,
  detailError = false,
  playing,
  onPlay,
}: {
  slot: Slot;
  live: Playing["live"];
  detail: AlbumTrackDetail | undefined;
  detailError?: boolean;
  playing: Playing | null;
  onPlay(p: Playing | null): void;
}) {
  const [open, setOpen] = useState(false);
  if (slot.kind === "empty") {
    const s = slot;
    // Both deleting a recording and shelving it preserve a capstone's completion.
    const where =
      s.status === "open"
        ? "Open now"
        : s.status === "in_progress"
          ? `In progress · ${s.sessionsDone} of ${s.sessionsTotal} sessions`
          : s.shelved
            ? "On the Shelf"
            : s.status === "released"
              ? "Completed · off the album"
              : (s.lockedReason ?? "Opens later in the course");
    const reachable = s.status === "open" || s.status === "in_progress";
    return (
      <li className="flex items-center gap-4 border-b border-border/60 py-4" data-slot={s.capstone.id}>
        <span className="w-6 shrink-0 text-center font-mono text-sm text-text-3">
          {String(s.no).padStart(2, "0")}
        </span>
        <div className="grid min-w-0 flex-1 items-baseline gap-x-4 gap-y-1 @[41rem]:grid-cols-[minmax(14rem,36%)_1fr]">
          <p className="font-medium wrap-anywhere">{s.capstone.title}</p>
          <p className={clsx("text-sm", reachable ? "font-medium text-accent" : "text-text-2")}>{where}</p>
          {reachable && (
            <Link
              to="/capstone/$id"
              params={{ id: s.capstone.id }}
              className={buttonClass(
                "secondary",
                "sm",
                "justify-self-start @[15rem]:col-start-2 @[15rem]:row-span-2 @[15rem]:row-start-1 @[15rem]:self-center @[41rem]:col-start-3 @[41rem]:row-span-1",
              )}
            >
              {s.status === "in_progress" ? "Continue" : "Start"}
            </Link>
          )}
        </div>
      </li>
    );
  }
  const t = slot.track;
  const v = detail?.versions.find((x) => x.version === t.currentVersion) ?? null;
  const liner = versionLinerNoteState(v?.linerNotesMd ?? "", v?.review ?? null, v?.includeReviewNote);
  const { text: displayText, additional: theory } = displayLiner(liner.own, v?.theoryTags ?? []);
  const text = alignLinerDuration(displayText, v?.durationS);
  const isPlaying = playing?.trackId === t.id;
  const metaLine = trackMetaLine([
    v &&
      !v.hasAudio &&
      (live
        ? "Plays from code"
        : v.takes?.some((x) => x.missing)
          ? "Recording unavailable"
          : "No recording yet"),
    t.flavour ? (FLAVOUR_LABEL[t.flavour] ?? t.flavour) : null,
    t.currentVersion > 1 ? `v${t.currentVersion}` : null,
  ]);
  return (
    <li className="border-b border-border/60" data-track={t.id}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
        <span className="w-6 shrink-0 text-center font-mono text-sm text-text-3">
          {String(slot.no).padStart(2, "0")}
        </span>
        <TrackThumb track={t} version={v} detailError={detailError} />
        <div className="min-w-0 flex-[1_1_10rem] wrap-anywhere">
          <Link to="/album/$trackId" params={{ trackId: t.id }} className="font-medium hover:underline">
            {t.title}
          </Link>
          {(metaLine || theory.length > 0) && (
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-text-2">
              {metaLine && <span>{metaLine}</span>}
              {theory.slice(0, 3).map((tag) => (
                <Chip
                  key={tag}
                  className="h-auto min-h-5 max-w-full whitespace-normal py-0.5 text-[0.75rem] leading-snug"
                >
                  {tag}
                </Chip>
              ))}
            </p>
          )}
        </div>
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2 @max-[13rem]:[&>:is(a,button)]:px-1.5">
          <span className="hidden w-14 text-right text-sm text-text-3 tabular-nums @[34rem]:block">
            {v?.durationS ? trackDuration(v.durationS) : ""}
          </span>
          {v && (v.hasAudio || live || t.walkthroughId) ? (
            <Button
              size="sm"
              variant={isPlaying ? "primary" : "secondary"}
              title={live ? "Play the released code" : undefined}
              aria-label={isPlaying ? `Stop ${t.title}` : `Play ${t.title}`}
              icon={
                isPlaying ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />
              }
              onClick={() =>
                onPlay(
                  isPlaying
                    ? null
                    : { trackId: t.id, version: v.version, title: t.title, ...(live ? { live } : {}) },
                )
              }
            />
          ) : (
            <Link to="/album/$trackId" params={{ trackId: t.id }} className={buttonClass("secondary", "sm")}>
              Open track
            </Link>
          )}
          {v?.hasAudio ? (
            <a
              href={albumAudioUrl(t.id, v.version)}
              download={audioFileName(t.title, v.version, v.audioMime)}
              aria-label="Download the recording"
              title="Download the recording"
              className={buttonClass("ghost", "sm")}
            >
              <Download aria-hidden className="size-4" />
            </a>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={open}
            aria-controls={`liner-${t.id}`}
            onClick={() => setOpen((o) => !o)}
            icon={
              <ChevronDown
                aria-hidden
                className={clsx(
                  "size-4 transition-transform @max-[13rem]:hidden reduced:transition-none",
                  open && "rotate-180",
                )}
              />
            }
          >
            Liner notes
          </Button>
        </div>
      </div>
      {open && (
        <div
          id={`liner-${t.id}`}
          className="mb-4 max-w-[70ch] rounded-card bg-surface-2/60 p-4 text-sm wrap-anywhere @[34rem]:ml-28"
        >
          {v ? (
            <>
              {text || !liner.showNote ? (
                <LinerNotes text={text} attribution={v.attribution} />
              ) : v.attribution ? (
                <p className="text-text-3">{v.attribution}</p>
              ) : null}
              {liner.showNote && liner.note && (
                <p className={clsx(text && "mt-2", "text-text-2")} data-testid="claude-liner-note">
                  <span className="text-text-3">Listening note: </span>“{liner.note}”
                </p>
              )}
              {theory.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5" data-testid="liner-theory">
                  <span className="text-text-3">
                    {text.includes("Theory used: ") ? "Other details" : "Theory used"}
                  </span>
                  {theory.map((tag) => (
                    <Chip
                      key={tag}
                      className="h-auto min-h-5 max-w-full whitespace-normal py-0.5 text-[0.75rem] leading-snug"
                    >
                      {tag}
                    </Chip>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-text-3">Loading…</p>
          )}
        </div>
      )}
    </li>
  );
}

function TrackThumb({
  track,
  version,
  detailError = false,
}: {
  track: AlbumTrack;
  version: AlbumTrackDetail["versions"][number] | null;
  detailError?: boolean;
}) {
  const { music, pending } = useCoverMusic(
    version ? { sketchId: version.sketchId, sketchVersion: version.sketchVersion } : null,
    track.flavour,
  );
  return (
    <AlbumCover
      seed={track.coverSeed}
      title={track.title}
      music={music}
      flavour={track.flavour}
      loading={!detailError && (pending || !version)}
      size={56}
      plain
    />
  );
}

/** Liner notes are short markdown: paragraphs, "- " lists and `code`. Rendered as text, never as HTML. */
export function LinerNotes({ text, attribution }: { text: string; attribution?: string | null }) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim());
  return (
    <div className="flex flex-col gap-2 leading-relaxed" data-testid="liner-notes">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => l.startsWith("- ")))
          return (
            <ul key={i} className="list-disc pl-5">
              {lines.map((l, j) => (
                <li key={j}>
                  <InlineCodeText text={l.slice(2)} />
                </li>
              ))}
            </ul>
          );
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && (
                  <>
                    {"\n"}
                    <br />
                  </>
                )}
                <InlineCodeText text={l} />
              </Fragment>
            ))}
          </p>
        );
      })}
      {attribution && <p className="text-text-3">{attribution}</p>}
      {blocks.length === 0 && <p className="text-text-3">No liner notes for this version.</p>}
    </div>
  );
}
