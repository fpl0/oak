// The Coda's "Your song grew" (spec 2026-11-24 §5.5 "Coda"), in place of "Sketch saved" for a take lesson: the song's
// cover grows today's ring, the blocks today's Make took fill in bar by bar, and two buttons play the song before
// today and with today. When the song can go to the album, the Release card follows (`SongRelease`; also on the
// Coda of the day that completes the song's `releaseAfter`: a checkpoint, or a lesson, a side step included).
import type { LessonId, SongPartId, UnitId, UnitSongDef } from "@oak/api";
import type { SongBand } from "@oak/strudel/song-compose";
import { Link } from "@tanstack/react-router";
import { Disc3 } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { songStepOf, unitSongOfUnit } from "../../../content/unit-songs/index.ts";
import { idempotencyKey } from "../lib/idempotency.ts";
import { StudyLink } from "../listen/StudyRoom.tsx";
import { Button, buttonClass } from "../ui/kit/Button.tsx";
import { Card } from "../ui/kit/basics.tsx";
import {
  useIntroducedTerms,
  usePendingSongStyle,
  useReleaseSong,
  useSongAfterSave,
  useUnitSong,
} from "./hooks.ts";
import { beforeId, nowId, takeId } from "./ids.ts";
import { playableTakes, type SongView, type SongViewSection, songBandOf, songViewOf } from "./model.ts";
import { playSong, setSongLoop, useSongPlay } from "./player.ts";
import { ringTonesOf, SongCover } from "./SongCover.tsx";
import { SongGrid } from "./SongGrid.tsx";
import { SongPlayButton } from "./SongPlayButton.tsx";
import {
  andList,
  cellsHeldBy,
  changedSinceLine,
  detailBefore,
  detailUpTo,
  grewSentence,
  grewView,
  newestTakeOfLesson,
  releaseOffer,
  whereWords,
} from "./surfaces-model.ts";
import { listeningSections, takeParts } from "./take-parts.ts";

