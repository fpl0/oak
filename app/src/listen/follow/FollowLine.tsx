import { normalize } from "@oak/grader";
import { Ear, Play, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { isDesktopApp } from "../../lib/app-update.ts";
import { analyzeCode } from "../../lib/grader-client.ts";
import { usePreview } from "../../lib/use-preview.ts";
import { studioLint } from "../../studio/model.ts";
import { BackToBack } from "../../studio/variation/BackToBack.tsx";
import { PracticeQuestion } from "../../tutor/PracticeQuestion.tsx";
import { Button } from "../../ui/kit/Button.tsx";
import { PitchSteps, pitchKeys } from "../../ui/PitchSteps.tsx";
import { useVoice } from "../../voice/use-voice.ts";
import { displayToneName } from "../display-tone.ts";
import { StudioCopy } from "../StudioCopy.tsx";
import { PartEditor } from "../write/PartEditor.tsx";
import { MelodyResults } from "./MelodyResults.tsx";
import {
  compareOpening,
  fromMiddleC,
  hearFeedback,
  jumpCheck,
  line,
  METER,
  music,
  notesIn,
  type OpeningSound,
  type Part,
  pattern,
  referencePitches,
  replySong,
  type Tune,
  tune,
  tunedLine,
} from "./music.ts";
import { jumpSummary, melodyProgress } from "./progress.ts";
import {
  current,
  keepReading,
  nextPart,
  nextRound,
  putRound,
  type Round,
  readBook,
  saveCurrentBook,
  selectedPitch,
  summary,
  type Take,
  used,
} from "./takes.ts";

import { WarmUp } from "./WarmUp.tsx";

const selectClass =
  "h-8 max-w-full rounded-control border border-control-border bg-control px-2 text-sm text-text";
const voiceName = { piano: "piano", vibes: "vibraphone", cleangtr: "electric guitar" };
const title = (part: Part) => (part === "solo" ? "Alone" : "With the band");
const same = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((m, i) => m === b[i]);
const other = (part: Part) => (part === "solo" ? "mix" : "solo");

export default function FollowLine({ warmup = false }: { warmup?: boolean }) {
  const [book, setBook] = useState(() => readBook());
  const [review, showResults] = useState(false);
  const completed = book.rounds.some((r) => r.solo.first && r.mix.first);
  const results = useMemo(() => (review ? melodyProgress(book) : null), [book, review]);
  const r = current(book);
  const [part, choose] = useState<Part>(() => nextPart(r));
  const [failure, warn] = useState<"conflict" | "storage" | null>(null);
  const lastSaved = useRef(book);
  const heading = useRef<HTMLHeadingElement>(null);
  const change = (next: typeof book) => {
    setBook(next);
    const error = saveCurrentBook(next, lastSaved.current);
    if (!error) lastSaved.current = next;
    warn(error);
  };
  function move(p: Part) {
    showResults(false);
    choose(p);
    heading.current?.focus();
    heading.current?.scrollIntoView({ block: "start" });
  }
  function advance() {
    change(nextRound(book));
    move("mix");
  }
  const both = !!(r.mix.first && r.solo.first);
  const ahead = other(r.first);
  const t = useMemo(() => tune(r.index, r.score ?? 1), [r.index, r.score]);
  return (
    <section className="space-y-4 p-5 text-sm" data-testid="follow-line">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-h3 outline-none" tabIndex={-1} ref={heading}>
          Three notes · {r.index + 1}
        </h2>
        {book.rounds.length > 1 && (
          <select
            className={selectClass}
            aria-label="Saved melody practice"
            value={r.index}
            onChange={(e) => {
              const next = { ...book, current: Number(e.currentTarget.value) };
              change(next);
              move(nextPart(current(next)));
            }}
          >
            {book.rounds.map((item) => (
              <option key={item.index} value={item.index}>
                Round {item.index + 1} · {item.solo.first && item.mix.first ? "Both takes" : "In progress"}
              </option>
            ))}
          </select>
        )}
      </div>
      {!both && (
        <p className="text-text-2">
          {r.first === "solo"
            ? "Hear a short melody alone, then follow a related line above a band."
            : "Pick out the melody above the band. Then try a related line on its own."}{" "}
          Two notes keep their names in another octave. One changes. Listen from the very first beat. Keep
          both guesses before you check.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {([r.first, ahead] as const).map((p, i) => (
          <Button
            key={p}
            size="sm"
            disabled={i === 1 && !r[r.first].first}
            aria-pressed={p === part}
            variant={p === part ? "primary" : "secondary"}
            onClick={() => move(p)}
          >
            {i + 1} · {title(p)}
            {r[p].first ? " · kept" : ""}
          </Button>
        ))}
        {!r.solo.first && !r.mix.first && !r.mix.heard && !r.solo.heard && (
          <Button
            size="sm"
            variant="link"
            onClick={() => {
              change(putRound(book, { ...r, first: ahead }));
              move(ahead);
            }}
          >
            {r.first === "solo" ? "Try the band first" : "Start with just the melody"}
          </Button>
        )}
      </div>
      {completed && (
        <details className="space-y-2" open={review} onToggle={(e) => showResults(e.currentTarget.open)}>
          <summary className="cursor-pointer font-medium text-link">My melody progress</summary>
          {results && <MelodyResults results={results} />}
        </details>
      )}
      <WarmUp key={`warmup-${r.index}-${part}`} startOpen={warmup} />
      {failure && (
        <p role="alert" className="font-medium">
          {failure === "conflict"
            ? isDesktopApp()
              ? "Another window changed these takes."
              : "Another tab changed these takes."
            : "Device storage is unavailable."}{" "}
          New edits here are unsaved. Copy them before leaving or closing this practice.
        </p>
      )}
      <Attempt
        key={`${r.index}-${part}`}
        t={t}
        part={part}
        r={r}
        change={(patch) => change(putRound(book, { ...r, ...patch }))}
        advance={advance}
        move={move}
      />
      {!failure && (
        <p className="text-xs text-text-3">
          Drafts and first takes stay on this device for the last 12 rounds. No grade.
        </p>
      )}
    </section>
  );
}

interface Props {
  t: Tune;
  r: Round;
  part: Part;
  change(patch: Partial<Round>): void;
  advance(): void;
  move(p: Part): void;
}

function Attempt({ t, r, part, change, advance, move }: Props) {
  const quiet = useVoice().quiet.quiet;
  const take = r[part];
  const pitch = selectedPitch(take);
  const [tuning, setTuning] = useState(false);
  const [lower, shiftDown] = useState(false);
  const both = !!(r.mix.first && r.solo.first);
  const [played, record] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const [show, reveal] = useState(false);
  const [comparing, compare] = useState(false);
  const request = useRef<AbortController | null>(null);
  const band = useMemo(
    () => ({ bpm: t.bpm, meter: METER as typeof METER, key: t.key, bars: 1, band: t.band }),
    [t],
  );
  const lint = studioLint(new Set(), METER, t.key);
  const draft = take.draft;
  const target = t[part];
  const bandTake = r.mix.revision ?? r.mix.first;
  const copy = useMemo(() => {
    if (!bandTake || !both) return null;
    try {
      return replySong(t, bandTake.text);
    } catch {
      return null;
    }
  }, [bandTake, t, both]);
  const reading = take.revision ?? take.first;
  const checked = reading?.text === draft;
  const latest = useRef({ change, take });
  latest.current = { change, take };
  function apply(patch: Partial<Take>) {
    const live = latest.current;
    live.change({ [part]: { ...live.take, ...patch } });
  }
  // Only an audible reference counts. Stopped loading and failed playback
  // leave the record alone. A later pitch never changes the first take.
  const [beat, setBeat] = useState(0);
  const [openingSound, setOpeningSound] = useState<OpeningSound>("original");
  const sound = both ? openingSound : "original";
  const listening = useRef<{
    opening?: OpeningSound;
    logged?: boolean;
    reference?: number;
    exposed?: boolean;
  } | null>(null);
  const audio = usePreview(
    (id) => {
      if (id === "target") apply({ heard: true });
      if (id === "mine") record(draft);
    },
    (pos) => {
      const event = listening.current;
      if (!event) return;
      const played = latest.current.take;
      if (event.opening) {
        const step = Math.min(2, Math.floor(pos * 3));
        setBeat(step);
        if (step === 0 && event.reference !== undefined) {
          apply(played.first ? { aids: used(played, "reference after") } : { reference: event.reference });
          listening.current = { opening: event.opening };
        } else if (step >= 1 && !event.logged) {
          const choice = event.opening;
          event.logged = true;
          // A delayed timer may first observe playback on beat two.
          if (!played.first)
            apply({
              comparedOpening: true,
              ...(event.reference !== undefined && { reference: event.reference }),
            });
          else {
            const aids = used(played, "opening during revision");
            if (event.reference !== undefined && !aids.includes("reference after"))
              aids.push("reference after");
            if (choice !== "original" && !aids.includes("piano comparison")) aids.push("piano comparison");
            if (choice === "lower" && !aids.includes("octave lower")) aids.push("octave lower");
            apply({ aids });
          }
        }
        return;
      }
      listening.current = null;
      if (event.exposed) apply({ aids: used(played, "isolated melody") });
      if (event.reference !== undefined)
        apply({
          pitch: event.reference,
          ...(played.first ? { aids: used(played, "reference after") } : { reference: event.reference }),
        });
    },
  );
  const busy = pending || audio.playing !== null || comparing;
  useEffect(() => () => request.current?.abort(), []);
  function play(id: string, code: string, opening?: number) {
    setProblem("");
    if (audio.playing === id) {
      audio.stop();
      return;
    }
    const withPitch = tuning && id === "target";
    setBeat(0);
    listening.current =
      opening !== undefined
        ? { opening: sound, reference: opening }
        : id === "first-notes"
          ? { opening: shifted ? "lower" : "piano" }
          : withPitch || id === "pitch" || id === "home"
            ? { reference: id === "home" ? t.home : pitch }
            : id === "expose"
              ? { exposed: true }
              : null;
    void audio.toggle({
      id,
      name: "Follow a melody",
      code,
      bars: withPitch ? 2 : 1,
      meter: METER as typeof METER,
      bpm: t.bpm,
      key: t.key,
      lint,
    });
  }
  function listen(id: string, label: string, get: () => string, disabled = false) {
    const playing = audio.playing === id;
    return (
      <Button
        size="sm"
        icon={playing ? <Square className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
        disabled={!playing && (disabled || pending || comparing)}
        onClick={() => {
          try {
            play(id, get());
          } catch (e) {
            setProblem(e instanceof Error ? e.message : "Check the line and try again.");
          }
        }}
      >
        {playing ? "Stop" : label}
      </Button>
    );
  }
  const matching = audio.playing?.startsWith("match-") === true;
  function tryPitch(midi: number) {
    if (pending || comparing || !referencePitches.includes(midi)) return;
    if (pitch !== midi) apply({ pitch: midi });
    play(`match-${midi}`, compareOpening(t, part, midi, sound), midi);
  }
  const nudge = (by: number) => tryPitch(pitch + by);
  const mine = () => music(t, draft, false);
  const hearTarget = () => (tuning ? tunedLine(t, part, pitch) : music(t, line(t, part), part === "mix"));
  const hearPitch = (n: number) => music(t, `note("${t.name(n)} ~ ~").s("piano")`, false);
  const solo = part === "solo";
  const instrument = solo ? (t.lead === "piano" ? "vibraphone" : "piano") : voiceName[t.lead];

  async function keep() {
    if (busy || played !== draft || !take.heard) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setProblem("");
    try {
      const events = await analyzeCode(
        mine(),
        { mode: "lesson", bars: 1, lint, meter: METER },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (!events.ok) throw Error(events.error.message);
      const pitches = notesIn(normalize(events, { meter: METER }).all);
      apply(keepReading(latest.current.take, pitches));
      if (!r[other(part)].first) move(other(part));
    } catch (e) {
      if (!controller.signal.aborted)
        setProblem(e instanceof Error ? e.message : "Check the notes and try again.");
    } finally {
      if (!controller.signal.aborted) setPending(false);
    }
  }
  function edit(text: string) {
    request.current?.abort();
    audio.stop();
    setPending(false);
    setProblem("");
    // Keep the learner's comparison choice. It stays hidden until the
    // next check can identify a jump in the new notes.
    audio.clearError();
    apply({ draft: text });
  }
  const [sameStart, align] = useState(false);
  const a = fromMiddleC(target);
  const b = reading && fromMiddleC(reading.pitches);
  const alignable = checked && a && b && reading && target[0] !== reading.pitches[0];
  const aligned = sameStart && !!alignable;
  const canLower = reading && Math.min(...reading.pitches) >= 36;
  const shifted = !aligned && lower && !!canLower;
  const pair = reading
    ? (aligned && a && b ? [a, b] : [target, reading.pitches]).map((pitches, i) => ({
        id: String(i),
        label: i === 0 ? "Melody" : "Your take",
        meter: METER as typeof METER,
        bars: 1,
        code: music(t, pattern(t, shifted ? pitches.map((m) => m - 12) : pitches), false),
      }))
    : [];
  const jump = checked && reading ? jumpCheck(t, part, reading.pitches, pitch, shifted) : null;
  const [detail, hearJump] = useState(false);
  const closeUp = !aligned && detail && jump;
  const message = () => {
    if (audio.loading) return "Preparing music…";
    if (audio.playing === "first-notes") return ["Your note", "Melody", "Together"][beat];
    if (audio.playing === "target" && tuning)
      return audio.bar === 0
        ? `Reference · ${displayToneName(pitch, t.key)} twice, then one beat of silence.`
        : `Now follow the ${instrument}.`;
    if (audio.playing) return "Listening…";
    if (!take.heard) return "Listen to the whole melody first.";
    if (checked)
      return take.revision
        ? "Revision kept. Your first take is saved below."
        : summary(take, (n) => displayToneName(n, t.key));
    if (!take.first)
      return played === draft
        ? "Ready to keep. You can revise after both takes."
        : "Play your three notes before keeping this take.";
    if (!both) return "Keep the other take to compare. Your edits will be here when you return.";
    return played === draft
      ? "Ready to check the revision. Your first take stays saved."
      : "Play the revision to hear your change, then check it.";
  };
  return (
    <div className="space-y-3">
      <p>
        Follow the <strong>{instrument}</strong>. Imagine its three notes once in the silence after it stops.
        Trace each rise and fall. A reference gives you one known pitch to find the first note by ear.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {listen("target", solo ? "Hear it alone" : "Hear the band", hearTarget)}
        {listen("pitch", "Hear reference", () => hearPitch(pitch))}
        <select
          aria-label="Reference pitch"
          disabled={comparing || pending}
          className={selectClass}
          value={pitch}
          onChange={(e) => {
            audio.stop();
            apply({ pitch: Number(e.currentTarget.value) });
          }}
        >
          {referencePitches.map((n) => (
            <option key={n} value={n}>
              {displayToneName(n, t.key)}
              {n === t.home ? " · home" : ""}
            </option>
          ))}
        </select>
        {listen("home", "Hear home", () => hearPitch(t.home))}
      </div>
      <label className="flex items-start gap-2 text-sm text-text-2">
        <input
          type="checkbox"
          className="mt-1 accent-accent"
          checked={tuning}
          disabled={busy}
          onChange={(e) => setTuning(e.currentTarget.checked)}
        />
        <span>
          Play {displayToneName(pitch, t.key)} before the melody.
          {tuning && " Hear it twice, then one quiet beat. Is the first note higher, lower or the same?"}
        </span>
      </label>
      <details
        className="space-y-2"
        onToggle={(event) => {
          if (!event.currentTarget.open && matching) audio.stop();
        }}
      >
        <summary className="cursor-pointer text-sm font-medium text-text">Find the first note</summary>
        <p className="text-sm text-text-2">
          Hear your pitch, then the {sound === "original" ? instrument : "melody on piano"}
          {sound === "original" && !solo && " with the band"}, then both together. {quiet ? "Imagine" : "Hum"}{" "}
          the melody note. Try the same letter an octave above and below. Once you’re close, try a half step
          on each side. Listen for the same pitch twice. Different notes can blend too.
        </p>
        {both && (
          <label className="flex flex-wrap items-center gap-2 text-sm text-text-2">
            Opening sound
            <select
              aria-label="Opening sound"
              className={selectClass}
              value={sound}
              disabled={pending || comparing}
              onChange={(e) => {
                audio.stop();
                setOpeningSound(e.currentTarget.value as OpeningSound);
              }}
            >
              <option value="original">{solo ? "Original sound" : "With the band"}</option>
              <option value="piano">Piano alone</option>
              <option value="lower">Piano alone · octave lower</option>
            </select>
            {sound === "lower" && <span>Both notes sound an octave lower. Write the original octave.</span>}
          </label>
        )}
        <fieldset
          disabled={pending || comparing}
          className="flex flex-wrap items-center gap-2"
          onKeyDown={pitchKeys(nudge)}
        >
          <legend className="sr-only">Compare a pitch with beat one</legend>
          <PitchSteps midi={pitch} min={48} max={96} nudge={nudge}>
            <Button
              size="sm"
              onClick={() => tryPitch(pitch)}
              icon={matching ? <Square size={14} aria-hidden /> : <Play size={14} aria-hidden />}
            >
              {matching ? "Stop" : `Compare ${displayToneName(pitch, t.key)}`}
            </Button>
          </PitchSteps>
          <span className="text-sm text-text-2">
            {matching
              ? audio.loading
                ? "Preparing music…"
                : [
                    `Piano · ${displayToneName(pitch - (sound === "lower" ? 12 : 0), t.key)}`,
                    "Opening beat",
                    "Together",
                  ][beat]
              : "↑ or ↓ by half steps. Shift moves an octave."}
          </span>
        </fieldset>
      </details>
      <div className="space-y-2">
        <p className="text-text-2">
          Write one note per beat, such as <code>note("a4 a4 a4")</code>, with the three pitches you hear. The
          number sets the octave.
        </p>
        <PartEditor
          label={solo ? "Melody alone" : "Melody in the band"}
          code={draft}
          band={band}
          lint={lint}
          onChange={edit}
          stop={audio.stop}
          run={() => {
            if (comparing || pending) return;
            try {
              play("mine", mine());
            } catch (e) {
              setProblem(e instanceof Error ? e.message : "Check your line.");
            }
          }}
        />
        <div className="flex flex-wrap gap-2">
          {listen("mine", "Play my line", mine, !draft.trim())}
          {(!take.first || both) && (
            <Button
              size="sm"
              variant="primary"
              loading={pending}
              onClick={() => void keep()}
              disabled={busy || !take.heard || played !== draft || checked}
            >
              {take.first ? "Check revision" : "Keep my take"}
            </Button>
          )}
          {take.first && !both && (
            <Button size="sm" onClick={() => move(other(part))}>
              Try the other line
            </Button>
          )}
        </div>
        {(problem || audio.error) && <p role="alert">{problem || audio.error}</p>}
        <p className="text-text-2" role="status">
          {message()}
        </p>
      </div>
      {both && reading && (
        <div className="space-y-3 border-t border-border pt-3">
          {checked && !same(target, reading.pitches) ? (
            <p className="font-medium">{jumpSummary(target, reading.pitches)}</p>
          ) : (
            <p className="font-medium">Which sound did you keep following?</p>
          )}
          {alignable && (
            <label className="flex items-start gap-2 text-text-2">
              <input
                type="checkbox"
                className="mt-1 accent-accent"
                disabled={busy}
                checked={aligned}
                onChange={(e) => align(e.currentTarget.checked)}
              />
              <span>
                Start both on C4.{" "}
                {aligned
                  ? "Compare the jumps on piano. Your written pitches stay as you played them."
                  : "Listen to the shape without the difference in starting pitch."}
              </span>
            </label>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {!aligned && jump && (
              <label className="flex flex-wrap items-center gap-2 text-text-2">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={detail}
                  disabled={busy}
                  onChange={(e) => hearJump(e.currentTarget.checked)}
                />
                Just this jump · {jump.description}
              </label>
            )}
            {!aligned && checked && canLower && (
              <label className="flex items-center gap-2 text-text-2">
                <input
                  type="checkbox"
                  className="accent-accent"
                  disabled={busy}
                  checked={shifted}
                  onChange={(e) => shiftDown(e.currentTarget.checked)}
                />
                Compare both an octave lower
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <BackToBack
              items={audio.playing || !checked ? [] : closeUp ? closeUp.items : pair}
              playLabel={aligned ? "Compare from C4" : "Melody then mine on piano"}
              onCurrent={(i) => compare(i !== null)}
              onPlayed={(_, i) => {
                // The first complete clip already exposed the target, even
                // when the learner stops before the reply has finished.
                if (i !== 0) return;
                apply({
                  aids: used(
                    latest.current.take,
                    closeUp ? "single jump" : aligned ? "same starting note" : "piano comparison",
                    ...(shifted ? ["octave lower" as const] : []),
                  ),
                });
              }}
            />
            {!solo && listen("expose", "Hear the melody alone", () => music(t, line(t, "mix"), false))}
          </div>
          {checked && !comparing && (
            <PracticeQuestion
              kind={
                same(target, reading.pitches)
                  ? "answer"
                  : target[0] !== reading.pitches[0]
                    ? "opening"
                    : "pitch"
              }
              stop={audio.stop}
            />
          )}
          <section className="space-y-2 rounded-control bg-surface-2 p-3" aria-label="Both takes">
            {([part, other(part)] as const).map((p) => {
              const x = r[p];
              const result = x.revision ?? x.first;
              if (!result) return null;
              const matched = same(t[p], result.pitches);
              return (
                <div key={p}>
                  <p role="status">
                    <strong>
                      {title(p)}
                      {x.revision ? " · revision" : ""}
                    </strong>
                    {" · "}
                    {x.draft === result.text ? hearFeedback(t[p], result.pitches) : "Changes to check."}
                  </p>
                  {p === part && checked && !aligned && result.pitches[0] !== target[0] && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {listen("first-notes", "Compare first notes on piano", () =>
                        compareOpening(t, part, Number(result.pitches[0]), shifted ? "lower" : "piano"),
                      )}
                      <span className="text-xs text-text-2">
                        Your note, the melody, then both{shifted ? " an octave lower" : ""}. Listen for
                        movement between the first two sounds.
                      </span>
                    </div>
                  )}
                  {p !== part && (!matched || x.draft !== result.text) && (
                    <Button variant="link" size="sm" onClick={() => move(p)}>
                      {p === "mix" ? "Revisit the band" : "Revisit the solo"}
                    </Button>
                  )}
                </div>
              );
            })}
          </section>
          <Button
            size="sm"
            variant="link"
            aria-expanded={show}
            onClick={() => {
              if (!show) apply({ help: true });
              reveal(!show);
            }}
          >
            {show ? "Hide notes" : "Show the three notes"}
          </Button>
          {show && (
            <div className="rounded-control bg-surface-2 p-2">
              <code>note("{target.map(t.name).join(" ")}")</code>
            </div>
          )}
          <details className="space-y-1">
            <summary className="cursor-pointer">My first takes</summary>
            {([r.first, other(r.first)] as const).map((p) => {
              const x = r[p];
              if (!x.first) return null;
              return (
                <div key={p} className="break-words text-text-2">
                  <strong>{title(p)}</strong> · {summary(x, (n) => displayToneName(n, t.key))}
                  <code className="block whitespace-pre-wrap [overflow-wrap:anywhere]">{x.first.text}</code>
                  {listen(`first-${p}`, p === "solo" ? "Hear first solo take" : "Hear first band take", () =>
                    music(t, pattern(t, x.first?.pitches ?? []), false),
                  )}
                </div>
              );
            })}
          </details>
          <label className="flex flex-col gap-1">
            What helped you find the line?
            <textarea
              rows={2}
              className="rounded-control border border-control-border bg-control p-2"
              maxLength={360}
              placeholder="Optional · Name the instrument, a leap or a sound you followed by mistake."
              value={r.reflection}
              onChange={(e) => change({ reflection: e.currentTarget.value })}
            />
          </label>
          <Button onClick={advance} disabled={busy} icon={<Ear className="size-4" aria-hidden />}>
            Fresh melody · band first
          </Button>
          {copy && bandTake && (
            <>
              <p className="text-text-2">
                Start a piece from your {r.mix.revision ? "revised" : "first"} band take.{" "}
                {r.mix.draft !== bandTake.text
                  ? "Check your latest edit to use it instead."
                  : "Keep your notes even if they differ from the recording."}
              </p>
              <StudioCopy
                song={copy}
                cue="Write an answer to your three notes."
                inLesson={false}
                stop={audio.stop}
                saveLabel={
                  r.mix.draft === bandTake.text
                    ? "Answer this line in Studio"
                    : "Use last checked band take in Studio"
                }
                note={r.reflection}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
