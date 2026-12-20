// The lesson MDX component set (content/lib/mdx.ts `MDX_COMPONENTS`, architecture §3.3) as React: the whole
// `lesson.mdx` renders through these, and <Step id> shows only the step on screen. Components that bind an
// exercise (<Editor>, <Predict>, <Choice>, <Tap>, <Sing>, <StaffInput>, <Parsons>, <Make>, <EarDrill>) render
// nothing here: the step's renderer draws the exercise. The rest draw prose furniture: examples to hear,
// static staff and roll, a keyboard diagram, scale degrees, terms, callouts, unlocks, can-dos and the recap.
import { type CalibrationRecord, type KeySpec, type LessonDef, type StepDef, stripMarkers } from "@oak/api";
import { displayName, parseKeyText, parseNote, scaleDefOf, scaleNotes } from "@oak/theory";
import { Link } from "@tanstack/react-router";
import { Pause, Play } from "lucide-react";
import { createContext, type ReactNode, use, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { degreeDisplay } from "../answers/normalize.ts";
import type { ContentBundle } from "../lib/content-model.ts";
import { useCalibrations } from "../lib/queries.ts";
import { toolName } from "../lib/tool-label.ts";
import { useUnlockedSet } from "../lib/unlocked.ts";
import { StudyLink } from "../listen/StudyRoom.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { Chip, Skeleton } from "../ui/kit/basics.tsx";
import { Callout as KitCallout } from "../ui/kit/Controls.tsx";
import { mdxComponents } from "../ui/mdx.tsx";
import { SETUP_PARTS, SetupPart, type SetupPartId } from "../voice/index.tsx";
import { keyRects } from "../workbench/keyboard-layout.ts";
import { ScopePanel } from "../workbench/ScopePanel.tsx";
import { useExamplePlayer } from "./audio.ts";
import { codeRef } from "./code-ref.ts";
import type { MdxComponents } from "./content.ts";
import { LeadSheetView } from "./lead-sheet.tsx";
import { CodeMusic } from "./music.tsx";
import { practiceAim, voiceGoal } from "./quiet-goal.ts";
import { broughtBackSkillLabel } from "./recap-skills.ts";
import { Words } from "./Words.tsx";
import { separateMakeExample } from "./wave5.ts";

export interface MdxStep {
  lesson: LessonDef;
  step: StepDef;
  /** OnPass blocks show once the step is passed (or revealed). */
  passed: boolean;
  /** A previously completed answer stays available without spoiling a new practice attempt. */
  foldExplanation?: boolean;
  quiet?: boolean;
  content: ContentBundle | null;
  /** <Setup part> finished: the concept step is complete. */
  markDone(): void;
}

const MdxStepContext = createContext<MdxStep | null>(null);
const useMdxStep = () => use(MdxStepContext);

const PlayerContext = createContext<ReturnType<typeof useExamplePlayer> | null>(null);

export function MdxStepProvider({ value, children }: { value: MdxStep; children: ReactNode }) {
  const player = useExamplePlayer();
  return (
    <MdxStepContext value={value}>
      <PlayerContext value={player}>{children}</PlayerContext>
    </MdxStepContext>
  );
}

/** Every example of the lesson by slug (step examples; listen items are examples of their own step). */
function exampleOf(lesson: LessonDef, id: string): NonNullable<StepDef["example"]> | null {
  for (const s of lesson.steps) if (s.example?.id === id) return s.example;
  return null;
}

/** Key and meter context for rendering an example: example override > step exercise > lesson default. */
export function exampleContext(
  example: NonNullable<StepDef["example"]>,
  step: StepDef,
  lesson: LessonDef,
): { meter: LessonDef["meter"]; keySpec: KeySpec } {
  return {
    meter: example.meter ?? step.exercise?.meter ?? lesson.meter,
    keySpec: example.key ?? step.exercise?.key ?? lesson.key,
  };
}

type P = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

function Step(p: P) {
  const ctx = useMdxStep();
  if (!ctx || str(p.id) !== ctx.step.id) return null;
  return <>{p.children as ReactNode}</>;
}

function ExampleButton({ id, label }: { id: string; label: string }) {
  const ctx = useMdxStep();
  const player = use(PlayerContext);
  const ex = ctx ? exampleOf(ctx.lesson, id) : null;
  const [failed, setFailed] = useState(false);
  if (!ex || !player) return null;
  const playing = player.playingId === id;
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        size="sm"
        icon={
          playing ? <Pause aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />
        }
        onClick={() => {
          if (playing) player.stop();
          else {
            setFailed(false);
            void player.play(id, ex.code, ex.bars).then(
              (ok) => setFailed(!ok),
              () => setFailed(true),
            );
          }
        }}
        aria-pressed={playing}
        data-example={id}
      >
        {playing ? "Stop" : label}
      </Button>
      {failed && (
        <span role="alert" className="text-sm text-text-3">
          That example did not play. Try again.
        </span>
      )}
    </span>
  );
}

