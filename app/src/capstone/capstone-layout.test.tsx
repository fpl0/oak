import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { CapstoneDef, CapstoneState, SongDef } from "@oak/api";
import georgia from "../../../content/repertoire/georgia-on-my-mind/song.ts";
import type { CapstoneContent } from "./content.ts";
import { OWN_START, ownStart } from "./first-bar.ts";
import { reharmStarter } from "./tracks.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const RC1_DEF = {
  id: "RC1",
  kind: "compose",
  title: "RC1 16th-Note Funk",
  objective: "A 16th-note funk pocket with ghost notes, a syncopated bass and horn stabs.",
  meter: "4/4",
  bpm: [90, 115],
  key: { tonic: "E", mode: "dorian" },
  skills: ["R14", "R15", "R10"],
  brief: {
    id: "rc1.brief",
    version: 1,
    prompt: "Build a funk vamp with ghosted sixteenth hats, syncopated bass, and short horn stabs.",
    code: { starter: 'setcpm(100/4)\ns("bd sd")' },
    rubric: [],
  },
  sessionDefs: [
    { id: "RC1.S1", title: "Build the pocket", goal: "Lay down the drums and syncopated bass." },
    { id: "RC1.S2", title: "Add the horns", goal: "Drop horn stabs into the pocket." },
  ],
} as unknown as CapstoneDef;

const JC4_DEF = {
  id: "JC4",
  kind: "compose",
  title: "JC4 Reharmonize a Standard",
  objective: "Reharmonize Georgia on My Mind with three devices, melody untouched.",
  meter: "4/4",
  bpm: [56, 100],
  song: ["song.georgia-on-my-mind"],
  skills: ["J14", "J13"],
  brief: {
    id: "jc4.brief",
    version: 1,
    prompt: "Reharmonize Georgia on My Mind (1930) with three devices.",
    code: { starter: 'setcpm(72/4)\nchords: chord("<F^7 [Em7 A7] Dm7 G7>").voicing().s("piano")' },
    rubric: [],
  },
  sessionDefs: [
    { id: "JC4.S1", title: "Analyze the standard", goal: "Map the original changes." },
    { id: "JC4.S2", title: "Reharmonize", goal: "Apply three devices with the melody locked." },
    { id: "JC4.S3", title: "Voice-lead and release", goal: "Smooth the voicings and release." },
  ],
} as unknown as CapstoneDef;

const GEORGIA = georgia as unknown as SongDef;

const OPEN_STATE = {
  id: "RC1",
  status: "open",
  sessions: [],
  sessionsDone: 0,
  sketchId: null,
  trackId: null,
  flavour: null,
  passedAt: null,
} as unknown as CapstoneState;

const IN_PROGRESS_STATE = {
  ...OPEN_STATE,
  status: "in-progress",
} as unknown as CapstoneState;

const CONTENT: CapstoneContent = {
  bands: [],
  flavours: [],
  shipping: ["flavour.pop"],
  repertoire: [],
  skillNames: new Map(),
};

let capstoneState: CapstoneState = OPEN_STATE;
const apiCalls: Array<{ name: string; input: unknown }> = [];
const songQueries: Array<string | null> = [];
let songStatus: "pending" | "error" | "ready" = "ready";
let songRetries = 0;

