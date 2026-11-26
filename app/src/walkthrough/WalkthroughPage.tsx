import type { WalkthroughStatus } from "@oak/api";
import type { WalkthroughDef } from "@oak/content-kit";
import type { PatternPlayer } from "@oak/strudel";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { walkthroughs } from "../../../content/walkthroughs/index.ts";
import { MAX_CAPSTONE_BARS } from "../capstone/piece.ts";
import { getOak } from "../lib/oak.ts";
import { useApiMutation, useSketch } from "../lib/queries.ts";
import { readPiece } from "../studio/piece-read.ts";
import { SketchEditor } from "../studio/SketchEditor.tsx";
import { tutorHostFor, useTutorContext } from "../tutor/context.ts";
import { Button } from "../ui/kit/Button.tsx";
import { creditWords, describeCompare, fetchWords, fileWords, WORDS } from "./compare.ts";
import { useWalkthroughFile, useWalkthroughs, walkthroughFileUrl } from "./queries.ts";
import { StepPlayer } from "./StepPlayer.tsx";
import { getWalkthroughPrelude, useWalkthroughScope } from "./use-scope.ts";

export function WalkthroughPage({ id }: { id: string }) {
  const list = useWalkthroughs();
  const def = walkthroughs.find((w) => w.id === id);
  const status = list.data?.find((w) => w.id === id);
  return (
    <main className="mx-auto w-full max-w-[110rem] space-y-5 p-4 text-text md:p-6">
      <Link to="/oak" search={{ view: "tree" }} className="text-sm text-link underline">
        {WORDS.back}
      </Link>
      {def && <h1 className="text-h1">{def.title}</h1>}
      {!def ? (
        <p>{WORDS.unavailable}</p>
      ) : list.isPending ? (
        <p role="status">{WORDS.loading}</p>
      ) : list.isError ? (
        <div role="alert">
          <p>{WORDS.loadError}</p>
          <Button onClick={() => void list.refetch()}>{WORDS.retry}</Button>
        </div>
      ) : !status ? (
        <p>{WORDS.unavailable}</p>
      ) : !status.fetched ? (
        <div role="alert" className="space-y-2 break-words">
          {status.missing.map((path) => (
            <p key={path}>{fileWords(path, false)}</p>
          ))}
          {status.corrupt.map((path) => (
            <p key={path}>{fileWords(path, true)}</p>
          ))}
          <p>{fetchWords(id)}</p>
          <Button onClick={() => void list.refetch()}>{WORDS.retry}</Button>
        </div>
      ) : !status.progress ? (
        <StartWalkthrough id={id} />
      ) : (
        <ScopedWalkthrough key={id} def={def} status={status} sketchId={status.progress.sketchId} />
      )}
    </main>
  );
}

function StartWalkthrough({ id }: { id: string }) {
  const start = useApiMutation("walkthroughs.start", ["walkthroughs.list", "sketches.list"]);
  return (
    <div className="space-y-2">
      <Button loading={start.isPending} onClick={() => start.mutate({ params: { id } })}>
        {WORDS.start}
      </Button>
      {start.isError && <p role="alert">{WORDS.loadError}</p>}
    </div>
  );
}

function ScopedWalkthrough({
  def,
  status,
  sketchId,
}: {
  def: WalkthroughDef;
  status: WalkthroughStatus;
  sketchId: string;
}) {
  const scope = useWalkthroughScope(def);
  const sketch = useSketch(sketchId);
  const [retry, setRetry] = useState(0);
  if (scope !== "ready")
    return (
      <div role="status">
        <p>{scope === "loading" ? WORDS.readying : scope.error}</p>
        {scope !== "loading" && (
          <>
            <p>{fetchWords(def.id)}</p>
            <Button onClick={() => window.location.reload()}>{WORDS.retry}</Button>
          </>
        )}
      </div>
    );
  if (sketch.isError)
    return (
      <div role="alert">
        <p>{WORDS.loadError}</p>
        <Button onClick={() => void sketch.refetch()}>{WORDS.retry}</Button>
      </div>
    );
  if (!sketch.data) return <p role="status">{WORDS.loading}</p>;
  const step = def.steps.find((s) => s.n === status.progress?.step) ?? def.steps[0];
  const video = def.files.find((f) => f.kind === "video");
  if (!step || !video) return <p>{WORDS.unavailable}</p>;
  const prelude = getWalkthroughPrelude(def);
  return (
    <>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <section className="min-w-0 space-y-3">
          <StepPlayer
            src={walkthroughFileUrl(def.id, video.path)}
            path={video.path}
            fromSec={step.fromSec}
            toSec={step.toSec}
          />
          <a href={def.url} target="_blank" rel="noreferrer" className="text-sm text-link underline">
            {creditWords(def.creator)}
          </a>
        </section>
        <section className="min-w-0 rounded-panel border border-border bg-surface">
          <SketchEditor
            key={sketchId}
            sketch={sketch.data}
            tutorSubject={{ subjectKind: "walkthrough", subjectId: def.id }}
            extraNames={def.helper?.names ?? []}
            {...(prelude === undefined ? {} : { prelude })}
          />
        </section>
      </div>
      <StepDetails
        key={`${step.n}:${retry}`}
        def={def}
        status={status}
        step={step}
        prelude={prelude}
        onRetry={() => setRetry((n) => n + 1)}
      />
    </>
  );
}