/** Follow the same audible clock as the editor. A slow start, a stop or a speed change must not leave the
 * example's label on a different sound. The changing readout is not a live region. */
function ExampleScope({
  scope,
  bars,
}: {
  scope: NonNullable<ReturnType<typeof useExamplePlayer>["scope"]>;
  bars: number;
}) {
  const { oak, panels } = scope;
  const [bar, setBar] = useState(0);
  const sounds = useMemo(() => {
    const haps = oak.transport.haps(0, bars);
    return Array.from({ length: bars }, (_, index) => {
      const names = new Set(
        haps.filter((h) => h.begin >= index && h.begin < index + 1).map((h) => h.value.s),
      );
      const only = names.size === 1 ? [...names][0] : null;
      return typeof only === "string" ? only : null;
    });
  }, [oak, bars]);
  useEffect(() => {
    const timer = window.setInterval(
      () => setBar(Math.floor(Math.max(0, oak.transport.audibleCycle())) % bars),
      80,
    );
    return () => window.clearInterval(timer);
  }, [oak, bars]);
  return (
    <div className="oak-workbench">
      <ScopePanel
        tap={oak.scope}
        show={{ wave: panels.includes("scope"), spectrum: panels.includes("fscope") }}
        playing
        ran
        probe={null}
        probeKind={null}
        f0={null}
        sourceNote={`Bar ${bar + 1} of ${bars}${sounds[bar] ? ` · ${sounds[bar]}` : ""}`}
      />
    </div>
  );
}

function Example(p: P) {
  const ctx = useMdxStep();
  const player = use(PlayerContext);
  const id = str(p.id);
  if (ctx?.step.example?.id === id) {
    // Workbench steps usually own their example. A Make can instead have a separate demonstration
    // before the learner's editor. Never play or print the task's own source.
    const task = ctx.step.exercise;
    const { code, bars } = ctx.step.example;
    // A fixed demonstration in the prose is separate from the graded, generated draw.
    if (task?.kind === "identify" && task.stimulus?.src === "generator")
      return (
        <p className="mb-3">
          <ExampleButton id={id} label="Hear the example" />
        </p>
      );
    const views = str(p.views)
      .split(",")
      .map((v) => v.trim());
    const make = separateMakeExample(ctx.step);
    const pageStaff =
      task?.kind === "code-modify" &&
      views.includes("staff") &&
      !ctx.step.ui.leadSheet &&
      stripMarkers(code).code.trim() !== stripMarkers(task.code.starter).code.trim();
    if (
      !make &&
      !pageStaff &&
      task?.kind !== "staff-read" &&
      task?.kind !== "staff-write" &&
      task?.kind !== "sing"
    )
      return null;
    if (task?.kind === "staff-read" && task.source === code) return null;
    if (task?.kind === "sing" && task.stimulus?.src === "code" && task.stimulus.code === code) return null;
    const view = views.includes("staff") ? "staff" : views.includes("roll") ? "roll" : null;
    const illustration = (
      <>
        {!pageStaff && views.includes("code") && (
          <pre
            className="mb-3 overflow-x-auto whitespace-pre-wrap break-words rounded-card border border-border p-3 font-mono text-sm"
            data-testid="example-code"
          >
            {code}
          </pre>
        )}
        {view && <ExampleMusic id={id} view={view} withButton={!make} />}
      </>
    );
    if (!make) return illustration;
    return (
      <div className="mb-3 flex min-w-0 flex-col gap-2" data-testid="make-example">
        <ExampleButton id={id} label="Hear the example" />
        {player?.playingId === id && player.scope && <ExampleScope scope={player.scope} bars={bars} />}
        <details>
          <summary className="cursor-pointer text-sm text-link">
            Example code{view === "roll" ? " and piano roll" : ""}
          </summary>
          {illustration}
        </details>
      </div>
    );
  }
  return (
    <p className="mb-3">
      <ExampleButton id={id} label="Hear the example" />
    </p>
  );
}

