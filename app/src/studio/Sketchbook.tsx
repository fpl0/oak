// The sketchbook (ux §2.3): every sketch with its ring cover (one ring per version), flavour, key and tempo,
// when it was last edited and its liner flags (tools not yet unlocked, an imported version to review).
// Filters, search, sort, and "New sketch from…". Oak 2.0: the Scraps tab (W1), the Habits and Catalogs tabs (W3).
import type { Sketch, SketchListing } from "@oak/api";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, NotebookPen, Plus, Search } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ProjectStep } from "../goals/GoalGlance.tsx";
import { FLAVOUR_LABEL, formatDate, formatKey } from "../lib/format.ts";
import { usePageTitle } from "../lib/nav.ts";
import { Button, buttonClass } from "../ui/kit/Button.tsx";
import { Card, Chip, EmptyState, Page } from "../ui/kit/basics.tsx";
import { QueryView } from "../ui/kit/QueryState.tsx";
import { Tabs, tabPanelProps } from "../ui/kit/Tabs.tsx";
import type { CatalogMode } from "./catalog/CatalogFlow.tsx";
import { CatalogsTab } from "./catalog/CatalogsTab.tsx";
import { FirstMelody } from "./FirstNotes.tsx";
import { HabitsTab } from "./habits/HabitsTab.tsx";
import studioPrint from "./midnight-studio.webp";
import { laterTools, meterLabel, needsReview, sinceText, studioTempo } from "./model.ts";
import { NewSketchDialog } from "./NewSketchDialog.tsx";
import { useSketchListing, useUnlockedSet } from "./queries.ts";
import { SketchCover } from "./SketchCover.tsx";
import { StudioTools, useStudioTools } from "./StudioTools.tsx";
import { ScrapsPanel } from "./scraps/ScrapsPanel.tsx";

/** Oak 2.0: the sketchbook's tabs (S1 Scraps; S6 Habits and Catalogs, W3). */
export type BookTab = "sketches" | "scraps" | "habits" | "catalogs";
const BOOK_TABS: { value: BookTab; label: string }[] = [
  { value: "sketches", label: "Sketches" },
  { value: "scraps", label: "Scraps" },
  { value: "habits", label: "Habits" },
  { value: "catalogs", label: "Catalogs" },
];

type Filter = "all" | "free" | "lesson-make" | "capstone" | "transcription";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "free", label: "Mine" },
  { value: "lesson-make", label: "From lessons" },
  { value: "capstone", label: "Capstone drafts" },
  { value: "transcription", label: "Transcriptions" },
];
const ORIGIN_LABEL: Record<Sketch["originKind"], string> = {
  "lesson-make": "Lesson Make",
  free: "Free play",
  capstone: "Capstone draft",
  transcription: "Transcription",
  tutor: "From the tutor",
  keepalive: "Keep-alive",
  checkpoint: "Checkpoint",
};
type Sort = "recent" | "title" | "oldest";

