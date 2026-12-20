// The album's Songs shelf (spec 2026-11-24 §5.5 "Album"): one tile per unit song the learner has started, with its
// cover (one ring per take in it), its title, open or released, and ▶. A released song plays its newest release
// exactly as it was frozen (`songs.snapshot`, spec §5.4: never the current content); an open song plays as it stands.
// The shelf is where every song lives on the album, open or released: a released song is not listed again under the
// B-sides (the album row of a song release is only its frozen copy, opened from here or from the song page).
import type { UnitId, UnitSongSummary } from "@oak/api";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { clsx } from "clsx";
import { Loader2, Play, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import { unitSongOfUnit } from "../../../content/unit-songs/index.ts";
import { apiQuery } from "../lib/queries.ts";
import { Chip } from "../ui/kit/basics.tsx";
import { useUnitSong, useUnitSongs } from "./hooks.ts";
import { nowId, releaseId } from "./ids.ts";
import { songBandOf } from "./model.ts";
import { type ReadSong, requestSong, stopSong, useSongPlay } from "./player.ts";
import { ringTonesOf, SongCover, useSongSnapshot } from "./SongCover.tsx";
import { stopName } from "./SongPlayButton.tsx";
import { newestRelease, SONG_STAGE_WORDS, snapshotBand, songStage, styleName } from "./surfaces-model.ts";

/**
 * ▶ for a release: reads its frozen song (`songs.snapshot`) on the first press, then plays it. The words say what it
 * plays.
 */
export function ReleasePlayButton({
  unitId,
  release,
  label,
  className,
}: {
  unitId: string;
  release: number;
  label: string;
  className?: string;
}) {
  const qc = useQueryClient();
  const play = useShelfPlay(releaseId(unitId, release), label, async () => {
    const snap = await qc.fetchQuery(
      apiQuery("songs.snapshot", { params: { unitId: unitId as UnitId, releaseId: String(release) } }),
    );
    return { band: snapshotBand(snap), title: snap.title };
  });
  return <RoundPlay {...play} className={className} />;
}

/** ▶ for an open song: reads the song with its takes on the first press, then plays it as it stands. */
function OpenSongPlayButton({ unitId, label }: { unitId: string; label: string }) {
  const qc = useQueryClient();
  const def = unitSongOfUnit(unitId as UnitId);
  const play = useShelfPlay(
    nowId(unitId),
    label,
    def
      ? async () => {
          const detail = await qc.fetchQuery(apiQuery("songs.get", { params: { unitId: unitId as UnitId } }));
          return { band: songBandOf(def, detail, { flavour: detail.flavour }), title: detail.title };
        }
      : null,
  );
  return <RoundPlay {...play} />;
}

function useShelfPlay(id: string, label: string, read: ReadSong | null) {
  const { loading, playing, error } = useSongPlay(id);
  const busy = playing || loading;
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), [id]);
  return {
    busy,
    loading,
    playing,
    error,
    label: busy ? stopName(label) : label,
    disabled: !read,
    onClick: () => {
      if (busy) stopSong(id);
      else if (read) cancel.current = requestSong(id, read);
    },
  };
}

function RoundPlay({
  busy,
  loading,
  playing,
  label,
  onClick,
  disabled,
  className,
  error = null,
}: {
  busy: boolean;
  loading: boolean;
  playing: boolean;
  label: string;
  onClick(): void;
  disabled?: boolean | undefined;
  className?: string | undefined;
  /** Why the last press did not play, said under the button (as `SongPlayButton` does). */
  error?: string | null;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        data-testid="song-shelf-play"
        data-state={playing ? "playing" : loading ? "loading" : "stopped"}
        className={clsx(
          "relative inline-flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors duration-150",
          "disabled:cursor-not-allowed disabled:opacity-50",
          busy
            ? "oak-song-breathe border-accent bg-lane-in text-accent"
            : "border-transparent bg-accent text-on-accent hover:bg-accent-hover",
          className,
        )}
      >
        {loading ? (
          <Loader2 aria-hidden className="size-4 animate-spin reduced:animate-none" />
        ) : playing ? (
          <Square aria-hidden className="size-3.5" fill="currentColor" />
        ) : (
          <Play aria-hidden className="size-4 translate-x-px" fill="currentColor" />
        )}
      </button>
      {error && (
        <span
          role="status"
          className="absolute top-full right-0 z-10 mt-1 w-max max-w-[14rem] text-right text-xs text-text-2"
          data-testid="song-shelf-play-error"
        >
          {error}
        </span>
      )}
    </span>
  );
}