function Compare(p: P) {
  return (
    <fieldset className="mb-3 flex flex-wrap items-center gap-2">
      <legend className="sr-only">Compare two versions</legend>
      <ExampleButton id={str(p.a)} label="Hear A" />
      <ExampleButton id={str(p.b)} label="Hear B" />
    </fieldset>
  );
}

/** A static roll or staff of an example, with a button to hear it. */
function ExampleMusic({
  id,
  view,
  withButton = true,
}: {
  id: string;
  view: "roll" | "staff" | "lead";
  withButton?: boolean;
}) {
  const ctx = useMdxStep();
  const ex = ctx ? (ctx.step.example?.id === id ? ctx.step.example : exampleOf(ctx.lesson, id)) : null;
  if (!ex || !ctx) return null;
  // See and Concept steps play their own example in a read-only Workbench with the authored views.
  if (
    !ctx.step.exercise &&
    (ctx.step.kind === "see" || ctx.step.kind === "concept") &&
    ctx.step.example?.id === id &&
    view !== "lead" &&
    ctx.step.ui.panels[view]
  )
    return null;
  // A staff-reading answer already renders its own source. A second page above it also offered
  // a recording before the learner had a chance to read independently.
  const task = ctx.step.exercise;
  if (view === "staff" && task?.kind === "staff-read" && task.source === ex.code) return null;
  // In a page-to-code check this staff *is* the question. Keep it readable
  // by position, with the learner's own editor available for auditioning.
  const reading = Boolean(
    view === "staff" &&
      task?.kind === "code-modify" &&
      task.role === "check" &&
      ctx.step.example?.id === id &&
      ctx.step.ui.panels.staff &&
      !ctx.step.ui.panels.roll &&
      (!ctx.passed || ctx.foldExplanation),
  );
  const lead = view === "lead" && ctx.step.example?.id === id ? ctx.step.ui.leadSheet : null;
  // The exercise already owns this page beside the editor or above the
  // questions. Keep a single melody and its chord symbols in view.
  const stageHasLead =
    ctx.step.ui.panels.staff === "lead" &&
    (task?.kind === "listen" ||
      task?.kind === "run-investigate" ||
      (!task && (ctx.step.kind === "see" || ctx.step.kind === "concept")));
  if (
    lead &&
    (stageHasLead || task?.kind === "code-modify" || task?.kind === "staff-read" || task?.kind === "all")
  )
    return null;
  return (
    <div className="mb-3 flex flex-col gap-1">
      {lead ? (
        <LeadSheetView
          spec={{ spec: lead, code: ex.code, bars: ex.bars }}
          {...exampleContext(ex, ctx.step, ctx.lesson)}
        />
      ) : (
        <CodeMusic
          code={ex.code}
          bars={ex.bars}
          view={view}
          label={`Example ${id}`}
          readingQuestion={reading}
          {...exampleContext(ex, ctx.step, ctx.lesson)}
        />
      )}
      {!reading && withButton && (
        <span>
          <ExampleButton id={id} label="Hear it" />
        </span>
      )}
    </div>
  );
}