function FirstSketch({ newSketch }: { newSketch: ReactNode }) {
  return (
    <section className="grid overflow-hidden rounded-[1.25rem] border border-border bg-surface shadow-card @[41rem]:grid-cols-2 @[53rem]:grid-cols-[1.1fr_1fr]">
      <img
        alt=""
        width={1536}
        height={1024}
        src={studioPrint}
        className="aspect-3/2 w-full object-cover @[41rem]:h-full"
      />
      <div className="flex flex-col justify-center gap-5 p-6 @max-[16rem]:gap-3 @max-[16rem]:p-4 @[53rem]:p-9 @[62rem]:p-12">
        <h2 className="max-w-[21ch] text-[1.875rem] leading-[1.1] tracking-tight text-balance @max-[16rem]:text-[1.5rem] @[53rem]:text-[2.375rem]">
          Your sketchbook <span className="whitespace-nowrap">fills up</span> one session at a time.
        </h2>
        <p className="max-w-[46ch] text-base leading-relaxed text-text-2">
          Hear a short melody in Strudel, change the last note and play it again. Or open a new sketch to
          start from scratch.
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2 @max-[16rem]:[&>button]:px-2">
          <FirstMelody />
          {newSketch}
          <Link className={buttonClass("link", "lg")} to="/goals">
            Explore projects <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * What an empty filter says and offers. A transcription or a capstone draft is not made with "New sketch", so those
 * filters point to where they are made.
 */
function emptyFilter(filter: Filter): { title: string; body: string; action?: ReactNode } {
  switch (filter) {
    case "lesson-make":
      return {
        title: "No lesson sketches yet.",
        body: "Save a sketch in a lesson’s Make step to keep working on it here.",
        action: (
          <Link to="/" className={buttonClass("primary")}>
            Open Today
          </Link>
        ),
      };
    case "transcription":
      return {
        title: "No transcriptions yet.",
        body: "Save a copy of your Strudel draft from Transcribe. You can try new parts here without changing your transcription.",
        action: (
          <Link to="/transcribe" className={buttonClass("primary")}>
            Transcribe a song
          </Link>
        ),
      };
    case "capstone":
      return {
        title: "No capstone drafts yet.",
        body: "When you start a capstone, its draft is kept here.",
        action: (
          <Link to="/album" className={buttonClass("primary")}>
            Open the album
          </Link>
        ),
      };
    default:
      return {
        title: "No free play sketches yet.",
        body: "Choose New sketch to start one.",
      };
  }
}

export function Sketchbook({
  wantsNew,
  onNewHandled,
  wantsScraps = false,
  wantsHabits = false,
  wantsCatalogs = false,
  wantsCatalog = null,
  onScrapsChange,
  onTabChange,
}: {
  wantsNew: boolean;
  onNewHandled(): void;
  /** Oak 2.0 S1 (`/studio?scraps=1`): the sketchbook shows its Scraps tab. */
  wantsScraps?: boolean;
  /** Oak 2.0 W3 (`/studio?habits=1`): the Habits tab. */
  wantsHabits?: boolean;
  /** Oak 2.0 W3 (`/studio?catalogs=1`): the Catalogs tab. */
  wantsCatalogs?: boolean;
  /**
   * Oak 2.0 W3 (`/studio?catalog=new|outside`): deep link to the Catalogs tab; `outside` opens "Outside your lane" in it.
   */
  wantsCatalog?: "new" | "outside" | null;
  /** The learner switched between Sketches and Scraps (the route keeps `?scraps` in step). */
  onScrapsChange?(open: boolean): void;
  /** The learner switched tabs (the route keeps `?scraps`, `?habits` and `?catalogs` in step); wins over `onScrapsChange`. */
  onTabChange?(tab: BookTab): void;
}) {
  usePageTitle("Studio");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState<Sort>("recent");
  const [dialog, setDialog] = useState(false);
  // The tab follows `?scraps`, `?habits` and `?catalogs`/`?catalog` when the route keeps them; without a route callback it is
  // local.
  const asked: BookTab = wantsScraps
    ? "scraps"
    : wantsHabits
      ? "habits"
      : wantsCatalogs || wantsCatalog !== null
        ? "catalogs"
        : "sketches";
  const [localTab, setLocalTab] = useState<BookTab>(asked);
  // A beginner can arrive directly in Scraps. Keep the tab strip (and keyboard
  // focus) when they return to their first few sketches from another tab.
  const [usedTabs, setUsedTabs] = useState(asked !== "sketches");
  const routed = onTabChange !== undefined || onScrapsChange !== undefined;
  const tab: BookTab = routed ? asked : localTab;
  const setTab = (t: BookTab) => {
    setUsedTabs(true);
    if (onTabChange) onTabChange(t);
    else if (onScrapsChange) onScrapsChange(t === "scraps");
    else setLocalTab(t);
  };
  const catalogMode: CatalogMode | null = wantsCatalog === "outside" ? "outside" : null;
  const tools = useStudioTools();
  const { unlocked } = useUnlockedSet();
  const sketches = useSketchListing("covers");

  // "New sketch" from the command palette arrives as ?new=true: open the chooser.
  useEffect(() => {
    if (wantsNew) {
      setDialog(true);
      onNewHandled();
    }
  }, [wantsNew, onNewHandled]);

  const items = sketches.data?.items ?? [];
  const first = tab === "sketches" && sketches.data?.items.length === 0;
  const introductory =
    tab === "sketches" &&
    !tools.all &&
    !q &&
    filter === "all" &&
    items.length <= 3 &&
    items.every((s) => s.originKind === "free" || s.originId === "U00.L01" || s.originId === "U00.L02");
  const showTabs = usedTabs || !introductory;
  const welcoming =
    introductory &&
    items.length > 0 &&
    items.every((s) => s.originId === "U00.L01" || s.originId === "U00.L02");
  const newSketch = (
    <Button
      variant={first || welcoming ? "secondary" : "primary"}
      size="lg"
      icon={<Plus aria-hidden className="size-4" />}
      onClick={() => {
        if (wantsCatalog !== null) onNewHandled();
        setDialog(true);
      }}
      data-testid="new-sketch"
    >
      New sketch
    </Button>
  );
  const needle = q.trim().toLowerCase();
  const visible = items
    .filter((s) => filter === "all" || s.originKind === filter)
    .filter(
      (s) =>
        !needle ||
        s.title.toLowerCase().includes(needle) ||
        s.tags.some((t) => t.toLowerCase().includes(needle)) ||
        (s.originId ?? "").toLowerCase().includes(needle),
    )
    .sort((a, b) =>
      sort === "title"
        ? a.title.localeCompare(b.title)
        : sort === "oldest"
          ? a.createdAt.localeCompare(b.createdAt)
          : b.updatedAt.localeCompare(a.updatedAt),
    );
  const now = Date.now();
  const missing = visible.length === 0 && !needle ? emptyFilter(filter) : null;

  return (
    <Page className="@container">
      <header className="mb-6 flex items-center gap-5">
        {!first && items.length > 0 && (
          <img
            alt=""
            width={1536}
            height={1024}
            src={studioPrint}
            className="hidden aspect-3/2 w-28 rounded-card object-cover @[40rem]:block"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-[2.25rem] tracking-tight">Studio</h1>
            <div className="flex flex-wrap items-center gap-3">
              <StudioTools {...tools} />
              {!first && newSketch}
            </div>
          </div>
          <p className="mt-1 text-text-2">Play to save your changes. Nothing in Studio is graded.</p>
        </div>
      </header>
      {tab === "sketches" && <ProjectStep page="studio" />}
      {showTabs && (
        <Tabs<BookTab>
          label="Sketchbook"
          value={tab}
          onChange={setTab}
          items={BOOK_TABS}
          className="mb-5 max-w-full flex-wrap @max-[20rem]:[&>button]:px-1.5 @max-[17rem]:[&>button]:basis-[47%]"
          idBase="sketchbook"
        />
      )}
      {tab === "scraps" ? (
        <div {...tabPanelProps("sketchbook", "scraps")}>
          <ScrapsPanel />
        </div>
      ) : tab === "habits" ? (
        <div {...tabPanelProps("sketchbook", "habits")}>
          <HabitsTab />
        </div>
      ) : tab === "catalogs" ? (
        <div {...tabPanelProps("sketchbook", "catalogs")}>
          <CatalogsTab key={catalogMode ?? "list"} initialMode={catalogMode} />
        </div>
      ) : (
        <div {...(showTabs ? tabPanelProps("sketchbook", "sketches") : {})}>
          <QueryView
            query={sketches}
            isEmpty={(d) => d.items.length === 0}
            empty={<FirstSketch newSketch={newSketch} />}
          >
            {() => (
              <>
                {welcoming && (
                  <section className="mb-7 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-card border border-accent/25 bg-lane-in p-5">
                    <div className="min-w-[min(100%,16rem)] flex-1">
                      <h2 className="text-h2">Start with a piano melody</h2>
                      <p className="mt-1 text-text-2">
                        Hear four notes, change the ending and add a beat. You can also open your first sketch
                        below.
                      </p>
                    </div>
                    <FirstMelody />
                  </section>
                )}
                {introductory ? (
                  <h2 className="mb-3 text-h3">Your sketches</h2>
                ) : (
                  <div className="mb-5 flex flex-wrap items-center gap-3 border-t border-border pt-5">
                    <select
                      aria-label="Show"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value as Filter)}
                      className="h-9 min-w-0 mr-auto rounded-control border border-control-border bg-surface px-2 text-sm text-text @max-[16rem]:basis-full"
                    >
                      {FILTERS.map(({ value, label }) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <label className="relative flex min-w-0 flex-[1_1_10rem] items-center @max-[30rem]:order-first @max-[30rem]:basis-full @[50rem]:max-w-[16rem]">
                      <span className="sr-only">Search sketches</span>
                      <Search
                        aria-hidden
                        className="pointer-events-none absolute left-2 size-4 text-text-3"
                      />
                      <input
                        ref={searchRef}
                        type="search"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Search sketches"
                        className="h-9 w-full min-w-0 rounded-control border border-control-border bg-surface pr-2 pl-8 text-sm"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-sm text-text-2 @max-[16rem]:w-full">
                      Sort
                      <select
                        aria-label="Sort"
                        value={sort}
                        onChange={(e) => setSort(e.target.value as Sort)}
                        className="h-9 rounded-control border border-control-border bg-surface px-2 text-text @max-[16rem]:flex-1"
                      >
                        <option value="recent">Last edited</option>
                        <option value="oldest">Oldest first</option>
                        <option value="title">Title</option>
                      </select>
                    </label>
                  </div>
                )}
                {missing ? (
                  <EmptyState
                    icon={<NotebookPen aria-hidden />}
                    title={missing.title}
                    action={missing.action}
                  >
                    {missing.body}
                  </EmptyState>
                ) : visible.length === 0 ? (
                  <div
                    className="flex flex-col items-center gap-1 py-8 text-center wrap-anywhere text-text-2"
                    data-testid="search-empty"
                  >
                    <p>No sketches match “{q}”.</p>
                    <p className="text-sm">Search looks at titles, tags and lesson IDs.</p>
                    <Button
                      variant="link"
                      size="sm"
                      onClick={() => {
                        setQ("");
                        // The button goes away with the empty result: keep the focus where the learner types next.
                        searchRef.current?.focus();
                      }}
                    >
                      Clear search
                    </Button>
                  </div>
                ) : (
                  <ul
                    className="grid gap-4 @[39rem]:grid-cols-2 @[60rem]:grid-cols-3"
                    data-testid="sketch-list"
                  >
                    {visible.map((s) => (
                      <li key={s.id} className="min-w-0">
                        <SketchCard sketch={s} now={now} available={tools.all ? null : unlocked} />
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </QueryView>
        </div>
      )}
      <NewSketchDialog open={dialog} onClose={() => setDialog(false)} sketches={items} />
    </Page>
  );
}

function SketchCard({
  sketch: s,
  available,
  now,
}: {
  sketch: SketchListing;
  available: ReadonlySet<string> | null;
  now: number;
}) {
  const v = s.cover;
  const suggestions =
    v &&
    available &&
    s.originId !== "U00.L01" &&
    s.originId !== "U00.L02" &&
    laterTools(v, available).length > 0;
  return (
    <Link
      to="/studio/$sketchId"
      params={{ sketchId: s.id }}
      className="group block h-full rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      data-testid="sketch-card"
    >
      <Card
        interactive
        className="flex h-full gap-4 p-4 @max-[13rem]:flex-col @max-[13rem]:gap-2 @max-[13rem]:p-3"
      >
        <SketchCover
          className="shrink-0"
          seed={s.id}
          versions={s.currentVersion}
          flavour={v?.flavour ?? null}
          size={64}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 items-start justify-between gap-1">
            <span className="line-clamp-2 text-base font-semibold wrap-anywhere text-text">{s.title}</span>
            <ArrowUpRight
              aria-hidden
              className="mt-0.5 size-4 shrink-0 text-text-3 group-hover:text-accent"
            />
          </span>
          <span className="text-sm text-text-2">
            Version {s.currentVersion} · {sinceText(s.updatedAt, now, (iso) => formatDate(iso))}
          </span>
          <span className="mt-auto flex flex-wrap gap-1 pt-1">
            {v?.flavour ? <Chip tone="accent">{FLAVOUR_LABEL[v.flavour] ?? v.flavour}</Chip> : null}
            {v?.key ? <Chip>{formatKey(v.key)}</Chip> : null}
            {v?.meter && v.meter !== "4/4" ? (
              <Chip>{meterLabel(v.meter, v.countGrouping ?? undefined)}</Chip>
            ) : null}
            {v?.bpm ? <Chip>{studioTempo(v.bpm, v.meter)}</Chip> : null}
            {s.originKind !== "free" ? <Chip>{ORIGIN_LABEL[s.originKind]}</Chip> : null}
            {suggestions ? (
              <Chip title="Open the sketch for links to the tools you used">From later lessons</Chip>
            ) : null}
            {needsReview(v) ? <Chip tone="issue">review before running</Chip> : null}
          </span>
        </span>
      </Card>
    </Link>
  );
}