/**
 * A song tile: the cover, the title (a link to the song's page), where it stands, ▶. The stage chip uses the song
 * page's words (`songStage`); a song ready for the album, or taken off it, links to its page, where Release is.
 */
function SongTile({ song }: { song: UnitSongSummary }) {
  const release = song.status === "released" ? newestRelease(song) : null;
  // Keep the title, style, lesson count and rings with the mix the play button actually plays.
  const snapshot = useSongSnapshot(release ? { unitId: song.unitId, releaseId: release.id } : null).data;
  const detail = useUnitSong(release ? null : song.unitId).data;
  const title = release?.title ?? song.title;
  const flavour = release?.flavour ?? song.flavour;
  const def = snapshot?.def ?? unitSongOfUnit(song.unitId);
  const takes = release ? snapshot?.takes : detail?.takes;
  const tones = def && takes ? ringTonesOf(def, takes) : [];
  const of = def?.plan.filter((p) => p.kind === "take").length ?? 0;
  const done = snapshot ? new Set(snapshot.takes.map((t) => t.lessonId)).size : song.lessonsCount;
  const stage = songStage(song, { done, of });
  return (
    <li
      className="flex flex-col gap-2.5 rounded-card border border-border bg-surface p-3 shadow-card"
      data-testid="song-shelf-tile"
      data-unit={song.unitId}
      data-status={song.status}
      data-stage={stage}
    >
      <Link
        to="/song/$unitId"
        params={{ unitId: song.unitId }}
        className="block overflow-hidden rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        aria-label={`Open “${title}”`}
      >
        <SongCover seed={song.unitId} flavour={flavour} tones={tones} size="fill" className="aspect-square" />
      </Link>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Link
            to="/song/$unitId"
            params={{ unitId: song.unitId }}
            title={title}
            className="line-clamp-2 font-display text-h3 leading-snug font-semibold break-words text-text hover:underline"
          >
            {title}
          </Link>
          {/* lessonsCount counts distinct lessons (a redone lesson adds a ring, not a lesson). */}
          <p className="text-sm text-text-3 tabular-nums">
            {styleName(flavour)} · {done} of {of} lessons saved
          </p>
        </div>
        {release ? (
          <ReleasePlayButton
            unitId={song.unitId}
            release={release.id}
            label={`Play “${release.title}” as released`}
          />
        ) : (
          <OpenSongPlayButton unitId={song.unitId} label={`Play “${song.title}” as it stands`} />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Chip
          tone={stage === "ready" || stage === "on-album" ? "accent" : "neutral"}
          data-testid="song-shelf-stage"
        >
          {SONG_STAGE_WORDS[stage]}
        </Chip>
        {stage === "on-album" && song.changedSinceRelease && (
          <Chip tone="amber">Changed since its release</Chip>
        )}
        {release?.albumTrackId && (
          <Link
            to="/album/$trackId"
            params={{ trackId: release.albumTrackId }}
            search={{ v: release.albumVersion }}
            className="inline-flex min-h-6 items-center text-sm text-link underline-offset-2 hover:underline"
            data-testid="song-shelf-version"
          >
            Album version {release.albumVersion}
          </Link>
        )}
        {song.releasable && (stage === "ready" || stage === "off-album") && (
          <Link
            to="/song/$unitId"
            params={{ unitId: song.unitId }}
            className="inline-flex min-h-6 items-center text-sm text-link underline-offset-2 hover:underline"
            aria-label={`${stage === "ready" ? "Release" : "Release again"} “${song.title}” on its page`}
            data-testid="song-shelf-release"
          >
            {stage === "ready" ? "Release it" : "Release again"}
          </Link>
        )}
      </div>
    </li>
  );
}

export function AlbumSongs() {
  const songs = useUnitSongs();
  const items = songs.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="album-songs" data-testid="album-songs">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border pb-2">
        <h2 id="album-songs" className="font-display text-h2">
          Songs
        </h2>
        <span className="text-sm text-text-3">
          One per unit. Each grows a ring every time a lesson's Make goes into it.
        </span>
      </div>
      <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {items.map((s) => (
          <SongTile key={s.unitId} song={s} />
        ))}
      </ul>
    </section>
  );
}

/** How many take lessons the unit's song has (0 when the unit has no song). */
export function takeStepsOf(unitId: UnitId): number {
  return unitSongOfUnit(unitId)?.plan.filter((p) => p.kind === "take").length ?? 0;
}