/** Keep the spelling used in the lesson, including the written octave across B♯ or C♭. */
function diagramPitch(name: string) {
  const pitch = parseNote(name.replaceAll("♭", "b").replaceAll("♯", "#"));
  if (!pitch) return null;
  const offset = pitch.defaultedOctave ? 1 : 0;
  const midi = pitch.midi + offset * 12;
  if (midi < 0 || midi > 127) return null;
  const label = pitch.letter + (pitch.alt < 0 ? "♭" : "♯").repeat(Math.abs(pitch.alt));
  return { midi, label, octave: pitch.oct + offset };
}

/** A keyboard diagram with the named notes (or degrees of a key) marked and labelled. */
function Keyboard(p: P) {
  const ctx = useMdxStep();
  const marks = new Map<number, Map<string, string>>();
  function mark(midi: number, label: string, caption: string) {
    const names = marks.get(midi) ?? new Map<string, string>();
    names.set(label, caption);
    marks.set(midi, names);
  }
  for (const n of str(p.notes).split(/\s+/)) {
    const pitch = diagramPitch(n);
    if (pitch) mark(pitch.midi, pitch.label, pitch.label + pitch.octave);
  }
  const degrees = str(p.degrees);
  if (degrees) {
    // React reserves `key`. Like <Degrees>, accept a scale override or use the step/lesson key.
    const key = parseKeyText(str(p.scale)) ??
      ctx?.step.exercise?.key ??
      ctx?.lesson.key ?? { tonic: "C", mode: "major" };
    const scale = scaleNotes(key);
    const wanted = new Set(degrees.split(/\s+/));
    let previous = -1;
    for (const [i, name] of [...scale, key.tonic].entries()) {
      const pitch = diagramPitch(name);
      if (!pitch) continue;
      if (pitch.midi <= previous) {
        pitch.midi += 12;
        pitch.octave++;
      }
      previous = pitch.midi;
      const degree = String(i + 1);
      if (wanted.has(degree)) mark(pitch.midi, degree, `${pitch.label}${pitch.octave} (degree ${degree})`);
    }
  }
  const lo = marks.size ? Math.floor(Math.min(...marks.keys()) / 12) * 12 : 60;
  const hi = Math.max(lo + 24, Math.ceil(Math.max(...marks.keys()) / 12) * 12);
  const width = (7 * ((hi - lo) / 12) + 1) * 22;
  const label = [...marks.values()].map((names) => [...names.values()].join(" / ")).join(", ");
  return (
    <figure className="mb-3">
      <svg
        role="img"
        aria-label={`Keyboard with ${label || "no keys"} marked`}
        viewBox={`0 0 ${width} 70`}
        className="h-[70px] w-auto max-w-full"
      >
        {keyRects(lo, hi, width).map(({ midi, x, w, black }) => {
          const names = [...(marks.get(midi)?.keys() ?? [])];
          return (
            <g key={midi}>
              <rect
                x={x}
                width={w - (black ? 0 : 1)}
                height={black ? 40 : 68}
                rx={2}
                fill={names.length ? "var(--oak-accent)" : black ? "#2a241d" : "#fbf8f2"}
                stroke={black ? "#2a241d" : "#8a7f72"}
              />
              {names.map((name, i) => (
                <text
                  key={name}
                  x={x + w / 2}
                  y={(black ? 31 : 63) - (names.length - 1 - i) * 10}
                  textAnchor="middle"
                  fontSize={black || names.length > 1 ? 8 : 10}
                  fill="var(--oak-on-accent)"
                >
                  {name}
                </text>
              ))}
            </g>
          );
        })}
      </svg>
      {label && <figcaption className="mt-1 text-sm text-text-2">{label}</figcaption>}
    </figure>
  );
}

