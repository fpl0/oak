// `/album/$trackId?v=` (ux §5.3): the cover (360) and liner notes on the left; the recording, the live code, the
// version timeline with A/B and the revision path on the right. Each version has its own cover.

import type {
  AlbumTrackDetail,
  AlbumTrackVersion,
  CapstoneReview,
  MeterId,
  SketchDetail,
  UnitSongSummary,
} from "@oak/api";
import { CapstoneReviewSchema, OakApiError } from "@oak/api";
import { editorId } from "@oak/strudel";
import { Link, useNavigate } from "@tanstack/react-router";
import { clsx } from "clsx";
import {
  Archive,
  Check,
  Code2,
  Download,
  MessageSquareText,
  Mic2,
  Pencil,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCapstoneContent } from "../capstone/content.ts";
import { recordPerformance } from "../capstone/engine.ts";
import { versionBandOf } from "../capstone/export.ts";
import { PIECE_DOES_NOT_RUN } from "../capstone/record.ts";
import { WorkbenchServicesLoader } from "../capstone/WorkbenchServicesLoader.tsx";
import { ProjectStep } from "../goals/GoalGlance.tsx";
import { FLAVOUR_LABEL, formatDate } from "../lib/format.ts";
import { countedMeter } from "../lib/meter.ts";
import { usePageTitle } from "../lib/nav.ts";
import { pickupStart } from "../lib/pickup.ts";
import {
  albumAudioUrl,
  albumTakeUrl,
  useAlbumAddTake,
  useAlbumAttachReview,
  useAlbumChooseTake,
  useAlbumDeleteTrack,
  useAlbumPatchVersion,
  useAlbumPutAudio,
  useAlbumTrack,
  useCourseProgress,
  useTutorReviews,
} from "../lib/queries.ts";
import { albumTakeSeconds } from "../lib/recording-time.ts";
import {
  askReview,
  clearSubject,
  openTutor,
  setSubject,
  showBars,
  useReviewBlock,
  useTutorContext,
  useTutorName,
} from "../tutor/context.ts";
import { ReviewPrivacy } from "../tutor/ReviewPrivacy.tsx";
import { useSubjectHarmony } from "../tutor/use-subject-harmony.ts";
import { AlbumCover } from "../ui/AlbumCover.tsx";
import { Button, buttonClass } from "../ui/kit/Button.tsx";
import { Card, Chip, Page, Skeleton } from "../ui/kit/basics.tsx";
import { Callout } from "../ui/kit/Controls.tsx";
import { Switch } from "../ui/kit/Field.tsx";
import { ErrorState } from "../ui/kit/QueryState.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import type { WorkbenchModel } from "../workbench/model.ts";
import { useWorkbenchServices } from "../workbench/services.tsx";
import { Workbench } from "../workbench/Workbench.tsx";
import { releaseTags } from "./model.ts";
import "../workbench/index.ts";
import { walkthroughs } from "../../../content/walkthroughs/index.ts";
import { sideLabel } from "../capstone/Ceremony.tsx";
import { LINER_MAX_WORDS, wordCount } from "../capstone/liner.ts";
import { displayLiner, linerTags } from "../capstone/liner-theory.ts";
import { ReviewCard } from "../capstone/ReviewCard.tsx";
import { useTryRevision } from "../capstone/revision.ts";
import { useContent } from "../lib/content.ts";
import { onAudioStop } from "../lib/oak.ts";
import { ReleasePlayButton } from "../song/AlbumSongs.tsx";
import { useUnitSongs } from "../song/hooks.ts";
import { SongReleaseCover, useSongSnapshot } from "../song/SongCover.tsx";
import {
  mixCountLine,
  snapshotBand,
  songReleaseOfVersion,
  songTracksOf,
  styleName,
} from "../song/surfaces-model.ts";
import { BsidePreview } from "../studio/BsidePreview.tsx";
import { performanceLabel } from "../studio/b-side.ts";
import { savedScore } from "../studio/compare-passage.ts";
import { bandReached } from "../studio/model.ts";
import { StudioFinalListen } from "../studio/StudioFinalListen.tsx";
import { walkthroughFilesMessage } from "../walkthrough/album-render.ts";
import { WORDS as WALKTHROUGH_WORDS } from "../walkthrough/compare.ts";
import { useWalkthroughs } from "../walkthrough/queries.ts";
import { getWalkthroughPrelude, useWalkthroughScope } from "../walkthrough/use-scope.ts";
import { LinerNotes } from "./AlbumPage.tsx";
import { claimAlbumAudio } from "./audio-claim.ts";
import { ExportButton } from "./ExportButton.tsx";
import {
  alignLinerDuration,
  audioFileName,
  changeSummary,
  currentTakeOf,
  takeFileName,
  takesOf,
  trackDuration,
  versionLinerNoteState,
} from "./model.ts";
import { useCoverMusic } from "./music.ts";
import { announcePlacement, SHELF_COPY } from "./ShelfDrawer.tsx";
import { pauseOtherAudio } from "./SideARecord.tsx";
import { useAlbumPatchTrack } from "./shelf-queries.ts";
import { WalkthroughTrackPlayer } from "./WalkthroughTrackPlayer.tsx";

export function TrackPage({ trackId, v }: { trackId: string; v: number | undefined }) {
  const track = useAlbumTrack(trackId);
  const songList = useUnitSongs();
  const songs = songList.data?.items;
  const version =
    track.data?.versions.find((x) => x.version === (v ?? track.data?.currentVersion)) ??
    track.data?.versions.at(-1);
  const songRelease = version ? songReleaseOfVersion(songs, trackId, version.version) : null;
  usePageTitle(songRelease?.title ?? track.data?.title ?? "Track");
  if (track.isError)
    return (
      <Page>
        <ErrorState error={track.error} onRetry={() => void track.refetch()} />
      </Page>
    );
  // B-sides and unit songs share a side. Wait for the release list before opening a single sketch.
  const needsSongs = track.data?.side === "Bside" && !songs;
  if (needsSongs && songList.isError)
    return (
      <Page>
        <ErrorState error={songList.error} onRetry={() => void songList.refetch()} />
      </Page>
    );
  if (!track.data || needsSongs)
    return (
      <Page>
        <div
          className="grid gap-8 lg:grid-cols-[360px_1fr]"
          role="status"
          aria-busy="true"
          aria-label="Loading the track"
        >
          <Skeleton className="aspect-square w-full" />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-10 w-72" />
            <Skeleton className="mt-4 h-12 w-full" />
          </div>
        </div>
      </Page>
    );
  if (!version)
    return (
      <Page>
        <Card className="mx-auto flex max-w-md flex-col items-start gap-3 p-6" data-testid="track-empty">
          <h1 className="font-display text-h2">{track.data.title}</h1>
          <p className="text-sm text-text-2">This track has no released versions yet.</p>
          <Link to="/album" className={buttonClass("secondary", "sm")}>
            Back to the album
          </Link>
        </Card>
      </Page>
    );
  return (
    <Track
      key={`${track.data.id}:${version.version}`}
      t={track.data}
      version={version}
      songs={songs}
      songRelease={songRelease}
    />
  );
}

