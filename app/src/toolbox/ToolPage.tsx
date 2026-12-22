// One toolbox entry (ux §5.1): what it is and does, the concept behind it, where it is learned and which
// lessons use it. Unlocked: an editable pattern and a separate attempt in a small Workbench, "Open in Studio" with the
// example as it is now, and the unlock moment to replay. A locked tool has a listen-only teaser. Separate
// four-beat experiments are free Studio previews, including before the corresponding lesson.
import type { ToolEntry, UnlockableId } from "@oak/content-kit";
import { lintOak } from "@oak/grader";
import { Link, useNavigate } from "@tanstack/react-router";
import { clsx } from "clsx";
import { ChevronLeft, Copy, Lock, NotebookPen, Play, Sparkles, Square } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { useContent } from "../lib/content.ts";
import { lessonTitles } from "../lib/content-model.ts";
import { formatDate } from "../lib/format.ts";
import { usePageTitle } from "../lib/nav.ts";
import { peekOak } from "../lib/oak.ts";
import { useCourseProgress, useSketches, useUnlocks } from "../lib/queries.ts";
import { useShell } from "../lib/shell-store.ts";
import { usePreview } from "../lib/use-preview.ts";
import { appWorkbenchServices } from "../lib/workbench-services.ts";
import { currentSessionId } from "../session/store.ts";
import { InlineCodeText } from "../session/today/SideOffer.tsx";
import { studioLint } from "../studio/model.ts";
import { useUnlockedSet } from "../studio/queries.ts";

import { useStartSketch } from "../studio/use-start-sketch.ts";
import { Button, buttonClass } from "../ui/kit/Button.tsx";
import { Card, Chip, EmptyState, Page } from "../ui/kit/basics.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { ErrorState, LoadingState } from "../ui/kit/QueryState.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { shownConcept, shownToolMeaning, shownToolLabel as toolLabel } from "./label.ts";
import "../workbench/index.ts";
import { errorWords } from "../lib/error-words.ts";
import type { PanelId } from "../workbench/panels.ts";
import { ServicesGate } from "../workbench/ServicesGate.tsx";
import { Workbench, type WorkbenchListening } from "../workbench/Workbench.tsx";
import { BarReading } from "./BarReading.tsx";
import { FeatureGlimpse } from "./Glimpse.tsx";
import { glimpseOf } from "./glimpse.ts";
import { featureDestination, startFromTool, toolClip, toolMaterial, unlockExample } from "./material.ts";
import {
  courseSort,
  demoBars,
  KIND_LABEL,
  sitesOf,
  siteText,
  siteTitle,
  unlockText,
  usedInGroups,
} from "./model.ts";
import { experiment, hasPattern, memoryPrompt, memoryStart } from "./practice.ts";
import { SoundPattern } from "./SoundPattern.tsx";
import { creditText, packSoundOf, soundIndex, useSoundCredits } from "./sound-credits.ts";
import { soundPattern } from "./sound-pattern.ts";
import { UnlockMoment } from "./UnlockMoment.tsx";
import { useToolUsage } from "./usage.ts";
import { useUnlockPreview } from "./use-unlock-preview.ts";

function Placeholder({ children }: { children: ReactNode }) {
  usePageTitle("Toolbox");
  return <Page width="narrow">{children}</Page>;
}

export function ToolPage({ toolId }: { toolId: string }) {
  const content = useContent();
  const unlocks = useUnlocks();
  const tool = content.data?.toolbox.find((t) => t.id === toolId);
  if ((content.isError && !content.data) || (unlocks.isError && !unlocks.data)) {
    const failed = content.isError && !content.data ? content : unlocks;
    return (
      <Placeholder>
        <BackLink />
        <ErrorState error={failed.error} onRetry={() => void failed.refetch()} />
      </Placeholder>
    );
  }
  if (content.isPending || unlocks.isPending)
    return (
      <Placeholder>
        <LoadingState label="Opening the tool" />
      </Placeholder>
    );
  if (!tool)
    return (
      <Placeholder>
        <BackLink />
        <h1 className="sr-only">Toolbox</h1>
        <EmptyState
          title="Not in the toolbox"
          action={
            <Link to="/toolbox" className={buttonClass("secondary")}>
              Open the toolbox
            </Link>
          }
        >
          “{toolId}” is not one of Oak's tools. The toolbox lists every one, unlocked or not.
        </EmptyState>
      </Placeholder>
    );
  const unlock = unlocks.data?.items.find((u) => u.itemId === tool.id) ?? null;
  return <ToolDetail key={tool.id} tool={tool} unlockedAt={unlock?.unlockedAt ?? null} />;
}

