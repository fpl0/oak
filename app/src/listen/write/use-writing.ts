import type { ListeningRecall, ListeningResult, ListeningTake } from "@oak/api";
import { useCallback, useEffect, useRef, useState } from "react";
import { pulseAt } from "../../lib/meter.ts";
import { onAudioStop } from "../../lib/oak.ts";
import { useApiMutation } from "../../lib/queries.ts";
import { useUnlockedSet } from "../../lib/unlocked.ts";
import { usePreview } from "../../lib/use-preview.ts";
import { studioLint } from "../../studio/model.ts";
import type { StarterSong } from "../../studio/templates.ts";
import { countIn, countInUnit } from "../count-in.ts";
import type { Rebuild } from "../rebuild/types.ts";
import { checkPhrase, type WritingDifference } from "./check.ts";
import {
  changeBrief,
  completeMatch,
  type Draft,
  finishPhrasing,
  nextTake,
  readVisit,
  saveLine,
  showStarter,
  switchReply,
  takeLine,
  withSupports,
} from "./draft.ts";
import { useFirstRevision } from "./FirstDraft.tsx";
import { barSong, rehearseBar, studyKey, writingSong } from "./phrase.ts";
import { usePlayAfterCount, useReplyLength } from "./ReplyLength.tsx";
import {
  bandPractice,
  barStages,
  listeningSupports,
  type Rehearsal,
  rehearsalOf,
  withBand,
} from "./rehearse.ts";
import type { WritingStudy } from "./types.ts";

export type Player =
  | "target"
  | "mine"
  | "pair"
  | "target-bar"
  | "mine-bar"
  | "jump"
  | "versions"
  | "other"
  | Rehearsal;