function Track({
  t,
  version,
  songs,
  songRelease,
}: {
  t: AlbumTrackDetail;
  version: AlbumTrackVersion;
  songs: readonly UnitSongSummary[] | undefined;
  songRelease: ReturnType<typeof songReleaseOfVersion>;
}) {
  const navigate = useNavigate();
  const del = useAlbumDeleteTrack();
  const shelfPatch = useAlbumPatchTrack();
  // The track follows the newest release. Each earlier version keeps its own title, style and mix.
  const title = songRelease?.title ?? t.title;
  const flavour = songRelease?.flavour ?? t.flavour;
  const snapshot = useSongSnapshot(songRelease).data;
  // Use only this release's grid. The current song may have gained or replaced parts since then.
  const mix = snapshot && !snapshot.reviewBeforeRun ? mixCountLine(snapshotBand(snapshot)) : null;
  // A song's newest sketch alone is neither its cover analysis nor its code. It may have been deleted.
  const { music, pending, version: source, sketch } = useCoverMusic(songRelease ? null : version, flavour);
  const code = source?.code ?? null;
  const review = parseReview(version.review);
  const [codeOpen, setCodeOpen] = useState(false);
  const tryRevision = useTryRevision();
  const thread = { subjectKind: "track" as const, subjectId: t.id };
  const versionNo = version.version;
  // The track is a unit song's (any of its versions is a release): it is named as the unit's song, not as a B-side.
  const songTrack = songTracksOf(songs).get(t.id) ?? null;
  const bside = t.side === "Bside" && !!songs && !songTrack;
  // The chosen release points to an immutable sketch version, even when the
  // learner has since replaced the opening bar or changed the meter.
  const pad = source?.meter && !source.band?.song ? pickupStart(source.meter, source.analysis?.pickup) : 0;
  const content = useContent();
  const unitTitle = songTrack
    ? (content.data?.syllabus?.units.find((u) => u.id === songTrack.unitId)?.title ?? null)
    : null;

  // The tutor's subject is this version: a review asked here is about it and is kept with it (contracts §10.6).
  useEffect(() => {
    setSubject({
      thread,
      title,
      tutorOpen: true,
      ...(code ? { code } : {}),
      albumTrackId: t.id,
      albumVersion: versionNo,
    });
    return () => clearSubject(thread);
  }, [t.id, title, code, versionNo]);
  const onModel = useSubjectHarmony(thread);

  // A bar link opens the code (roll and staff) and lights those bars there once the Workbench has read the piece.
  const pendingBars = useRef<[number, number] | null>(null);
  const modelReady = useRef(false);
  const barTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (barTimer.current !== null) clearTimeout(barTimer.current);
    },
    [],
  );
  const onBars = (from: number, to: number) => {
    if (codeOpen && modelReady.current) {
      showBars(thread, from, to);
      return;
    }
    pendingBars.current = [from, to];
    setCodeOpen(true);
  };
  const onLiveModel = (m: Parameters<typeof onModel>[0]) => {
    onModel(m);
    modelReady.current = true;
    const p = pendingBars.current;
    if (!p) return;
    pendingBars.current = null;
    // The roll and the staff draw on the next frame; the highlight then has notes to light.
    if (barTimer.current !== null) clearTimeout(barTimer.current);
    barTimer.current = setTimeout(() => {
      barTimer.current = null;
      showBars(thread, p[0], p[1]);
    }, 50);
  };

  const tags = linerTags(releaseTags(version.theoryTags, source?.analysis));
  return (
    <Page>
      <div className="grid gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          {songRelease ? (
            <SongReleaseCover
              unitId={songRelease.unitId}
              releaseId={songRelease.releaseId}
              size={360}
              label={`The cover of “${title}”, one ring per saved take`}
            />
          ) : (
            <AlbumCover
              seed={t.coverSeed}
              title={t.title}
              music={music}
              flavour={flavour}
              loading={pending}
              size={360}
            />
          )}
          {tags.length > 0 && (
            <ul aria-label="Theory used" className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <li key={tag} className="min-w-0">
                  <Chip className="h-auto min-h-6 max-w-full whitespace-normal py-1 leading-snug">{tag}</Chip>
                </li>
              ))}
            </ul>
          )}
          <LinerCard track={t} version={version} review={review} />
          {mix && (
            <p className="text-sm text-text-2" data-testid="release-mix-count">
              {mix}
            </p>
          )}
          <ReviewPanel
            track={t}
            version={version}
            review={review}
            code={code}
            onBars={onBars}
            tryPending={tryRevision.pending}
            onTry={(i) => {
              const rev = review?.revisions[i];
              if (rev && code)
                void tryRevision.open({
                  trackTitle: t.title,
                  code,
                  meter: source?.meter ?? null,
                  rev,
                });
            }}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <header>
            <p className="text-sm text-text-3" data-testid="track-eyebrow">
              {t.shelved
                ? "On the Shelf"
                : songTrack
                  ? `Song${unitTitle ? ` · ${unitTitle}` : ""}`
                  : `${sideLabel(t.side)} · track ${t.trackNo}`}
            </p>
            <h1 className="font-display text-h1">{title}</h1>
            {t.shelved && (
              <p className="mt-2 text-sm text-text-2" data-testid="track-shelf-state">
                This track is off the album. All versions and recordings are saved.
                {t.capstoneId && " Your project still counts as finished."} Choose “Put it on the album” to
                add it
                {t.side === "Bside" ? " as a B-side." : ` to Side ${t.side}.`}
              </p>
            )}
            {bside && source?.meter && music && (
              <p className="mt-1 text-sm text-text-2">
                {performanceLabel(source.meter, music.bars, music.bpm, source.analysis?.countGrouping, pad)}
              </p>
            )}
            <p className="mt-2 flex flex-wrap items-center gap-2">
              {flavour && <Chip>{songTrack ? styleName(flavour) : (FLAVOUR_LABEL[flavour] ?? flavour)}</Chip>}
              <Chip tone={version.version === t.currentVersion ? "accent" : "neutral"}>
                Version {version.version}
                {version.version === t.currentVersion ? " · current" : ` of ${t.versions.length}`}
              </Chip>
              {version.tutorAssisted && <Chip tone="amber">tutor-assisted</Chip>}
              <span className="text-sm text-text-3">{formatDate(version.createdAt, true)}</span>
            </p>
          </header>

          {bside && t.sketchId === version.sketchId && (
            <ProjectStep page="track" sketchId={version.sketchId} />
          )}

          <section aria-labelledby="trk-listen" className="flex flex-col gap-2">
            <h2 id="trk-listen" className="text-h3">
              Listen
            </h2>
            {songRelease && (
              <div className="flex flex-wrap items-center gap-3" data-testid="track-song-release">
                <ReleasePlayButton
                  unitId={songRelease.unitId}
                  release={songRelease.releaseId}
                  label={`Play version ${version.version} as released`}
                />
                <p className="min-w-0 flex-1 text-text-2">
                  This is the mix you released. Later takes stay in the song until you release it again.
                </p>
                <Link
                  to="/song/$unitId"
                  params={{ unitId: songRelease.unitId }}
                  className={buttonClass("ghost", "sm")}
                >
                  Open the song
                </Link>
              </div>
            )}
            {t.walkthroughId && (
              <WalkthroughTrackPlayer
                key={`${t.id}:${version.version}`}
                trackId={t.id}
                version={version.version}
                walkthroughId={t.walkthroughId ?? null}
              />
            )}
            {(version.hasAudio || version.takes?.some((x) => x.missing)) && (
              <Listen key={`${t.id}-${version.version}`} track={t} version={version} />
            )}
            {version.hasAudio || songRelease || t.walkthroughId ? null : bside &&
              music &&
              source &&
              !source.band?.song &&
              !source.flags.reviewBeforeRun ? (
              <BsidePreview
                key={`preview-${t.id}-${version.version}`}
                title={t.title}
                code={source.code}
                bars={music.bars}
                meter={source.meter ?? "4/4"}
                grouping={source.analysis?.countGrouping}
                defaultBpm={music.bpm ?? source.bpm ?? 90}
                pickupStart={pad}
                band={source.band}
                keySpec={source.key}
              />
            ) : version.takes?.some((x) => x.missing) ? null : (
              <p className="text-text-2">
                {!pending && music === null && code !== null && !source?.flags.reviewBeforeRun
                  ? "No recording of this version, and its code no longer runs (below)."
                  : "No recording of this version yet. Open the code below to play it live and record it."}
              </p>
            )}
            {bside && !version.hasAudio && !codeOpen && !source?.flags.reviewBeforeRun && (
              <p className="text-sm text-text-2">
                Your B-side plays from its saved code. To keep a take, open the live player below and choose
                Record this version.
              </p>
            )}
            {bside &&
              !t.capstoneId &&
              sketch.data &&
              music &&
              source &&
              !source.band?.song &&
              !source.flags.reviewBeforeRun && (
                <StudioFinalListen
                  key={`listen-${t.id}-${source.version}`}
                  sketch={sketch.data}
                  score={savedScore(source, music.bars)}
                  released={source.version}
                />
              )}
            {(songRelease || (source && !source.flags.reviewBeforeRun)) && (
              <ExportButton
                trackId={t.id}
                version={version.version}
                capstoneId={t.capstoneId}
                song={songRelease !== null}
                pickupStart={pad}
                walkthroughId={t.walkthroughId ?? null}
              />
            )}
          </section>

          {/* A song version's code is the whole song (Oak's and every take): the song page shows it, not one take. */}
          {!songRelease && (
            <CodeSection
              track={t}
              version={version}
              code={code}
              pending={pending}
              sketch={sketch.data}
              open={codeOpen}
              onOpen={() => setCodeOpen(true)}
              onModel={onLiveModel}
            />
          )}

          <Versions
            track={t}
            selected={version.version}
            sketch={sketch.data}
            songOf={(n) => songReleaseOfVersion(songs, t.id, n)}
          />

          <section
            aria-labelledby="trk-next"
            className="flex flex-wrap items-center gap-2 border-t border-border pt-5"
          >
            <h2 id="trk-next" className="sr-only">
              Revise
            </h2>
            {t.capstoneId ? (
              <Link to="/capstone/$id" params={{ id: t.capstoneId }} className={buttonClass("primary")}>
                <Pencil aria-hidden className="size-4" /> Revise and release version {t.versions.length + 1}
              </Link>
            ) : songTrack ? null : t.sketchId ? (
              <Link
                to="/studio/$sketchId"
                params={{ sketchId: t.sketchId }}
                state={(prior) => (prior.projectGoal ? { projectGoal: prior.projectGoal } : {})}
                className={buttonClass("secondary")}
              >
                {sketch.data?.archived ? "Open archived sketch" : "Open the sketch"}
              </Link>
            ) : null}
            {/* Oak 2.0 W4 F6: the Shelf keeps a finished piece off the album; every version stays. */}
            {songTrack ? null : (
              <Button
                variant="ghost"
                icon={<Archive aria-hidden className="size-4" />}
                loading={shelfPatch.isPending}
                disabled={del.isPending}
                onClick={async () => {
                  try {
                    const moved = await shelfPatch.mutateAsync({
                      params: { id: t.id },
                      body: { shelved: !t.shelved },
                    });
                    announcePlacement(moved);
                  } catch (e) {
                    toast.error(SHELF_COPY.failed, e instanceof Error ? e.message : undefined);
                  }
                }}
                data-testid="track-shelf"
              >
                {t.shelved ? SHELF_COPY.toAlbum : SHELF_COPY.toShelf}
              </Button>
            )}
            <Button
              variant="ghost"
              icon={<Trash2 aria-hidden className="size-4" />}
              disabled={shelfPatch.isPending}
              loading={del.isPending}
              onClick={async () => {
                try {
                  const versions = `${t.versions.length} ${t.versions.length === 1 ? "version" : "versions"}`;
                  const question = songTrack
                    ? `Remove “${t.title}” and its ${versions} from the album? You can still hear each release on the song page. This permanently removes the album versions and their liner notes.`
                    : `Delete “${t.title}” from the ${t.shelved ? "Shelf" : "album"}? This permanently deletes its ${versions}, recordings and liner notes. This cannot be undone.`;
                  const r = await del.mutateAsync({
                    target: t.id,
                    question,
                    input: { params: { id: t.id } },
                  });
                  if (r) void navigate({ to: "/album" });
                } catch (e) {
                  toast.error("Couldn't remove the track", e instanceof Error ? e.message : undefined);
                }
              }}
            >
              {songTrack ? "Remove from album" : "Delete track permanently"}
            </Button>
          </section>
        </div>
      </div>
    </Page>
  );
}

