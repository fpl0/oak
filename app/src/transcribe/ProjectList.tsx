// Transcribe (contracts §11.9 naming; ux §9): the ladder (L1–L4 at the learner's level and realism, the next
// item, an offered level-up), the Transcription Gym's next session, the learner's own audio (drop or pick a
// file: checked and decoded here, stored by the local server, never sent anywhere), and every project.
import type { GymPlan, LadderSong, LadderState, Transcription } from "@oak/api";
import { AUDIO_UPLOAD_MAX_BYTES, OakApiError } from "@oak/api";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUp, AudioWaveform, Dumbbell, Lock, Repeat2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ProjectAction, useGoalAt } from "../goals/GoalGlance.tsx";
import { canUseStarterTune } from "../goals/model.ts";
import { isDesktopApp } from "../lib/app-update.ts";
import { formatDate, formatKey } from "../lib/format.ts";
import { getOak } from "../lib/oak.ts";
import {
  useAudioUpload,
  useCourseProgress,
  useGymPlan,
  useLadder,
  useLadderNext,
  useLadderSetLevel,
  useLadderSongs,
  useTranscriptionCreate,
  useTranscriptions,
} from "../lib/queries.ts";
import { MelodyLink } from "../listen/follow/MelodyLink.tsx";
import { TryMelody } from "../listen/StudyRoom.tsx";
import { currentSong } from "../session/gym-day.ts";
import { currentSessionId } from "../session/store.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card, Chip, PageHeader, Skeleton } from "../ui/kit/basics.tsx";
import { FileDropZone } from "../ui/kit/FileDropZone.tsx";
import { QueryView } from "../ui/kit/QueryState.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { FirstBar } from "./FirstBar.tsx";
import {
  cftNext,
  type GymSource,
  gymChoices,
  gymSources,
  gymStageLabel,
  localDay,
} from "./gym-after-core.ts";
import { logGymSource, readGymLog } from "./gym-log.ts";
import { AUDIO_ACCEPT, AUDIO_KINDS, fileProblem, titleOf } from "./import.ts";
import { type LadderLevel, LEVEL_TITLE, ladderSummary, realismWords, repertoireAt } from "./ladder.ts";
import { nextRecording, practiceRecordingOf, RECORDINGS, type Recording } from "./recordings/catalog.ts";
import { rememberItem } from "./song.ts";
import { songWrittenHere } from "./songs.ts";
import { songProgress } from "./standard.ts";

const SOURCE_LABEL: Record<Transcription["sourceKind"], string> = {
  "own-audio": "your audio",
  "pd-song": "public-domain song",
  generated: "ladder",
};

const notBuilt = (e: unknown) => e instanceof OakApiError && e.code === "not_implemented";