function BackLink() {
  return (
    <Link
      to="/toolbox"
      className="mb-3 inline-flex items-center gap-1 rounded-control text-sm text-text-2 hover:text-text"
    >
      <ChevronLeft aria-hidden className="size-4" /> Toolbox
    </Link>
  );
}

function ToolDetail({ tool, unlockedAt }: { tool: ToolEntry; unlockedAt: string | null }) {
  const content = useContent();
  const titles = lessonTitles(content.data?.syllabus ?? null);
  const usage = useToolUsage();
  const open = unlockedAt !== null;
  const [replay, setReplay] = useState(false);
  const [memory, setMemory] = useState(false);
  usePageTitle(memory ? "Write from memory" : toolLabel(tool).text);
  const progress = useCourseProgress();
  const coreOrder = content.data?.syllabus?.defaultOrder ?? [];
  const lessons = courseSort(
    (usage.data?.get(tool.id) ?? []).filter((l) => !sitesOf(tool).includes(l)),
    titles,
    coreOrder,
  );
  const done = new Set(
    (progress.data?.lessons ?? []).filter((l) => l.status === "completed").map((l) => l.lessonId as string),
  );
  const source = toolMaterial(tool);
  const destination = featureDestination(tool.id);

  return (
    <Page width="narrow">
      <BackLink />
      <header className="mb-5">
        <p className="text-sm text-text-2">{KIND_LABEL[tool.kind]}</p>
        <h1
          className={clsx(
            "mt-0.5 flex items-center gap-2 text-h2 [overflow-wrap:anywhere]",
            !memory && toolLabel(tool).mono && "font-mono",
          )}
          data-testid="tool-name"
        >
          {open ? null : <Lock aria-label="locked" className="size-5 text-text-3" />}
          {memory ? "Write from memory" : toolLabel(tool).text}
        </h1>
        <p className="mt-2 flex flex-wrap gap-2">
          {open ? (
            <Chip tone="accent">Unlocked {formatDate(unlockedAt)}</Chip>
          ) : (
            <Chip>Not unlocked yet</Chip>
          )}
          {tool.audible === false ? <Chip tone="issue">Not audible in this sound pack</Chip> : null}
        </p>
        {!memory && tool.kind === "sound" ? <SoundCreditLine signature={tool.catalog.signature} /> : null}
      </header>

      <div className="flex flex-col gap-4">
        {!memory && (
          <Card className="p-4">
            <h2 className="mb-1 font-sans text-sm font-semibold text-text-2">
              {open ? "Why it's in your toolbox" : "The idea behind it"}
            </h2>
            <p className="text-text">{capitalised(shownConcept(tool))}.</p>
            <h2 className="mt-4 mb-1 font-sans text-sm font-semibold text-text-2">What it does</h2>
            <p className="whitespace-pre-wrap">
              <InlineCodeText text={shownToolMeaning(tool)} />
            </p>
            {/* An app feature has no code signature (its catalog row repeats its name): nothing to show. */}
            {tool.catalog.signature !== tool.code || !["feature", "lens", "template"].includes(tool.kind) ? (
              <>
                <h2 className="mt-4 mb-1 font-sans text-sm font-semibold text-text-2">Signature</h2>
                <code className="font-mono [overflow-wrap:anywhere]">{tool.catalog.signature}</code>
              </>
            ) : null}
          </Card>
        )}

        {!memory && soundPattern(tool.id) && <PatternPreview tool={tool} />}

        {open && (destination || source.band) ? (
          <Card className="flex flex-col items-start gap-3 p-4">
            {source.band && <p>{source.demo?.hint}</p>}
            {destination ? (
              <Link {...destination.link} className={buttonClass("primary", "sm")}>
                {destination.label}
              </Link>
            ) : (
              <Link to="/studio" search={{ try: tool.id }} className={buttonClass("primary", "sm")}>
                Play with the Band
              </Link>
            )}
          </Card>
        ) : open && source.code.trim() ? (
          <LiveExample tool={tool} memory={memory} setMemory={setMemory} />
        ) : !open ? (
          <LockedTeaser tool={tool} titles={titles} />
        ) : null}

        <Card className="p-4" data-testid="tool-lessons">
          <h2 className="mb-1 font-sans text-sm font-semibold text-text-2">In the course</h2>
          <p>
            {open ? "Learned in " : "Taught in "}
            {sitesOf(tool).map((s, i) => (
              <span key={s}>
                {i > 0 ? " or " : null}
                {done.has(s) && /^[A-Z]+\d*\.L\d+$/.test(s) ? (
                  <Link
                    to="/learn/$lessonId"
                    params={{ lessonId: s }}
                    title={siteText(s, titles)}
                    className="text-link underline-offset-2 hover:underline"
                  >
                    {siteTitle(s, titles)}
                  </Link>
                ) : (
                  <span title={siteText(s, titles)}>{siteTitle(s, titles)}</span>
                )}
              </span>
            ))}
            .
          </p>
          {usage.isPending ? (
            <p className="mt-1 text-sm text-text-3">Looking through the lessons…</p>
          ) : usage.isError ? (
            <p className="mt-1 text-sm text-text-3">Couldn’t check other lessons right now.</p>
          ) : lessons.length > 0 ? (
            <UsedIn
              lessons={lessons}
              done={done}
              titles={titles}
              taughtAt={firstSite(sitesOf(tool), coreOrder)}
              coreOrder={coreOrder}
            />
          ) : (
            <p className="mt-1 text-sm text-text-3">No other written lesson uses it yet.</p>
          )}
        </Card>

        {open ? (
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Sparkles aria-hidden className="size-4" />}
              onClick={() => {
                peekOak()?.stopAll();
                setReplay(true);
              }}
            >
              Replay the unlock moment
            </Button>
          </div>
        ) : null}
      </div>
      <Dialog
        open={replay}
        onClose={() => setReplay(false)}
        title="Unlock moment"
        hideTitle
        className="w-[min(94vw,40rem)]"
      >
        {replay ? (
          <UnlockMoment
            toolIds={[tool.id]}
            onDone={() => setReplay(false)}
            markSeen={false}
            autoPlay="replay"
          />
        ) : null}
      </Dialog>
    </Page>
  );
}