export function SongGrew({
  lessonId,
  song: given,
  fallback = null,
  sketchIds,
  release = null,
  pending,
}: {
  lessonId: string;
  song?: UnitSongDef;
  /** What to show when the lesson is not a take of a song, or its take is not in the song (the sketch card). */
  fallback?: ReactNode;
  /**
   * The sketches the session saved: today's take is the one made from one of them. A take of the lesson from an
   * earlier run never stands for today's (a redo whose take did not reach the song shows the sketch card instead).
   */
  sketchIds?: readonly string[];
  /**
   * The unit whose song this day lets the learner release (`songReleasedBy`): its Release card follows whatever this
   * shows, the sketch card too (a release point that is a side step, a take that did not reach the song).
   */
  release?: string | null;
  /** What holds the card's place while the song is read (default: `fallback`, as before). */
  pending?: ReactNode;
}) {
  const found = given
    ? { song: given, step: given.plan.find((p) => p.lesson === lessonId) ?? null }
    : songStepOf(lessonId as LessonId);
  const def = found?.song ?? null;
  const take = found?.step?.kind === "take";
  const { q, settling } = useSongAfterSave(def && take ? def.unit : null);
  const introduced = useIntroducedTerms();
  const releaseCard = (shown: string | null) =>
    release && release !== shown ? (
      <SongRelease unitId={release} {...(def && def.unit === release ? { song: def } : {})} />
    ) : null;
  if (!def || !take)
    return (
      <>
        {fallback}
        {releaseCard(null)}
      </>
    );
  const detail = q.data ?? null;
  if (!detail && q.isPending && pending !== undefined) return pending;
  const mine = newestTakeOfLesson(detail, lessonId, sketchIds);
  // The song in hand is from before today's save and the grown one is on its way: hold the card's place (or show
  // the plain fallback) instead of saying the Make has not reached the song.
  if (!mine && settling)
    return pending !== undefined ? (
      pending
    ) : (
      <>
        {fallback}
        {releaseCard(null)}
      </>
    );
  if (!detail || !mine)
    return (
      <>
        {fallback}
        {detail && detail.status !== "new" && (
          <p className="text-sm text-text-2" role="status" data-testid="coda-song-missing">
            Your sketch is saved separately. If it’s still missing from the song the next time you listen,
            repeat the lesson to add it.
          </p>
        )}
        {releaseCard(null)}
      </>
    );
  if (!playableTakes(detail).includes(mine))
    return (
      <>
        {fallback}
        <p className="text-sm text-text-2" role="status" data-testid="coda-song-review">
          This sketch needs review in Studio. Oak left it out of playback.{" "}
          <Link to="/studio/$sketchId" params={{ sketchId: mine.sketchId }} className="text-link">
            Review the code
          </Link>
        </p>
        <StudyLink lessonId={lessonId} />
        {releaseCard(null)}
      </>
    );
  // An old Coda compares the moments immediately before and after that save. A later
  // revision must not silently replace the take the learner came here to hear.
  const after = detailUpTo(detail, mine.id);
  const historical = detail.takes.at(-1)?.id !== mine.id;
  const view = songViewOf(def, after, introduced);
  const held = cellsHeldBy(def, after, mine.id);
  const { played, sounds } = takeParts(def, mine);
  // The grid says what the sentence says: a part the take holds but does not play is drawn resting, not as today's.
  const grown = grewView(view, held, played);
  const before = detailBefore(detail, mine.id);
  const sentence = grewSentence(view, held, played, sounds, historical);
  const heard = new Set(grown.view.cells.filter((c) => c.owner === "today").map((c) => c.section));
  const [first] = listeningSections(
    def,
    grown.view.today.filter((id) => heard.has(id)),
    mine.code,
  );
  return (
    <>
      <Card className="flex flex-col gap-4 p-5 animate-fade-in" data-testid="coda-song-grew">
        <div className="flex items-start gap-4">
          <SongCover
            seed={def.unit}
            flavour={view.flavour}
            tones={ringTonesOf(def, after.takes)}
            size={104}
            grow
            className="shrink-0 rounded-[10px] shadow-card"
            label={`The cover of “${view.title}”, ${after.takes.length} ${after.takes.length === 1 ? "ring" : "rings"}`}
          />
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-h2">
              {!held.length ? "Sketch saved" : historical ? "Your song at this save" : "Your song grew"}
            </h2>
            <p className="font-display text-lg leading-tight">{view.title}</p>
            <p className="text-text-2" data-testid="coda-song-sentence">
              {sentence ??
                "Your sections didn’t fit this part of the song. Your sketch plays on its own in Studio."}
            </p>
          </div>
        </div>
        {held.length > 0 && (
          <TakeComparison
            key={mine.id}
            initialSection={first && first !== view.sections[0]?.id ? first : null}
            today={grown.view}
            before={songViewOf(def, before, introduced)}
            sounds={played ? sounds : null}
            historical={historical}
            fresh={grown.fresh}
            beforeId={beforeId(def.unit, mine.id)}
            afterId={historical ? takeId(def.unit, mine.id) : nowId(def.unit)}
            beforeBand={songBandOf(def, before, { flavour: view.flavour })}
            afterBand={songBandOf(def, after, { flavour: view.flavour })}
          />
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <Link
            to="/song/$unitId"
            params={{ unitId: def.unit }}
            className="inline-flex min-h-6 items-center text-link underline-offset-2 hover:underline"
          >
            {historical ? "Open the latest version" : "Open the song"}
          </Link>
          <Link
            to="/studio/$sketchId"
            params={{ sketchId: mine.sketchId }}
            className="inline-flex min-h-6 items-center text-link underline-offset-2 hover:underline"
          >
            Open sketch in Studio
          </Link>
          <span className="text-xs text-text-2">This save is v{mine.sketchVersion} under Versions.</span>
          <StudyLink lessonId={lessonId} />
        </div>
      </Card>
      {/* Only the current arrangement can be released. Let it play here when the recap is older. */}
      <SongRelease unitId={def.unit} song={def} listen={historical} />
      {releaseCard(def.unit)}
    </>
  );
}

/** Give the two versions one listening task. Pull the row name from the grid itself so
 * the first lesson's clap and rim have a visible home even when the row says Snare. */
function comparisonCue(
  view: SongView,
  sounds: ReadonlyMap<SongPartId, readonly string[]> | null,
  section: SongViewSection | null,
): string {
  if (!sounds) return "";
  const saved = new Set(
    view.cells
      .filter((c) => c.owner === "today" && (!section || c.section === section.id))
      .map((c) => c.part),
  );
  const parts = view.parts.filter((p) => saved.has(p.id));
  // When a player sits out an earlier section of this take, listen for
  // their entrance in the selected section before following the main tune.
  if (section) {
    const arrival = parts.find((p) =>
      view.cells.some(
        (c) =>
          c.part === p.id &&
          c.rests &&
          view.sections.some((s) => s.id === c.section && s.today && s.startBar < section.startBar),
      ),
    );
    if (arrival) return `Follow the ${arrival.name} row. When do you hear that part come in?`;
  }
  const kit = parts.find((p) => sounds.has(p.id));
  if (kit)
    return `Follow the ${andList(sounds.get(kit.id) ?? [])} on the ${kit.name} row. Tap those hits back.`;
  const tune = parts.find((p) => p.role === "melody");
  if (tune) return `Follow the ${tune.name} row. Can you hum the first few notes of each version?`;
  if (parts.some((p) => p.role === "bass")) return "Tap the beat. Where does the bass come in against it?";
  if (parts.some((p) => p.role === "drums")) return "Tap the beat. Which hits fall between taps?";
  if (parts.length) return "Can you hum one note that fits both versions?";
  return "";
}

/** A chosen section stays looped when switching versions. Both start it at the same bar
 * so the learner can compare the entrance, even late in a long arrangement. */
function TakeComparison({
  initialSection,
  today,
  before,
  sounds,
  historical,
  fresh,
  beforeId,
  afterId,
  beforeBand,
  afterBand,
}: {
  initialSection: string | null;
  today: SongView;
  before: SongView;
  sounds: ReadonlyMap<SongPartId, readonly string[]> | null;
  historical: boolean;
  fresh: ReadonlySet<string>;
  beforeId: string;
  afterId: string;
  beforeBand: SongBand;
  afterBand: SongBand;
}) {
  const prior = useSongPlay(beforeId);
  const current = useSongPlay(afterId);
  // Start both comparisons where the learner's edit enters, even after a long intro.
  // Choosing the marked header again restores the unlooped song.
  const [loopId, setLoopId] = useState(initialSection);
  const loop = today.sections.find((s) => s.id === loopId) ?? null;
  const hearingBefore = prior.playing;
  const sectionName = loop ? whereWords(today, [loop]) : null;
  const loopOf = (s: SongViewSection | null) => (s ? { fromBar: s.startBar, bars: s.bars } : null);
  const options = { title: today.title, loop: loopOf(loop) };
  const select = (section: SongViewSection | null) => {
    setLoopId(section?.id ?? null);
    if (prior.playing || prior.loading) setSongLoop(beforeId, loopOf(section));
    else if (current.playing || current.loading) setSongLoop(afterId, loopOf(section));
    else if (section) void playSong(afterId, afterBand, { title: today.title, loop: loopOf(section) });
  };
  const playing = hearingBefore || current.playing;
  const range = sectionName ? `, looping ${sectionName}` : "";
  const then = historical ? "before this save" : "before today";
  const now = historical ? "after this save" : "with today's Make in it";
  const cue = comparisonCue(today, sounds, loop);
  return (
    <div
      className="flex flex-col gap-2"
      data-testid="coda-song-grid"
      data-showing={hearingBefore ? "before" : "now"}
    >
      <SongGrid
        view={hearingBefore ? before : today}
        {...(hearingBefore ? {} : { fresh })}
        follows={(id) => id === beforeId || id === afterId}
        todaySaved
        todayWord={historical ? "This save" : "Today"}
        legendReserve={hearingBefore ? today : before}
        loopSection={loop?.id ?? null}
        onLoop={select}
      />
      <p className="text-sm text-text-2" role="status" data-testid="coda-song-showing">
        {cue && <span className="text-text">{cue} </span>}
        {hearingBefore ? `Showing the song as it was ${then}. ` : ""}
        {sectionName
          ? `${playing ? "Looping" : "Both versions will loop"} ${sectionName}. Choose it again to play through.`
          : "Choose a section above to loop it in both versions."}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <SongPlayButton
          id={beforeId}
          band={beforeBand}
          label={historical ? "Before this save" : "Before today"}
          ariaLabel={`Play “${today.title}” as it was ${then}${range}`}
          options={options}
          size="sm"
          data-testid="coda-song-before"
        />
        <SongPlayButton
          id={afterId}
          band={afterBand}
          label={historical ? "After this save" : "With today"}
          ariaLabel={`Play “${today.title}” ${now}${range}`}
          options={options}
          variant="primary"
          size="sm"
          data-testid="coda-song-after"
        />
        {beforeBand.bpm !== afterBand.bpm && (
          <span className="text-xs text-text-2 tabular-nums" data-testid="coda-song-tempo">
            Tempo changed from {beforeBand.bpm} to {afterBand.bpm} BPM.
          </span>
        )}
      </div>
    </div>
  );
}

/** The unit whose song a lesson or checkpoint lets the learner release (its `releaseAfter`), or `null`. */
export function songReleasedBy(
  mapItemId: string | null | undefined,
  songs: readonly UnitSongDef[],
): string | null {
  if (!mapItemId) return null;
  return songs.find((s) => s.releaseAfter === mapItemId)?.unit ?? null;
}

/**
 * The Release card (spec §5.4, §5.5): shown when the song can go to the album (or go again after it changed). It
 * releases a frozen copy under the title in the field; later lessons still change the song, never the release. Once
 * released it stays as the confirmation ("… is on your album", with Open it on the album), its heading takes the focus
 * the Release button had, and it is announced. With `listen` (the Coda's checkpoint day, where nothing else plays the
 * song) it also plays the song as it is now and links to its page, so the learner hears what will be frozen first;
 * the song page and the "Your song grew" card above it have both already.
 */
export function SongRelease({
  unitId,
  song: given,
  listen = true,
}: {
  unitId: string;
  song?: UnitSongDef;
  listen?: boolean;
}) {
  const def = given ?? unitSongOfUnit(unitId as UnitId);
  const q = useUnitSong(def ? unitId : null);
  const release = useReleaseSong();
  const changingStyle = usePendingSongStyle(unitId);
  const [title, setTitle] = useState<string | null>(null);
  const [key, setKey] = useState(newReleaseKey);
  const [done, setDone] = useState<{ albumTrackId: string; title: string; releaseId: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fieldId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const detail = q.data ?? null;
  const offer = detail ? releaseOffer(detail) : null;
  // The song changed again after this visit's release (a style change on the song page): the confirmation gives way
  // to the "Release again" form. Only once the song read back names this release as its newest, so the moment between
  // the release and the read that follows it never clears the confirmation.
  const staleDone = done !== null && offer === "again" && detail?.releases.at(-1)?.id === done.releaseId;
  useEffect(() => {
    if (!staleDone) return;
    setDone(null);
    setTitle(null);
    setKey(newReleaseKey());
  }, [staleDone]);
  useEffect(() => {
    if (done) heading.current?.focus();
  }, [done]);
  if (!def || !detail) return null;
  if (!done && offer !== "release" && offer !== "again") return null;
  const name = title ?? detail.title;
  const go = async () => {
    setError(null);
    try {
      const out = await release.mutateAsync({
        params: { unitId: unitId as UnitId },
        body: { title: name.trim(), idempotencyKey: key },
      });
      const saved = out.song.releases.find((r) => r.id === out.releaseId);
      setDone({
        albumTrackId: out.albumTrackId,
        title: saved?.title ?? out.song.title,
        releaseId: out.releaseId,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The song was not released.");
    }
  };
  const changed = offer === "again" ? changedSinceLine(detail) : null;
  return (
    // A plain block, not the kit Card: Card's own border and surface would win over the accent ones (no class merge).
    <div
      className="flex flex-col gap-3 rounded-card border border-accent/50 bg-lane-in p-5 shadow-card animate-fade-in"
      data-testid="song-release"
      data-offer={done ? "done" : offer}
    >
      <div className="flex items-start gap-4">
        <SongCover
          seed={def.unit}
          flavour={detail.flavour}
          tones={ringTonesOf(def, detail.takes)}
          size={72}
          grow={done !== null}
          className="shrink-0 rounded-[8px]"
        />
        <div className="min-w-0" role={done ? "status" : undefined}>
          {done ? (
            <>
              <h2
                ref={heading}
                tabIndex={-1}
                className="text-h3 outline-none"
                data-testid="song-release-done"
              >
                “{done.title}” is on your album
              </h2>
              <p className="mt-0.5 text-sm text-text-2">
                A copy of the song as it is now. Lessons that change the song later leave this copy as it is.
              </p>
            </>
          ) : (
            <>
              <h2 className="text-h3">
                {offer === "again" ? "Your song changed" : "Your song is ready for the album"}
              </h2>
              <p className="mt-0.5 text-sm text-text-2" data-testid="song-release-why">
                {offer === "again"
                  ? `${changed ? `${changed} ` : ""}Release it again and the album gets this version beside the earlier one.`
                  : "Release it and a copy of the song as it is now joins your album. Later lessons can still change the song."}
              </p>
              {listen && (
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <SongPlayButton
                    id={nowId(def.unit)}
                    band={songBandOf(def, detail, { flavour: detail.flavour })}
                    label="Play it as it is now"
                    ariaLabel={`Play “${detail.title}” as it is now`}
                    options={{ title: detail.title }}
                    size="sm"
                    data-testid="song-release-play"
                  />
                  <Link
                    to="/song/$unitId"
                    params={{ unitId: def.unit }}
                    className="inline-flex min-h-6 items-center text-sm text-link underline-offset-2 hover:underline"
                  >
                    Open the song
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {done ? (
        <div className="flex flex-wrap gap-2">
          <Link
            to="/album/$trackId"
            params={{ trackId: done.albumTrackId }}
            className={buttonClass("primary", "sm")}
            data-testid="song-release-open"
          >
            Open it on the album
          </Link>
          {listen && (
            <Link to="/song/$unitId" params={{ unitId: def.unit }} className={buttonClass("secondary", "sm")}>
              Open the song
            </Link>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <label htmlFor={fieldId} className="flex min-w-[14rem] flex-1 flex-col gap-1">
            <span className="text-sm font-medium">Title on the album</span>
            <input
              id={fieldId}
              type="text"
              value={name}
              maxLength={60}
              readOnly={release.isPending}
              onChange={(e) => {
                if (release.isError) setKey(newReleaseKey());
                setTitle(e.target.value);
              }}
              className="h-8 rounded-control border border-control-border bg-control px-2.5"
            />
          </label>
          <Button
            variant="primary"
            icon={<Disc3 aria-hidden className="size-4" />}
            loading={release.isPending}
            disabled={!name.trim() || !!changingStyle}
            onClick={() => void go()}
            data-testid="song-release-go"
          >
            {offer === "again" ? "Release again" : "Release to the album"}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-issue">
          {error}
        </p>
      )}
    </div>
  );
}

/** A fresh key for one release (`[A-Za-z0-9_-]`, at most 64): a second press of the same release is the same one. */
const newReleaseKey = () => `song-release-${idempotencyKey()}`.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