/** Upload one file as an own-audio project and open it. */
function useImport(goalId?: string) {
  const navigate = useNavigate();
  const upload = useAudioUpload();
  const create = useTranscriptionCreate();
  const [step, setStep] = useState<string | null>(null);
  const task = useRef<AbortController | null>(null);
  useEffect(() => () => task.current?.abort(), []);
  const run = async (input: File | Recording) => {
    if (task.current) return;
    const ctrl = new AbortController();
    task.current = ctrl;
    const template = "id" in input ? input : null;
    try {
      let file: File;
      if ("id" in input) {
        setStep("Preparing a recording");
        const { makeRecording } = await import("./recordings/render.ts");
        file = await makeRecording(input, ctrl.signal, (p) => {
          if (!ctrl.signal.aborted) setStep(`Recording the ${input.room} · ${Math.floor(p * 100)}%`);
        });
      } else file = input;
      if (ctrl.signal.aborted) return;
      const problem = fileProblem(file);
      if (problem) {
        toast.error("Couldn't use that file", problem);
        return;
      }
      setStep("Reading the file");
      const bytes = await file.arrayBuffer();
      // Decoded here first: a file this browser cannot play never reaches the store.
      const oak = await getOak();
      await oak.ctx.decodeAudioData(bytes.slice(0));
      if (ctrl.signal.aborted) return;
      setStep("Keeping it on this device");
      const audio = await upload.mutateAsync({
        query: { name: file.name.slice(0, 255) },
        body: new Blob([bytes], { type: file.type || "application/octet-stream" }),
        contentType: file.type || "application/octet-stream",
      });
      if (ctrl.signal.aborted) return;
      const t = await create.mutateAsync({
        body: {
          sourceKind: "own-audio",
          audioId: audio.id,
          songId: null,
          title: titleOf(file.name),
          artist: template ? "Oak" : null,
          ladderLevel: null,
          templateId: template?.id ?? null,
        },
      });
      if (ctrl.signal.aborted) return;
      void navigate({
        to: "/transcribe/$projectId",
        params: { projectId: t.id },
        state: goalId ? { projectGoal: goalId } : {},
      });
    } catch (e) {
      if (ctrl.signal.aborted) return;
      const msg =
        e instanceof DOMException || (e instanceof Error && /decode/i.test(e.message))
          ? isDesktopApp()
            ? "Oak can't read that file as audio. Try WAV, MP3 or FLAC."
            : "This browser can't read that file as audio. Try WAV, MP3 or FLAC."
          : e instanceof Error
            ? e.message
            : String(e);
      toast.error(template ? "Couldn’t prepare this recording" : "Couldn't add that file", msg);
    } finally {
      task.current = null;
      setStep(null);
    }
  };
  return { run, step };
}

