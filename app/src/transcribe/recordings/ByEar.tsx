import type { PracticeAid, PracticeTool, TranscriptionDetail } from "@oak/api";
import type { KeySpec, MeterId } from "@oak/content-kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { editableEditor } from "../../lib/editors.ts";
import { formatKey } from "../../lib/format.ts";
import { useTranscriptionSettings } from "../../lib/queries.ts";
import { usePreview } from "../../lib/use-preview.ts";
import { where as locationOf } from "../../listen/write/compare.ts";
import { useTutorContext } from "../../tutor/context.ts";
import { prepareQuestion } from "../../tutor/drafts.ts";
import { Button } from "../../ui/kit/Button.tsx";
import { Card } from "../../ui/kit/basics.tsx";
import { type DraftSpot, draftSpot, focusDraftSpot, selectionLabel } from "../../workbench/draft-spot.ts";
import { readingVersion } from "../readings.ts";
import { countLabel, tapCue } from "../recording-count.ts";
import type { TranscribeTransport } from "../transport.ts";
import { type Recording, scoreOf, type Voice } from "./catalog.ts";
import {
  beatPair,
  type Clip,
  checkPart,
  countCue,
  earClip,
  type Focus,
  isOutsideVoice,
  keyCue,
  openingPair,
  partOf,
  practiceQuestion,
  twoBeatClip,
} from "./check.ts";
import { grouping } from "./grouping.ts";
import { PartReview } from "./PartReview.tsx";
import { partProgress, suggestWholeLine } from "./progress.ts";
import { earLint, readTake } from "./read.ts";
import { changedReading, comparisonTakes } from "./takes.ts";
import { WriteVoicing } from "./WriteVoicing.tsx";

interface Props {
  project: TranscriptionDetail;
  editorId: string;
  recording: Recording;
  transport: TranscribeTransport;
  busy: boolean;
  onApply(change: {
    meter?: MeterId;
    countGrouping?: number[] | null;
    bpm?: number;
    downbeatS?: number;
    key?: KeySpec;
  }): void;
  code: string;
  getCode(): string;
  onKeep(): Promise<number | null>;
  saving: boolean;
}

const aids: Record<PracticeAid, string> = {
  pulse: "count feedback",
  count: "count shown",
  home: "key feedback",
  key: "key shown",
  part: "part feedback",
  solo: "isolated audio",
  compare: "matched sounds",
  written: "written notes",
};

const listeningTools: Record<PracticeTool, string> = {
  click: "count over recording",
  filter: "recording filter",
  taps: "tap a rhythm",
  pitch: "pitch comparison",
  slow: "slower playback",
};

function UsedTools({ project }: { project: TranscriptionDetail }) {
  const tried = project.settings?.listeningTools;
  if (!tried?.length) return null;
  const versions = [...new Set(tried.map((item) => item.afterVersion))].sort((a, b) => a - b);
  return (
    <details className="text-text-2">
      <summary className="cursor-pointer">Listening tools I tried</summary>
      {versions.map((v) => (
        <p key={v}>
          {v ? `First used after v${v}` : "Before the first save"} ·{" "}
          {tried
            .filter((t) => t.afterVersion === v)
            .map((t) => listeningTools[t.tool])
            .join(", ")}
        </p>
      ))}
      <p>These tools help you listen. Save your take before asking Oak to check it.</p>
    </details>
  );
}