/**
 * The recording of a version and its takes (d20): the chosen take plays by default; an older one can be heard,
 * chosen again and downloaded. Nothing is ever deleted here.
 */
function Listen({ track, version }: { track: AlbumTrackDetail; version: AlbumTrackVersion }) {
  const choose = useAlbumChooseTake();
  const takes = takesOf(version);
  const current = currentTakeOf(version);
  const [heard, setHeard] = useState<number | null>(null);
  const take = heard !== null && takes.some((x) => x.take === heard && !x.missing) ? heard : current;
  const playable = take !== current || version.hasAudio;
  const audio = useRef<HTMLAudioElement | null>(null);
  const autoplay = useRef(false);
  const releaseClaim = useRef<(() => void) | null>(null);
  const claimedEl = useRef<HTMLAudioElement | null>(null);
  const pendingStop = useRef<(() => void) | null>(null);
  const several = takes.length > 1;
  const mime = takes.find((x) => x.take === take)?.audioMime ?? version.audioMime;
  // The current take is the plain URL (what the album and an export use); another take is asked for by number.
  const src =
    take === null || take === current
      ? albumAudioUrl(track.id, version.version)
      : albumTakeUrl(track.id, version.version, take);
  const clearPendingStop = () => {
    pendingStop.current?.();
    pendingStop.current = null;
  };
  const release = () => {
    clearPendingStop();
    releaseClaim.current?.();
    releaseClaim.current = null;
    claimedEl.current = null;
  };
  const stop = () => {
    autoplay.current = false;
    release();
    audio.current?.pause();
  };
  const label = several && take !== null ? `${track.title} · take ${take}` : track.title;
  const claim = (el: HTMLAudioElement) => {
    release();
    claimedEl.current = el;
    releaseClaim.current = claimAlbumAudio(`album:track:${track.id}`, label, stop);
  };
  const startPlay = (el: HTMLAudioElement) => {
    release();
    pauseOtherAudio(el);
    claim(el);
    void el.play().catch(() => {
      if (claimedEl.current === el) release();
    });
  };
  const audioRef = useCallback((el: HTMLAudioElement | null) => {
    if (!el && audio.current) {
      audio.current.pause();
      if (claimedEl.current === audio.current) {
        pendingStop.current?.();
        pendingStop.current = null;
        releaseClaim.current?.();
        releaseClaim.current = null;
        claimedEl.current = null;
      }
    }
    audio.current = el;
  }, []);
  useEffect(
    () => () => {
      autoplay.current = false;
      clearPendingStop();
      releaseClaim.current?.();
      releaseClaim.current = null;
      claimedEl.current = null;
      audio.current?.pause();
    },
    [],
  );
  return (
    <>
      {!version.hasAudio && (
        <p className="text-text-2">
          This recording is unavailable on this device. A backup with audio may contain it.
        </p>
      )}
      {playable && (
        <>
          {/* biome-ignore lint/a11y/useMediaCaption: an instrumental recording of the learner's own piece. */}
          <audio
            ref={audioRef}
            // A take recorded or chosen a moment ago is another file at the same address.
            key={`${src}#${take ?? 0}#${takes.length}`}
            controls
            preload="metadata"
            src={src}
            className="w-full"
            data-testid="track-audio"
            data-take={take ?? ""}
            onCanPlay={(e) => {
              if (!autoplay.current) return;
              autoplay.current = false;
              clearPendingStop();
              startPlay(e.currentTarget);
            }}
            onPlay={(e) => {
              if (claimedEl.current !== e.currentTarget) {
                pauseOtherAudio(e.currentTarget);
                claim(e.currentTarget);
              }
            }}
            onPause={(e) => {
              if (claimedEl.current === e.currentTarget) release();
            }}
            onEnded={(e) => {
              if (claimedEl.current === e.currentTarget) release();
            }}
          />
          <a
            href={src}
            download={
              take === null
                ? audioFileName(track.title, version.version, mime)
                : takeFileName(track.title, version.version, take, mime, takes.length)
            }
            className={buttonClass("ghost", "sm", "self-start")}
            data-testid="download-audio"
          >
            <Download aria-hidden className="size-4" /> Download {several ? `take ${take}` : "the recording"}
          </a>
        </>
      )}
      {several && (
        <div className="flex flex-col gap-1" data-testid="takes">
          <h3 className="font-sans text-sm font-semibold text-text-2">
            Takes of version {version.version}{" "}
            {!takes.some((x) => x.missing) && (
              <span className="font-normal text-text-3">· every take is kept</span>
            )}
          </h3>
          <ol className="flex flex-col gap-1">
            {[...takes].reverse().map((x) => {
              const isCurrent = x.take === current;
              const isHeard = x.take === take;
              return (
                <li
                  key={x.take}
                  data-take={x.take}
                  data-current={isCurrent ? "true" : "false"}
                  className={clsx(
                    "flex flex-wrap items-center gap-2 rounded-control border px-2.5 py-1.5 text-sm",
                    isCurrent ? "border-accent/50 bg-lane-in" : "border-border",
                  )}
                >
                  <span className="font-medium">Take {x.take}</span>
                  <span className="text-text-2 tabular-nums">
                    {formatDate(x.recordedAt, true)}
                    {x.durationS ? ` · ${trackDuration(x.durationS)}` : ""}
                  </span>
                  {x.missing && <span className="text-text-2">Audio unavailable</span>}
                  {!x.missing && isCurrent && (
                    <Chip tone="accent">
                      <Check aria-hidden className="size-3.5" />{" "}
                      {track.shelved || version.version !== track.currentVersion
                        ? "plays by default"
                        : "plays on the album"}
                    </Chip>
                  )}
                  {!x.missing && (
                    <span className="ml-auto flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-pressed={isHeard}
                        icon={<Play aria-hidden className="size-3.5" />}
                        onClick={() => {
                          if (isHeard) {
                            autoplay.current = false;
                            if (audio.current) startPlay(audio.current);
                          } else {
                            release();
                            pauseOtherAudio(null);
                            autoplay.current = true;
                            const abort = new AbortController();
                            const off = onAudioStop(abort, () => {
                              autoplay.current = false;
                              pendingStop.current = null;
                            });
                            pendingStop.current = () => {
                              off();
                              abort.abort();
                            };
                            setHeard(x.take);
                          }
                        }}
                        data-testid="hear-take"
                      >
                        Hear it
                      </Button>
                      {!isCurrent && (
                        <Button
                          size="sm"
                          loading={choose.isPending && choose.variables?.body.take === x.take}
                          onClick={() =>
                            choose
                              .mutateAsync({
                                params: { id: track.id, v: String(version.version) },
                                body: { take: x.take },
                              })
                              .then(
                                () =>
                                  toast.success(
                                    `Take ${x.take} now plays by default for version ${version.version}.`,
                                  ),
                                (e: unknown) =>
                                  toast.error(
                                    "The take wasn't changed",
                                    e instanceof Error ? e.message : undefined,
                                  ),
                              )
                          }
                          data-testid="use-take"
                        >
                          Use this take
                        </Button>
                      )}
                      <a
                        href={albumTakeUrl(track.id, version.version, x.take)}
                        download={takeFileName(
                          track.title,
                          version.version,
                          x.take,
                          x.audioMime,
                          takes.length,
                        )}
                        aria-label={`Download take ${x.take}`}
                        title={`Download take ${x.take}`}
                        className={buttonClass("ghost", "sm")}
                      >
                        <Download aria-hidden className="size-4" />
                      </a>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </>
  );
}

function parseReview(raw: unknown): CapstoneReview | null {
  const r = CapstoneReviewSchema.safeParse(raw);
  return r.success ? r.data : null;
}

const notBuilt = (e: unknown) => e instanceof OakApiError && e.code === "not_implemented";

/**
 * The version's liner notes (ux §5.3): written from the music at release, editable here (≤ 60 words is the
 * guide), and Claude's liner note shown only when the learner chooses it for this version (contracts §10.6).
 */
export function LinerCard({
  track,
  version,
  review,
}: {
  track: AlbumTrackDetail;
  version: AlbumTrackVersion;
  review: CapstoneReview | null;
}) {
  const patch = useAlbumPatchVersion();
  const { note, inNotes, own, showNote } = versionLinerNoteState(
    version.linerNotesMd,
    review,
    version.includeReviewNote,
  );
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(own);
  const [include, setInclude] = useState<boolean>(showNote);
  useEffect(() => {
    setText(own);
    setEditing(false);
  }, [version.version]);
  useEffect(() => {
    setInclude(showNote);
  }, [showNote]);
  const words = wordCount(text);
  const save = async (body: { linerNotesMd?: string; includeReviewNote?: boolean }) => {
    try {
      await patch.mutateAsync({ params: { id: track.id, v: String(version.version) }, body });
      return true;
    } catch (e) {
      toast.error(
        notBuilt(e) ? "Editing liner notes is not built yet" : "Couldn't save the liner notes",
        notBuilt(e) ? "The notes stay as they were released." : e instanceof Error ? e.message : undefined,
      );
      return false;
    }
  };
  return (
    <Card className="p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-h3">Liner notes</h2>
        {!editing && (
          <Button
            size="sm"
            variant="ghost"
            icon={<Pencil aria-hidden className="size-3.5" />}
            onClick={() => {
              setText(own);
              setEditing(true);
            }}
          >
            Edit
          </Button>
        )}
      </div>
      {editing ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const body: { linerNotesMd: string; includeReviewNote?: boolean } = {
              linerNotesMd: text.trim(),
              ...(inNotes && version.includeReviewNote !== include ? { includeReviewNote: include } : {}),
            };
            if (await save(body)) setEditing(false);
          }}
        >
          <label htmlFor="liner-edit" className="sr-only">
            Liner notes for version {version.version}
          </label>
          <textarea
            id="liner-edit"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={7}
            maxLength={4000}
            className="rounded-control border border-border bg-surface p-2 text-sm leading-relaxed"
            data-testid="liner-edit"
          />
          <p
            className={clsx("text-sm", words > LINER_MAX_WORDS ? "text-accent-2" : "text-text-3")}
            aria-live="polite"
          >
            {words} words
            {words > LINER_MAX_WORDS ? `; liner notes read best at ${LINER_MAX_WORDS} or fewer` : ""}
          </p>
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="primary" loading={patch.isPending}>
              Save notes
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setText(own);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <LinerNotes
          text={alignLinerDuration(displayLiner(own, version.theoryTags).text, version.durationS)}
          attribution={version.attribution}
        />
      )}
      {note && include && (
        <p className="mt-2 text-text-2" data-testid="claude-liner-note">
          <span className="text-text-3">Listening note: </span>“{note}”
        </p>
      )}
      {note && (
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
          <label htmlFor="liner-claude" className="text-text-2">
            Show the tutor's liner note on this version
          </label>
          <Switch
            id="liner-claude"
            checked={include}
            onChange={async (v: boolean) => {
              setInclude(v);
              const body: { linerNotesMd?: string; includeReviewNote: boolean } = {
                includeReviewNote: v,
                ...(!v && inNotes ? { linerNotesMd: own } : {}),
              };
              if (!(await save(body))) setInclude(!v);
            }}
          />
        </div>
      )}
    </Card>
  );
}

/**
 * Tutor review of this version (contracts §10.6), beside the piece: bar links light the roll and the staff,
 * "Try the revision" opens a copy. A version without one can take the capstone's latest unattached review, or
 * ask for one.
 */
function ReviewPanel({
  track,
  version,
  review,
  code,
  onBars,
  onTry,
  tryPending,
}: {
  track: AlbumTrackDetail;
  version: AlbumTrackVersion;
  review: CapstoneReview | null;
  code: string | null;
  onBars(from: number, to: number): void;
  onTry(i: number): void;
  tryPending: boolean;
}) {
  const tutor = useTutorName();
  const ready = useTutorContext((s) => s.availability === "ready");
  const thread = { subjectKind: "capstone" as const, subjectId: track.capstoneId ?? "" };
  const hidden = useReviewBlock(thread, track.id);
  const reviews = useTutorReviews(
    track.capstoneId && !review ? { subjectKind: "capstone", subjectId: track.capstoneId } : null,
  );
  const attach = useAlbumAttachReview();
  const candidate =
    (reviews.data?.items ?? []).find(
      (r) => r.kind === "capstone" && r.track === null && r.at >= version.createdAt,
    ) ?? null;
  if (review)
    return (
      <Card className="p-4" data-testid="track-review">
        <h2 className="mb-2 text-h3">Tutor review</h2>
        <ReviewCard
          review={review}
          onBars={onBars}
          {...(code ? { onTry } : {})}
          tryPending={tryPending}
          headingLevel={3}
          showLinerNote={false}
        />
        <p className="mt-2 text-sm text-text-3">
          “Try the revision” opens a copy in the Studio; this version stays as it is.
        </p>
      </Card>
    );
  if (!track.capstoneId || (!ready && !candidate)) return null;
  return (
    <Card className="flex flex-col gap-2 p-4 text-sm" data-testid="track-review">
      <h2 className="text-h3">Tutor review</h2>
      {candidate && candidate.kind === "capstone" ? (
        <>
          <p className="text-text-2">
            The tutor reviewed this piece after version {version.version} was released. Keep that review with
            this version?
          </p>
          <Button
            size="sm"
            variant="secondary"
            loading={attach.isPending}
            onClick={async () => {
              try {
                await attach.mutateAsync({
                  params: { id: track.id, v: String(version.version) },
                  body: {
                    conversationId: candidate.conversationId,
                    review: candidate.review,
                    includeReviewNote: version.includeReviewNote ?? false,
                  },
                });
                toast.success(`The review is kept with version ${version.version}`);
              } catch (e) {
                toast.error("The review wasn't attached", e instanceof Error ? e.message : undefined);
              }
            }}
            data-testid="attach-review"
          >
            Keep it with version {version.version}
          </Button>
        </>
      ) : (
        <>
          <p className="text-text-2">
            No review of this version yet. A review names what works, one revision to try and one question to
            listen for. It never affects pass or fail.
          </p>
          <ReviewPrivacy thread={thread} albumId={track.id} />
          <Button
            size="sm"
            icon={<MessageSquareText aria-hidden className="size-4" />}
            disabled={!code || !!hidden}
            onClick={() => {
              if (!code || !track.capstoneId) return;
              const r = askReview({
                capstoneId: track.capstoneId,
                title: track.title,
                code,
                albumTrackId: track.id,
                albumVersion: version.version,
                released: true,
              });
              if (!r.ok) openTutor();
            }}
            data-testid="track-request-review"
          >
            Ask {tutor} to review it
          </Button>
        </>
      )}
    </Card>
  );
}

function CodeSection({
  track,
  version,
  code,
  pending,
  sketch,
  open,
  onOpen,
  onModel,
}: {
  track: AlbumTrackDetail;
  version: AlbumTrackVersion;
  code: string | null;
  pending: boolean;
  sketch: SketchDetail | undefined;
  open: boolean;
  onOpen(): void;
  onModel(m: WorkbenchModel): void;
}) {
  const sv = sketch?.versions.find((s) => s.version === version.sketchVersion);
  const reviewFirst = sv?.flags.reviewBeforeRun === true;
  return (
    <section aria-labelledby="trk-code" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 id="trk-code" className="text-h3">
          The code
        </h2>
        {!open && (
          <Button icon={<Code2 aria-hidden className="size-4" />} disabled={!code} onClick={onOpen}>
            {reviewFirst ? "Review the code" : "Play it live or record"}
          </Button>
        )}
      </div>
      {!open &&
        (code ? (
          reviewFirst ? (
            <p className="text-sm text-text-2">
              This version came from a backup. Choose “Review the code” to read it before running it.
            </p>
          ) : (
            <pre
              className="max-h-60 overflow-auto rounded-control border border-border bg-surface-2 p-3 font-mono text-sm leading-relaxed text-text"
              data-testid="track-code-preview"
            >
              {code}
            </pre>
          )
        ) : pending ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <p className="text-sm text-text-3">The saved code for this version is not available.</p>
        ))}
      {open && code && sv && (
        <WorkbenchServicesLoader label="Loading the code">
          {reviewFirst ? (
            <Callout tone="attention" title="Review before running">
              {track.capstoneId
                ? "This version came from a backup. Read the code first, then release it again from the capstone."
                : "This version came from a backup. Open the sketch in Studio to review it before running it."}
              <pre className="mt-2 max-h-60 overflow-auto rounded-control bg-surface-2 p-2 font-mono text-sm">
                {code}
              </pre>
            </Callout>
          ) : (
            <VersionLiveCode
              key={`${track.id}-${version.version}`}
              track={track}
              version={version}
              code={code}
              meter={sv.meter ?? "4/4"}
              onModel={onModel}
            />
          )}
        </WorkbenchServicesLoader>
      )}
    </section>
  );
}

/** A released version whose code no longer evaluates: what stays, and what to do. */
const BROKEN_VERSION_TEXT =
  "Its code stops at the error shown below, so it can't be played or recorded here. The cover, the liner notes and any recording stay as they are. To hear it again, use Revise: fix the code and release a new version.";

interface LiveCodeProps {
  track: AlbumTrackDetail;
  version: AlbumTrackVersion;
  code: string;
  meter: MeterId;
  onModel(m: WorkbenchModel): void;
  prelude?: string;
  extraNames?: string[];
}

function VersionLiveCode(props: LiveCodeProps) {
  return props.track.walkthroughId ? (
    <WalkthroughLiveCode {...props} walkthroughId={props.track.walkthroughId} />
  ) : (
    <LiveCode {...props} />
  );
}

function WalkthroughLiveCode({ walkthroughId, ...props }: LiveCodeProps & { walkthroughId: string }) {
  const list = useWalkthroughs();
  const def = walkthroughs.find((w) => w.id === walkthroughId);
  const status = list.data?.find((w) => w.id === walkthroughId);
  const scope = useWalkthroughScope(status?.fetched && def ? def : null);
  if (list.isPending) return <p role="status">{WALKTHROUGH_WORDS.loading}</p>;
  if (list.isError) return <p role="alert">{WALKTHROUGH_WORDS.loadError}</p>;
  if (!def || !status?.fetched) return <p role="alert">{walkthroughFilesMessage(walkthroughId)}</p>;
  if (scope !== "ready")
    return (
      <p role="status">
        {scope === "loading"
          ? WALKTHROUGH_WORDS.readying
          : `${scope.error} ${walkthroughFilesMessage(walkthroughId)}`}
      </p>
    );
  const prelude = getWalkthroughPrelude(def);
  return (
    <LiveCode
      {...props}
      extraNames={def.helper?.names ?? []}
      {...(prelude === undefined ? {} : { prelude })}
    />
  );
}

function LiveCode({ track, version, code, meter, onModel, prelude, extraNames }: LiveCodeProps) {
  const { oak } = useWorkbenchServices();
  const put = useAlbumPutAudio();
  const addTake = useAlbumAddTake();
  const {
    music,
    pending,
    version: source,
  } = useCoverMusic(
    { sketchId: version.sketchId, sketchVersion: version.sketchVersion },
    track.flavour,
    prelude,
  );
  const guide = useMemo(
    () => countedMeter(meter, source?.analysis?.countGrouping),
    [meter, source?.analysis?.countGrouping],
  );
  // The Band the version was released with plays here too (contracts §5.10 rule 5: the album records the Band unless
  // muted), built as Export builds it: another take of a Band-backed version is the same music, never the learner's
  // parts alone. A take waits until the Band is known.
  const content = useCapstoneContent();
  const progress = useCourseProgress();
  const band = content.data
    ? versionBandOf(version.band, music?.key ?? null, {
        bands: content.data.bands,
        capstone: content.data.capstones.find((c) => c.id === track.capstoneId) ?? null,
        reached: bandReached(progress.data),
      })
    : null;
  const bandPending = version.band != null && content.isPending;
  // The piece's length comes from its analysis: a take started before it is known would be cut at 4 bars. Code that
  // no longer evaluates (a function Oak no longer has) cannot be played or recorded here, only revised.
  const broken = !pending && music === null;
  const [recording, setRecording] = useState(false);
  const slug = `track-${track.id}-v${version.version}`;
  const bars = music?.bars ?? 4;
  const pad = source?.meter && !source.band?.song ? pickupStart(source.meter, source.analysis?.pickup) : 0;
  const t0 = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!recording) return;
    t0.current = performance.now();
    const id = setInterval(() => setElapsed((performance.now() - t0.current) / 1000), 250);
    return () => clearInterval(id);
  }, [recording]);
  // Stop, or leaving the page mid-take, cancels the recorder: nothing is uploaded after the learner has gone.
  const take = useRef<AbortController | null>(null);
  const live = useRef({ recording: false, stopped: false, gone: false });
  useEffect(() => {
    const l = live.current;
    l.gone = false;
    return () => {
      l.gone = true;
      if (l.recording) {
        l.stopped = true;
        take.current?.abort();
      }
    };
  }, [oak]);
  const stop = () => {
    live.current.stopped = true;
    take.current?.abort();
  };
  // d20: a version that has a recording gets another take; the earlier ones stay and can be chosen again.
  const record = async (another: boolean) => {
    const h = oak.editors.get(editorId(slug));
    if (!h || pending || bandPending || broken) return;
    setRecording(true);
    live.current.recording = true;
    live.current.stopped = false;
    try {
      const controller = new AbortController();
      take.current = controller;
      const rec = await recordPerformance(oak, h, bars, controller.signal);
      if (live.current.gone) return;
      const input = {
        params: { id: track.id, v: String(version.version) },
        query: { durationS: String(Math.round(rec.durationS * 10) / 10) },
        body: rec.blob,
        contentType: rec.mime.split(";")[0],
      } as never;
      if (another) {
        try {
          await addTake.mutateAsync(input);
        } catch (e) {
          // A server without takes (a typed 501) could only replace the recording: nothing is replaced unasked.
          if (!notBuilt(e)) throw e;
          toast.error(
            "This take wasn't saved",
            "Keeping several takes is not built on this server yet. The earlier recording is untouched.",
          );
          return;
        }
      } else await put.mutateAsync(input);
      toast.success(
        another
          ? `Another take of version ${version.version} recorded. The earlier ones are kept.`
          : `Version ${version.version} recorded`,
      );
    } catch (e) {
      if (live.current.gone) return;
      if (live.current.stopped) toast.info("Recording stopped. Nothing was saved.");
      else if (e instanceof Error && e.message === PIECE_DOES_NOT_RUN)
        toast.error("This version doesn't run", BROKEN_VERSION_TEXT);
      else toast.error("The recording didn't work", e instanceof Error ? e.message : undefined);
    } finally {
      live.current.recording = false;
      take.current = null;
      if (!live.current.gone) setRecording(false);
    }
  };
  const expected = music?.bpm ? albumTakeSeconds(bars - pad, music.bpm, meter) : null;
  return (
    <div className="flex flex-col gap-2">
      {broken ? (
        <div data-testid="version-broken">
          <Callout tone="attention" title="This version doesn't run in Oak today">
            {BROKEN_VERSION_TEXT}
          </Callout>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2">
          <Button
            size="sm"
            icon={<Mic2 aria-hidden className="size-4" />}
            loading={recording}
            disabled={pending || bandPending || broken}
            title={
              pending || bandPending
                ? "Reading the piece…"
                : broken
                  ? "This version's code doesn't run"
                  : undefined
            }
            onClick={() => void record(version.hasAudio)}
            data-testid="record-version"
            className={clsx(!version.hasAudio && "border-accent")}
          >
            {version.hasAudio ? "Record another take" : "Record this version"}
          </Button>
          {recording && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Square aria-hidden className="size-4" />}
              onClick={stop}
              data-testid="stop-recording"
            >
              Stop
            </Button>
          )}
        </span>
        <p className="text-sm text-text-2" aria-live="polite">
          {recording
            ? `Recording ${trackDuration(elapsed)}${expected ? ` of ${trackDuration(expected)}` : ""}…`
            : "Records the whole track. The mic stays off."}
        </p>
      </div>
      <Workbench
        id={slug}
        code={code}
        variant="compact"
        readOnly
        pickup={pad ? (source?.analysis?.pickup ?? null) : null}
        countGuide={{ meter: guide }}
        lessonCtx={{
          key: music?.key ?? null,
          meter,
          defaultBpm: music?.bpm ?? source?.bpm ?? 100,
          loopBars: Math.max(1, Math.min(64, bars)),
          ...(pad && { pickupStart: pad }),
        }}
        {...(prelude === undefined ? {} : { prelude })}
        lint={{
          profile: "studio",
          unlocked: new Set(),
          allowPreview: true,
          meter,
          key: null,
          ...(extraNames === undefined ? {} : { extraNames }),
        }}
        views={["roll", "staff"]}
        band={band}
        onModel={onModel}
        tutorBars
      />

      {version.hasAudio && !recording && (
        <p className="text-sm text-text-3" data-testid="take-kept-note">
          A new take is added to this version. Every take is kept; you choose which one plays.
        </p>
      )}
    </div>
  );
}

function Versions({
  track,
  selected,
  sketch,
  songOf,
}: {
  track: AlbumTrackDetail;
  selected: number;
  sketch: SketchDetail | undefined;
  /** The song release an album version is, or `null` (it has no recording of its own: it plays its frozen song). */
  songOf(version: number): { unitId: string; releaseId: number } | null;
}) {
  const codeAt = (sv: number) => sketch?.versions.find((s) => s.version === sv)?.code ?? null;
  const ordered = [...track.versions].sort((a, b) => b.version - a.version);
  return (
    <section aria-labelledby="trk-versions" className="flex flex-col gap-3">
      <h2 id="trk-versions" className="text-h3">
        Versions
      </h2>
      <ol className="flex flex-col gap-1">
        {ordered.map((x) => {
          const prev = track.versions.find((p) => p.version === x.version - 1);
          const now = codeAt(x.sketchVersion);
          const song = songOf(x.version);
          // A song version's code is the whole song, not this one sketch: no line count for it.
          const summary =
            song || now === null ? "" : changeSummary(prev ? codeAt(prev.sketchVersion) : null, now);
          return (
            <li key={x.version}>
              <Link
                to="/album/$trackId"
                params={{ trackId: track.id }}
                search={{ v: x.version }}
                aria-current={x.version === selected ? "page" : undefined}
                className="flex items-center gap-3 rounded-card border border-transparent p-2 hover:bg-surface-2 aria-[current=page]:border-accent/50 aria-[current=page]:bg-lane-in"
              >
                {song ? (
                  <SongReleaseCover unitId={song.unitId} releaseId={song.releaseId} size={48} />
                ) : (
                  <VersionCover track={track} version={x} />
                )}
                <span className="min-w-0 flex-1">
                  <span className="font-medium">Version {x.version}</span>
                  {x.version === track.currentVersion && <span className="text-text-3"> · current</span>}
                  <span className="block text-sm text-text-2">
                    {formatDate(x.createdAt, true)}
                    {summary ? ` · ${summary}` : ""}
                    {x.durationS ? ` · ${trackDuration(x.durationS)}` : ""}
                    {x.hasAudio || song
                      ? ""
                      : x.takes?.some((t) => t.missing)
                        ? " · audio unavailable"
                        : " · not recorded"}
                    {takesOf(x).length > 1 ? ` · ${takesOf(x).length} takes` : ""}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <Compare track={track} selected={selected} />
    </section>
  );
}

function VersionCover({ track, version }: { track: AlbumTrackDetail; version: AlbumTrackVersion }) {
  const { music, pending } = useCoverMusic(
    { sketchId: version.sketchId, sketchVersion: version.sketchVersion },
    track.flavour,
  );
  return (
    <AlbumCover
      seed={track.coverSeed}
      title={`${track.title} v${version.version}`}
      music={music}
      flavour={track.flavour}
      loading={pending}
      size={48}
      plain
    />
  );
}

/** A/B between two recorded versions: switching keeps the position, so the change is heard in place. */
export function Compare({ track, selected }: { track: AlbumTrackDetail; selected: number }) {
  const recorded = track.versions.filter((x) => x.hasAudio).sort((a, b) => b.version - a.version);
  const a = recorded.find((x) => x.version === selected) ?? recorded[0];
  const b = recorded.find((x) => x.version !== a?.version);
  const refA = useRef<HTMLAudioElement>(null);
  const refB = useRef<HTMLAudioElement>(null);
  const refs = { A: refA, B: refB };
  const [side, setSide] = useState<"A" | "B">("A");
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const pending = useRef<(() => void) | null>(null);
  const activeEl = useRef<HTMLAudioElement | null>(null);
  const releaseClaim = useRef<(() => void) | null>(null);
  const aVersion = a?.version;
  const bVersion = b?.version;
  const release = () => {
    releaseClaim.current?.();
    releaseClaim.current = null;
  };
  const stop = () => {
    activeEl.current = null;
    pending.current?.();
    pending.current = null;
    release();
    refA.current?.pause();
    refB.current?.pause();
    playingRef.current = false;
    setPlaying(false);
  };
  useEffect(() => {
    if (track.id === "" && aVersion === undefined && bVersion === undefined) return;
    const elA = refA.current;
    const elB = refB.current;
    playingRef.current = false;
    setPlaying(false);
    return () => {
      activeEl.current = null;
      pending.current?.();
      pending.current = null;
      releaseClaim.current?.();
      releaseClaim.current = null;
      elA?.pause();
      elB?.pause();
      playingRef.current = false;
    };
  }, [track.id, aVersion, bVersion]);
  if (!a || !b) return null;
  const el = (s: "A" | "B") => refs[s].current;
  const switchTo = (s: "A" | "B") => {
    const from = el(side);
    const to = el(s);
    if (!to) return;
    pending.current?.();
    pending.current = null;
    if (from && from !== to) {
      const fromTime = from.currentTime;
      if (playingRef.current) {
        activeEl.current = to;
        from.pause();
      }
      const apply = () => {
        pending.current = null;
        to.currentTime = Math.min(fromTime, Number.isFinite(to.duration) ? to.duration : fromTime);
        if (playingRef.current) {
          const ver = (s === "A" ? a : b).version;
          release();
          pauseOtherAudio(to);
          activeEl.current = to;
          const claim = claimAlbumAudio(`album:compare:${track.id}`, `${track.title} · ${s} (v${ver})`, stop);
          releaseClaim.current = claim;
          void to.play().catch(() => {
            if (releaseClaim.current === claim) stop();
          });
        }
      };
      if (to.readyState >= 1) apply();
      else {
        const cleanup = () => {
          to.removeEventListener("loadedmetadata", onLoaded);
          to.removeEventListener("error", onError);
        };
        const onLoaded = () => {
          cleanup();
          apply();
        };
        const onError = () => {
          cleanup();
          pending.current = null;
          stop();
        };
        to.addEventListener("loadedmetadata", onLoaded, { once: true });
        to.addEventListener("error", onError, { once: true });
        pending.current = cleanup;
        to.load();
      }
    }
    setSide(s);
  };
  const toggle = () => {
    const cur = el(side);
    if (!cur) return;
    if (playingRef.current) {
      stop();
    } else {
      const ver = (side === "A" ? a : b).version;
      release();
      pauseOtherAudio(cur);
      activeEl.current = cur;
      playingRef.current = true;
      const claim = claimAlbumAudio(`album:compare:${track.id}`, `${track.title} · ${side} (v${ver})`, stop);
      releaseClaim.current = claim;
      void cur.play().then(
        () => {
          if (releaseClaim.current === claim) setPlaying(true);
        },
        () => {
          if (releaseClaim.current === claim) stop();
        },
      );
    }
  };
  return (
    <fieldset
      className="flex flex-wrap items-center gap-2 rounded-card border border-border bg-surface p-3"
      aria-label="Compare two versions"
      onKeyDown={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.key === "a" || e.key === "A") switchTo("A");
        else if (e.key === "b" || e.key === "B") switchTo("B");
        else return;
        e.preventDefault();
      }}
    >
      <legend className="sr-only">Compare two versions</legend>
      <span className="mr-1 text-sm font-medium">Hear the difference</span>
      <Button size="sm" variant={playing ? "primary" : "secondary"} onClick={toggle}>
        {playing ? "Pause" : "Play"}
      </Button>
      {(["A", "B"] as const).map((s) => (
        <Button
          key={s}
          size="sm"
          variant="ghost"
          aria-pressed={side === s}
          onClick={() => switchTo(s)}
          className={clsx(side === s && "bg-surface-2 text-text")}
        >
          {s} · v{(s === "A" ? a : b).version}
        </Button>
      ))}
      <span className="text-sm text-text-3">A and B switch in place.</span>
      {(["A", "B"] as const).map((s) => (
        // biome-ignore lint/a11y/useMediaCaption: instrumental recordings of the learner's own piece.
        <audio
          key={s}
          ref={refs[s]}
          preload="none"
          src={albumAudioUrl(track.id, (s === "A" ? a : b).version)}
          onPause={(e) => {
            if (activeEl.current === e.currentTarget) stop();
          }}
          onEnded={(e) => {
            if (activeEl.current === e.currentTarget) stop();
          }}
          className="hidden"
        />
      ))}
    </fieldset>
  );
}
