// Settings › Listening pass › Proposed changes (spec docs/superpowers/specs/2026-11-26-feedback-design.md §3): each
// proposal plays as A · Now against B · Proposed, looping its bars, and the owner answers Keep, Adopt or Neither.
// Keys while the page has focus (not in a text field): A and B play a side, S stops, 1 / 2 / 3 answer.
import type { ProposalMark, ProposalVerdict } from "@oak/api";
import { clsx } from "clsx";
import { Play, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { type ExampleCode, proposals } from "../../../../../content/proposals/index.ts";
import { useProposalMark, useProposalMarks } from "../../../lib/queries.ts";
import { Button } from "../../../ui/kit/Button.tsx";
import { Card, Chip, EmptyState } from "../../../ui/kit/basics.tsx";
import { Callout } from "../../../ui/kit/Controls.tsx";
import { Switch } from "../../../ui/kit/Field.tsx";
import { toast } from "../../../ui/kit/Toast.tsx";
import {
  type ProposalSound,
  playSide,
  type Side,
  stopProposal,
  useProposalPlayer,
} from "./proposal-player.ts";
import {
  baseLabel,
  loopLabel,
  marksByRef,
  nextOpen,
  PROPOSAL_VERDICT_HINT,
  PROPOSAL_VERDICT_LABEL,
  type ProposalItem,
  type ProposalStatus,
  proposalCounts,
  proposalItems,
  proposalStatus,
  visibleProposals,
} from "./proposals.ts";

const VERDICT_ORDER: readonly ProposalVerdict[] = ["keep", "adopt", "neither"];

const STATUS_CHIP: Record<ProposalStatus, { label: string; tone: "neutral" | "accent" | "amber" | "issue" }> =
  {
    unheard: { label: "not heard", tone: "neutral" },
    keep: { label: "Keep", tone: "accent" },
    adopt: { label: "Adopt", tone: "accent" },
    neither: { label: "Neither", tone: "issue" },
    changed: { label: "changed since", tone: "amber" },
  };

function soundOf(item: ProposalItem): ProposalSound | null {
  const r = item.resolved;
  if (r.status !== "ready") return null;
  return {
    id: item.def.id,
    hash: r.hash,
    before: r.before,
    after: r.after,
    bpm: r.bpm,
    key: r.key,
    meter: r.meter,
    bars: r.bars,
    loop: item.def.loop,
    profile: item.def.base.kind === "song" || item.def.base.kind === "band" ? "band" : "content",
  };
}

const typing = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function ProposalsPane({ examples }: { examples: ReadonlyMap<string, ExampleCode> }) {
  const items = useMemo(() => proposalItems(proposals, examples), [examples]);
  const marksQ = useProposalMarks();
  const save = useProposalMark();
  const marks = marksByRef((marksQ.data?.items ?? []) as ProposalMark[]);
  const [openOnly, setOpenOnly] = useState(true);
  const [advance, setAdvance] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const player = useProposalPlayer();
  const counts = proposalCounts(items, marks);
  const list = visibleProposals(items, marks, openOnly);
  const current = items.find((it) => it.def.id === selected) ?? null;
  const sound = current ? soundOf(current) : null;
  const mark = current ? marks[current.def.id] : undefined;
  const status = current ? proposalStatus(current, mark) : "unheard";
  const storeDown = marksQ.isError;

  // Start on the first proposal still to decide.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !marksQ.isSuccess) return;
    started.current = true;
    const first = nextOpen(items, marks, null);
    if (first) setSelected(first);
  }, [marksQ.isSuccess]);

  // Stop on leaving the page.
  useEffect(() => () => stopProposal(), []);

  const select = (id: string) => {
    if (id !== selected) stopProposal();
    setSelected(id);
    setNote(marks[id]?.note ?? "");
  };

  const play = (side: Side) => {
    if (!current || !sound) return;
    void playSide(sound, side, current.def.title);
  };

  const decide = (verdict: ProposalVerdict) => {
    if (!current || !sound || storeDown || save.isPending) return;
    const id = current.def.id;
    save.mutate(
      { params: { ref: id }, body: { hash: sound.hash, verdict, note } },
      {
        onSuccess: (saved) => {
          toast.success(`${PROPOSAL_VERDICT_LABEL[verdict]}: ${current.def.title}`);
          if (!advance) return;
          const next = nextOpen(items, { ...marks, [id]: saved as ProposalMark }, id);
          if (!next) {
            stopProposal();
            return;
          }
          const wasPlaying = useProposalPlayer.getState().playing !== null;
          select(next);
          const nextItem = items.find((it) => it.def.id === next);
          const nextSound = nextItem ? soundOf(nextItem) : null;
          if (wasPlaying && nextItem && nextSound) void playSide(nextSound, "now", nextItem.def.title);
          else stopProposal();
        },
        onError: (e) => toast.error("Verdict not saved", e.message),
      },
    );
  };

  // A / B / S and 1 / 2 / 3, outside text fields.
  const keys = useRef({ play, decide });
  keys.current = { play, decide };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (document.querySelector("dialog[open]")) return;
      const k = e.key.toLowerCase();
      const act =
        k === "a"
          ? () => keys.current.play("now")
          : k === "b"
            ? () => keys.current.play("proposed")
            : k === "s"
              ? stopProposal
              : k === "1" || k === "2" || k === "3"
                ? () => keys.current.decide(VERDICT_ORDER[Number(k) - 1] as ProposalVerdict)
                : null;
      if (!act) return;
      e.preventDefault();
      act();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const playingSide = player.playing?.id === current?.def.id ? player.playing?.side : null;
  const loadingSide = player.loading?.id === current?.def.id ? player.loading?.side : null;
  const error = current ? player.errors[current.def.id] : "";

  return (
    <div className="flex flex-col gap-3" data-testid="proposals-pane">
      <p className="text-sm text-text-2" data-testid="proposals-counts">
        Changes reviewers proposed in writing, never heard. Play A · Now and B · Proposed, then choose.{" "}
        {counts.open} to decide, {counts.decided} decided
        {counts.applied > 0 ? `, ${counts.applied} already in the songs` : ""}.
      </p>
      {storeDown && (
        <Callout tone="attention" title="Verdicts cannot be saved right now">
          Oak did not answer when asked for them. You can still play everything.
        </Callout>
      )}
      {counts.broken > 0 && (
        <Callout tone="attention" title="Some proposals no longer fit the code">
          {counts.broken} proposal{counts.broken === 1 ? "" : "s"} could not be placed on today's code (it
          changed since they were written). They are listed with the reason.
        </Callout>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
        <Card className="flex max-h-[calc(100dvh-260px)] min-h-[320px] flex-col p-0">
          <div className="flex flex-col gap-2 border-b border-border p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span id="proposals-open">Only what is still to decide</span>
              <Switch checked={openOnly} onChange={setOpenOnly} describedBy="proposals-open" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span id="proposals-advance">Go to the next one after each verdict</span>
              <Switch checked={advance} onChange={setAdvance} describedBy="proposals-advance" />
            </div>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto p-2" data-testid="proposals-list">
            {list.map((it, i) => {
              const st = it.resolved.status === "broken" ? null : proposalStatus(it, marks[it.def.id]);
              const header = it.def.area !== list[i - 1]?.def.area ? it.def.area : null;
              return [
                header && (
                  <li key={`g-${header}`} className="px-2 pt-3 pb-1 text-sm font-semibold text-text-2">
                    {header}
                  </li>
                ),
                <li key={it.def.id} data-ref={it.def.id} data-status={st ?? "broken"}>
                  <button
                    type="button"
                    onClick={() => select(it.def.id)}
                    aria-current={it.def.id === selected ? "true" : undefined}
                    className={clsx(
                      "flex w-full items-center gap-2 rounded-control px-2 py-1 text-left text-sm hover:bg-surface-2",
                      it.def.id === selected && "bg-lane-in",
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{it.def.title}</span>
                    {st ? (
                      <Chip tone={STATUS_CHIP[st].tone} className="h-5 text-[0.75rem]">
                        {STATUS_CHIP[st].label}
                      </Chip>
                    ) : (
                      <Chip tone="issue" className="h-5 text-[0.75rem]">
                        does not fit
                      </Chip>
                    )}
                  </button>
                </li>,
              ];
            })}
            {list.length === 0 && (
              <li className="p-3 text-sm text-text-2">
                {openOnly && items.length > 0
                  ? "Every proposal has a verdict. Your choices are saved on this device."
                  : "No proposals."}
              </li>
            )}
          </ul>
        </Card>
        <section aria-label="Selected proposal" className="flex min-w-0 flex-col gap-3">
          {current ? (
            <>
              <div className="flex flex-col gap-1">
                <h3 className="text-h3">{current.def.title}</h3>
                <p className="text-sm text-text-2">
                  {baseLabel(current.def)} · {loopLabel(current.def.loop)}
                  {mark && ` · your verdict: ${PROPOSAL_VERDICT_LABEL[mark.verdict]}`}
                  {status === "changed" ? " (the code changed since)" : ""}
                </p>
              </div>
              <Card className="flex flex-col gap-3 p-4">
                <p className="text-body">
                  <span className="font-semibold">Listen for: </span>
                  {current.def.listenFor}
                </p>
                {current.resolved.status === "broken" ? (
                  <Callout tone="attention" title="This proposal does not fit today's code">
                    {current.resolved.reason}
                  </Callout>
                ) : (
                  <div className="flex flex-wrap items-center gap-2" data-testid="proposal-ab">
                    {(["now", "proposed"] as const).map((side) => (
                      <Button
                        key={side}
                        variant={playingSide === side ? "primary" : "secondary"}
                        aria-pressed={playingSide === side}
                        loading={loadingSide === side}
                        icon={<Play aria-hidden className="size-4" />}
                        onClick={() => play(side)}
                        data-testid={`proposal-${side}`}
                      >
                        {side === "now" ? "A · Now" : "B · Proposed"}
                      </Button>
                    ))}
                    <Button
                      variant="ghost"
                      icon={<Square aria-hidden className="size-4" />}
                      onClick={stopProposal}
                      disabled={!playingSide && !loadingSide}
                    >
                      Stop
                    </Button>
                    <span className="text-sm text-text-2" aria-live="polite">
                      {playingSide
                        ? `Playing ${playingSide === "now" ? "Now" : "Proposed"}, ${loopLabel(current.def.loop)} on a loop`
                        : "Each switch starts the loop again. Keys: A, B, S to stop."}
                    </span>
                  </div>
                )}
                {error ? <p className="text-sm text-issue">Did not play: {error}</p> : null}
              </Card>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="sr-only">Verdict</legend>
                <div className="flex flex-wrap gap-2">
                  {VERDICT_ORDER.map((v, i) => {
                    const pressed = mark?.verdict === v && status !== "changed";
                    return (
                      <Button
                        key={v}
                        size="sm"
                        variant={pressed ? "primary" : "secondary"}
                        aria-pressed={pressed}
                        title={`${PROPOSAL_VERDICT_HINT[v]} (key ${i + 1})`}
                        disabled={storeDown || !sound || save.isPending}
                        loading={save.isPending && save.variables?.body.verdict === v}
                        onClick={() => decide(v)}
                        data-testid={`proposal-verdict-${v}`}
                      >
                        {PROPOSAL_VERDICT_LABEL[v]}
                      </Button>
                    );
                  })}
                </div>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Why, or what would sound better (optional)"
                  aria-label="Note for the verdict"
                  maxLength={2000}
                  className="h-8 rounded-control border border-border bg-surface px-2 text-text"
                />
                <p className="text-sm text-text-2">
                  Press 1 to Keep, 2 to Adopt or 3 for Neither. Oak saves your choice for review. The song
                  stays as it is.
                </p>
              </fieldset>
              <details className="text-sm">
                <summary className="cursor-pointer text-text-2">What changes in the code</summary>
                <div className="mt-2 flex flex-col gap-2">
                  {current.def.edits.map((e) => (
                    <div key={`${e.find}->${e.replace}`} className="flex flex-col gap-1">
                      <pre className="overflow-auto rounded-control bg-surface-2 p-2 font-mono whitespace-pre-wrap">
                        <span className="text-text-2">− </span>
                        {e.find}
                      </pre>
                      <pre className="overflow-auto rounded-control bg-surface-2 p-2 font-mono whitespace-pre-wrap">
                        <span className="text-text-2">+ </span>
                        {e.replace}
                      </pre>
                    </div>
                  ))}
                  {current.def.authorNote ? <p className="text-text-2">{current.def.authorNote}</p> : null}
                  <p className="text-text-2">Proposed in {current.def.source}</p>
                </div>
              </details>
            </>
          ) : (
            <EmptyState title="Pick a proposal">
              Each one plays the code as it is now (A) against the proposed change (B), looping the bars where
              it is heard.
            </EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}