export function ByEar({
  editorId,
  onKeep,
  saving,
  project,
  recording: r,
  transport,
  busy,
  onApply,
  code,
  getCode,
}: Props) {
  const [open, setOpen] = useState(false);
  const [showCount, setCount] = useState(false);
  const [showKey, setKey] = useState(false);
  const [count, setCheck] = useState<string | null>(null);
  const [key, setKeyCheck] = useState<string | null>(null);
  const countId = [
    project.meter,
    project.bpm,
    project.downbeatS,
    project.settings?.countGrouping?.join("+"),
  ].join("/");
  const keyId = project.key ? formatKey(project.key) : "";
  const put = useTranscriptionSettings();
  const first = project.settings?.firstCheck;
  const last = project.versions.at(-1);
  const note = (useAid: PracticeAid, checked?: { voice: Voice; draft: string }) => {
    const partDraft =
      checked &&
      last &&
      !last.reviewBeforeRun &&
      last.code === checked.draft &&
      !first?.parts?.[checked.voice]
        ? { voice: checked.voice, version: last.version }
        : undefined;
    if (partDraft || !first?.aids.includes(useAid))
      put.mutate({
        params: { id: project.id },
        body: { useAid, ...(partDraft ? { partDraft } : {}) },
      });
  };
  const started = !!code.trim() && code !== last?.code;
  const tuned = transport.state.semitones === 0 && !transport.state.cents;
  return (
    <Card className="flex flex-col gap-2 p-4 text-sm" id="by-ear-comparison" data-testid="by-ear">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-h3">By ear</h2>
        <Button data-ear-open size="sm" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Close self-check" : "Check by ear"}
        </Button>
      </div>
      {!open && !first && !last && (
        <p className="text-text-2">
          Try one part from memory. For a short check, choose First two pitches under Listen for.
        </p>
      )}
      <UsedTools project={project} />
      {first ? (
        <details className="text-text-2">
          <summary className="cursor-pointer">
            Before self-check{first.afterVersion ? ` · v${first.afterVersion}` : ""}
          </summary>
          <p>
            {[
              first.bpm ? `${first.bpm} BPM` : null,
              first.meter && countLabel(first.meter, first.countGrouping),
              first.key ? formatKey(first.key) : null,
            ]
              .filter(Boolean)
              .join(" · ") || "No count or key set."}{" "}
            {!first.afterVersion && "You started checking before saving a take."}
          </p>
          {first.parts && (
            <p>
              First saved checks ·{" "}
              {Object.entries(first.parts)
                .map(([name, saved]) => `${name} v${saved?.version}`)
                .join(" · ")}
            </p>
          )}
          <p>Used here · {first.aids.map((a) => aids[a]).join(", ")}</p>
        </details>
      ) : (
        !started &&
        last?.code.trim() && (
          <p className="text-text-2">Saved v{last.version}. You can compare it with later edits.</p>
        )
      )}
      {started && !first && (
        <Button size="sm" disabled={saving} onClick={() => void onKeep()}>
          Save before checking
        </Button>
      )}
      {put.isError && (
        <p className="text-issue" role="alert">
          Couldn’t save which checks you tried. Your notes are unchanged.
        </p>
      )}
      {open && (
        <>
          {!tuned && (
            <p role="status">
              Checks use the written pitches. Set transpose and fine tuning to zero to hear them at the
              original pitch.
            </p>
          )}
          <ComparePart
            onKeep={onKeep}
            saving={saving}
            editorId={editorId}
            note={note}
            r={r}
            transport={transport}
            code={code}
            getCode={getCode}
            project={project}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                note("pulse");
                setCheck(countId);
              }}
            >
              Check my count
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (!showCount) note("count");
                setCount(!showCount);
              }}
              aria-expanded={showCount}
            >
              {showCount ? "Hide count" : "Show Oak’s count"}
            </Button>
          </div>
          <div aria-live="polite" className="empty:hidden text-text-2">
            {count === countId && (
              <p>
                {countCue(r, project)} {r.pulse}
              </p>
            )}
            {showCount && (
              <div className="mt-1 flex flex-col items-start gap-1">
                <p>
                  {r.meter} · {r.bpm} BPM. {r.bars} bars, starting on the first beat. {tapCue(r.meter)}
                </p>
                <Button
                  size="sm"
                  disabled={
                    busy ||
                    (project.meter === r.meter &&
                      project.bpm === r.bpm &&
                      project.downbeatS === 0 &&
                      !project.settings?.countGrouping)
                  }
                  onClick={() => onApply({ meter: r.meter, bpm: r.bpm, downbeatS: 0, countGrouping: null })}
                >
                  Use this count
                </Button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                note("home");
                setKeyCheck(keyId);
              }}
            >
              Check my key
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (!showKey) note("key");
                setKey(!showKey);
              }}
              aria-expanded={showKey}
            >
              {showKey ? "Hide key" : "Show Oak’s key"}
            </Button>
          </div>
          <div aria-live="polite" className="empty:hidden text-text-2">
            {key === keyId && (
              <p>
                {keyCue(r, project.key)} {r.home}
              </p>
            )}
            {showKey && (
              <div className="mt-1 flex items-center gap-2">
                {formatKey(r.key)}
                <Button
                  size="sm"
                  disabled={busy || keyId === formatKey(r.key)}
                  onClick={() => onApply({ key: r.key })}
                >
                  Use this key
                </Button>
              </div>
            )}
          </div>
        </>
      )}
      {open && (
        <p className="text-text-2">
          Save your take to write a variation in Studio. Try two endings and explain which you’d keep.
        </p>
      )}
    </Card>
  );
}

