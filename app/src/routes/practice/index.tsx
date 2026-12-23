// Practice hub (ux §2.3, contracts §7.3–7.4): today's review, then every drill family grouped by ear-training
// stage with its state — locked ("Unlocks in unit 4, Intervals (compressed)"), arriving later (its generator is not built yet), open with
// its level and recall, or mastered. Raw due counts are never shown (§7.4 Display). Wave 7: the families the
// advanced tracks open (stage G, the rest of stage H, the sound families) are grouped by track after the core's
// stages, each track with its own honest line (closed until its gate, or the lesson that opens each family).

import { EAR_STAGES } from "@content/families.ts";
import type { FamilyDef } from "@oak/api";
import { createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { clsx } from "clsx";
import { Check, Hourglass, Lock, Mic, Search } from "lucide-react";
import { useState } from "react";
import { CardPractice } from "../../drills/CardPractice.tsx";
import { practiceCards } from "../../drills/card-practice.ts";
import { LeechStrip } from "../../drills/LeechStrip.tsx";
import {
  accuracyLine,
  compositeLine,
  compositesProgress,
  type FamilyStatus,
  familyStatus,
  groupByStage,
  isCompositeFamily as isComposite,
  levelLine,
  pctText,
  pendingText,
  RESTING_LINE,
  recallOf,
  titlesOf,
  unitOf,
  unitPhrase,
} from "../../drills/model.ts";
import { melodyByEar, practiceSearch } from "../../drills/practice-search.ts";
import { nextSessionLine } from "../../drills/track-line.ts";
import { type DrillData, useDrillData } from "../../drills/use-drill-data.ts";
import { graduatedLine } from "../../drills/wave5.ts";
import {
  familiesByTrack,
  quietPracticeOf,
  TRACK_EAR_LINES,
  TRACK_TITLES,
  type TrackKey,
  type TrackLine,
  trackLockedText,
} from "../../drills/wave7.ts";
import { ProjectStep } from "../../goals/GoalGlance.tsx";
import { usePageTitle } from "../../lib/nav.ts";
import { useBootstrap, useDue, useTracks } from "../../lib/queries.ts";
import { MelodyLink } from "../../listen/follow/MelodyLink.tsx";
import headphones from "../../listen/headphones.webp";
import { puzzles } from "../../listen/rebuild/puzzles.ts";
import { EarPracticeLink, ListenAgain, StudyLink, TryMelody } from "../../listen/StudyRoom.tsx";
import { RoutineBuilder } from "../../session/today/RoutineBuilder.tsx";
import { trackNote } from "../../session/tracks-model.ts";
import { CompositionPractice } from "../../studio/composition/Composition.tsx";
import { buttonClass } from "../../ui/kit/Button.tsx";
import { Card, Chip, EmptyState, Page, PageHeader } from "../../ui/kit/basics.tsx";
import { ErrorState, LoadingState } from "../../ui/kit/QueryState.tsx";
import { withoutDone } from "./review.tsx";

export const Route = createFileRoute("/practice/")({
  validateSearch: (s: Record<string, unknown>): { deck?: string; leaf?: string; compose?: string } => ({
    ...(typeof s.compose === "string" && s.compose.length < 12 ? { compose: s.compose } : {}),
    ...(typeof s.deck === "string" && s.deck.length < 100 ? { deck: s.deck } : {}),
    ...(typeof s.leaf === "string" && s.leaf.length < 12 ? { leaf: s.leaf } : {}),
  }),
  component: PracticeHub,
});

/**
 * "Unlocks in unit 3, Major Scale & Degrees", or the lesson itself once its unit has begun ("Unlocks with the lesson “Degrees
 * in Code”"): in words, never the IDs.
 */
function lockedText(def: FamilyDef, data: DrillData): string {
  const unit = unitOf(def.unlock.lesson);
  const begun = [...data.completed].some((l) => unitOf(l) === unit);
  const lesson = titlesOf(data).lessons.get(def.unlock.lesson);
  return begun && lesson
    ? `Unlocks with the lesson “${lesson}”`
    : `Unlocks in ${unitPhrase(unit, titlesOf(data).units)}`;
}

function recallTone(r: number | null): string {
  if (r === null) return "border border-text-3";
  if (r >= 0.9) return "bg-accent";
  if (r >= 0.75) return "bg-accent-2";
  return "bg-issue";
}

const STATUS_CHIP: Record<FamilyStatus, { label: string; tone: "neutral" | "accent" | "amber" }> = {
  pending: { label: "Later", tone: "neutral" },
  locked: { label: "Locked", tone: "neutral" },
  unlocked: { label: "Open", tone: "accent" },
  resting: { label: "In mixed practice", tone: "accent" },
  mastered: { label: "Mastered", tone: "amber" },
};

function FamilyCard({ def, data, track }: { def: FamilyDef; data: DrillData; track?: TrackLine | null }) {
  const state = data.states.get(def.id);
  const status = familyStatus(def, state, data.completed);
  const card = data.cards.get(def.id);
  const recall = recallOf(card);
  const playable = status === "unlocked" || status === "resting" || status === "mastered";
  // A sung family with a listening half still runs in Quiet mode (its sung trials heard in the head); one that is only
  // sung waits for the microphone.
  const quiet = quietPracticeOf(def, data.profile.quiet);
  const quietBlocked = playable && quiet === "waits";
  const chip = STATUS_CHIP[status];
  const compositeTitle = state?.compositeId ? (data.defs.get(state.compositeId)?.title ?? null) : null;
  const others = state?.compositeId
    ? [...data.states.values()].filter(
        (s) => s.compositeId === state.compositeId && s.graduatedAt !== null && s.familyId !== def.id,
      ).length
    : 0;
  // Graduated into its composite (contracts §7.4): progress, said as such.
  const graduated =
    status === "mastered" && compositeTitle ? graduatedLine(state, def, compositeTitle, others) : null;
  const mix = graduated ?? compositeLine(state, data.states, data.defs);
  return (
    <Card
      className={clsx("flex min-w-0 flex-col gap-2 p-4", !playable && "bg-surface-2/60")}
      data-testid="family-card"
      data-family={def.id}
      data-status={status}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className={clsx("font-sans text-base font-semibold", !playable && "text-text-2")}>{def.title}</h3>
        <span className="flex shrink-0 items-center gap-2">
          {def.mic && <Mic aria-label="Uses the microphone" className="size-4 text-text-3" />}
          {playable && (
            <span
              className={clsx("size-2.5 rounded-full", recallTone(recall))}
              title={recall === null ? "Not scheduled yet" : `Recall ${pctText(recall)}`}
              aria-label={recall === null ? "Not scheduled yet" : `Recall ${pctText(recall)}`}
              role="img"
            />
          )}
          {status !== "locked" && (
            <Chip tone={quietBlocked ? "neutral" : chip.tone}>{quietBlocked ? "Needs mic" : chip.label}</Chip>
          )}
        </span>
      </div>
      {status === "locked" && (
        <p className="flex items-center gap-1.5 text-sm text-text-2">
          <Lock aria-hidden className="size-3.5 shrink-0" />{" "}
          {track !== undefined ? trackLockedText(def, track, titlesOf(data).lessons) : lockedText(def, data)}
        </p>
      )}
      {status === "pending" && (
        <p className="flex items-center gap-1.5 text-sm text-text-2">
          <Hourglass aria-hidden className="size-3.5 shrink-0" /> {pendingText(def, data.completed)}
        </p>
      )}
      {playable && (
        <>
          <p className="text-sm text-text-2">
            {status === "mastered" && <Check aria-hidden className="mr-1 inline size-3.5 text-accent" />}
            {levelLine(def, state, titlesOf(data).lessons)}
            {(() => {
              const line = accuracyLine(status, state);
              return line !== null ? ` · ${line}` : null;
            })()}
          </p>
          {status === "resting" && (
            <p className="text-sm text-text-2" data-testid="family-resting">
              {RESTING_LINE}
            </p>
          )}
          {mix && status !== "resting" && (
            <p
              className={clsx("text-sm", graduated ? "text-text-2" : "text-text-3")}
              data-testid={graduated ? "family-graduated" : "family-composite"}
            >
              {mix}
            </p>
          )}
          {playable && quiet === "listening" && (
            <p className="text-sm text-text-3" data-testid="family-quiet">
              Quiet mode is on. Sing the lines in your head, then answer by ear.
            </p>
          )}
          {quietBlocked ? (
            <p className="text-sm text-text-2">
              This drill waits for the microphone.{" "}
              <Link className="text-link hover:underline" to="/settings/voice">
                Check Quiet mode
              </Link>
            </p>
          ) : (
            <Link
              to="/practice/$familyId"
              params={{ familyId: def.id }}
              className={buttonClass("secondary", "sm", "self-start")}
              aria-label={`Practise ${def.title}`}
            >
              Practise
            </Link>
          )}
        </>
      )}
    </Card>
  );
}

function PracticeHub() {
  const { deck, leaf } = Route.useSearch();
  const entry = useLocation({ select: (here) => here.state.__TSR_key });
  const boot = useBootstrap();
  const day = boot.data?.day;
  usePageTitle(deck ? "Card practice" : "Practice");
  const state = useDrillData();
  if (deck)
    return (
      <Page width="narrow">
        {state.status === "loading" || boot.isPending ? (
          <LoadingState rows={3} label="Loading cards" />
        ) : state.status === "error" ? (
          <ErrorState error={state.error} onRetry={state.retry} />
        ) : (
          <CardPractice
            data={state.data}
            deckId={deck}
            leaf={leaf}
            visit={entry && day ? `${day}:${entry}` : null}
          />
        )}
      </Page>
    );
  return <DrillHub state={state} />;
}

function DrillHub({ state }: { state: ReturnType<typeof useDrillData> }) {
  const { compose, ...search } = Route.useSearch();
  const navigate = Route.useNavigate();
  const due = useDue();
  const remaining = due.data ? withoutDone(due.data) : null;
  const hasReview = (remaining?.items.length ?? 0) > 0;
  const reviewSub =
    due.data && remaining
      ? due.data.items.length > 0 && remaining.items.length === 0
        ? "No review planned right now"
        : due.data.label
      : due.isPending
        ? "\u00a0"
        : undefined;
  return (
    <Page>
      <PageHeader
        title="Practice"
        sub={reviewSub}
        actions={
          hasReview ? (
            <Link to="/practice/review" className={buttonClass("primary", "lg")}>
              Start today's review
            </Link>
          ) : undefined
        }
      />
      <ProjectStep page="practice" />
      <section className="@container mb-7 flex overflow-hidden rounded-sheet border border-border bg-surface">
        <div className="flex flex-1 flex-col items-start justify-center gap-3 p-6">
          <h2 className="text-h2">What changed in the music?</h2>
          <p className="max-w-[52ch] text-text-2">
            Explore {puzzles.size} optional studies in the listening room. Compare takes, rebuild a part or
            write it by ear and compose your own reply.
          </p>
          <div className="flex flex-wrap gap-2">
            <StudyLink />
            <StudyLink rebuild />
            <EarPracticeLink />
            <MelodyLink />
          </div>
        </div>
        <img alt="" src={headphones} className="hidden max-h-52 w-[38%] object-cover @[42rem]:block" />
      </section>
      {state.status === "ready" && (
        <CompositionPractice
          completed={state.data.completed}
          requested={compose}
          onSelect={(id) =>
            void navigate({
              search: id ? { ...search, compose: id } : search,
              replace: true,
              resetScroll: false,
            })
          }
        />
      )}
      <ListenAgain />
      {state.status === "loading" ? (
        <LoadingState rows={4} label="Loading drills" />
      ) : state.status === "error" ? (
        <ErrorState error={state.error} onRetry={state.retry} />
      ) : (
        <Stages data={state.data} />
      )}
    </Page>
  );
}

function Stages({ data }: { data: DrillData }) {
  const [query, setQuery] = useState("");
  const [ready, setReady] = useState(false);
  const [showRoutines, setShowRoutines] = useState(false);
  const search = query.trim();
  const match = practiceSearch(search);
  const available = (d: FamilyDef) =>
    ["unlocked", "resting", "mastered"].includes(familyStatus(d, data.states.get(d.id), data.completed)) &&
    quietPracticeOf(d, data.profile.quiet) !== "waits";
  const drills = data.content.families.filter((d) => !isComposite(d));
  const decks = data.content.decks.filter((d) => practiceCards(d, (id) => data.completed.has(id)).length);
  const cards = decks.filter(match.entry);
  const matches = drills.filter(match.entry);
  const playable = matches.filter(available);
  const filtered = ready ? playable : matches;
  const courses = playable.length + cards.length;
  // With no course exercise open yet, give the learner a musical first step even before they search.
  const listening = !search && !courses ? melodyByEar : match.listening;
  const warmup = listening?.unit === "U04" || (listening?.unit === "U02" && !listening.write);
  const openCount = courses + (listening ? 1 : 0) + Number(warmup);
  const split = familiesByTrack(filtered);
  const groups = groupByStage(split.core, EAR_STAGES);
  if (search) groups.sort((a, b) => Number(b.families.some(available)) - Number(a.families.some(available)));
  const mixed = compositesProgress(data.content.families, data.states);
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="mb-1 text-h2">Free practice</h2>
          <p className="text-sm text-text-2">
            A free drill can count as a review only when it’s already due. Card practice here leaves your
            review dates unchanged.
          </p>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3 text-sm">
          <label className="flex min-w-0 max-w-full items-center gap-2 rounded-control border border-control-border bg-control px-3 py-2 focus-within:border-accent">
            <Search aria-hidden className="size-4 text-text-3" />
            <input
              type="search"
              value={query}
              aria-label="Find a drill or cards"
              aria-description="Search by topic for drills, cards and Listening room exercises."
              placeholder="Try melody, beat, chords…"
              className="w-48 min-w-0 bg-transparent outline-none"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            type="button"
            className={buttonClass(ready ? "primary" : "secondary", "sm")}
            onClick={() => setReady(!ready)}
            aria-pressed={ready}
          >
            {ready && <Check className="size-4" aria-hidden />} Ready now · {openCount}
          </button>
          <button
            type="button"
            className={buttonClass(showRoutines ? "primary" : "secondary", "sm")}
            onClick={() => setShowRoutines((v) => !v)}
            aria-pressed={showRoutines}
            data-testid="practice-routines-toggle"
          >
            Routines
          </button>
        </div>
      </div>
      {showRoutines && <RoutineBuilder onClose={() => setShowRoutines(false)} />}
      {!search && <LeechStrip />}
      <p className="sr-only" role="status">
        {search && (
          <>
            {openCount} ready now. {filtered.length} {filtered.length === 1 ? "drill" : "drills"} and{" "}
            {cards.length} card {cards.length === 1 ? "topic" : "topics"} shown.
            {warmup
              ? " Includes a two-note warm-up and a listening comparison."
              : listening
                ? " One Listening room exercise available."
                : ""}
          </>
        )}
      </p>
      {listening && (
        <Card
          className="flex flex-wrap items-center justify-between gap-3 p-4"
          data-testid="practice-listening"
        >
          <div className="flex flex-col items-start gap-1">
            <h3 className="font-sans text-base font-semibold">
              Listening room · {listening.write ? "Write by ear" : "Compare takes"}
            </h3>
            <p className="text-sm text-text-2">
              {listening.cue} <span className="text-text-3">No course credit.</span>
            </p>
            {!search && !ready && (
              <p className="text-sm text-text-2">
                Finish Heartbeat to open your first pulse drill.{" "}
                <Link to="/" className="text-link hover:underline">
                  Go to Today
                </Link>
              </p>
            )}
          </div>
          {warmup && <MelodyLink warmup />}
          {listening.write ? (
            <TryMelody />
          ) : (
            <StudyLink key={listening.unit} unitId={listening.unit} compact />
          )}
        </Card>
      )}
      {cards.length > 0 && (
        <details
          key={search ? "search" : "all"}
          open={!!search}
          className="rounded-card border border-border bg-surface"
        >
          <summary className="cursor-pointer rounded-card px-4 py-3 font-medium">
            Practice cards{" "}
            <span className="font-normal text-text-2">
              · {cards.length} {cards.length === 1 ? "topic" : "topics"}
            </span>
          </summary>
          <ul className="grid gap-x-6 gap-y-1 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((d) => (
              <li key={d.id}>
                <Link
                  to="/practice"
                  search={{ deck: d.id }}
                  className="inline-block py-1 text-link hover:underline"
                >
                  {d.title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!listening && filtered.length === 0 && cards.length === 0 && (
        <EmptyState
          title={ready && matches.length ? "No matching drills ready yet" : "No matching drills or cards"}
        >
          <p>
            {ready && matches.length
              ? "Turn off Ready now to see what opens each drill."
              : "Try a topic like melody, beat or chords."}
          </p>
          <button
            type="button"
            className="mt-2 text-sm font-medium text-link hover:underline"
            onClick={() => {
              setReady(false);
              setQuery("");
            }}
          >
            Clear filters
          </button>
        </EmptyState>
      )}
      {mixed.length > 0 && !ready && !search && (
        <section aria-labelledby="mixed-practice" data-testid="mixed-practice">
          <div className="mb-3">
            <h2 id="mixed-practice" className="text-h3">
              Mixed practice
            </h2>
            <p className="text-sm text-text-2">
              Once you master a drill, you’ll hear it mixed into your warm-ups at the same level.
            </p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-3">
            {mixed.map((c) => (
              <Card key={c.id} className="flex flex-col gap-1 p-4" data-testid={`composite-${c.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium">{c.title}</h3>
                  <Chip tone="accent">
                    {c.members.length} {c.members.length === 1 ? "family" : "families"}
                  </Chip>
                </div>
                <p className="text-sm text-text-2">{c.line}</p>
              </Card>
            ))}
          </div>
        </section>
      )}
      {groups.map((g) => {
        const open = g.families.filter(available).length;
        const mastered = g.families.filter(
          (d) => familyStatus(d, data.states.get(d.id), data.completed) === "mastered",
        ).length;
        return (
          <section key={g.key} aria-labelledby={`stage-${g.key}`} data-testid={`stage-${g.key}`}>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 id={`stage-${g.key}`} className="text-h3">
                  {g.title}
                </h2>
                <p className="text-sm text-text-2">{g.sub}</p>
              </div>
              <span className="text-sm text-text-3" data-testid={`stage-${g.key}-count`}>
                {open} of {g.families.length} open
                {mastered > 0 ? ` · ${mastered} mastered` : ""}
              </span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-3">
              {g.families
                .slice()
                .sort((a, b) => Number(available(b)) - Number(available(a)))
                .map((d) => (
                  <FamilyCard key={d.id} def={d} data={data} />
                ))}
            </div>
          </section>
        );
      })}
      <Tracks data={data} families={split.tracks} />
    </div>
  );
}

/** The advanced tracks' families, one group per track, each with the track's honest line. */
function Tracks({ data, families }: { data: DrillData; families: Record<TrackKey, FamilyDef[]> }) {
  const tracks = useTracks();
  const keys = (["J", "R", "A"] as const).filter((k) => families[k].some((d) => !isComposite(d)));
  if (keys.length === 0) return null;
  const lineOf = (k: TrackKey): TrackLine | null => {
    const t = tracks.data?.items.find((i) => i.trackId === k);
    if (!t) return null;
    // What the learner may start in the track now, as Today offers it (a side lesson, a lesson, its checkpoint or a
    // capstone session); the server's note names only the next track LESSON, which may not be the next thing.
    const n = t.nextSession;
    const note = n ? nextSessionLine(n) : trackNote(t);
    return { status: t.status, note };
  };
  return (
    <section aria-labelledby="tracks-heading" className="flex flex-col gap-6" data-testid="practice-tracks">
      <div className="border-t border-border pt-6">
        <h2 id="tracks-heading" className="text-h3">
          The advanced tracks
        </h2>
        <p className="max-w-[70ch] text-sm text-text-2">
          After the Unit 13 checkpoint you can study these tracks alongside the core course or come back
          later.
        </p>
      </div>
      {keys.map((k) => {
        const fams = families[k].filter((d) => !isComposite(d));
        const status = (d: FamilyDef) => familyStatus(d, data.states.get(d.id), data.completed);
        const open = fams.filter(
          (d) =>
            ["unlocked", "resting", "mastered"].includes(status(d)) &&
            quietPracticeOf(d, data.profile.quiet) !== "waits",
        ).length;
        const mastered = fams.filter((d) => status(d) === "mastered").length;
        const line = lineOf(k);
        return (
          <section key={k} aria-labelledby={`track-${k}`} data-testid={`track-${k}`}>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 id={`track-${k}`} className="font-sans text-lg font-semibold">
                  {TRACK_TITLES[k]}
                </h3>
                <p className="text-sm text-text-2">{TRACK_EAR_LINES[k]}</p>
                {line && (
                  <p className="text-sm text-text-3" data-testid={`track-${k}-note`}>
                    {line.note}
                  </p>
                )}
              </div>
              <span className="text-sm text-text-3" data-testid={`track-${k}-count`}>
                {open} of {fams.length} open
                {mastered > 0 ? ` · ${mastered} mastered` : ""}
              </span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-3">
              {fams.map((d) => (
                <FamilyCard key={d.id} def={d} data={data} track={line} />
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}