mock.module("@tanstack/react-router", () => ({
  useNavigate: () => () => {},
  Link: ({ children }: { children: unknown }) => <a href="#test">{children as never}</a>,
}));
mock.module(new URL("../lib/api.ts", import.meta.url).pathname, () => ({
  apiUrl: () => "/api/test",
  callApi: async (name: string, input?: unknown) => {
    apiCalls.push({ name, input });
    if (name === "capstones.get") return capstoneState;
    if (name === "capstones.sessions") return { items: [] };
    if (name === "bootstrap") return { profile: { flavour: "flavour.pop", targetMinutes: 15 } };
    if (name === "session.day") return { open: null, sessions: [] };
    if (name === "sketches.list") return { items: [] };
    if (name === "sketches.create") return { sketch: { id: "sk-new" } };
    if (name === "sketches.patch") return { ok: true };
    if (name === "session.start") return { session: { id: "sess-1" } };
    if (name === "unlocks.list") return { items: [] };
    if (name === "album.list") return { items: [] };
    if (name === "course.progress") return { lessons: [] };
    return {};
  },
  callDestructive: async () => null,
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [], skills: { nodes: [] } }),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({ toolbox: [], skills: { nodes: [] } }) },
  useContent: () => ({ data: { toolbox: [], skills: { nodes: [] } } }),
}));
const realCapstoneContent = await import("./content.ts");
mock.module(new URL("./content.ts", import.meta.url).pathname, () => ({
  ...realCapstoneContent,
  useCapstoneContent: () => ({
    data: { ...CONTENT, capstones: [RC1_DEF, JC4_DEF] },
    isError: false,
    error: null,
    refetch: async () => {},
  }),
}));
mock.module(new URL("../ui/keys/KeymapProvider.tsx", import.meta.url).pathname, () => ({
  IS_MAC: true,
  keyScope: () => ({}),
  useHotkeys: () => {},
}));
mock.module(new URL("../workbench/Workbench.tsx", import.meta.url).pathname, () => ({
  Workbench: () => <div data-testid="fake-workbench" />,
}));
mock.module(new URL("./WorkbenchServicesLoader.tsx", import.meta.url).pathname, () => ({
  WorkbenchServicesLoader: ({ children }: { children: unknown }) => <>{children as never}</>,
}));
mock.module(new URL("../workbench/services.tsx", import.meta.url).pathname, () => ({
  useWorkbenchServices: () => ({ oak: { editors: new Map(), unlock: async () => {} } }),
  WorkbenchServicesProvider: ({ children }: { children: unknown }) => <>{children as never}</>,
}));
mock.module(new URL("./engine.ts", import.meta.url).pathname, () => ({
  checkPiece: async () => ({
    code: "",
    bars: 4,
    key: null,
    analysis: null,
    n: null,
    form: null,
    anchors: {},
    result: {
      exerciseId: "RC1/brief",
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
      rubric: [],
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
mock.module(new URL("./x1/songs.ts", import.meta.url).pathname, () => ({
  songSlug: (id: string) => id.replace(/^song\./, ""),
  loadSong: async (id: string) => (id === "song.georgia-on-my-mind" ? GEORGIA : null),
  songQuery: (id: string | null) => ({
    queryKey: ["song", id],
    queryFn: async () => (id === "song.georgia-on-my-mind" ? GEORGIA : null),
  }),
  useSong: (id: string | null) => {
    songQueries.push(id);
    return {
      data: songStatus === "ready" && id === "song.georgia-on-my-mind" ? GEORGIA : null,
      isPending: songStatus === "pending",
      isFetching: songStatus === "pending",
      isError: songStatus === "error",
      refetch: async () => {
        songRetries++;
        songStatus = "ready";
      },
    };
  },
  songWritten: (id: string) => id === "song.georgia-on-my-mind",
  loadPhrase1Rhythm: async () => null,
  usePhrase1Rhythm: () => ({ data: null }),
}));
mock.module(new URL("./CountThrough.tsx", import.meta.url).pathname, () => ({ CountThrough: () => null }));
mock.module(new URL("./MasterCard.tsx", import.meta.url).pathname, () => ({ MasterCard: () => null }));
mock.module(new URL("./FinalListen.tsx", import.meta.url).pathname, () => ({ FinalListen: () => null }));
mock.module(new URL("./ReleaseDialog.tsx", import.meta.url).pathname, () => ({ ReleaseDialog: () => null }));
mock.module(new URL("./workspace-slots.ts", import.meta.url).pathname, () => ({ CAPSTONE_SLOTS: [] }));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => null,
  analyzeCode: async () => null,
  gradeInBrowser: async () => null,
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { BriefPanel } = await import("./BriefPanel.tsx");
const { CapstoneScreen } = await import("./CapstoneScreen.tsx");
const { Loaded, Workspace } = await import("./Workspace.tsx");

const container = document.createElement("div");
document.body.append(container);
const root = createRoot(container);

afterEach(async () => {
  songStatus = "ready";
  await act(() => root.render(null));
});
afterAll(async () => {
  await act(() => root.unmount());
  container.remove();
  await GlobalRegistrator.unregister();
});

test("BriefPanel pins the capstone title header above a separate scrollable body", async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(() =>
    root.render(
      <QueryClientProvider client={qc}>
        <BriefPanel
          def={RC1_DEF}
          state={IN_PROGRESS_STATE}
          views={[
            {
              id: "RC1.S1",
              index: 0,
              title: "Build the pocket",
              goal: "Lay down the drums and syncopated bass.",
              status: "open",
            },
          ]}
          current={{
            id: "RC1.S1",
            index: 0,
            title: "Build the pocket",
            goal: "Lay down the drums and syncopated bass.",
            status: "open",
          }}
          onBars={() => {}}
          released={false}
          rows={[]}
          ready={{ met: 0, total: 0, ready: false }}
          sessionReady={null}
          checking={false}
          stale={false}
          beyond={[]}
          flavour="flavour.pop"
          shipping={["flavour.pop"]}
          onFlavour={() => {}}
          flavourLocked={false}
          review={null}
          reviewWait={{ kind: "idle" }}
          canRequestReview={false}
          onRequestReview={() => {}}
          onReport={async () => {}}
        />
      </QueryClientProvider>,
    ),
  );

  const aside = container.querySelector<HTMLElement>('aside[aria-label="Brief"]');
  expect(aside).not.toBeNull();
  expect(aside?.className).toContain("relative");
  expect(aside?.className).toContain("min-h-0");
  expect(aside?.className).toContain("overflow-hidden");

  const header = aside?.querySelector<HTMLElement>(":scope > header");
  expect(header).not.toBeNull();
  expect(header?.className).toContain("shrink-0");
  expect(header?.querySelector("h1")?.textContent).toBe("RC1 16th-Note Funk");

  const body = header?.nextElementSibling as HTMLElement | null;
  expect(body).not.toBeNull();
  expect(body?.className).toContain("relative");
  expect(body?.className).toContain("min-h-0");
  expect(body?.className).toContain("flex-1");
  expect(body?.className).toContain("overflow-y-auto");
  expect(body?.className).toContain("overscroll-contain");
  expect(body?.textContent).toContain("Build a funk vamp");
});

test("CapstoneScreen Start view focuses Start session with preventScroll instead of native autoFocus", async () => {
  capstoneState = OPEN_STATE;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const focusCalls: Array<{ text: string; options: FocusOptions | undefined }> = [];
  const origFocus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (this: HTMLElement, options?: FocusOptions) {
    focusCalls.push({ text: this.textContent?.trim() ?? "", options });
    return origFocus.call(this, options);
  };

  try {
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <CapstoneScreen id="RC1" />
        </QueryClientProvider>,
      );
      await new Promise((r) => setTimeout(r, 30));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });

    const startButton = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Start session 1 of 2"),
    );
    expect(startButton).toBeDefined();
    expect(startButton?.hasAttribute("autofocus")).toBe(false);
    expect(
      focusCalls.some((c) => c.text.includes("Start session 1 of 2") && c.options?.preventScroll === true),
    ).toBe(true);
  } finally {
    HTMLElement.prototype.focus = origFocus;
  }
});

test("SingleWorkspace constrains outer overflow and workbench min-height", async () => {
  capstoneState = IN_PROGRESS_STATE;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <Workspace def={RC1_DEF} state={IN_PROGRESS_STATE} content={CONTENT} />
      </QueryClientProvider>,
    );
    await new Promise((r) => setTimeout(r, 40));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });

  const ws = container.querySelector<HTMLElement>('[data-testid="capstone-workspace"]');
  expect(ws).not.toBeNull();
  expect(ws?.className).toContain("relative");
  expect(ws?.className).toContain("overflow-hidden");

  const wb = container.querySelector<HTMLElement>('section[aria-label="Workbench"]');
  expect(wb).not.toBeNull();
  expect(wb?.className).toContain("min-h-0");
  const scroller = wb?.querySelector<HTMLElement>(".overflow-auto");
  expect(scroller?.className).toContain("relative");
  expect(scroller?.className).toContain("overscroll-contain");
});