function ImportCard({ goalId }: { goalId: string | undefined }) {
  const imp = useImport(goalId);
  const list = useTranscriptions();
  const [picked, pick] = useState("");
  const record = RECORDINGS.find((r) => r.id === picked);
  const previous = list.data?.items.filter((t) => practiceRecordingOf(t) === record) ?? [];
  const tried = new Set(list.data?.items.map((t) => practiceRecordingOf(t)?.id));
  return (
    <Card className="flex flex-col gap-3 p-5" data-testid="import">
      <h2 className="flex items-center gap-2 text-h3">
        <AudioWaveform aria-hidden className="size-5 text-accent" />
        Your own audio
      </h2>
      <p className="text-sm text-text-2">
        Mark the first beat and tap along. Loop two bars, trace the shape and compare your take with the
        recording.
      </p>
      <FileDropZone
        className="flex-1 justify-center gap-1! p-3! [&>p:last-child:empty]:hidden [&>span]:hidden"
        title="Bring a recording"
        hint="It stays on this device."
        accept={AUDIO_ACCEPT}
        kinds={AUDIO_KINDS}
        maxBytes={AUDIO_UPLOAD_MAX_BYTES}
        onFile={(f) => void imp.run(f)}
        busy={imp.step !== null}
        {...(imp.step ? { busyText: imp.step } : {})}
        buttonText="Choose your own audio…"
        data-testid="drop-zone"
      />
      <p className="flex items-center gap-2 text-sm text-text-3">
        <Lock aria-hidden className="size-3.5 shrink-0" />
        The tutor never receives your recording.
      </p>
      <details className="text-sm text-text-2">
        <summary className="cursor-pointer font-medium text-text-1">No file? Try an Oak recording</summary>
        <p className="mt-2">
          Start with a blank editor. Find the beat, key and notes by ear, then check one part at a time.
          Untried recordings come first.
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <span>Need help picking out one voice?</span>
          <MelodyLink />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(["duo", "band"] as const).map((room) => (
            <Button
              key={room}
              size="sm"
              disabled={!!imp.step || list.isPending}
              onClick={() => void imp.run(nextRecording(room, list.data?.items ?? []))}
            >
              {room === "duo" ? "Short duet" : "Full band"}
            </Button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="flex flex-wrap items-center gap-2">
            <span>Pick by title</span>
            <select
              className="h-8 max-w-full rounded-control border border-border bg-surface px-2 text-text"
              value={picked}
              disabled={!!imp.step || list.isPending}
              onChange={(e) => pick(e.currentTarget.value)}
            >
              <option value="">Choose a recording…</option>
              {(["duo", "band"] as const).map((room) => (
                <optgroup key={room} label={room === "duo" ? "Short duets" : "Full band"}>
                  {RECORDINGS.filter((r) => r.room === room).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                      {tried.has(r.id) ? " · tried" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          {record && (
            <Button size="sm" disabled={!!imp.step || list.isPending} onClick={() => void imp.run(record)}>
              New blank take
            </Button>
          )}
        </div>
        {record && previous.length > 0 && (
          <p className="mt-1">
            This starts a new project. Your earlier {previous.length === 1 ? "take stays" : "takes stay"} in
            Projects.
          </p>
        )}
      </details>
    </Card>
  );
}

/** One song of the L5/L6/L8 pool: what is passed, and Start or Continue (or why it is not open). */
function SongRow({ song, busy, onOpen }: { song: LadderSong; busy: boolean; onOpen(): void }) {
  const progress = songProgress(song);
  const started = song.started || song.passedPhrases.length > 0 || song.passedStages.length > 0;
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 text-sm" data-testid="song-row">
      <span className="min-w-0 flex-1">
        <span className="font-medium">{song.title}</span>{" "}
        <span className="text-text-3">
          {song.study
            ? `Original study · ${song.study.style}`
            : `(${song.year === "trad" ? "trad." : song.year})`}
        </span>
        <span className="block text-text-2">
          {song.study && song.status === "open" && !started && "Blank editor · "}
          {song.status === "locked"
            ? song.level === 5
              ? `${song.phrases.length} phrases`
              : song.level === 8
                ? "Form, bass, changes, melody"
                : "Bass, changes, melody"
            : progress}
        </span>
      </span>
      {song.status === "locked" ? (
        <Chip>
          <Lock aria-hidden className="size-3" /> {song.lockedReason ?? "Locked"}
        </Chip>
      ) : song.status === "done" ? (
        <>
          <Chip tone="accent">done</Chip>
          <Button size="sm" variant="ghost" loading={busy} onClick={onOpen}>
            Practise again
          </Button>
        </>
      ) : (
        <Button size="sm" loading={busy} onClick={onOpen}>
          {started ? "Continue" : "Start"}
        </Button>
      )}
    </li>
  );
}

/** L5/L6/L8: the song pool (contracts §2.8) to pick from; locked and unchecked songs say why. */
function SongPicker({
  level,
  songs,
  onOpen,
  busy,
}: {
  level: 5 | 6 | 8;
  songs: ReturnType<typeof useLadderSongs>;
  onOpen(songId: string, level: 5 | 6 | 8): void;
  busy: boolean;
}) {
  if (songs.isPending) return <Skeleton className="h-20 w-full" />;
  if (songs.isError)
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-text-2" data-testid="songs-unavailable">
        Oak couldn’t load the song list.
        <Button size="sm" variant="ghost" loading={songs.isFetching} onClick={() => void songs.refetch()}>
          Try again
        </Button>
      </div>
    );
  const pool = songs.data.items.filter((s) => s.level === level);
  if (pool.length === 0) return null;
  const first = currentSong(pool, level);
  const available = pool.filter((s) => s.status !== "locked" && s !== first);
  if (first) available.unshift(first);
  const locked = pool.filter((s) => s.status === "locked");
  const rows = (items: LadderSong[], closed = false) => (
    <ul
      className="flex flex-col divide-y divide-border"
      aria-label={closed ? `Locked songs for level ${level}` : `Songs for level ${level}`}
      data-testid={closed ? "locked-songs" : "song-picker"}
    >
      {items.map((s) => (
        <SongRow key={s.songId} song={s} busy={busy} onOpen={() => onOpen(s.songId, level)} />
      ))}
    </ul>
  );
  if (!available.some((s) => s.study) || !locked.length) return rows(pool);
  return (
    <>
      {rows(available)}
      <details className="text-sm">
        <summary className="cursor-pointer text-text-2">
          See what opens the other {locked.length === 1 ? "song" : `${locked.length} songs`}
        </summary>
        {rows(locked, true)}
      </details>
    </>
  );
}

function LadderCard() {
  const ladder = useLadder();
  const next = useLadderNext();
  const setLevel = useLadderSetLevel();
  const navigate = useNavigate();
  const start = async (level?: LadderLevel, songId?: string, startBlank = false) => {
    try {
      const item = await next.mutateAsync({
        body: {
          sessionId: currentSessionId(),
          gymId: null,
          ...(level ? { level } : {}),
          ...(songId ? { songId } : {}),
        },
      });
      rememberItem(item, startBlank);
      void navigate({ to: "/transcribe/$projectId", params: { projectId: item.itemId } });
    } catch (e) {
      toast.error(
        "Couldn't make a ladder item",
        notBuilt(e)
          ? "The ladder isn't available on this server yet."
          : e instanceof Error
            ? e.message
            : undefined,
      );
    }
  };
  return (
    <Card className="flex flex-col gap-3 p-5" data-testid="ladder-card">
      <h2 className="flex items-center gap-2 text-h3">
        <Dumbbell aria-hidden className="size-5 text-accent" />
        The ladder
      </h2>
      {ladder.isPending ? (
        <Skeleton className="h-16 w-full" />
      ) : ladder.isError ? (
        <p className="text-sm text-text-2" data-testid="ladder-unavailable">
          {notBuilt(ladder.error)
            ? "The ladder isn't available on this server yet."
            : "The ladder couldn't be read. It will be back when the server answers."}
        </p>
      ) : (
        <LadderStatus
          s={ladder.data}
          busy={next.isPending}
          onNext={(l, blank) => void start(l, undefined, blank)}
          onSong={(songId, l) => void start(l, songId)}
          onLevelUp={(to) =>
            setLevel.mutate(
              { body: { level: to } },
              {
                onSuccess: () =>
                  toast.success(
                    `Level ${to}: ${LEVEL_TITLE[to as LadderLevel]}`,
                    "Items start clean and on the grid.",
                  ),
                onError: (e) => toast.error("Couldn't move up yet", e.message),
              },
            )
          }
        />
      )}
    </Card>
  );
}

const APPROACH: Record<LadderLevel, string> = {
  1: "Start with the deepest drum. Write its hits and rests in Strudel, then add snare and hats. Oak checks your timing.",
  2: "Follow the lowest line. Find the first note against the key, then listen for repeats, steps and leaps.",
  3: "Write down each bass note first. It names the chord root. Then listen to the third to decide between major and minor.",
  4: "Pause after a short phrase. Tap its rhythm from memory. Which notes go up or down?",
  5: "Focus on one phrase. Write it in Strudel with note names or scale degrees, then check it by ear.",
  6: "Trace the bass through the tune. Use it to find the chord changes before you add the melody.",
  8: "Listen for the tune’s return. Draw the form map first, then work through bass, chords and melody over several sessions. Oak saves each stage.",
};

function LadderStatus({
  s,
  busy,
  onNext,
  onSong,
  onLevelUp,
}: {
  s: LadderState;
  busy: boolean;
  onNext(level?: LadderLevel, blank?: boolean): void;
  onSong(songId: string, level: 5 | 6 | 8): void;
  onLevelUp(to: number): void;
}) {
  const level = s.level as LadderLevel;
  const songLevel = level === 5 || level === 6 || level === 8;
  const songs = useLadderSongs();
  const items = songs.isSuccess ? songs.data.items : null;
  const pool = songLevel && items ? repertoireAt(items, level) : null;
  const available = !songLevel || pool?.playable === true;
  const pending = songLevel && songs.isPending;
  const practice = level === 6 ? 3 : 4;
  const lower = ([1, 2, 3, 4] as const).filter((l) => l < level && (available || l !== practice));
  const next = level === 4 ? 5 : level === 5 ? 6 : level === 6 ? 8 : null;
  const nextPool = next && items ? repertoireAt(items, next) : null;
  const canMove = s.levelUp && (!next || nextPool?.playable) ? s.levelUp : null;
  const ahead = items?.filter((song) => song.study && song.level > level) ?? [];
  const picker = (l: 5 | 6 | 8) => <SongPicker level={l} songs={songs} busy={busy} onOpen={onSong} />;
  return (
    <div className="flex flex-1 flex-col gap-3">
      <p className="text-sm font-medium" data-testid="ladder-summary">
        {ladderSummary(s)}
      </p>
      {pending ? null : available ? (
        <>
          <p className="text-sm text-text-2" data-testid={level === 8 ? "l8-note" : undefined}>
            {APPROACH[level]}
          </p>
          <p className="flex items-center gap-2 text-sm text-text-3">
            <AudioWaveform aria-hidden className="size-4 shrink-0" />
            {realismWords(level, s.realism)}
          </p>
        </>
      ) : (
        <p className="text-sm text-text-2" data-testid="song-practice">
          {pool?.notice} You can practise {practice === 3 ? "bass and chords" : "a short melody"} or bring
          your own recording. Your place at level {level} stays saved.
        </p>
      )}
      {ahead.length > 0 && (
        <details data-testid="study-route" className="text-sm">
          <summary className="cursor-pointer font-medium">Original studies ahead · {ahead.length}</summary>
          <p className="mt-1 text-text-2">
            Each opens with a blank editor. Listen, write one part and check it before looking at the score.
            {level < 5 && " Try it now on a short loop with Start blank."}
          </p>
          <div className="mt-2.5 flex flex-col gap-3">
            {([5, 6, 8] as const).map((l) => {
              const group = ahead.filter((song) => song.level === l);
              return group.length ? (
                <div key={l} className="flex flex-col gap-1.5">
                  <p className="text-xs font-medium uppercase tracking-wide text-text-3">
                    Level {l} · {LEVEL_TITLE[l]}
                  </p>
                  <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                    {group.map((song) => (
                      <li
                        key={song.songId}
                        data-testid="study-ahead-row"
                        className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1 rounded-control border border-border bg-surface-2/60 px-3 py-2"
                      >
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="font-medium text-text">{song.title}</span>
                          {song.study?.style ? <Chip>{song.study.style}</Chip> : null}
                          <span className="text-xs text-text-3">Level {song.level}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs text-text-2">
                          <Lock aria-hidden className="size-3 shrink-0" />
                          {song.lockedReason ?? `Opens at level ${song.level}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })}
          </div>
        </details>
      )}
      {songLevel &&
        (pool?.notice ? (
          pool.count > 0 ? (
            <details className="text-sm">
              <summary className="cursor-pointer text-text-2">See what opens each song</summary>
              {picker(level)}
            </details>
          ) : null
        ) : (
          picker(level)
        ))}
      {level === 8 && items && repertoireAt(items, 6).playable ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-text-2">Level 6 tunes to practise</summary>
          {picker(6)}
        </details>
      ) : null}
      {(level === 6 || level === 8) && items && repertoireAt(items, 5).playable ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-text-2">Level 5 tunes to practise</summary>
          {picker(5)}
        </details>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {pending ? null : available ? (
          <>
            <Button
              variant={songLevel ? "secondary" : "primary"}
              loading={busy}
              onClick={() => onNext()}
              data-testid="ladder-next"
            >
              {pool?.replayOnly
                ? "Practise a completed song"
                : level === 8
                  ? "Next standard · Level 8"
                  : songLevel
                    ? `Next song · Level ${level}`
                    : `Next item · Level ${level}`}
            </Button>
            {!songLevel && (
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => onNext(level, true)}
                data-testid="ladder-blank"
              >
                Start blank · Level {level}
              </Button>
            )}
          </>
        ) : (
          <Button loading={busy} onClick={() => onNext(practice)} data-testid="ladder-practice">
            {practice === 3 ? "Practise a level 3 chord loop" : "Practise a level 4 melody"}
          </Button>
        )}
        {canMove ? (
          <Button icon={<ArrowUp aria-hidden className="size-4" />} onClick={() => onLevelUp(canMove.to)}>
            Move up to level {canMove.to}
          </Button>
        ) : null}
        {lower.length > 0 ? (
          <span className="flex flex-wrap items-center gap-1 text-sm text-text-2">
            Practise
            {lower.map((l) => (
              <Button
                key={l}
                size="sm"
                variant="ghost"
                onClick={() => onNext(l)}
                aria-label={`Practise level ${l}`}
              >
                Level {l}
              </Button>
            ))}
          </span>
        ) : null}
      </div>
      {canMove ? (
        <p className="text-sm text-text-2">{canMove.reason}</p>
      ) : available && nextPool?.notice ? (
        <p className="text-sm text-text-2" data-testid="next-level-unavailable">
          {nextPool.notice} Keep practising here or bring your own recording.
        </p>
      ) : available && (level === 5 || level === 6) ? (
        <p className="text-sm text-text-2">
          {level === 5
            ? "For level 6, learn the 12-bar form and transcribe two different folk songs. Your released Folk Transcription counts for one tune."
            : "For level 8, release the Standard Transcription and transcribe two different level 6 tunes on separate days. Your released Blues Transcription counts for one tune."}
        </p>
      ) : null}
    </div>
  );
}

/** CF-T takes the transcription slots while it is open (wave6.md §5.2): say so, and where it is worked. */
function CfTLine({ plan }: { plan: GymPlan }) {
  const cfT = plan.cfT;
  if (!cfT?.takesSlot) return null;
  return (
    <p className="text-sm text-text-2" data-testid="cft-line">
      Your transcription sessions are the Standard Transcription for now
      {cftNext(cfT.nextSessionId)}: a whole standard, form first.{" "}
      <Link to="/capstone/$id" params={{ id: "CF-T" }} className="underline">
        Open it
      </Link>
      . The gym comes back when it is released.
    </p>
  );
}

/** Give the actual practice level and explain any temporary substitution. */
function GymLine({ plan, ladder }: { plan: GymPlan; ladder: LadderState | undefined }) {
  if (!plan.active || !plan.next) return null;
  const n = plan.next;
  const level = (n.ladderLevel ?? 1) as LadderLevel;
  const realism = n.realism ?? 0;
  const generated = n.kind === "ladder" || n.ownAudioFallback;
  const substituted = generated && ladder && level < ladder.level;
  const left = Math.max(0, 4 - plan.sinceLast);
  const what = generated
    ? `level ${level} practice (${LEVEL_TITLE[level].toLowerCase()}), ${realismWords(level, realism)}`
    : "your own audio";
  return (
    <p className="text-sm text-text-2" data-testid="gym-line">
      Next in the Transcription Gym · {what}.{" "}
      {substituted
        ? `No songs are open at level ${ladder.level}. Your place is saved. `
        : n.ownAudioFallback
          ? "You can bring your own recording for this slot. "
          : null}
      {plan.slotDue
        ? "It's due in today's session."
        : left === 1
          ? "One more session until it’s due."
          : left === 0
            ? "Due at the next gym slot."
            : `${left} more sessions until it's due.`}
    </p>
  );
}

/**
 * After the core (contracts §2.5: the slot rule stops; the gym is offered once a week and on review days): what the
 * gym serves next, drawn from every stage the learner has opened, own audio to jazz and rhythm, never a source
 * served in the last two weeks (gym-after-core.ts).
 */
function GymAfterCore({ plan }: { plan: GymPlan | undefined }) {
  const progress = useCourseProgress();
  const ladder = useLadder();
  const songs = useLadderSongs();
  const list = useTranscriptions();
  const next = useLadderNext();
  const navigate = useNavigate();
  const [log, setLog] = useState(readGymLog);
  const p = progress.data;
  if (!p || (p.core !== "complete" && p.course !== "complete")) return null;
  const sources = gymSources({
    coreComplete: true,
    completed: new Set(p.lessons.filter((l) => l.status === "completed").map((l) => l.lessonId)),
    ladderLevel: ladder.data?.level ?? 1,
    ownAudio: (list.data?.items ?? [])
      .filter((t) => t.sourceKind === "own-audio")
      .map((t) => ({ id: t.id, title: t.title })),
    songs: (songs.data?.items ?? []).map((s) => ({
      songId: s.songId,
      title: s.title,
      level: s.level,
      status: s.status,
    })),
    cfTReleased: plan?.cfT?.status === "released",
    analysable: new Set(
      (songs.data?.items ?? []).filter((s) => songWrittenHere(s.songId)).map((s) => s.songId),
    ),
  });
  const today = localDay();
  const choices = gymChoices(sources, log, today, 4);
  const open = async (c: GymSource) => {
    setLog(logGymSource(c.id, today));
    const o = c.open;
    if (o.via === "project") {
      void navigate({ to: "/transcribe/$projectId", params: { projectId: o.projectId } });
      return;
    }
    if (o.via === "item") {
      void navigate({ to: "/transcribe", search: { item: o.itemId } });
      return;
    }
    if (o.via === "analysis") {
      void navigate({ to: "/transcribe", search: { analyse: o.songId } });
      return;
    }
    try {
      const item = await next.mutateAsync({
        body: {
          sessionId: currentSessionId(),
          gymId: null,
          level: o.level as LadderLevel,
          ...(o.songId ? { songId: o.songId } : {}),
        },
      });
      rememberItem(item);
      void navigate({ to: "/transcribe/$projectId", params: { projectId: item.itemId } });
    } catch (e) {
      toast.error("Couldn't make a ladder item", e instanceof Error ? e.message : undefined);
    }
  };
  return (
    <Card className="mb-6 flex flex-col gap-3 p-4" data-testid="gym-after-core">
      <div className="flex items-start gap-3">
        <Repeat2 aria-hidden className="mt-0.5 size-5 shrink-0 text-text-3" />
        <div className="min-w-0">
          <h2 className="text-h3">The gym goes on</h2>
          <p className="mt-0.5 text-sm text-text-2">
            Drawn from everything you have opened: your own audio, the ladder, the standards, and the jazz and
            rhythm of the tracks you have started. Nothing comes back within two weeks.
          </p>
        </div>
      </div>
      {choices.length === 0 ? (
        <p className="text-sm text-text-2" data-testid="gym-rested">
          Everything the gym has for you was served in the last two weeks. Studio is open, and the ladder
          above.
        </p>
      ) : (
        <ul
          className="m-0 flex list-none flex-col divide-y divide-border p-0"
          aria-label="What the gym serves"
        >
          {choices.map((c, i) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
              data-testid="gym-choice"
              data-source={c.id}
            >
              <Chip tone={i === 0 ? "accent" : "neutral"}>{gymStageLabel(c.stage)}</Chip>
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{c.title}</span>
                <span className="block text-text-2">{c.detail}</span>
              </span>
              <Button
                size="sm"
                variant={i === 0 ? "primary" : "secondary"}
                loading={next.isPending}
                onClick={() => void open(c)}
              >
                {i === 0 ? "Start the next" : "Start"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ProjectList() {
  const goal = useGoalAt({ page: "transcribe" });
  const list = useTranscriptions();
  const gym = useGymPlan();
  const ladder = useLadder();
  const ready = !ladder.isPending && !list.isPending;
  const warmUpFirst = ready && (ladder.data?.level ?? 1) === 1 && !list.data?.items.length;
  const songPool = (ladder.data?.level ?? 1) >= 5;
  return (
    <div className="@container">
      <PageHeader title="Transcribe" sub="Rebuild a song by ear, one part at a time." />
      {goal && <ProjectAction goal={goal} place={{ page: "transcribe" }} />}
      {gym.data && ((gym.data.active && gym.data.next) || gym.data.cfT?.takesSlot) ? (
        <div className="mb-4 flex flex-col gap-1">
          <GymLine plan={gym.data} ladder={ladder.data} />
          <CfTLine plan={gym.data} />
        </div>
      ) : null}
      {warmUpFirst && (
        <div className="mb-5">
          <FirstBar />
        </div>
      )}
      <Card className="mb-4 flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-[1_1_32ch]">
          <h2 className="font-medium">A melody to start with</h2>
          <p className="text-sm text-text-2">
            Hear four notes over a band, find them in Strudel and write your own answer. No recording needed.
          </p>
        </div>
        <TryMelody goal={goal && canUseStarterTune(goal) ? goal : undefined} />
      </Card>
      <GymAfterCore plan={gym.data} />
      <div className="mb-6 grid gap-4 @[45rem]:grid-cols-2">
        <LadderCard />
        {songPool ? (
          <div className="flex min-w-0 flex-col gap-4">
            <ImportCard goalId={goal?.id} />
            <FirstBar />
          </div>
        ) : (
          <ImportCard goalId={goal?.id} />
        )}
      </div>
      <h2 className="mb-3 text-h3">Projects</h2>
      <QueryView
        query={list}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <p className="text-sm text-text-2">
            Your first ladder exercise or recording will appear here. You can pick up where you left off.
          </p>
        }
      >
        {(d) => (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="projects">
            {[...d.items]
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
              .map((t) => (
                <li key={t.id}>
                  <Link
                    to="/transcribe/$projectId"
                    params={{ projectId: t.id }}
                    state={goal && t.sourceKind === "own-audio" ? { projectGoal: goal.id } : {}}
                    className="block rounded-card"
                    data-testid="project-link"
                  >
                    <Card interactive className="flex h-full flex-col gap-1 p-4">
                      <span className="truncate font-medium">{t.title}</span>
                      <span className="text-sm text-text-2">
                        {[
                          t.artist,
                          t.ladderLevel === 1 ? null : formatKey(t.key),
                          t.bpm ? `${Math.round(t.bpm * 10) / 10} BPM` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Tempo not set yet"}
                      </span>
                      {practiceRecordingOf(t) && t.settings?.firstCheck && (
                        <span className="text-sm text-text-2">
                          {t.settings.firstCheck.afterVersion
                            ? `v${t.settings.firstCheck.afterVersion} before self-check`
                            : "Self-check before first save"}
                          {t.currentVersion > t.settings.firstCheck.afterVersion &&
                            ` · v${t.currentVersion} saved`}
                          {t.settings.firstCheck.aids.includes("written") && " · written part seen"}
                        </span>
                      )}
                      <span className="mt-1 flex flex-wrap items-center gap-1">
                        <Chip>
                          {t.sourceKind === "generated" && t.songId?.startsWith("study.")
                            ? "Oak study"
                            : practiceRecordingOf(t)
                              ? "Oak recording"
                              : SOURCE_LABEL[t.sourceKind]}
                        </Chip>
                        {t.ladderLevel ? <Chip>Level {t.ladderLevel}</Chip> : null}
                        {t.gradedPass ? (
                          <Chip tone="accent">passed</Chip>
                        ) : (
                          <Chip tone={t.status === "done" ? "accent" : "neutral"}>
                            {t.status === "done" ? "done" : "in progress"}
                          </Chip>
                        )}
                        <span className="ml-auto text-sm text-text-3">{formatDate(t.updatedAt, true)}</span>
                      </span>
                    </Card>
                  </Link>
                </li>
              ))}
          </ul>
        )}
      </QueryView>
      {ready && !warmUpFirst && !songPool && (
        <div className="mt-6">
          <FirstBar />
        </div>
      )}
    </div>
  );
}
