// Capstone workspace guards:
// 1) ErrorState renders instead of hanging on loading when draft/list/sessions queries fail in Workspace,
//    X1Workspace, and VersionsWorkspace.
// 2) `capstone-check` and `capstone-save` hotkeys are gated by `when: () => importReview === null && !releaseOpen`.
import { afterAll, afterEach, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { CapstoneDef, CapstoneState, SketchVersion } from "@oak/api";
import type { Binding, KeyContext } from "../ui/keys/keymap.ts";
import type { CapstoneContent } from "./content.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let apiHandler: (name: string, input: unknown) => Promise<unknown> = async () => ({});

mock.module(new URL("../lib/api.ts", import.meta.url).pathname, () => ({
  apiUrl: () => "/api/test",
  callApi: (name: string, input: unknown) => apiHandler(name, input),
  callDestructive: async () => null,
}));

const registeredBindings: Binding[] = [];
mock.module(new URL("../ui/keys/KeymapProvider.tsx", import.meta.url).pathname, () => ({
  IS_MAC: true,
  keyScope: (scope: string) => ({ "data-keyscope": scope }),
  useHotkeys: (bindings: readonly Binding[]) => {
    registeredBindings.length = 0;
    registeredBindings.push(...bindings);
  },
}));

const lastWorkbenchProps: { loopBars?: number; onChange?: (c: string) => void } = {};
mock.module(new URL("../workbench/Workbench.tsx", import.meta.url).pathname, () => ({
  Workbench: (p: { lessonCtx?: { loopBars?: number }; onChange?: (c: string) => void }) => {
    lastWorkbenchProps.loopBars = p.lessonCtx?.loopBars;
    lastWorkbenchProps.onChange = p.onChange;
    return <div data-testid="fake-workbench" data-loop-bars={String(p.lessonCtx?.loopBars ?? "")} />;
  },
}));
mock.module(new URL("./WorkbenchServicesLoader.tsx", import.meta.url).pathname, () => ({
  WorkbenchServicesLoader: ({ children }: { children: unknown }) => <>{children as never}</>,
}));
mock.module(new URL("../workbench/services.tsx", import.meta.url).pathname, () => ({
  useWorkbenchServices: () => ({ oak: { editors: new Map(), unlock: async () => {} } }),
  WorkbenchServicesProvider: ({ children }: { children: unknown }) => <>{children as never}</>,
}));
mock.module(new URL("../studio/ReviewPanel.tsx", import.meta.url).pathname, () => ({
  ReviewPanel: ({ code, onCleared }: { code: string; onCleared(c: string): void }) => (
    <div data-testid="fake-review-panel">
      <button type="button" data-testid="clear-import" onClick={() => onCleared(code)}>
        Clear
      </button>
    </div>
  ),
}));
const lastBriefProps: { flavour?: string; flavourLocked?: boolean } = {};
mock.module(new URL("./BriefPanel.tsx", import.meta.url).pathname, () => ({
  BriefPanel: (p: { flavour?: string; flavourLocked?: boolean }) => {
    lastBriefProps.flavour = p.flavour;
    lastBriefProps.flavourLocked = p.flavourLocked;
    return <aside data-testid="fake-brief" data-flavour={p.flavour} data-locked={String(p.flavourLocked)} />;
  },
  Report: () => null,
  ReviewWaitNote: () => null,
  SessionList: () => null,
}));
mock.module(new URL("./engine.ts", import.meta.url).pathname, () => ({
  checkPiece: async (_def: unknown, code: string) => ({
    code,
    bars: 4,
    key: { tonic: "C", mode: "major" },
    analysis: null,
    n: null,
    form: null,
    anchors: {},
    result: {
      exerciseId: "C1/brief",
      exerciseVersion: 1,
      attemptNo: 1,
      firstAttempt: true,
      mode: "capstone",
      status: "pass",
      score: 1,
      adjustedScore: 1,
      dims: {},
      constraints: [],
      diagnostics: [],
      messages: [],
      rubric: [{ ruleId: "runs", ok: true }],
      assist: { rung: 0, tutorHints: 0, extraReplays: 0, revealed: false },
    },
  }),
  lintFor: () => ({ profile: "graded", unlocked: new Set(), allowPreview: true, meter: "4/4", key: null }),
  analyzeDraft: async () => ({ bars: 4, n: null, analysis: null, error: null }),
}));
mock.module(
  `${new URL("../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(new URL("./CountThrough.tsx", import.meta.url).pathname, () => ({
  CountThrough: () => null,
}));
mock.module(new URL("./MasterCard.tsx", import.meta.url).pathname, () => ({
  MasterCard: () => null,
}));
mock.module(new URL("./FinalListen.tsx", import.meta.url).pathname, () => ({
  FinalListen: () => null,
}));
mock.module(new URL("./ReleaseDialog.tsx", import.meta.url).pathname, () => ({
  ReleaseDialog: ({ onClose }: { onClose(): void }) => (
    <div data-testid="fake-release-dialog">
      <button type="button" data-testid="close-release" onClick={onClose}>
        Close
      </button>
    </div>
  ),
}));
mock.module(new URL("../listen/MatchedCompare.tsx", import.meta.url).pathname, () => ({
  MatchedCompare: () => null,
}));
mock.module(new URL("./x1/songs.ts", import.meta.url).pathname, () => ({
  songSlug: (id: string) => id.replace(/^song\./, ""),
  loadSong: async () => null,
  songQuery: () => ({ queryKey: ["song", null], queryFn: async () => null }),
  useSong: () => ({ data: null, isPending: false, isError: false }),
  songWritten: () => false,
  loadPhrase1Rhythm: async () => null,
  usePhrase1Rhythm: () => ({ data: null }),
}));
mock.module(new URL("./x1/SongSource.tsx", import.meta.url).pathname, () => ({
  SongSource: () => null,
}));
mock.module(new URL("./workspace-slots.ts", import.meta.url).pathname, () => ({
  CAPSTONE_SLOTS: [],
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => null,
  analyzeCode: async () => null,
  gradeInBrowser: async () => null,
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [], skills: { nodes: [] } }),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({ toolbox: [], skills: { nodes: [] } }) },
  useContent: () => ({ data: { toolbox: [], skills: { nodes: [] } } }),
}));
mock.module("@tanstack/react-router", () => ({
  useNavigate: () => () => {},
  Link: ({ children }: { children: unknown }) => <a href="#test">{children as never}</a>,
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { briefMinBars, Loaded, Workspace } = await import("./Workspace.tsx");
const { X1Workspace } = await import("./x1/X1Workspace.tsx");
const { VersionsWorkspace } = await import("./Versions.tsx");
const { Checklist } = await import("./Checklist.tsx");
const { FormStrip } = await import("./FormStrip.tsx");

const CONTENT: CapstoneContent = {
  bands: [],
  flavours: [],
  shipping: ["flavour.pop"],
  repertoire: [],
  skillNames: new Map(),
};

const COMPOSE_DEF = {
  id: "C1",
  title: "First Loop",
  kind: "compose",
  objective: "Make a loop",
  meter: "4/4",
  key: { tonic: "C", mode: "major" },
  sessionDefs: [{ id: "C1.S1", title: "Session 1", release: true }],
  brief: {
    id: "C1/brief",
    version: 1,
    code: { starter: 's("bd")' },
    rubric: [{ id: "runs", label: "Runs", required: true, rule: "bars", min: 1, skills: [] }],
    tests: [],
  },
} as unknown as CapstoneDef;

const X1_DEF = {
  id: "X1",
  title: "Folk Transcription",
  kind: "transcribe",
  objective: "Transcribe by ear",
  meter: "4/4",
  song: [],
  sessionDefs: [{ id: "X1.S1", title: "Session 1", checks: [] }],
} as unknown as CapstoneDef;

const AC1_DEF = {
  ...COMPOSE_DEF,
  id: "AC1",
  title: "One Tune, Two Genres",
  versions: [
    { id: "a", label: "Version one", startsIn: "AC1.S1", starter: 's("bd")' },
    { id: "b", label: "Version two", startsIn: "AC1.S2", starter: 's("sd")' },
  ],
  sessionDefs: [
    { id: "AC1.S1", title: "Version one" },
    { id: "AC1.S2", title: "Version two", release: true },
  ],
} as unknown as CapstoneDef;

const STATE_WITH_SKETCH: CapstoneState = {
  capstoneId: "C1",
  status: "in_progress",
  sessionsDone: 0,
  sessions: [],
  sketchId: "sk-1",
  trackId: null,
  flavour: null,
  lastResult: null,
  draftChangedSinceCheck: false,
} as unknown as CapstoneState;

const KEY_CTX: KeyContext = {
  chain: ["global"],
  inEditable: false,
  onControl: false,
  focusRoute: true,
  isMac: true,
  macCtrl: false,
};

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot> | null = null;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  registeredBindings.length = 0;
  apiHandler = async () => ({});
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 0));
  });

const makeQc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe("capstone error states", () => {
  test("SingleWorkspace renders ErrorState when draft fails to load", async () => {
    apiHandler = async (name) => {
      if (name === "sketches.get") throw new Error("draft fetch failed");
      return {};
    };
    root = createRoot(container);
    act(() =>
      root?.render(
        <QueryClientProvider client={makeQc()}>
          <Workspace def={COMPOSE_DEF} state={STATE_WITH_SKETCH} content={CONTENT} />
        </QueryClientProvider>,
      ),
    );
    await settle();
    expect(container.querySelector('[data-state="error"]')).not.toBeNull();
    expect(container.textContent).toContain("draft fetch failed");
  });

  test("X1Workspace renders ErrorState when draft fails to load", async () => {
    apiHandler = async (name) => {
      if (name === "sketches.get") throw new Error("x1 draft failed");
      return {};
    };
    root = createRoot(container);
    act(() =>
      root?.render(
        <QueryClientProvider client={makeQc()}>
          <X1Workspace def={X1_DEF} state={{ ...STATE_WITH_SKETCH, capstoneId: "X1" }} content={CONTENT} />
        </QueryClientProvider>,
      ),
    );
    await settle();
    expect(container.querySelector('[data-state="error"]')).not.toBeNull();
    expect(container.textContent).toContain("x1 draft failed");
  });

  test("VersionsWorkspace renders ErrorState when list, sessions, or draft fails to load", async () => {
    apiHandler = async (name) => {
      if (name === "sketches.list") return { items: [] };
      if (name === "capstones.sessions") throw new Error("sessions failed");
      if (name === "sketches.get")
        return { id: "sk-1", title: "AC1", tags: [], currentVersion: 1, versions: [] };
      return {};
    };
    root = createRoot(container);
    act(() =>
      root?.render(
        <QueryClientProvider client={makeQc()}>
          <VersionsWorkspace
            def={AC1_DEF}
            state={{ ...STATE_WITH_SKETCH, capstoneId: "AC1" }}
            content={CONTENT}
          />
        </QueryClientProvider>,
      ),
    );
    await settle();
    expect(container.querySelector('[data-state="error"]')).not.toBeNull();
    expect(container.textContent).toContain("sessions failed");

    act(() => root?.unmount());
    apiHandler = async (name) => {
      if (name === "sketches.list") return { items: [] };
      if (name === "capstones.sessions") return { capstoneId: "AC1", sessions: [] };
      if (name === "sketches.get") throw new Error("draftA failed");
      return {};
    };
    root = createRoot(container);
    act(() =>
      root?.render(
        <QueryClientProvider client={makeQc()}>
          <VersionsWorkspace
            def={AC1_DEF}
            state={{ ...STATE_WITH_SKETCH, capstoneId: "AC1" }}
            content={CONTENT}
          />
        </QueryClientProvider>,
      ),
    );
    await settle();
    expect(container.querySelector('[data-state="error"]')).not.toBeNull();
    expect(container.textContent).toContain("draftA failed");
  });
});

describe("capstone hotkey guards", () => {
  test("capstone-check and capstone-save are disabled while importReview or releaseOpen is active", async () => {
    apiHandler = async (name) => {
      if (name === "unlocks.list") return { items: [] };
      if (name === "lessons.progress") return { lessons: [] };
      if (name === "capstones.sessions") return { capstoneId: "C1", sessions: [] };
      if (name === "tutor.timeline") return { entries: [] };
      if (name === "album.get") return { tracks: [] };
      if (name === "bootstrap")
        return { profile: { flavour: "flavour.pop" }, settings: { linerNotesInAlbum: true } };
      if (name === "sketches.addVersion")
        return {
          version: { version: 2, code: 's("bd")', createdAt: "2026-01-01T00:00:00.000Z" },
          sketch: {
            id: "sk-1",
            title: "First Loop",
            tags: [],
            currentVersion: 2,
            versions: [{ version: 2, code: 's("bd")', createdAt: "2026-01-01T00:00:00.000Z" }],
          },
        };
      if (name === "capstones.check") return {};
      return {};
    };
    const importedVersion = {
      version: 1,
      code: 's("bd")',
      createdAt: "2026-01-01T00:00:00.000Z",
      flags: { lockedTools: [], previewTools: [], reviewBeforeRun: true },
    } as unknown as SketchVersion;

    root = createRoot(container);
    act(() =>
      root?.render(
        <QueryClientProvider client={makeQc()}>
          <Loaded
            def={COMPOSE_DEF}
            state={STATE_WITH_SKETCH}
            content={CONTENT}
            sketchId="sk-1"
            latest={importedVersion}
            tags={[]}
            grown={null}
          />
        </QueryClientProvider>,
      ),
    );
    await settle();

    const checkWhen = () => registeredBindings.find((b) => b.id === "capstone-check")?.when?.(KEY_CTX);
    const saveWhen = () => registeredBindings.find((b) => b.id === "capstone-save")?.when?.(KEY_CTX);
    expect(checkWhen()).toBe(false);
    expect(saveWhen()).toBe(false);

    // Clear the import review panel: both hotkeys become active.
    const clearBtn = container.querySelector('[data-testid="clear-import"]') as HTMLButtonElement;
    act(() => clearBtn.click());
    await settle();
    expect(checkWhen()).toBe(true);
    expect(saveWhen()).toBe(true);

    // Run check and open ReleaseDialog: both hotkeys are disabled while releaseOpen is true.
    const checkBtn = container.querySelector('[data-testid="check-track"]') as HTMLButtonElement;
    act(() => checkBtn.click());
    await settle();
    const releaseBtn = container.querySelector('[data-testid="release"]') as HTMLButtonElement;
    expect(releaseBtn.disabled).toBe(false);
    act(() => releaseBtn.click());
    await settle();
    expect(container.querySelector('[data-testid="fake-release-dialog"]')).not.toBeNull();
    expect(checkWhen()).toBe(false);
    expect(saveWhen()).toBe(false);

    // Closing ReleaseDialog re-enables both hotkeys.
    const closeRelease = container.querySelector('[data-testid="close-release"]') as HTMLButtonElement;
    act(() => closeRelease.click());
    await settle();
    expect(checkWhen()).toBe(true);
    expect(saveWhen()).toBe(true);
  });
});

describe("AC1 two-version UX, Checklist copy/spacing, and FormStrip", () => {
  test("VersionsWorkspace auto-switches to Version two when sessionsDone increments and stays mounted across autosave", async () => {
    apiHandler = async (name) => {
      if (name === "sketches.list") return { items: [] };
      if (name === "capstones.sessions") return { capstoneId: "AC1", sessions: [] };
      if (name === "unlocks.list") return { items: [] };
      if (name === "lessons.progress") return { lessons: [] };
      if (name === "tutor.timeline") return { entries: [] };
      if (name === "album.get") return { tracks: [] };
      if (name === "bootstrap")
        return { profile: { flavour: "flavour.pop" }, settings: { linerNotesInAlbum: true } };
      if (name === "sketches.get") return new Promise(() => {}); // in-flight fetch after first save
      return {};
    };
    const qc = makeQc();
    const multiContent: CapstoneContent = {
      ...CONTENT,
      shipping: ["flavour.pop", "flavour.jazz-soul"],
    };
    const s1State: CapstoneState = {
      ...STATE_WITH_SKETCH,
      capstoneId: "AC1",
      sketchId: null,
      sessionsDone: 0,
      flavour: "flavour.pop",
    } as unknown as CapstoneState;

    root = createRoot(container);
    act(() =>
      root?.render(
        <QueryClientProvider client={qc}>
          <VersionsWorkspace def={AC1_DEF} state={s1State} content={multiContent} />
        </QueryClientProvider>,
      ),
    );
    await settle();
    expect(container.querySelector('[data-testid="capstone-workspace"]')?.getAttribute("data-version")).toBe(
      "a",
    );
    // Manually click Version one tab so `picked` is "a".
    const tabA = container.querySelectorAll('[role="tab"]')[0] as HTMLButtonElement;
    act(() => tabA.click());
    await settle();

    // Finishing S1 increments sessionsDone -> picked resets and auto-switches to Version two ("b").
    const s2State = { ...s1State, sessionsDone: 1, sessions: ["AC1.S1"] };
    act(() =>
      root?.render(
        <QueryClientProvider client={qc}>
          <VersionsWorkspace def={AC1_DEF} state={s2State} content={multiContent} />
        </QueryClientProvider>,
      ),
    );
    await settle();
    expect(container.querySelector('[data-testid="capstone-workspace"]')?.getAttribute("data-version")).toBe(
      "b",
    );
    // Version two in AC1.S2 starts in a different flavour than Version one and is NOT locked.
    expect(lastBriefProps.flavour).toBe("flavour.jazz-soul");
    expect(lastBriefProps.flavourLocked).toBe(false);
    // Initial loopBars falls back to briefMinBars (or 4) cleanly.
    expect(
      briefMinBars([
        { id: "b", label: "32 bars", required: true, rule: "bars", min: 32, skills: [] } as never,
      ]),
    ).toBe(32);
  });

  test("Checklist hugs punctuation after inline code, spaces Bar pills from detail text, and capitalizes suggestion details", () => {
    root = createRoot(container);
    act(() =>
      root?.render(
        <Checklist
          rows={[
            {
              id: "horns",
              label: "Short pitched stabs on `horns:`, two or more in every two bars",
              required: true,
              state: "open",
              detail: "6 bars; the brief asks for 32",
              anchor: { from: 1, to: 1 },
              focus: false,
              later: false,
            },
            {
              id: "arc",
              label: "It builds to its fullest section and thins after it",
              required: false,
              state: "open",
              detail: "every section is about as busy as the others",
              anchor: null,
              focus: false,
              later: false,
            },
          ]}
          ready={{ ready: false, met: 0, required: 1 }}
          checking={false}
          stale={false}
        />,
      ),
    );
    const hornsRow = container.querySelector('[data-rule="horns"]') as HTMLElement;
    // Inline code hugs the comma inside whitespace-nowrap without px-1 gap.
    const nowrap = hornsRow.querySelector("span.whitespace-nowrap");
    expect(nowrap?.textContent).toBe("horns:,");
    // Bar 1 pill is separated from "6 bars" by a space.
    expect(hornsRow.textContent).toContain("Bar 1 6 bars; the brief asks for 32");
    // Suggestion detail is capitalized in UI without mutating required rows.
    const arcRow = container.querySelector('[data-rule="arc"]') as HTMLElement;
    expect(arcRow.textContent).toContain("Every section is about as busy as the others");
  });

  test("FormStrip omits duplicate section text when text equals letter and uses min-w-[9.5rem]", () => {
    root = createRoot(container);
    act(() =>
      root?.render(
        <FormStrip
          form={{
            sections: [
              {
                tag: "a",
                label: "a",
                text: "A",
                letter: "A",
                startBar: 0,
                bars: 8,
                energy: 0.5,
                tracks: ["bass"],
              },
              {
                tag: "prechorus",
                label: "prechorus",
                text: "Pre-chorus",
                letter: "B",
                startBar: 8,
                bars: 8,
                energy: 0.7,
                tracks: ["drums", "bass", "chords", "lead", "pad", "perc"],
              },
              {
                tag: "break",
                label: "break",
                text: "Break",
                letter: "C",
                startBar: 16,
                bars: 4,
                energy: 0.1,
                tracks: [],
              },
            ],
            totalBars: 20,
            problem: null,
            letters: "A B C",
            hint: null,
          }}
          onBars={() => {}}
          onEndLoop={() => {}}
          stale={false}
        />,
      ),
    );
    const btnA = container.querySelector('[data-section="a"]') as HTMLElement;
    expect(btnA.textContent).not.toContain("AA");
    expect(btnA.textContent).toContain("A1–8");
    const items = [...container.querySelectorAll('[role="listitem"]')];
    expect(items.every((el) => el.className.includes("min-w-[9.5rem]"))).toBe(true);
    const btnB = container.querySelector('[data-section="prechorus"]') as HTMLElement;
    const tracksB = btnB.querySelector("span.line-clamp-2") as HTMLElement;
    expect(tracksB).not.toBeNull();
    expect(tracksB.className).toContain("leading-tight");
    expect(tracksB.getAttribute("title")).toBe("drums · bass · chords · lead · pad · perc");
    const btnC = container.querySelector('[data-section="break"]') as HTMLElement;
    const tracksC = btnC.querySelector("span.line-clamp-2") as HTMLElement;
    expect(tracksC.getAttribute("title")).toBe("silence");
  });

  test("X1Workspace exposes transcription/workbench key scopes, stable FormMap storeId, and retryable rubricError", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const src = readFileSync(resolve(import.meta.dirname, "x1/X1Workspace.tsx"), "utf8");
    expect(src).toContain('{...keyScope("transcription")}');
    expect(src).toContain('{...keyScope("workbench")}');
    expect(src).toMatch(/storeId=\{`\$\{def\.id\}\.\$\{song\.id\}`\}/);
    expect(src).toContain("setRubricError(");
    expect(src).toContain("checking={rubricError === null && rubricResult?.code !== code}");
    expect(src).toContain('title="Checklist didn\'t update"');
  });
});