const capitalised = (text: string) => (text[0]?.toUpperCase() ?? "") + text.slice(1);

/** Where a tool is taught first in the core's order (-1: not in the core). */
function firstSite(sites: readonly string[], coreOrder: readonly string[]): number {
  const at = sites.map((s) => coreOrder.indexOf(s)).filter((i) => i >= 0);
  return at.length > 0 ? Math.min(...at) : -1;
}

/**
 * "Also used in", in course order: the five most recent lessons already done (links back to them), the earlier
 * done ones behind "and N earlier lessons", then the next three still to come (with the lock), the rest behind "and
 * N more" (`usedInGroups`). A lesson of the core that comes before the one that teaches the tool says so: its code
 * plays the tool before the learner is taught it.
 */
function UsedIn({
  lessons,
  done,
  titles,
  taughtAt,
  coreOrder,
}: {
  lessons: readonly string[];
  done: ReadonlySet<string>;
  titles: ReadonlyMap<string, string>;
  taughtAt: number;
  coreOrder: readonly string[];
}) {
  const { earlier, recent, next, later } = usedInGroups(lessons, done);
  const early = (l: string) => {
    const at = coreOrder.indexOf(l);
    return taughtAt >= 0 && at >= 0 && at < taughtAt;
  };
  const row = (l: string) => (
    <li key={l} className="flex items-center gap-1.5">
      {done.has(l) ? (
        /^[A-Z]+\d*\.L\d+$/.test(l) ? (
          <Link
            to="/learn/$lessonId"
            params={{ lessonId: l }}
            className="text-link underline-offset-2 hover:underline"
          >
            {siteTitle(l, titles)}
          </Link>
        ) : (
          <span>{siteTitle(l, titles)}</span>
        )
      ) : (
        <>
          <Lock aria-label="not done yet" className="size-3.5 shrink-0 text-text-3" />
          <span className="text-text-2">{siteTitle(l, titles)}</span>
        </>
      )}
      {early(l) ? <span className="text-sm text-text-3">(heard there before it is taught)</span> : null}
    </li>
  );
  const more = (testId: string, words: string, rows: readonly string[]) =>
    rows.length > 0 ? (
      <details className="mt-1" data-testid={testId}>
        {/* py-1 makes it a 24px target (26.5px: text-sm's line is 18.5px). Not flex with min-h-6: a summary
            that is not display: list-item loses its disclosure triangle. */}
        <summary className="cursor-pointer py-1 text-sm text-text-2">
          and {rows.length} {words} {rows.length === 1 ? "lesson" : "lessons"}
        </summary>
        <ul className="mt-1 flex flex-col gap-0.5">{rows.map(row)}</ul>
      </details>
    ) : null;
  return (
    <>
      <h3 className="mt-3 mb-1 font-sans text-sm font-semibold text-text-2">Also used in</h3>
      {recent.length > 0 ? (
        <ul className="flex flex-col gap-0.5" data-testid="tool-used-in">
          {recent.map(row)}
        </ul>
      ) : null}
      {/* The earlier done lessons read as a tail of the recent five ("…, and 30 earlier lessons"). */}
      {more("tool-used-earlier", "earlier", earlier)}
      {next.length > 0 ? (
        <ul className="mt-1 flex flex-col gap-0.5" data-testid="tool-used-next">
          {next.map(row)}
        </ul>
      ) : null}
      {more("tool-used-more", "more", later)}
    </>
  );
}