/** The degrees of a key in a row, the ones named in `show` highlighted. */
function Degrees(p: P) {
  // `key` is React's own prop (MDX passes it as the element key): the lesson's key stands in for it.
  const ctx = useMdxStep();
  const key: KeySpec = parseKeyText(str(p.scale)) ??
    ctx?.step.exercise?.key ??
    ctx?.lesson.key ?? { tonic: "C", mode: "major" };
  const notes = scaleNotes(key);
  const degrees = scaleDefOf(key.mode)?.degrees;
  const show = new Set(
    str(p.show)
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => t.replace(/^♭/, "b").replace(/^♯/, "#")),
  );
  return (
    <ol
      className="mb-3 flex flex-wrap gap-1.5"
      aria-label={`Degrees of ${displayName(key.tonic)} ${key.mode}`}
    >
      {notes.map((n, i) => {
        const raw = degrees?.[i] ?? String(i + 1);
        const d = degreeDisplay(raw);
        const on = show.has(raw);
        return (
          <li
            key={raw}
            className={`flex min-w-9 flex-col items-center rounded-control border px-1.5 py-0.5 ${
              on ? "border-accent bg-lane-in" : "border-border text-text-3"
            }`}
          >
            <span className="font-mono text-sm font-semibold">{d}</span>
            <span className="text-xs">{displayName(n)}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Term(p: P) {
  const ctx = useMdxStep();
  const t = ctx?.content?.terms.find((x) => x.id === str(p.id));
  return (
    <dfn className="font-semibold not-italic">
      {t ? <Words terms={[t]}>{p.children as ReactNode}</Words> : (p.children as ReactNode)}
    </dfn>
  );
}

function CodeRef(p: P) {
  const ctx = useMdxStep();
  const { text, tool } = codeRef(str(p.fn), ctx?.content?.toolbox);
  const code = <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[0.9em]">{text}</code>;
  if (!tool) return code;
  return (
    <Link
      to="/toolbox/$toolId"
      params={{ toolId: tool.id }}
      className="underline decoration-dotted underline-offset-2"
      title={tool.catalog.meaning}
    >
      {code}
    </Link>
  );
}

const CALLOUT_TITLE: Record<string, string> = { tip: "Tip", trap: "Watch out", why: "Why it works" };
function Callout(p: P) {
  const kind = str(p.kind);
  return (
    <KitCallout
      tone={kind === "trap" ? "attention" : "info"}
      title={CALLOUT_TITLE[kind] ?? "Note"}
      className="mb-3"
    >
      {p.children as ReactNode}
    </KitCallout>
  );
}

function Unlock(p: P) {
  const name = str(p.fn) ? codeRef(str(p.fn)).text : `"${str(p.sound)}"`;
  return (
    <p className="mb-2 text-sm text-text-2">
      <Chip tone="amber">New</Chip> <code className="font-mono">{name}</code> is yours to use once this lesson
      is done.
    </p>
  );
}

function CanDo(p: P) {
  const ctx = useMdxStep();
  const c = ctx?.content?.candos.find((x) => x.id === str(p.id));
  if (!c) return null;
  if (ctx?.quiet && c.id === "cd.sing.first-note")
    return (
      <p className="mb-2 text-sm">
        <Chip tone="neutral">Listening goal</Chip> Remember C through a pause and bring the melody back to it.
      </p>
    );
  if (ctx?.quiet && c.area === "sing")
    return (
      <p className="mb-2 flex items-start gap-2 text-sm">
        <Chip tone="neutral">Voice goal</Chip>
        <span>{voiceGoal(c.statement)} Singing isn’t assessed in Quiet mode.</span>
      </p>
    );
  return (
    <p className="mb-2 flex items-start gap-2 text-sm">
      <Chip tone="accent">Can-do</Chip>
      <span>{c.statement}</span>
    </p>
  );
}

/** Toolbox kinds that are something the learner writes in code (not features, templates or lenses). */
const CODE_KINDS: ReadonlySet<string> = new Set(["tool", "sound", "scale", "chord"]);
const unlockSites = (at: string | readonly string[]): readonly string[] =>
  Array.isArray(at) ? at : [at as string];

/**
 * The lesson's closing card: what it set out to do, and the learner's progress made visible on two sides. In code:
 * what this lesson put in their hands and how large their Strudel vocabulary now is. In music: the earlier skills
 * the lesson brought back (its `practises`) and the words it named.
 */
function Recap() {
  const ctx = useMdxStep();
  const { unlocked, ready } = useUnlockedSet();
  if (!ctx) return null;
  const terms = ctx.lesson.terms.flatMap((t) => ctx.content?.terms.find((x) => x.id === t.id) ?? []);
  const toolbox = ctx.content?.toolbox ?? [];
  const lessonId = ctx.lesson.id as string;
  const today = toolbox.filter((t) => CODE_KINDS.has(t.kind) && unlockSites(t.unlock.at).includes(lessonId));
  const todayAll = toolbox.filter((t) => unlockSites(t.unlock.at).includes(lessonId));
  // Today's unlocks open when the Make is saved, so they count already: the card is read just before that.
  const held = ready
    ? new Set([
        ...toolbox.filter((t) => unlocked.has(t.id)).map((t) => t.id as string),
        ...todayAll.map((t) => t.id as string),
      ]).size
    : null;
  const skillName = (id: string) => {
    const name = ctx.content?.skills.nodes.find((n) => n.id === id)?.name;
    return name ? broughtBackSkillLabel(id, lessonId, name) : null;
  };
  const brought = [...new Set(ctx.lesson.practises.map((s) => skillName(s)))].filter((x): x is string => !!x);
  return (
    <section
      className="mb-3 flex flex-col gap-1.5 rounded-card border border-border bg-surface p-3 text-sm"
      aria-label="Recap"
      data-testid="recap"
    >
      <p className="font-medium">In this lesson</p>
      <p className="text-text-2">{practiceAim(ctx.lesson, ctx.quiet)}</p>
      {today.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="recap-new-code">
          <span className="text-text-2">New in your code:</span>
          {today.map((t) => {
            const label = toolName(t);
            return (
              <Chip key={t.id}>
                {label.mono ? <code className="font-mono text-xs">{label.text}</code> : label.text}
              </Chip>
            );
          })}
        </div>
      )}
      {brought.length > 0 && (
        <p className="text-text-2" data-testid="recap-brought-back">
          Brought back from earlier lessons: {brought.join(", ")}.
        </p>
      )}
      {terms.length > 0 && <Words key={lessonId} terms={terms} lesson={lessonId} />}
      {held !== null && held > 0 && (
        <p className="text-text-3" data-testid="recap-toolbox">
          Your toolbox so far: {held} of {toolbox.length} unlocked.
        </p>
      )}
      <StudyLink lessonId={lessonId} />
    </section>
  );
}

/** Listening is ungraded. Only mount its authored observation beside the player after
 * the audio has finished. An unanswered prediction and a partial comparison have no slot. */
export const ListeningNote = createContext<HTMLElement | null | undefined>(undefined);

function OnPass(p: P) {
  const ctx = useMdxStep();
  const slot = use(ListeningNote);
  if (slot === null) return null;
  if (slot)
    return createPortal(
      <div
        role="status"
        data-testid="on-pass"
        className="rounded-control bg-lane-in px-4 py-3 leading-relaxed [&>p:last-child]:mb-0"
      >
        {p.children as ReactNode}
      </div>,
      slot,
    );
  if (!ctx?.passed) return null;
  if (ctx.foldExplanation)
    return (
      <details className="mb-3 rounded-control border border-border px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium text-text-2">Review the explanation</summary>
        <div className="mt-2 leading-relaxed [&>p:last-child]:mb-0">{p.children as ReactNode}</div>
      </details>
    );
  return (
    <div
      className="mb-3 rounded-control border-l-2 border-accent bg-lane-in px-3 py-2"
      data-testid="on-pass"
      role="status"
    >
      {p.children as ReactNode}
    </div>
  );
}

/** The calibration runs that stand for a set-up part (a part done in onboarding need not be done again). */
const PART_RUNS: Record<SetupPartId, readonly CalibrationRecord["kind"][]> = {
  headphones: ["output"],
  mic: ["noise", "bleed"],
  noise: ["noise"],
  bleed: ["bleed"],
  latency: ["tap-latency", "sing-latency"],
  "tap-latency": ["tap-latency"],
  "sing-latency": ["sing-latency"],
  range: ["range"],
  "first-sing": ["pitch-match"],
  match: ["pitch-match"],
};

/**
 * A set-up screen inside a concept step (U00.L02): the same screens as onboarding and Settings → Voice, saved to
 * the profile. Finishing it, skipping it or choosing Quiet mode completes the step. A part already measured (in
 * onboarding) offers to keep that result.
 */
function Setup(p: P) {
  const ctx = useMdxStep();
  const runs = useCalibrations();
  const raw = str(p.part);
  const part = (SETUP_PARTS as readonly string[]).includes(raw) ? (raw as SetupPartId) : null;
  const [mode, setMode] = useState<"auto" | "redo" | "done">("auto");
  const box = useRef<HTMLDivElement | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const finish = () => {
    setMode("done");
    ctx?.markDone();
    // The button that finished the part (Keep it, Continue, Set up later) unmounts with it: hand the keyboard
    // focus to the step's Continue rather than dropping it on <body>.
    // The next set-up part of the same step when there is one (S2 holds mic, noise and bleed), else Continue.
    const here = box.current;
    const parts = [...document.querySelectorAll<HTMLElement>("[data-setup-part]")];
    const after = here
      ? parts.filter((el) => here.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
      : [];
    setTimeout(() => {
      const a = document.activeElement;
      if (a && a !== document.body && a.isConnected) return;
      const next = after
        .filter((el) => el.isConnected)
        // Its primary (the start of its measurement, in the result row's pair), never "Set up later" at the left.
        .map(
          (el) =>
            el.querySelector<HTMLElement>("[data-result-pair] button:not([disabled])") ??
            el.querySelector<HTMLElement>("button:not([disabled])"),
        )
        .find(Boolean);
      (next ?? document.querySelector<HTMLElement>('[data-testid="continue"]'))?.focus();
    }, 0);
  };
  if (!part) return null;
  if (mode === "done")
    return (
      <p
        className="mb-3 rounded-card border border-border bg-surface p-3 text-sm text-text-2"
        data-testid="setup-done"
      >
        Saved to your profile. You can redo it any time in Settings → Voice.
      </p>
    );
  if (mode === "auto" && runs.isPending) return <Skeleton className="mb-3 h-24 w-full" />;
  // What was measured BEFORE this step opened: the runs list refetches when a part saves, and a live reading
  // turned a part the learner was doing right now into "Already set up. You did this in onboarding".
  if (seen.current === null && runs.data) seen.current = new Set(runs.data.items.map((r) => r.kind));
  const kinds = seen.current ?? new Set<string>();
  const already = PART_RUNS[part].every((k) => kinds.has(k));
  if (mode === "auto" && already)
    return (
      <div
        ref={box}
        data-setup-part={part}
        className="mb-3 flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface p-3"
        data-testid={`setup-${part}-kept`}
      >
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-medium">Already set up.</span>{" "}
          <span className="text-text-2">You did this in onboarding; the result is in your profile.</span>
        </p>
        <Button size="sm" variant="primary" onClick={finish} data-testid="setup-keep">
          Keep it
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setMode("redo")}>
          Do it again
        </Button>
      </div>
    );
  return (
    <div
      ref={box}
      data-setup-part={part}
      className="mb-3 rounded-card border border-border bg-surface p-3"
      data-testid={`setup-${part}`}
    >
      <SetupPart part={part} context="lesson" onDone={finish} onSkip={finish} onQuiet={finish} />
    </div>
  );
}

const none = () => null;

export const lessonMdxComponents: MdxComponents = {
  ...(mdxComponents as unknown as MdxComponents),
  Step,
  Example,
  Compare,
  Staff: (p: P) => <ExampleMusic id={str(p.example)} view="staff" />,
  PianoRoll: (p: P) => <ExampleMusic id={str(p.example)} view="roll" />,
  LeadSheet: (p: P) => <ExampleMusic id={str(p.example)} view="lead" />,
  Keyboard,
  Degrees,
  Term,
  CodeRef,
  Callout,
  Unlock,
  CanDo,
  Recap,
  OnPass,
  Setup,
  Editor: none,
  Predict: none,
  Choice: none,
  EarDrill: none,
  Sing: none,
  Tap: none,
  StaffInput: none,
  Parsons: none,
  Make: none,
};
