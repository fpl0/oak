import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { toolbox } from "../../../content/toolbox.ts";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let unlockPreviewState = {
  playing: null as string | null,
  loading: false,
  error: null as string | null,
};
const unlockPlayCalls: string[] = [];
let unlockStopCalls = 0;

const previewStopCalls: string[] = [];
const navigateCalls: unknown[] = [];
let mockSketchesItems: { id: string; title: string; origin: string; updatedAt: string }[] = [];
let mockSketchDetail: {
  id: string;
  currentVersion: number;
  versions: { version: number; code: string }[];
} | null = null;
let mockUnlockedIds: string[] = [];
let onModelProp: ((m: { harmony: null }) => void) | null = null;
let onPlaybackChangeProp: ((playing: boolean) => void) | null = null;
const createSketchCalls: unknown[] = [];

mock.module("@tanstack/react-router", () => ({
  Link: ({
    children,
    className,
    ...rest
  }: {
    children?: ReactNode;
    className?: string;
    [key: string]: unknown;
  }) => (
    <a
      href="#mock"
      className={className}
      data-testid={rest["data-testid"] as string | undefined}
      data-locked={rest["data-locked"] as string | undefined}
    >
      {children}
    </a>
  ),
  useNavigate: () => (arg: unknown) => {
    navigateCalls.push(arg);
  },
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () => ({ ok: true, events: [] }),
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({
    isPending: false,
    isError: false,
    data: { toolbox, syllabus: { units: [], defaultOrder: [] } },
    refetch: async () => {},
  }),
  loadContent: async () => ({ toolbox, syllabus: { units: [], defaultOrder: [] } }),
}));
const realQueries = await import("../lib/queries.ts");
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  useUnlocks: () => ({
    isPending: false,
    isError: false,
    data: { items: mockUnlockedIds.map((itemId) => ({ itemId, unlockedAt: "2026-11-01T00:00:00Z" })) },
    refetch: async () => {},
  }),
  useCourseProgress: () => ({ data: { lessons: [] } }),
  useSketches: () => ({ isPending: false, data: { items: mockSketchesItems } }),
  useSketch: () => ({ isPending: false, data: mockSketchDetail }),
}));
mock.module(new URL("../lib/use-preview.ts", import.meta.url).pathname, () => ({
  usePreview: () => ({
    playing: null,
    loading: false,
    error: null,
    bar: 0,
    toggle: async () => {},
    stop: () => {
      previewStopCalls.push("stop");
    },
    clearError: () => {},
  }),
}));
mock.module(new URL("./use-unlock-preview.ts", import.meta.url).pathname, () => ({
  useUnlockPreview: () => ({
    ...unlockPreviewState,
    play: (t: { id: string }) => {
      unlockPlayCalls.push(t.id);
    },
    stop: () => {
      unlockStopCalls++;
    },
  }),
}));
mock.module(new URL("../studio/queries.ts", import.meta.url).pathname, () => ({
  useUnlockedSet: () => ({ unlocked: new Set(mockUnlockedIds) }),
}));
mock.module(new URL("../studio/use-start-sketch.ts", import.meta.url).pathname, () => ({
  useStartSketch: () => ({
    isPending: false,
    mutateAsync: async (arg: unknown) => {
      createSketchCalls.push(arg);
      return { sketch: { id: "sk_new" } };
    },
  }),
}));
mock.module(new URL("../workbench/ServicesGate.tsx", import.meta.url).pathname, () => ({
  ServicesGate: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));
mock.module(new URL("../workbench/Workbench.tsx", import.meta.url).pathname, () => ({
  Workbench: ({
    id,
    onModel,
    onPlaybackChange,
  }: {
    id: string;
    onModel?: (m: { harmony: null }) => void;
    onPlaybackChange?: (playing: boolean) => void;
  }) => {
    if (onModel) onModelProp = onModel;
    if (onPlaybackChange) onPlaybackChangeProp = onPlaybackChange;
    return <div data-testid={`wb-${id}`} />;
  },
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ToolPage } = await import("./ToolPage.tsx");
const { ToolboxIndex } = await import("./ToolboxIndex.tsx");
const { useShell } = await import("../lib/shell-store.ts");
const { VoicingCompare } = await import("./VoicingCompare.tsx");
const { SoundPattern } = await import("./SoundPattern.tsx");
const { computeUsageFromRows } = await import("./usage.ts");

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let qc: QueryClient;

beforeEach(() => {
  unlockPreviewState = { playing: null, loading: false, error: null };
  unlockPlayCalls.length = 0;
  unlockStopCalls = 0;
  previewStopCalls.length = 0;
  navigateCalls.length = 0;
  mockSketchesItems = [];
  mockSketchDetail = null;
  mockUnlockedIds = [];
  onModelProp = null;
  onPlaybackChangeProp = null;
  createSketchCalls.length = 0;
  useShell.getState().setNowPlaying(null);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // Pre-seed usage query so ToolPage tests don't scan all 5,600 authored examples during UI assertions.
  qc.setQueryData(["toolbox", "usage"], new Map());
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("Toolbox fixes", () => {
  test("LockedTeaser Cancel while loading calls preview.stop() and sets aria-pressed=true", () => {
    mockUnlockedIds = [];
    unlockPreviewState = { playing: null, loading: true, error: null };

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <ToolPage toolId="tb.gain" />
        </QueryClientProvider>,
      );
    });

    const teaser = box.querySelector<HTMLButtonElement>('[data-testid="teaser"]');
    expect(teaser).not.toBeNull();
    expect(teaser?.textContent).toContain("Cancel");
    expect(teaser?.getAttribute("aria-pressed")).toBe("true");

    act(() => teaser?.click());
    expect(unlockStopCalls).toBe(1);
    expect(unlockPlayCalls).toEqual([]);
  });

  test("openInStudio stops reference preview audio before navigating", async () => {
    mockUnlockedIds = ["tb.gain"];

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <ToolPage toolId="tb.gain" />
        </QueryClientProvider>,
      );
    });

    const openBtn = box.querySelector<HTMLButtonElement>('[data-testid="open-in-studio"]');
    expect(openBtn).not.toBeNull();

    await act(async () => {
      openBtn?.click();
      await Promise.resolve();
    });

    expect(previewStopCalls).toEqual(["stop"]);
    expect(navigateCalls).toEqual([{ to: "/studio/$sketchId", params: { sketchId: "sk_new" } }]);
  });

  test("computeUsageFromRows resolves directly via lintOak without hanging on worker IPC", async () => {
    const usage = await computeUsageFromRows(
      [
        { ref: "U01.L01@a", code: 'setcpm(96/4)\ndrums: s("bd sd")' },
        { ref: "U01.L02@b", code: 'setcpm(96/4)\ndrums: s("bd sd").gain(.8)' },
      ],
      toolbox,
    );
    expect(usage.get("tb.label")).toEqual(["U01.L01", "U01.L02"]);
    expect(usage.get("tb.gain")).toEqual(["U01.L02"]);
  });

  test("VoicingCompare falls back cleanly when hand-voicing sketch has unrecognized harmony", () => {
    mockSketchesItems = [
      {
        id: "sk_hand",
        title: "Voice Leading by Hand",
        originKind: "lesson-make",
        originId: "U05.L07",
        updatedAt: "2026-11-01T00:00:00Z",
      } as never,
    ];
    mockSketchDetail = {
      id: "sk_hand",
      currentVersion: 1,
      versions: [{ version: 1, code: 'drums: s("bd sd")' }],
    };

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <VoicingCompare />
        </QueryClientProvider>,
      );
    });

    expect(box.querySelector('[data-testid="voicing-compare-reading"]')).not.toBeNull();
    expect(onModelProp).not.toBeNull();

    // Unrecognized harmony (harmony: null) transitions out of "Reading your chords…" to Strudel fallback.
    act(() => {
      onModelProp?.({ harmony: null });
    });

    expect(box.querySelector('[data-testid="voicing-compare-reading"]')).toBeNull();
    expect(box.querySelector('[data-testid="voicing-side-vcstrudel"]')).not.toBeNull();
  });

  test("SoundPattern renders cleanly with index-prefixed keys", () => {
    act(() => {
      root.render(<SoundPattern toolId="tb.lpf" />);
    });
    expect(box.querySelector('[data-testid="sound-pattern"]')).not.toBeNull();
  });

  test("LiveExample onPlaybackChange(true) stops active nowPlaying preview and PatternPreview deduplicates sketch titles", async () => {
    mockUnlockedIds = ["tb.lpf"];
    mockSketchesItems = [
      { id: "sk_1", title: "Trying .lpf(hz)", origin: "free", updatedAt: "2026-11-01T00:00:00Z" },
    ];
    let stoppedPreview = 0;
    useShell.getState().setNowPlaying({
      label: "Pattern preview",
      stop: () => {
        stoppedPreview++;
      },
    });

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <ToolPage toolId="tb.lpf" />
        </QueryClientProvider>,
      );
    });

    expect(onPlaybackChangeProp).not.toBeNull();
    act(() => {
      onPlaybackChangeProp?.(true);
    });
    expect(stoppedPreview).toBe(1);
    expect(previewStopCalls).toEqual(["stop"]);

    const openPatternBtn = [...box.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
      b.textContent?.includes("Edit four values in Studio"),
    );
    expect(openPatternBtn).toBeDefined();
    await act(async () => {
      openPatternBtn?.click();
      await Promise.resolve();
    });
    expect(createSketchCalls).toHaveLength(1);
    const created = createSketchCalls[0] as { body: { title: string } };
    expect(created.body.title).toBe("Trying .lpf(hz) 2");
  });

  test("ToolboxIndex trims whitespace queries, reveals locked matches with Show locked, and offers Clear search", () => {
    mockUnlockedIds = [];

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <ToolboxIndex cat={undefined} />
        </QueryClientProvider>,
      );
    });

    const toggle = box.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const search = box.querySelector<HTMLInputElement>('input[type="search"]');
    expect(toggle).not.toBeNull();
    expect(search).not.toBeNull();

    // Uncheck "Show locked" so nothing is unlocked.
    act(() => toggle?.click());
    expect(box.textContent).toContain("Nothing unlocked here yet");

    // Whitespace-only query must still render the empty-unlocked state, not "Nothing matches “   ”".
    const setSearch = (val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(search, val);
      search?.dispatchEvent(new Event("input", { bubbles: true }));
    };
    act(() => setSearch("   "));
    expect(box.textContent).toContain("Nothing unlocked here yet");
    expect(box.textContent).not.toContain("Nothing matches");

    // Searching a locked tool ("gain") with showLocked=false explains matches are locked and offers "Show locked".
    act(() => setSearch("  gain  "));
    expect(box.textContent).toContain("Matching tools for “gain” are still locked");
    const showLockedBtn = [...box.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent?.trim() === "Show locked",
    );
    expect(showLockedBtn).toBeDefined();
    act(() => showLockedBtn?.click());
    expect(box.querySelectorAll('[data-testid="tool-card"]').length).toBeGreaterThan(0);

    // Searching gibberish offers a "Clear search" button alongside the search tip.
    act(() => setSearch("zzzznotatool"));
    expect(box.textContent).toContain("Nothing matches “zzzznotatool”");
    const clearBtn = [...box.querySelectorAll<HTMLButtonElement>("button")].find(
      (b) => b.textContent?.trim() === "Clear search",
    );
    expect(clearBtn).toBeDefined();
    act(() => clearBtn?.click());
    expect(search?.value).toBe("");
    expect(box.querySelectorAll('[data-testid="tool-card"]').length).toBeGreaterThan(0);
  });

  test("major-pentatonic and minor-pentatonic use distinct Workbench IDs and scale.major hint matches arch demo", () => {
    mockUnlockedIds = ["scale.major-pentatonic", "scale.minor-pentatonic", "scale.major"];

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <ToolPage toolId="scale.major-pentatonic" />
        </QueryClientProvider>,
      );
    });
    const majorWb = box.querySelector('[data-testid^="wb-tool"]')?.getAttribute("data-testid");

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <ToolPage toolId="scale.minor-pentatonic" />
        </QueryClientProvider>,
      );
    });
    const minorWb = box.querySelector('[data-testid^="wb-tool"]')?.getAttribute("data-testid");

    expect(majorWb).toBe("wb-toolscalemajorpentatonic");
    expect(minorWb).toBe("wb-toolscaleminorpentatonic");
    expect(majorWb).not.toBe(minorWb);

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <ToolPage toolId="scale.major" />
        </QueryClientProvider>,
      );
    });
    const hint = box.querySelector('[data-testid="tool-hint"]')?.textContent ?? "";
    expect(hint).toContain("middle 4");
    expect(hint).not.toContain("last 4");
  });
});