function ComparePart({
  onKeep,
  saving,
  editorId,
  note,
  r,
  transport,
  code,
  getCode,
  project,
}: Pick<Props, "editorId" | "transport" | "code" | "getCode" | "project" | "onKeep" | "saving"> & {
  note(aid: PracticeAid, checked?: { voice: Voice; draft: string }): void;
  r: Recording;
}) {
  const tutor = useTutorContext(
    (s) =>
      s.availability === "ready" &&
      s.subject?.thread.subjectKind === "transcription" &&
      s.subject.thread.subjectId === project.id &&
      s.subject.tutorOpen,
  );
  const [focus, chooseFocus] = useState<Focus>("notes");
  const opening = focus === "opening";
  const [voice, chooseVoice] = useState<Voice>("melody");
  const first = project.settings?.firstCheck;
  const checkedDraft = readingVersion(project, first?.parts?.[voice]?.version ?? null);
  const [compareId, setCompareId] = useState("");
  const takes = useMemo(() => comparisonTakes(project, voice), [project, voice]);
  const selectedTake = takes.find((t) => t.id === compareId) ?? takes[0];
  const before = selectedTake?.version;
  const basis = selectedTake?.basis ?? project;
  const beforeLabel = selectedTake?.label;
  const [bar, setBar] = useState(0);
  const [through, setThrough] = useState(0);
  const followBars = Math.max(1, through - bar + 1);
  const chooseBar = (value: number) => {
    setBar(value);
    if (value !== bar) setThrough(value);
  };
  const [show, setShow] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const count = grouping(r, project);
  const context = [project.bpm, project.downbeatS, project.meter, project.key && formatKey(project.key)].join(
    "/",
  );
  const [checked, setStatus] = useState<{
    context: string;
    result: ReturnType<typeof checkPart> | null;
    code: string;
    spot: DraftSpot | null;
    message: string;
    phrase: boolean;
    question: string | null;
  } | null>(null);
  const status = checked?.context === context ? checked : null;
  const shift = transport.state.semitones;
  const pair = useMemo(
    () => (status?.code === code && status.result ? openingPair(status.result, voice, focus, shift) : null),
    [status, code, voice, focus, shift],
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [replyAt, setReplyAt] = useState(2);
  const [shortSpan, setShortSpan] = useState("");
  const [silent, setSilent] = useState({ source: false, draft: false });
  const audio = usePreview();
  const task = useRef<AbortController | null>(null);
  const cancel = () => {
    task.current?.abort();
    task.current = null;
    setPending(false);
    audio.stop();
  };
  const reset = () => {
    cancel();
    audio.clearError();
    setError(null);
    setStatus(null);
  };
  useEffect(() => {
    const off = transport.subscribe((state) => {
      if (state.playing) cancel();
    });
    return () => {
      off();
      task.current?.abort();
      audio.stop();
    };
  }, [transport]);
  const run = async (
    action: "phrase" | "check" | "before" | "spot" | "hold" | "pair" | Clip,
    selected = bar,
    mode = focus,
  ) => {
    cancel();
    audio.clearError();
    setError(null);
    const ctrl = new AbortController();
    task.current = ctrl;
    const draft = getCode();
    const needsDraft = action === "compare" || action === "check" || action === "before";
    const lint = earLint(r);
    const read = (source: string, mine = false) => readTake(r, ctrl.signal, source, mine ? project : r);
    setPending(true);
    transport.pause();
    try {
      if (action === "pair") {
        if (!pair || status?.code !== draft) return;
        note("compare");
        await audio.toggle({ ...pair, id: action, name: "First notes", lint, key: r.key });
        return;
      }
      if (action === "spot" || action === "hold") {
        if (status?.code !== draft || !status.result) return;
        const clip = twoBeatClip(r, status.result, transport.state.semitones, action === "hold");
        if (!clip) throw Error("Check this part again to find the note.");
        note("compare");
        setShortSpan(beatPair(clip.first, r.meter));
        setSilent({ source: clip.sourceSilent, draft: clip.draftSilent });
        await audio.toggle({
          id: action,
          name: "Two beats",
          code: clip.code,
          bars: clip.bars,
          meter: clip.meter,
          bpm: r.bpm * transport.state.rate,
          lint,
          key: r.key,
        });
        return;
      }
      if (needsDraft && !draft.trim()) throw Error(`Try one sound on a ${voice}: line first.`);
      const original =
        action === "before" && before
          ? await readTake(r, ctrl.signal, before.code, basis)
          : await read(scoreOf(r));
      if (ctrl.signal.aborted) return;
      const mine = needsDraft ? await read(draft, true) : [];
      if (ctrl.signal.aborted || (needsDraft && getCode() !== draft)) return;
      if (action === "before" && (!partOf(original, voice).length || !partOf(mine, voice).length))
        throw Error(`Choose a part written in both drafts. Look for ${voice}: in each.`);
      const result = needsDraft && action !== "before" ? checkPart(r, original, mine, voice, mode) : null;
      if (action === "check") {
        note("part", { voice, draft });
        const diff = result?.difference;
        const where = diff ? Math.floor(diff.at) : 0;
        const written =
          count.adjusted && diff && project.meter
            ? `In your draft, ${locationOf((diff.at * count.ratio[1]) / count.ratio[0], project.meter).toLowerCase()}. `
            : "";
        if (diff && mode !== "opening") chooseBar(where + 1);
        setStatus({
          result,
          phrase:
            !!result &&
            !!diff &&
            voice !== "drums" &&
            (voice !== "chords" || isOutsideVoice(mode)) &&
            mode !== "opening" &&
            mode !== "starts" &&
            mode !== "firstStarts" &&
            suggestWholeLine(partProgress(result.source, result.mine, r.meter, voice)),
          context,
          code: draft,
          spot: diff ? draftSpot(draft, partOf(mine, voice), diff) : null,
          question: diff ? practiceQuestion(voice, mode, where + 1, diff.cue) : null,
          message:
            mode === "opening"
              ? (diff?.cue ??
                "Both opening pitches match, including the octave. Check when those same two notes start.")
              : diff
                ? `${locationOf(diff.at, r.meter).replace(" · ", ", ")}. ${written}${diff.cue}`
                : mode === "firstStarts"
                  ? "Both opening notes start on time. Listen for the next one in the full mix."
                  : mode === "starts"
                    ? `All ${r.bars} bars match the starts. Keep this rhythm while you find the notes.`
                    : mode === "jumps"
                      ? `The jumps and starts match across all ${r.bars} bars. Check the starting pitch and holds next.`
                      : isOutsideVoice(mode)
                        ? `The ${mode} voice matches across all ${r.bars} bars. Choose Notes and holds to check the whole chord.`
                        : `All ${r.bars} bars match the written ${voice === "drums" ? "drum sounds and attacks" : `${voice === "chords" ? "chord" : voice} pitches, entrances and holds`}.${voice === "drums" ? " Listen to the accents too." : ""}`,
        });
        return;
      }
      const clip = earClip(
        original,
        voice,
        action === "phrase" ? 0 : Math.max(0, selected - 1),
        action === "phrase" || !selected ? r.bars : action === "follow" ? followBars : 1,
        transport.state.semitones,
        action === "before" ? "compare" : action === "phrase" ? "isolate" : action,
        mine,
        mode,
      );
      if (mode === "firstStarts" && clip.replyAt !== undefined) setReplyAt(clip.replyAt);
      if (action !== "before") note(action === "compare" ? "compare" : "solo");
      setSilent({ source: clip.sourceSilent, draft: clip.draftSilent });
      await audio.toggle({
        id: action,
        name: "By ear",
        bars: clip.bars,
        code: clip.code,
        meter: r.meter,
        bpm: r.bpm * transport.state.rate,
        lint,
        key: r.key,
      });
    } catch (e) {
      if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (task.current === ctrl) {
        task.current = null;
        setPending(false);
      }
    }
  };
  const playing = audio.playing;
  const firstPair = focus === "firstStarts" && (playing === "compare" || playing === "before");
  const second = audio.bar >= (firstPair ? replyAt : bar ? 1 : r.bars);
  const betweenPairs = firstPair && audio.bar === replyAt - 1 && !audio.loading;
  const audibleBar = firstPair ? 1 + (audio.bar % replyAt) : bar || 1 + (audio.bar % r.bars);
  const lineName = isOutsideVoice(focus) ? `${focus} voice` : voice;
  const whole = playing === "return" && second;
  const mine = (playing === "compare" || playing === "before") && second;
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-3" data-testid="recording-part">
      <p className="text-text-2">
        {opening
          ? "Play the first two notes you hear, one after the other. Only their pitches count here. A repeating line can play the same note twice."
          : "Compare one part using Oak’s count. Other readings can work."}
      </p>
      <div className="flex flex-wrap gap-2">
        <select
          className="h-8 rounded-control border border-border bg-surface px-2 text-text"
          aria-label="Part to compare"
          value={voice}
          onChange={(e) => {
            reset();
            setShow(false);
            chooseVoice(e.target.value as Voice);
            setCompareId("");
            if (
              isOutsideVoice(focus) ||
              ((focus === "jumps" || opening || focus === "firstStarts") &&
                ["chords", "drums"].includes(e.target.value))
            )
              chooseFocus("notes");
          }}
        >
          {Object.keys(r.parts).map((part) => (
            <option key={part} value={part}>
              {part}
            </option>
          ))}
        </select>
        <select
          className="h-8 rounded-control border border-border bg-surface px-2 text-text"
          aria-label="Listen for"
          value={focus}
          onChange={(e) => {
            reset();
            chooseFocus(e.target.value as Focus);
          }}
        >
          <option value="notes">{voice === "drums" ? "Drum sounds" : "Notes and holds"}</option>
          {(voice === "bass" || voice === "melody") && <option value="opening">First two pitches</option>}
          {(voice === "bass" || voice === "melody") && <option value="firstStarts">First two starts</option>}
          <option value="starts">Starts only</option>
          {voice === "chords" && (
            <>
              <option value="lower">Lower voice</option>
              <option value="upper">Upper voice</option>
            </>
          )}
          {(voice === "bass" || voice === "melody") && <option value="jumps">Jumps</option>}
        </select>
        {first && !checkedDraft && code.trim() && project.versions.at(-1)?.code !== code && (
          <Button size="sm" disabled={saving || pending} onClick={() => void onKeep()}>
            Save before checking
          </Button>
        )}
        <Button data-ear-check size="sm" disabled={pending} onClick={() => void run("check")}>
          {opening
            ? "Check first two"
            : focus === "firstStarts"
              ? "Check first two starts"
              : "Check this part"}
        </Button>
      </div>
      {opening && status?.code === code && status.result && !status.result.difference && (
        <Button
          size="sm"
          className="self-start"
          onClick={() => {
            reset();
            chooseFocus("firstStarts");
            chooseBar(1);
            void run("check", 1, "firstStarts");
          }}
          disabled={pending}
        >
          Check first two starts
        </Button>
      )}
      {focus === "firstStarts" && status?.code === code && status.result && !status.result.difference && (
        <Button
          size="sm"
          className="self-start"
          onClick={() => {
            reset();
            chooseFocus("starts");
            chooseBar(1);
          }}
        >
          Work on the whole rhythm
        </Button>
      )}
      {!opening && count.cue && status?.code === code && (
        <p className="rounded-control bg-surface-2 p-2 text-sm" data-testid="reading-count">
          {count.cue}
        </p>
      )}
      {takes.length > 1 && (
        <label className="flex flex-wrap items-center gap-2 text-text-2">
          Compare edits with
          <select
            className="h-8 max-w-full rounded-control border border-border bg-surface px-2 text-text"
            value={selectedTake?.id}
            onChange={(e) => {
              cancel();
              setError(null);
              audio.clearError();
              setCompareId(e.target.value);
            }}
          >
            {takes.map((take) => (
              <option key={take.id} value={take.id}>
                {take.label} · v{take.version.version}
              </option>
            ))}
          </select>
        </label>
      )}
      {selectedTake?.kind === "saved" && (
        <p className="text-xs text-text-2">
          Comparing v{before?.version} with your draft using the current key and count. Your draft stays in
          the editor.
        </p>
      )}
      {isOutsideVoice(focus) && (
        <p className="text-text-2">
          Follow the {focus === "lower" ? "lowest" : "highest"} note of each chord. Try a single{" "}
          <code>keys:</code> line first. Add the other voice on a <code>chords:</code> line or join the notes
          with a comma inside brackets.
        </p>
      )}
      {voice === "chords" && (
        <details className="text-text-2">
          <summary className="cursor-pointer">How do I write two notes together?</summary>
          <p>Use a comma for notes that sound together. A space moves time forward.</p>
          <code className="block my-1 break-words">keys: note("&lt;[c3,e3] [[d3,f3] [c3,e3]]&gt;")</code>
          <p>
            This example holds one chord through bar 1, then splits bar 2 in half. The outer brackets group
            both chords in one bar.
          </p>
        </details>
      )}
      {focus === "firstStarts" && (
        <p className="text-text-2">
          Source then mine plays the first two starts as taps, with one quiet bar between the pairs. Solo
          plays the instrument in the bars you choose.
        </p>
      )}
      {focus === "starts" && (
        <p className="text-text-2">
          Check this part compares every start across all {r.bars} bars. Try one repeated pitch. Source then
          mine plays the starts as taps. A whole chord counts as one tap.
        </p>
      )}
      {focus === "jumps" && (
        <p className="text-text-2">
          Source then mine moves the two lines to the same starting pitch. Compare the direction and size of
          each jump. Your code stays unchanged.
        </p>
      )}
      <p role="status" className="empty:hidden">
        {status?.code === code ? status.message : null}
      </p>
      {voice === "chords" && focus === "notes" && status?.code === code && status.result?.difference && (
        <p className="text-text-2">
          In Listen for, choose Lower voice or Upper voice to hear one line at a time.
        </p>
      )}
      {status?.code === code && status.result?.difference && (
        <div className="flex flex-wrap items-center gap-2">
          {pair && (
            <Button
              size="sm"
              disabled={pending && playing !== "pair"}
              onClick={() => (playing === "pair" ? cancel() : void run("pair"))}
            >
              {playing === "pair"
                ? "Stop first notes"
                : pair.first
                  ? "Compare first notes"
                  : "Compare this jump"}
            </Button>
          )}
          {!opening && (
            <Button
              size="sm"
              disabled={pending && playing !== "spot"}
              onClick={() => (playing === "spot" ? cancel() : void run("spot"))}
            >
              {playing === "spot" ? "Stop two beats" : "Hear two beats"}
            </Button>
          )}
          {status.result.difference.issue === "length" && (
            <Button
              size="sm"
              disabled={pending && playing !== "hold"}
              onClick={() => (playing === "hold" ? cancel() : void run("hold"))}
            >
              {playing === "hold" ? "Stop the hold" : "Hear just the hold"}
            </Button>
          )}
          {status.spot && (
            <Button
              size="sm"
              onClick={() => {
                if (status.spot) focusDraftSpot(editableEditor(editorId), code, status.spot);
              }}
            >
              {selectionLabel(status.spot)}
            </Button>
          )}
          {pair && (
            <p className="w-full text-text-2">
              {pair.raised && "Both bass notes play an octave higher on piano. "}
              {pair.first
                ? "Try one note too low and one too high. Narrow the gap, then listen in the mix."
                : "Keep the first pitch. Does the second repeat, go up or go down? How far?"}
            </p>
          )}
          {(playing === "spot" || playing === "hold") && (
            <span role="status" className="w-full">
              {audio.loading
                ? "Preparing…"
                : `${audio.bar < 1 ? "Source" : "Your draft"} · ${playing === "hold" ? "hold" : "two beats"}`}
              <span className="block text-text-2">{shortSpan}</span>
            </span>
          )}
          {status.result.difference.issue === "length" && (
            <p className="w-full text-text-2">
              In one group, <code>@</code> gives a note more time and <code>~</code> leaves space.{" "}
              {status.result.difference.extendHold ? (
                <>
                  Try taking time from the rest. For example, <code>[a4 ~ b4]</code> becomes{" "}
                  <code>[a4@2 b4]</code>.
                </>
              ) : (
                <>
                  Try leaving a rest. For example, <code>[a4@2 b4]</code> becomes <code>[a4 ~ b4]</code>.
                </>
              )}{" "}
              The B starts at the same time.
            </p>
          )}
          {status.spot?.repeated && <span className="text-text-2">This edit affects several sounds.</span>}
        </div>
      )}
      {tutor && status?.code === code && status.question && (
        <div>
          <Button
            size="sm"
            onClick={() => {
              if (status.question && status.code === getCode()) prepareQuestion(status.question);
            }}
          >
            Draft a tutor question
          </Button>
          <p className="mt-1 text-xs text-text-2">Review it before sending. The recording stays here.</p>
        </div>
      )}
      {status?.code === code && status.phrase && bar > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-control bg-surface-2 p-2">
          <Button
            size="sm"
            disabled={playing !== "phrase" && pending}
            onClick={() => (playing === "phrase" ? cancel() : void run("phrase"))}
          >
            {playing === "phrase" ? "Stop whole line" : `Hear the whole ${lineName}`}
          </Button>
          <p className="text-text-2">Picture each rise, fall or repeated note. Bar {bar} stays selected.</p>
        </div>
      )}
      {opening && (
        <p className="text-xs text-text-2">Bar playback below keeps the original rhythm of each line.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <select
          className="h-8 rounded-control border border-border bg-surface px-2 text-text"
          aria-label="Bars to hear"
          value={bar}
          onChange={(e) => {
            cancel();
            setError(null);
            chooseBar(Number(e.target.value));
          }}
        >
          <option value="0">All bars</option>
          {Array.from({ length: r.bars }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              Bar {i + 1}
            </option>
          ))}
        </select>
        {playing || pending ? (
          <Button size="sm" onClick={cancel}>
            Stop
          </Button>
        ) : (
          <>
            <Button size="sm" onClick={() => void run("isolate")}>
              Solo
            </Button>
            <Button size="sm" onClick={() => void run("return")}>
              Solo then ensemble
            </Button>
            <Button size="sm" onClick={() => void run("compare")}>
              Source then mine
            </Button>
            {before && changedReading(code, project, before.code, basis) && (
              <Button size="sm" onClick={() => void run("before")}>
                v{before.version} then mine
              </Button>
            )}
          </>
        )}
      </div>
      {bar > 0 && !playing && !pending && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void run("follow")}>
            Follow the {lineName}
          </Button>
          {bar < r.bars && (
            <label className="flex items-center gap-1">
              through
              <select
                aria-label="Follow through bar"
                className="h-8 rounded-control border border-border bg-surface px-2 py-1 text-text"
                value={through}
                onChange={(e) => setThrough(Number(e.currentTarget.value))}
              >
                {Array.from({ length: r.bars - bar + 1 }, (_, i) => (
                  <option key={i} value={bar + i}>
                    Bar {bar + i}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="flex-1 min-w-40 text-xs text-text-2">
            Tap each start in {followBars === 1 ? `bar ${bar}` : `bars ${bar}–${through}`}. Hear the line
            alone, with quiet backing, then in the full mix.
          </p>
        </div>
      )}
      <p role="status" className="text-text-2">
        {playing === "pair" && !audio.loading
          ? audio.bar < 1
            ? pair?.first
              ? "Source · first note twice"
              : "Source · opening pair"
            : pair?.first
              ? "Your draft · first note twice"
              : "Your draft · opening pair"
          : betweenPairs
            ? "One silent bar · Your draft is next"
            : playing === "follow" && !audio.loading
              ? `${audio.bar < followBars ? "Solo" : audio.bar < 2 * followBars ? "Quiet backing" : "Full mix"} · bar ${bar + (audio.bar % followBars)} · follow the ${lineName}`
              : playing === "hold"
                ? "Same pitch both times. Which tick is the last one under the sound?"
                : playing === "spot"
                  ? "The quiet clicks keep the beat through rests."
                  : playing === "phrase" && !audio.loading
                    ? `Whole ${lineName} · bar ${audio.bar + 1} of ${r.bars}`
                    : playing && !audio.loading
                      ? `${whole ? "Ensemble" : mine ? "Your draft" : playing === "before" ? `${beforeLabel} · v${before?.version}` : "Source"} · bar ${audibleBar}${!whole && (mine ? silent.draft : silent.source) ? " · silent" : ""}`
                      : pending || audio.loading
                        ? "Preparing the part…"
                        : focus !== "notes"
                          ? "Solo keeps the original sounds."
                          : voice === "drums"
                            ? "Compare the attacks, then the sounds."
                            : "Source then mine puts both parts on the same sound."}
      </p>
      {!bar && !playing && !pending && (
        <p className="text-xs text-text-2">
          Choose a starting bar to follow this part as the other players come back in.
        </p>
      )}
      {status?.code === code && status.result && focus === "notes" && (
        <PartReview
          key={`${voice}/${selectedTake?.id}/${before?.version}/${context}`}
          before={before}
          basis={basis}
          kind={selectedTake?.kind}
          busy={pending || !!playing}
          onCompare={(selected) => {
            chooseBar(selected);
            void run("before", selected);
          }}
          open={reviewOpen}
          setOpen={setReviewOpen}
          project={project}
          recording={r}
          code={code}
          voice={voice}
          source={status.result.source}
          mine={status.result.mine}
        />
      )}
      {voice === "chords" &&
        focus === "notes" &&
        status?.code === code &&
        status.result?.difference &&
        status.result.mine.some((e) => e.pitchSource === "voicing") && (
          <WriteVoicing
            editorId={editorId}
            code={code}
            mine={status.result.mine}
            project={project}
            recording={r}
            onEdit={() => {
              cancel();
              transport.pause();
            }}
          />
        )}
      {(error || audio.error) && (
        <p role="alert" className="text-issue">
          {error || audio.error}
        </p>
      )}
      <Button
        size="sm"
        variant="ghost"
        aria-expanded={show}
        onClick={() => {
          if (!show) note("written");
          setShow(!show);
        }}
      >
        {show ? "Hide written part" : `Show written ${voice}`}
      </Button>
      {show && (
        <pre className="whitespace-pre-wrap break-all rounded-control bg-surface p-2 text-xs">
          <code>
            {voice}: {r.parts[voice]}
          </code>
        </pre>
      )}
    </div>
  );
}