test("CapstoneScreen legacy single-song JC4 Start loads Georgia on My Mind without a picker and seeds reharmStarter, metadata, and song tag", async () => {
  apiCalls.length = 0;
  songQueries.length = 0;
  capstoneState = { ...OPEN_STATE, id: "JC4" } as unknown as CapstoneState;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <CapstoneScreen id="JC4" />
      </QueryClientProvider>,
    );
    await new Promise((r) => setTimeout(r, 40));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });

  // Single-song JC4 does not render the multi-song radio picker, yet still loads Georgia on My Mind.
  expect(container.querySelector('[data-testid="song-pick"]')).toBeNull();
  expect(songQueries).toContain("song.georgia-on-my-mind");

  const startButton = Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("Start session 1 of 3"),
  );
  expect(startButton).toBeDefined();
  expect(startButton?.disabled).toBe(false);

  await act(async () => {
    startButton?.click();
    await new Promise((r) => setTimeout(r, 40));
  });

  const createCall = apiCalls.find((c) => c.name === "sketches.create")?.input as
    | { body: { code: string; bpm: number | null; key: unknown } }
    | undefined;
  const patchCall = apiCalls.find((c) => c.name === "sketches.patch")?.input as
    | { body: { tags: string[] } }
    | undefined;
  expect(createCall?.body.code).toBe(reharmStarter(GEORGIA));
  expect(createCall?.body.bpm).toBe(GEORGIA.bpm);
  expect(createCall?.body.key).toEqual(GEORGIA.key);
  expect(patchCall?.body.tags).toContain("song.georgia-on-my-mind");

  // Switching to "Melody only" preserves the locked melody line and tags OWN_START + song id.
  apiCalls.length = 0;
  const melodyOnlyBtn = Array.from(
    container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
  ).find((b) => b.textContent?.trim() === "Melody only");
  expect(melodyOnlyBtn).toBeDefined();
  await act(async () => {
    melodyOnlyBtn?.click();
    await new Promise((r) => setTimeout(r, 20));
  });
  await act(async () => {
    startButton?.click();
    await new Promise((r) => setTimeout(r, 40));
  });

  const ownCreate = apiCalls.find((c) => c.name === "sketches.create")?.input as
    | { body: { code: string; bpm: number | null; key: unknown } }
    | undefined;
  const ownPatch = apiCalls.find((c) => c.name === "sketches.patch")?.input as
    | { body: { tags: string[] } }
    | undefined;
  expect(ownCreate?.body.code).toBe(ownStart(JC4_DEF, reharmStarter(GEORGIA)) ?? "");
  expect(ownCreate?.body.bpm).toBe(GEORGIA.bpm);
  expect(ownCreate?.body.key).toEqual(GEORGIA.key);
  expect(ownPatch?.body.tags).toContain("song.georgia-on-my-mind");
  expect(ownPatch?.body.tags).toContain(OWN_START);
});