/**
 * A sound's credit, from the pack's own credits (the same index as Settings → About → Sound credits), so the two
 * never disagree: every source the sound is built from, with its licence.
 */
function SoundCreditLine({ signature }: { signature: string }) {
  const credits = useSoundCredits();
  const sound = packSoundOf(signature);
  const entry =
    credits.data && sound ? soundIndex(credits.data.credits).find((s) => s.sound === sound) : null;
  if (!entry) return null;
  return (
    <p className="mt-2 text-sm text-text-2" data-testid="sound-credit">
      Sound: {creditText(entry)} ·{" "}
      <Link to="/settings/about" className="text-link underline-offset-2 hover:underline">
        Sound credits
      </Link>
    </p>
  );
}

/** How a feature's own page shows it at work (Wave 3 and Wave 4 features). */
const FEATURE_DEMOS: Record<string, { panels?: Partial<Record<PanelId, boolean>>; hint: string }> = {
  "tb.feature.degree-labels": {
    hint: "Every note carries its degree on the roll and under the staff. D in the Workbench turns them off and on.",
  },
  "tb.feature.solfege": {
    hint: "Syllables under the degrees: do is home. S in the Workbench turns them off and on.",
  },
  "tb.feature.keysig": {
    panels: { key: true },
    hint: "The Key panel follows the code: change D4 to A4 in .scale() and press Run. Shift+K opens it anywhere.",
  },
  "tb.feature.circle": {
    panels: { circle: true },
    hint: "Choose a key on the ring to hear this code in it; nothing in the code changes until you press Use. Shift+C opens it anywhere.",
  },
  "tb.feature.chord-symbols": {
    hint: "Read the chord names on the roll and above the staff. Hum the lowest note as each name changes. Shift+H toggles the names.",
  },
  "tb.feature.grand-staff": {
    hint: "The chords sit on the treble staff and the bass track on the bass clef below; middle C lies between the two.",
  },
  "tb.feature.rn": {
    hint: "The band under the roll names each chord and its numeral in C; the staff prints the numerals under the notes. Shift+R turns the numerals off and on, Shift+H the chord names.",
  },
  "tb.lens.function": {
    panels: { function: true },
    hint: "Home chords are T, chords that lead away are PD, chords that want home are D. Change a chord in the code and press Run to see its colour change. Shift+F turns the bands off and on.",
  },
  "tb.lens.range": {
    panels: { range: true },
    hint: "The flag marks the highest note, the mark under the roll the lowest; the line above the roll gives the span in half steps. Shift+G turns it off and on.",
  },
  "tb.lens.chord-tones": {
    panels: { "chord-tones": true },
    hint: "Ringed notes belong to the chord under them; dashed ones do not, tagged P for passing or N for neighbour. Shift+T turns it off and on.",
  },
  "tb.feature.leadsheet": {
    panels: { lead: true },
    hint: "The melody on one staff with the chord names above it. Save it as SVG from the staff, or Shift+L to switch back to the full staff.",
  },
};

/** Code tools that play chords: their example shows the roll with the chord band, not the mini view. */
const CHORD_TOOLS = new Set([
  "tb.arp",
  "tb.chord",
  "tb.voicing",
  "tb.anchor",
  "tb.mode.below",
  "tb.dict.triads",
  "tb.add",
  "tb.mode.root",
  "tb.struct",
  "chord.triad",
  "snd.rhodes",
  "snd.organ",
  "snd.pad",
]);