function StepDetails({
  def,
  status,
  step,
  prelude,
  onRetry,
}: {
  def: WalkthroughDef;
  status: WalkthroughStatus;
  step: WalkthroughDef["steps"][number];
  prelude: string | undefined;
  onRetry: () => void;
}) {
  const file = useWalkthroughFile(def.id, step.file);
  const advance = useApiMutation("walkthroughs.step", ["walkthroughs.list"]);
  const finish = useApiMutation("walkthroughs.finish", ["walkthroughs.list"]);
  const release = useApiMutation("walkthroughs.release", ["walkthroughs.list", "album.get"]);
  const subject = useTutorContext((s) => s.subject);
  const code =
    subject?.thread.subjectKind === "walkthrough" && subject.thread.subjectId === def.id
      ? (subject.code ?? "")
      : "";
  const [comparison, setComparison] = useState<{ mine: string; oak: string; text: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const readAbort = useRef<AbortController | null>(null);
  const player = useRef<PatternPlayer | null>(null);
  const playbackAbort = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const stop = () => {
    generation.current++;
    playbackAbort.current?.abort();
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    player.current?.dispose();
    player.current = null;
  };
  useEffect(
    () => () => {
      readAbort.current?.abort();
      stop();
    },
    [],
  );
  const busy = advance.isPending || finish.isPending || release.isPending;
  const move = (n: number) => {
    stop();
    setPlaying(null);
    advance.mutate({ params: { id: def.id }, body: { step: n } });
  };
  const compare = async () => {
    if (file.data === undefined) return;
    readAbort.current?.abort();
    const abort = new AbortController();
    readAbort.current = abort;
    setReading(true);
    setNotice(null);
    const opts = {
      meter: "4/4" as const,
      key: null,
      bars: MAX_CAPSTONE_BARS,
      ...(prelude === undefined ? {} : { prelude }),
    };
    // The grader's host serializes worker requests; both readings use the exact same prelude.
    const oak = await readPiece(file.data, opts, abort.signal);
    const mine = await readPiece(code, opts, abort.signal);
    if (abort.signal.aborted) return;
    setReading(false);
    setComparison({
      mine: code,
      oak: file.data,
      text: oak ? describeCompare(mine?.view ?? null, oak.view) : WORDS.oakUnread,
    });
  };
  const play = async (which: "oak" | "mine" | "ab") => {
    if (file.data === undefined) return;
    stop();
    const gen = generation.current;
    const abort = new AbortController();
    playbackAbort.current = abort;
    setNotice(null);
    try {
      const oak = await getOak();
      await oak.unlock();
      if (generation.current !== gen) return;
      oak.stopAll();
      const handle = oak.createPatternPlayer();
      player.current = handle;
      const sides = which === "ab" ? (["oak", "mine"] as const) : [which];
      const run = async (index: number): Promise<void> => {
        const side = sides[index];
        if (!side || generation.current !== gen) return;
        const source = side === "oak" ? (file.data ?? "") : code;
        const reading = await readPiece(
          source,
          {
            meter: "4/4",
            key: null,
            bars: MAX_CAPSTONE_BARS,
            ...(prelude === undefined ? {} : { prelude }),
          },
          abort.signal,
        );
        if (generation.current !== gen) return;
        if (!reading) throw new Error("unreadable playback");
        const bars = reading.bars;
        const lint = {
          profile: "studio" as const,
          unlocked: new Set<never>(),
          allowPreview: true,
          meter: "4/4" as const,
          key: null,
          extraNames: def.helper?.names ?? [],
        };
        const outcome = await handle.load(source, {
          bars,
          cps: 0,
          lint,
        });
        if (generation.current !== gen) {
          handle.dispose();
          return;
        }
        if (!outcome.ok) throw new Error("unreadable playback");
        handle.setEnd(bars);
        await handle.play();
        if (generation.current !== gen) {
          handle.dispose();
          return;
        }
        setPlaying(side === "oak" ? WORDS.playingOak : WORDS.playingMine);
        timer.current = setInterval(() => {
          if (generation.current !== gen) return;
          if (!handle.playing || handle.position() >= bars) {
            const ended = handle.position() >= bars;
            if (timer.current) clearInterval(timer.current);
            timer.current = null;
            handle.stop();
            if (ended && index + 1 < sides.length)
              void run(index + 1).catch(() => {
                if (generation.current === gen) {
                  stop();
                  setPlaying(null);
                  setNotice(WORDS.playbackError);
                }
              });
            else {
              stop();
              setPlaying(null);
            }
          }
        }, 30);
      };
      await run(0);
    } catch {
      if (generation.current === gen) {
        stop();
        setPlaying(null);
        setNotice(WORDS.playbackError);
      }
    }
  };
  return (
    <section className="grid gap-6 border-t border-border pt-5 md:grid-cols-[16rem_minmax(0,1fr)]">
      <nav aria-label={WORDS.steps} className="space-y-4">
        {def.chapters.map((chapter, index) => (
          <div key={chapter.startSec}>
            <h2 className="mb-2 text-h3">{chapter.title}</h2>
            <ol className="space-y-1">
              {def.steps
                .filter((s) => s.chapter === index)
                .map((s) => (
                  <li key={s.n}>
                    <button
                      type="button"
                      disabled={busy}
                      aria-current={s.n === step.n ? "step" : undefined}
                      className="w-full rounded-control px-2 py-1 text-left text-sm hover:bg-surface-2 aria-current:bg-surface-2"
                      onClick={() => move(s.n)}
                    >
                      {s.n}. {s.title}
                    </button>
                  </li>
                ))}
            </ol>
          </div>
        ))}
      </nav>
      <div className="min-w-0 space-y-4">
        <h2 className="text-h2">{step.title}</h2>
        <p className="max-w-prose">{step.note}</p>
        {step.changedByOak && <p className="text-sm text-text-2">{step.changedByOak}</p>}
        {def.newNames.length > 0 && (
          <dl className="text-sm">
            {def.newNames.map((n) => (
              <div key={n.name}>
                <dt className="font-mono">{n.name}</dt>
                <dd>{n.what}</dd>
              </div>
            ))}
          </dl>
        )}
        {file.isError && (
          <div role="alert">
            <p>{fileWords(step.file, false)}</p>
            <p>{fetchWords(def.id)}</p>
            <Button onClick={onRetry}>{WORDS.retry}</Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button disabled={file.data === undefined || reading} onClick={() => void compare()}>
            {WORDS.compare}
          </Button>
          <Button disabled={file.data === undefined} onClick={() => void play("oak")}>
            {WORDS.playOak}
          </Button>
          <Button disabled={file.data === undefined} onClick={() => void play("mine")}>
            {WORDS.playMine}
          </Button>
          <Button disabled={file.data === undefined} onClick={() => void play("ab")}>
            {WORDS.ab}
          </Button>
          <Button
            onClick={() => {
              stop();
              setPlaying(null);
            }}
          >
            {WORDS.stop}
          </Button>
        </div>
        <p className="text-sm text-text-2">{WORDS.abNote}</p>
        <div role="status" aria-live="polite">
          {reading && <p>{WORDS.comparing}</p>}
          {comparison?.mine === code && comparison.oak === file.data && (
            <p data-testid="walkthrough-comparison">{comparison.text}</p>
          )}
          {playing && <p>{playing}</p>}
          {notice && <p>{notice}</p>}
        </div>
        <Button
          disabled={file.data === undefined}
          onClick={() => {
            const host = tutorHostFor({ subjectKind: "walkthrough", subjectId: def.id });
            if (!host?.applyCode || file.data === undefined) {
              setNotice(WORDS.editorWaiting);
              return;
            }
            host.applyCode(file.data, { cardId: step.file, title: step.title });
          }}
        >
          {WORDS.apply}
        </Button>
        <div className="flex gap-2">
          <Button disabled={busy || step.n === 1} onClick={() => move(step.n - 1)}>
            {WORDS.previous}
          </Button>
          {step.n === def.steps.length ? (
            <Button
              disabled={busy || !!status.progress?.finishedAt}
              onClick={() => {
                stop();
                setPlaying(null);
                finish.mutate({ params: { id: def.id } });
              }}
            >
              {WORDS.finish}
            </Button>
          ) : (
            <Button disabled={busy} onClick={() => move(step.n + 1)}>
              {WORDS.next}
            </Button>
          )}
        </div>
        {advance.isError && <p role="alert">{WORDS.changeError}</p>}
        {finish.isError && <p role="alert">{WORDS.finishError}</p>}
        {release.isError && <p role="alert">{WORDS.releaseError}</p>}
        {status.progress?.finishedAt && (
          <div className="space-y-2">
            <p>{WORDS.finished}</p>
            {status.trackId ? (
              <Link to="/album" className="text-link underline">
                {WORDS.released}
              </Link>
            ) : (
              <Button disabled={busy} onClick={() => release.mutate({ params: { id: def.id } })}>
                {WORDS.release}
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