test("JC4 S1 cannot finish while the chart loads or fails, and retry still requires the analysis", async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  qc.setQueryData(["capstone-song-melody", GEORGIA.id], [{ onset: [0, 1], dur: [1, 4], midi: 60 }]);
  const state = { ...IN_PROGRESS_STATE, id: "JC4" } as CapstoneState;
  const render = () =>
    act(() =>
      root.render(
        <QueryClientProvider client={qc}>
          <Loaded
            def={JC4_DEF}
            state={state}
            content={CONTENT}
            sketchId={null}
            latest={null}
            tags={[]}
            grown={null}
          />
        </QueryClientProvider>,
      ),
    );
  const button = (id: string) => container.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);
  songStatus = "pending";
  await render();
  expect(button("finish-session")?.disabled).toBe(true);
  expect(button("check-track")?.disabled).toBe(true);
  expect(button("retry-song")).toBeNull();

  songStatus = "error";
  await render();
  expect(button("finish-session")?.disabled).toBe(true);
  await act(() => button("retry-song")?.click());
  expect(songRetries).toBe(1);
  await render();
  expect(button("retry-song")).toBeNull();
  expect(button("check-track")?.disabled).toBe(false);
  expect(button("finish-session")?.disabled).toBe(true);
  await act(() => button("analysis-check")?.click());
  expect(button("finish-session")?.disabled).toBe(true);
  await act(() => button("analysis-reveal")?.click());
  expect(button("finish-session")?.disabled).toBe(false);
});