/** Keep edits to the example and the independent attempt separate. Remounting the editor
 * also stops its transport and keeps undo from leaking example text into an empty attempt. */
function LiveExample({
  tool,
  memory,
  setMemory,
}: {
  tool: ToolEntry;
  memory: boolean;
  setMemory(v: boolean): void;
}) {
  const navigate = useNavigate();
  const create = useStartSketch();
  const { unlocked } = useUnlockedSet();
  const { song, demo: example, code: demo, meter, key, bars } = toolMaterial(tool);
  const [editable, setEditable] = useState(demo);
  const [attempt, setAttempt] = useState(() => memoryStart(tool, demo));
  const listening = useRef<WorkbenchListening>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const code = memory ? attempt : editable;
  const prompt = memoryPrompt(tool);
  const reference = usePreview();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Pattern copied");
    } catch {
      toast.info("Select the code in the editor and copy it with your keyboard.");
    }
  };
  const sketches = useSketches();
  // A feature's page shows the feature at work: roll and staff side by side, its panel open, its lens switch.
  const feature =
    FEATURE_DEMOS[tool.id] ?? (example?.panels ? { panels: example.panels, hint: example.hint } : null);
  const chordTool = CHORD_TOOLS.has(tool.id) || (example !== null && !feature);

  const openInStudio = async () => {
    reference.stop();
    try {
      const saved = await create.mutateAsync(
        startFromTool(tool, sketches.data?.items ?? [], currentSessionId(), code),
      );
      void navigate({ to: "/studio/$sketchId", params: { sketchId: saved.sketch.id } });
    } catch (e) {
      toast.error("Couldn't open it in the Studio", errorWords(e));
    }
  };

  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="tool-example">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-sans text-sm font-semibold text-text-2">
          {memory
            ? "Your version"
            : song
              ? "Press Play to hear the song"
              : "Play the example and try a change"}
        </h2>
        {prompt && (
          <Button
            size="sm"
            disabled={create.isPending}
            onClick={() => {
              reference.stop();
              reference.clearError();
              setHeard(null);
              setMemory(!memory);
            }}
          >
            {memory ? "Back to example" : hasPattern(attempt) ? "Back to my version" : "Try from memory"}
          </Button>
        )}
      </div>
      <p className="text-sm text-text-2" data-testid="tool-hint">
        {memory ? prompt : (feature?.hint ?? example?.hint ?? experiment(tool))}
      </p>
      {(memory || editable !== demo) && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            aria-pressed={!!reference.playing}
            icon={
              reference.playing ? (
                <Square aria-hidden className="size-3.5" />
              ) : (
                <Play aria-hidden className="size-3.5" />
              )
            }
            onClick={() => void reference.toggle(toolClip(tool, "reference"))}
          >
            {reference.loading ? "Cancel" : reference.playing ? "Stop original" : "Hear original"}
          </Button>
          <span className="text-sm text-text-2">Use Play to hear your version.</span>
          {reference.error && (
            <p role="alert" className="text-sm text-danger">
              {reference.error}
            </p>
          )}
        </div>
      )}
      <ServicesGate load={appWorkbenchServices} auto>
        <Workbench
          id={`tool${tool.id.replace(/[^a-z0-9]/gi, "")}`}
          key={memory ? "attempt" : "example"}
          code={code}
          {...(feature
            ? {
                variant: "compact" as const,
                views: ["roll", "staff"] as ("roll" | "staff")[],
                initialTab: "both" as const,
                ...(feature.panels ? { initialPanels: feature.panels } : {}),
              }
            : chordTool
              ? { variant: "compact" as const, views: ["roll"] as "roll"[] }
              : { variant: "mini" as const })}
          lessonCtx={{ key, meter, defaultBpm: 90, loopBars: Math.max(bars, demoBars(code)) }}
          {...(example?.probes ? { probeKinds: example.probes } : {})}
          lint={{
            profile: "studio",
            unlocked: unlocked as ReadonlySet<UnlockableId>,
            allowPreview: false,
            meter,
            key,
          }}
          listeningRef={listening}
          onEvaluated={(outcome) => {
            if (memory) setHeard(outcome.ok ? outcome.code : null);
          }}
          {...(memory && heard === code
            ? {
                musicHeader: (music) =>
                  music.model.code === heard ? (
                    <BarReading music={music} listening={listening} tool={tool.id} />
                  ) : null,
              }
            : {})}
          onChange={
            memory
              ? (next) => {
                  setHeard(null);
                  setAttempt(next);
                }
              : setEditable
          }
          onPlaybackChange={(playing) => {
            if (playing) {
              reference.stop();
              useShell.getState().nowPlaying?.stop();
            }
          }}
        />
      </ServicesGate>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {(memory || editable !== demo) && (
          <span className="mr-auto text-sm text-text-2">Open in Studio to keep this version.</span>
        )}
        <Button
          size="sm"
          icon={<Copy aria-hidden className="size-4" />}
          disabled={!hasPattern(code)}
          onClick={() => void copy()}
        >
          Copy pattern
        </Button>
        <Button
          variant="primary"
          size="sm"
          icon={<NotebookPen aria-hidden className="size-4" />}
          disabled={!hasPattern(code)}
          loading={create.isPending}
          onClick={() => void openInStudio()}
          data-testid="open-in-studio"
        >
          {song ? "Start a sketch from it" : "Open in Studio"}
        </Button>
      </div>
    </Card>
  );
}