export function useWriting(
  p: Rebuild,
  s: WritingStudy,
  history: ListeningRecall | undefined,
  day: string | undefined,
  takes: readonly ListeningTake[],
  dueReview = false,
) {
  const [{ draft, previous }, setVisit] = useState(() =>
    readVisit(s, { previous: history?.take, day, attempted: takes.map((t) => t.take), due: dueReview }),
  );
  // A correction in another tab or an earlier visit still belongs to this
  // unfinished first match. A later replay after a match stands on its own.
  const take = takes.find((t) => t.take === draft.take);
  const guided = draft.helped || take?.result === "retry";
  const [resumed, setResumed] = useState(
    () => draft.reply !== null || draft.line !== s.starter || draft.helped,
  );
  const [heard, setHeard] = useState(false);
  const [auditioned, setAuditioned] = useState(false);
  const [together, setTogether] = useState(false);
  const [slow, setSlow] = useState(false);
  const [solo, setSolo] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [shown, setShown] = useState(false);
  const [checking, setChecking] = useState(false);
  const [issue, setIssue] = useState("");
  const [difference, setDifference] = useState<WritingDifference | null>(null);
  const [beat, setBeat] = useState(0);
  const [count, setCount] = useState("");
  const [countAt, setCountAt] = useState<number | null>(null);
  const [change, setChange] = useState<WritingDifference | null>(null);
  const pending = useRef<AbortController | null>(null);
  const record = useApiMutation("listening.record", ["listening.history", "listening.takes"]);
  const { unlocked } = useUnlockedSet();
  const meter = p.meter ?? "4/4";
  const lint = studioLint(unlocked, meter, studyKey(p));
  const refinement = typeof draft.phrasing === "object" ? draft.phrasing : null;
  const composing = draft.reply !== null && !refinement;
  const code = refinement?.code ?? draft.reply ?? draft.line;
  const target = takeLine(s, draft);
  const revision = useFirstRevision(p, s, lint, draft.firstPlay, composing ? draft.line : null);
  const spot = refinement?.at ?? draft.listenAt;
  const lastSpot = !composing && spot !== undefined && spot < p.bars ? spot : null;
  const focusAt = composing ? change?.at : (difference?.at ?? lastSpot);
  const barAt = useRef(0);
  const [picked, setPicked] = useState<number | null>(null);
  const player = usePreview(
    (id) => {
      if (id === "target" || (refinement && id === "target-bar")) setHeard(true);
      if (id === "mine") setAuditioned(true);
      if (id === "pair") setTogether(true);
    },
    (pos) => {
      if (count) setCountAt(countInUnit(pos, meter));
      setBeat(count && pos < 1 ? -1 : pulseAt(pos + barAt.current - (count ? 1 : 0), meter));
    },
  );
  useEffect(() => () => pending.current?.abort(), []);
  const update = useCallback(
    (d: Draft, paused = previous) => {
      saveLine(s, d, day, undefined, paused);
      setVisit({ draft: d, previous: paused });
    },
    [s, day, previous],
  );
  useEffect(() => {
    if (
      auditioned &&
      draft.reply === null &&
      !draft.firstPlay &&
      draft.line.trim() &&
      draft.line.trim() !== s.starter
    )
      update({
        ...draft,
        firstPlay: draft.line,
        ...(draft.supports ? { firstSupports: draft.supports } : {}),
      });
  }, [auditioned, draft, s.starter, update]);
  const span = useReplyLength(p, s, lint, composing ? draft.reply : null, {
    length: composing ? (draft.replyBars ?? 0) : 0,
    setLength: (length) => update({ ...draft, replyBars: length }),
  });
  const other = composing ? draft.otherReply : undefined;
  const otherSpan = useReplyLength(p, s, lint, other?.code ?? null, {
    length: other?.length ?? 0,
  });
  const aFirst = other?.slot === "A";
  const barsA = aFirst ? otherSpan.bars : span.bars;
  const practiceBars = composing ? Math.min(p.bars, span.bars) : p.bars;
  const selectedBar = Math.min(practiceBars - 1, picked ?? Math.floor(focusAt ?? 0));
  const shortcut = usePlayAfterCount(span, () => play("mine"));
  // Capture listening supports on sounding playback. Failed loads and an
  // interrupted count-in do not put a mark on the learner's take.
  useEffect(() => {
    if (!player.playing || player.loading) return;
    if (player.playing === "jump") {
      const now = withSupports(draft, "jump");
      if (now !== draft) update(now);
      return;
    }
    if (player.bar < Number(!!count)) return;
    const changed = withSupports(
      draft,
      ...listeningSupports(player.playing, solo, slow, player.bar - Number(!!count)),
    );
    if (changed !== draft) update(changed);
  }, [player.playing, player.loading, player.bar, count, draft, update, solo, slow]);
  const cancel = (keepTarget = false) => {
    shortcut.clear();
    pending.current?.abort();
    pending.current = null;
    setChecking(false);
    if (!keepTarget || player.playing !== "target") player.stop();
    player.clearError();
    setIssue("");
  };
  const clearComparison = () => {
    cancel();
    setAuditioned(false);
    setTogether(false);
    setChange(null);
    setPicked(null);
  };
  const edit = (text: string) => {
    setResumed(false);
    cancel(true);
    setDifference(null);
    setAuditioned(false);
    setTogether(false);
    setChange(null);
    if (refinement) update({ ...draft, phrasing: { ...refinement, code: text } });
    else update(composing ? { ...draft, reply: text } : { ...draft, line: text });
  };
  const load = (d: Draft) => {
    cancel();
    // Changing takes always returns to the full mix. Listening supports stay with their original take.
    setSlow(false);
    setSolo(false);
    setResumed(false);
    setPicked(null);
    setShown(false);
    setShowHint(false);
    setHeard(false);
    setDifference(null);
    setAuditioned(false);
    setTogether(false);
    setChange(null);
    update(d, draft);
  };
  const notify = (result: ListeningResult["result"], attempt: Draft = draft) =>
    record.mutate({
      body: {
        unit: s.unit,
        result,
        take: attempt.take,
        supports: attempt.supports,
        ...(attempt.setup ? { setup: attempt.setup } : {}),
      },
    });
  const help = (reveal: boolean) => {
    // A check already in flight captured the earlier, unassisted draft.
    // It must not be able to undo this reveal when the analysis returns.
    if (pending.current) cancel();
    if (reveal) setShown(!shown);
    else setShowHint(!showHint);
    const changed = withSupports(draft, reveal ? "example" : "tip");
    if (changed !== draft || !draft.helped) notify("retry", changed);
    update({ ...changed, helped: true });
  };
  const inspect = async (
    mode: "match" | "holds" | "reply" | "rhythm",
    onRead: (d: WritingDifference | null) => void,
  ) => {
    cancel();
    const active = new AbortController();
    pending.current = active;
    // Play both checks the answer before the transport has anything to stop.
    // A panic during that check cancels only the pending playback request.
    const unsubscribe = mode === "reply" ? onAudioStop(active, () => cancel()) : undefined;
    setChecking(true);
    try {
      const diff = await checkPhrase(
        p,
        s,
        lint,
        mode === "reply" ? draft.line : target,
        mode === "holds" ? (refinement?.code ?? draft.line) : code,
        mode,
        active.signal,
        span.bars,
      );
      if (!active.signal.aborted) onRead(diff);
    } catch (error) {
      if (!active.signal.aborted)
        setIssue(error instanceof Error ? error.message : "The comparison stopped. Try again.");
    } finally {
      unsubscribe?.();
      if (pending.current === active) {
        pending.current = null;
        setChecking(false);
      }
    }
  };
  const check = (mode: "match" | "rhythm" = "match") =>
    inspect(mode, (diff) => {
      const attempt = mode === "rhythm" ? withSupports(draft, "rhythm") : draft;
      if (diff) {
        setDifference(diff);
        setPicked(null);
        const corrected = withSupports(attempt, "correction");
        update({ ...corrected, helped: true, listenAt: diff.at });
        // Checking the rhythm of a pitch miss is still the same attempt.
        if (!difference) notify("retry", corrected);
      } else if (mode === "rhythm") {
        // A successful rhythm check alone never sets a review date or
        // changes the editor. A fresh full check must still hear every pitch.
        if (difference?.issue === "pitch") {
          // Keep the unresolved pitch, its location and the listening comparison.
          update({ ...attempt, rhythmLine: code });
          return;
        }
        const { listenAt: _last, ...current } = attempt;
        setDifference(null);
        setPicked(null);
        update({ ...current, rhythmLine: code });
      } else {
        const matched = completeMatch(draft, take);
        notify(matched.helped ? "guided" : "independent", matched);
        setDifference(null);
        setShowHint(false);
        setShown(false);
        setAuditioned(false);
        // The response gets its own editor and undo history. Its source is what actually matched.
        update(matched);
      }
    });
  // The original take has already earned its review. Comparing a copy with
  // the recording never posts another attempt or changes the help history.
  const checkHolds = () =>
    inspect("holds", (diff) => {
      if (refinement || diff) {
        setResumed(false);
        setAuditioned(false);
        setTogether(false);
        setPicked(null);
        setChange(null);
      }
      setDifference(diff);
      if (diff) {
        setHeard(false);
        update({ ...draft, phrasing: { code: refinement?.code ?? draft.line, at: diff.at } });
      } else {
        update(finishPhrasing(draft, true));
      }
    });
  const play = (id: Player) => {
    shortcut.clear();
    if (player.playing === id) {
      player.stop();
      return;
    }
    if (
      composing &&
      !span.ready &&
      (id === "mine" || id === "pair" || id === "alternate" || id === "backing")
    )
      return;
    cancel();
    if (id === "jump") {
      const pair = difference?.pair;
      if (!pair || code !== difference.draft) return;
      void player.toggle({
        id,
        name: "Pitch comparison",
        code: pair.code,
        bars: pair.bars,
        bpm: pair.bpm,
        meter: pair.meter,
        key: studyKey(p),
        lint: { ...lint, meter: pair.meter },
      });
      return;
    }
    if (id === "versions" || id === "other") {
      if (!other || !otherSpan.ready || (id === "versions" && !span.ready)) return;
      const one = id === "other";
      try {
        const song = writingSong(
          { ...p, bars: one ? otherSpan.bars : barsA },
          s,
          one || aFirst ? other.code : code,
          {
            solo: true,
            slow,
            ...(one
              ? {}
              : {
                  spaceBetween: true,
                  reply: aFirst ? code : other.code,
                  replyBars: aFirst ? span.bars : otherSpan.bars,
                }),
          },
        );
        barAt.current = 0;
        setCountAt(null);
        setBeat(count ? -1 : 0);
        void player.toggle({
          ...countIn(song, count),
          lint,
          id,
          name: one ? `Reply ${other.slot}` : "Reply A then reply B",
        });
      } catch (e) {
        setIssue(e instanceof Error ? e.message : "Check both patterns.");
      }
      return;
    }
    let song: StarterSong;
    const focus = id === "target-bar" || id === "mine-bar";
    const exercise = rehearsalOf(id);
    const bar =
      id === "revision" && revision
        ? revision.bar
        : exercise
          ? selectedBar
          : focus && focusAt != null
            ? Math.floor(focusAt)
            : 0;
    try {
      const part =
        id === "target" || id === "target-bar"
          ? composing
            ? draft.line
            : target
          : id === "pair"
            ? draft.line
            : code;
      const call = composing ? draft.line : target;
      const band = composing && (id === "mine" || id === "mine-bar") ? { ...p, bars: span.bars } : p;
      song =
        id === "revision" && draft.firstPlay && revision
          ? rehearseBar(p, s, draft.firstPlay, bar, slow, draft.line)
          : id === "backing"
            ? withBand(p, s, call, code, bar, slow)
            : exercise
              ? id === "follow" || id === "rhythm"
                ? bandPractice(p, s, call, bar, slow, id === "rhythm" ? code : undefined)
                : rehearseBar(p, s, call, bar, slow, id === "alternate" ? code : undefined)
              : focus
                ? barSong(band, s, part, bar, slow, composing && !solo)
                : writingSong(band, s, part, {
                    solo,
                    slow,
                    ...(id === "pair" ? { reply: code, replyBars: span.bars } : {}),
                  });
    } catch (e) {
      setIssue(e instanceof Error ? e.message : "Check the pattern.");
      return;
    }
    const start = () => {
      barAt.current = exercise ? 0 : bar;
      setCountAt(null);
      setBeat(count ? -1 : pulseAt(barAt.current, meter));
      void player.toggle({
        ...countIn(song, count),
        lint,
        id,
        name: exercise
          ? `${s.name} · bar ${bar + 1}`
          : id.startsWith("target")
            ? s.name
            : id === "pair"
              ? "Call and reply"
              : "My part",
      });
    };
    if (id !== "pair") {
      start();
      return;
    }
    void inspect("reply", (diff) => {
      if (!diff) {
        setIssue("Both parts sound the same on this check. Try moving one attack or changing a note.");
        return;
      }
      if (diff.issue === "silent") {
        setIssue("Give your reply at least one sound before playing both parts.");
        return;
      }
      setChange(diff);
      start();
    });
  };
  const fresh = (blank: boolean) => load(nextTake(s, draft, blank));
  const complete = composing && change !== null && together;
  const rehearsal = rehearsalOf(player.playing);
  return {
    draft,
    take,
    guided,
    revision,
    resumed,
    span,
    practiceBars,
    run: shortcut.run,
    clearComparison,
    other,
    otherSpan,
    switchReply: () => {
      clearComparison();
      setResumed(false);
      update(switchReply(draft));
    },
    setOwnIdea: (free: boolean) => {
      cancel();
      update(changeBrief(draft, free));
    },
    versionStage:
      player.playing === "versions" && !player.loading && beat >= 0
        ? player.bar - Number(!!count) < barsA
          ? "A"
          : player.bar - Number(!!count) === barsA
            ? "pause"
            : "B"
        : null,
    reflect: (reflection: string) => update({ ...draft, reflection }),
    pulseBars:
      player.playing === "versions"
        ? span.bars + otherSpan.bars + 1
        : player.playing === "other"
          ? otherSpan.bars
          : player.playing === "pair"
            ? p.bars + span.bars
            : player.playing === "mine" || player.playing === "mine-bar"
              ? span.bars
              : p.bars,
    code,
    target,
    composing,
    refining: !!refinement,
    checkHolds,
    leaveHolds: () => {
      clearComparison();
      setDifference(null);
      setResumed(false);
      update(finishPhrasing(draft, false));
    },
    heard,
    auditioned,
    slow,
    solo,
    shown,
    showHint,
    issue: issue || player.error,
    difference,
    lastSpot,
    pitchStage: player.playing === "jump" && !player.loading ? player.bar : null,
    selectedBar,
    selectBar: (n: number) => {
      cancel();
      setPicked(n);
    },
    rehearsal: rehearsal
      ? {
          step: player.loading ? -1 : player.bar - Number(!!count),
          stages: barStages(rehearsal, composing),
        }
      : null,
    replyChange: complete ? change : null,
    beat,
    playing: player.playing,
    loading: player.loading,
    checking,
    recording: record.isPending,
    recordFailed: record.isError,
    retryRecord: () => {
      if (record.variables) record.mutate(record.variables);
    },
    markSupport: (aid: "keys" | "cue") => {
      const next = withSupports(draft, aid);
      if (next !== draft) {
        if (pending.current) cancel();
        update(next);
      }
    },
    play,
    check,
    edit,
    help,
    stop: () => cancel(),
    lint,
    count,
    countAt,
    changeCount: (v: string) => {
      cancel();
      setCount(v);
    },
    changeSpeed: () => {
      cancel();
      setSlow(!slow);
    },
    changeMix: () => {
      cancel();
      setSolo(!solo);
    },
    another: () => fresh(false),
    blank: () => fresh(true),
    showStarter: () => {
      const next = showStarter(s, draft);
      if (next !== draft) {
        cancel(true);
        update(next);
      }
    },
    undo: previous ? () => load(previous) : null,
    savedReply: previous?.reply != null && typeof previous.phrasing !== "object" ? previous.take : null,
    combined: complete,
    song:
      composing && (complete || code === draft.line)
        ? writingSong(p, s, draft.line, complete ? { reply: code, replyBars: span.bars } : {})
        : null,
  };
}