/**
 * What a learner can do with a locked tool before it unlocks. Code (and the sounds, scales and chords it names)
 * already plays in the Studio with a hint; a lens or a feature is part of the app and only appears once unlocked;
 * a template has nothing to add to its unlock condition (its song can be heard, not opened).
 */
function lockedNote(tool: ToolEntry, titles: ReadonlyMap<string, string>): string | null {
  const where = sitesOf(tool)
    .map((s) => siteTitle(s, titles))
    .join(" or ");
  switch (tool.kind) {
    case "lens":
      return `It arrives in the lens bar after ${where}.`;
    case "feature":
      return `It arrives in the app after ${where}.`;
    case "template":
      return null;
    default:
      return "You can already use it in the Studio, where it plays with a hint; graded steps wait until it is unlocked.";
  }
}

function PatternPreview({ tool }: { tool: ToolEntry }) {
  const navigate = useNavigate();
  const create = useStartSketch();
  const content = useContent();
  const sketches = useSketches();
  const open = async (code: string) => {
    try {
      const { body } = startFromTool(tool, sketches.data?.items ?? [], currentSessionId(), code);
      // Like a Studio starter, the supplied tools are previews for this sketch only.
      const preview = lintOak(
        code,
        studioLint(new Set(), body.meter ?? "4/4", body.key),
        content.data?.toolbox ?? [],
      );
      const saved = await create.mutateAsync({
        body: { ...body, flags: { ...body.flags, previewTools: [...preview.locked] } },
        bars: 1,
      });
      void navigate({ to: "/studio/$sketchId", params: { sketchId: saved.sketch.id } });
    } catch (e) {
      toast.error("Couldn't open the experiment in Studio", errorWords(e));
    }
  };
  return <SoundPattern toolId={tool.id} onOpen={(code) => void open(code)} opening={create.isPending} />;
}

/** Locked: the condition, and the example to hear (not to open). */
function LockedTeaser({ tool, titles }: { tool: ToolEntry; titles: ReadonlyMap<string, string> }) {
  const { code, song } = unlockExample(tool);
  const preview = useUnlockPreview();
  const playing = !!preview.playing;
  const active = playing || preview.loading;
  return (
    <Card className="border-dashed p-4" data-testid="tool-locked">
      <h2 className="mb-1 font-sans text-sm font-semibold text-text-2">Not in your toolbox yet</h2>
      <p data-testid="unlock-condition">{unlockText(tool, titles)}</p>
      {glimpseOf(tool.id) ? (
        <div className="mt-3">
          <FeatureGlimpse glimpse={glimpseOf(tool.id) as NonNullable<ReturnType<typeof glimpseOf>>} />
        </div>
      ) : null}
      {lockedNote(tool, titles) ? (
        <p className="mt-1 text-sm text-text-2">{lockedNote(tool, titles)}</p>
      ) : null}
      {/* A lens is something to see: an audio-only teaser would play sound and show nothing of it. */}
      {code.trim() && tool.kind !== "lens" ? (
        <div className="mt-3">
          <Button
            size="sm"
            icon={
              active ? <Square aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />
            }
            aria-pressed={active}
            onClick={() => (active ? preview.stop() : preview.play(tool))}
            data-testid="teaser"
          >
            {preview.loading ? "Cancel" : playing ? "Stop" : song ? "Hear it" : "Hear an example"}
          </Button>
          {preview.error && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {preview.error}
            </p>
          )}
        </div>
      ) : null}
    </Card>
  );
}
