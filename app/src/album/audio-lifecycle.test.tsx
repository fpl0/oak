import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AlbumTrackDetail, CapstoneMeta } from "@oak/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(
  `${new URL("../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(new URL("../../../content/unit-songs/index.ts", import.meta.url).pathname, () => ({
  unitSongs: [],
  unitSongById: new Map(),
  unitSongOfUnit: () => null,
  songStepOf: () => null,
}));
mock.module("@tanstack/react-router", () => ({
  Link: ({ children, ...rest }: { children?: ReactNode; className?: string }) => (
    <a href="#mock" className={rest.className}>
      {children}
    </a>
  ),
  useNavigate: () => () => {},
  useLocation: () => ({ state: {} }),
  useRouterState: () => ({ location: { state: {} } }),
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: { syllabus: { units: [] } } }),
  loadContent: async () => ({ syllabus: { units: [] } }),
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () => ({ ok: true, events: [] }),
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));

let mockCapstones: CapstoneMeta[] = [];
const realCapstoneContent = await import("../capstone/content.ts");
mock.module(new URL("../capstone/content.ts", import.meta.url).pathname, () => ({
  ...realCapstoneContent,
  useCapstoneContent: () => ({
    isPending: false,
    isError: false,
    data: { capstones: mockCapstones, bands: [] },
  }),
}));
mock.module(new URL("../capstone/WorkbenchServicesLoader.tsx", import.meta.url).pathname, () => ({
  WorkbenchServicesLoader: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));
mock.module(new URL("../lib/use-preview.ts", import.meta.url).pathname, () => ({
  usePreview: () => ({
    playing: null,
    loading: false,
    error: null,
    bar: 0,
    toggle: async () => {},
    stop: () => {},
    clearError: () => {},
  }),
}));
mock.module(new URL("../song/AlbumSongs.tsx", import.meta.url).pathname, () => ({
  AlbumSongs: () => null,
  ReleasePlayButton: () => null,
  takeStepsOf: () => 0,
}));
mock.module(new URL("../song/SongCover.tsx", import.meta.url).pathname, () => ({
  SongReleaseCover: () => <div data-testid="song-cover" />,
  useSongSnapshot: () => ({ data: undefined }),
}));
mock.module(new URL("../ui/AlbumCover.tsx", import.meta.url).pathname, () => ({
  AlbumCover: () => <div data-testid="album-cover" />,
}));
mock.module(new URL("./music.ts", import.meta.url).pathname, () => ({
  useCoverMusic: () => ({ music: null, pending: false, version: undefined, sketch: { data: undefined } }),
}));
mock.module(new URL("./title.ts", import.meta.url).pathname, () => ({
  ALBUM_TITLE_MAX: 60,
  DEFAULT_ALBUM_TITLE: "First Pressing",
  cleanAlbumTitle: (s: string) => s.trim() || null,
  useAlbumTitle: () => ({ title: "First Pressing", saving: false, set: async () => {} }),
}));

let mockAlbumData: { tracks: AlbumTrackDetail[]; shelf: [] } = { tracks: [], shelf: [] };
let mockTrackDetail: AlbumTrackDetail | null = null;
const realQueries = await import("../lib/queries.ts");
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  useAlbum: () => ({ isError: false, isPending: false, data: mockAlbumData, refetch: async () => {} }),
  useAlbumTrack: () => ({
    isError: false,
    isPending: false,
    data: mockTrackDetail,
    refetch: async () => {},
  }),
  useCourseProgress: () => ({ data: { capstones: [], lessons: [] } }),
  useCoreCompletion: () => ({ data: undefined }),
  useWholeCourse: () => ({ data: undefined }),
  useTutorReviews: () => ({ data: { items: [] } }),
}));
mock.module(new URL("../song/hooks.ts", import.meta.url).pathname, () => ({
  useUnitSongs: () => ({ isError: false, isPending: false, data: { items: [] }, refetch: async () => {} }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { stopAllAudio } = await import("../lib/oak.ts");
const { useShell } = await import("../lib/shell-store.ts");
const { AlbumPage } = await import("./AlbumPage.tsx");
const { TRACK_GAP_MS } = await import("./model.ts");
const { SideRecord } = await import("./SideARecord.tsx");
const { TrackPage } = await import("./TrackPage.tsx");
const { PlayEverything } = await import("./WholeRecord.tsx");

function makeTrack(
  id: string,
  capstoneId: string | null,
  side: "A" | "B" | "Bside",
  trackNo: number,
  title: string,
): AlbumTrackDetail {
  return {
    id,
    capstoneId: capstoneId as never,
    sketchId: `sk_${id}`,
    side,
    trackNo,
    title,
    flavour: "flavour.pop",
    currentVersion: 1,
    coverSeed: `seed-${id}`,
    createdAt: `2026-11-0${trackNo}T10:00:00Z`,
    versions: [
      {
        trackId: id,
        version: 1,
        sketchId: `sk_${id}`,
        sketchVersion: 1,
        hasAudio: true,
        audioMime: "audio/webm",
        durationS: 20,
        linerNotesMd: "",
        theoryTags: [],
        review: null,
        tutorAssisted: false,
        attribution: null,
        band: null,
        flags: { lockedTools: [], previewTools: [] },
        createdAt: `2026-11-0${trackNo}T10:00:00Z`,
      },
    ],
  };
}

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let qc: QueryClient;

beforeEach(() => {
  useShell.getState().setNowPlaying(null);
  mockCapstones = [
    { id: "C0", title: "Intro", objective: "", sessions: 1, side: "A" } as unknown as CapstoneMeta,
    { id: "C1", title: "Pulse", objective: "", sessions: 1, side: "A" } as unknown as CapstoneMeta,
    { id: "JC1", title: "Blue", objective: "", sessions: 1, side: "B" } as unknown as CapstoneMeta,
  ];
  mockAlbumData = { tracks: [], shelf: [] };
  mockTrackDetail = null;
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});

afterEach(() => {
  act(() => root.unmount());
  box.remove();
  useShell.getState().setNowPlaying(null);
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

describe("Global stopAllAudio() defense-in-depth", () => {
  test("pauses any playing DOM <audio> element even when unregistered", () => {
    const audio = document.createElement("audio");
    let paused = false;
    Object.defineProperty(audio, "paused", { value: false, configurable: true });
    audio.pause = () => {
      paused = true;
    };
    document.body.appendChild(audio);

    stopAllAudio();
    expect(paused).toBe(true);

    audio.remove();
  });
});

describe("SideRecord audio lifecycle", () => {
  test("registers nowPlaying, pauses on stopAllAudio(), and cancels armed gap timers", () => {
    const t1 = makeTrack("trk_1", "C0", "A", 1, "Intro");
    const t2 = makeTrack("trk_2", "C1", "A", 2, "Pulse");
    mockAlbumData = { tracks: [t1, t2], shelf: [] };
    qc.setQueryData(realQueries.apiKey("album.track", { params: { id: "trk_1" } }), t1);
    qc.setQueryData(realQueries.apiKey("album.track", { params: { id: "trk_2" } }), t2);

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <SideRecord side="A" />
        </QueryClientProvider>,
      );
    });

    const audio = box.querySelector<HTMLAudioElement>('[data-testid="side-a-player"]');
    expect(audio).not.toBeNull();
    let playCalls = 0;
    let pauseCalls = 0;
    if (audio) {
      audio.play = () => {
        playCalls++;
        return Promise.resolve();
      };
      audio.pause = () => {
        pauseCalls++;
      };
    }

    const playBtn = box.querySelector<HTMLButtonElement>('[data-testid="play-side-a"]');
    act(() => playBtn?.click());

    expect(playCalls).toBe(1);
    expect(useShell.getState().nowPlaying?.label).toBe("Side A · Intro");
    expect(box.querySelector('[data-testid="side-a-record"]')?.getAttribute("data-state")).toBe("playing");

    // End track 1: arms gap timer for track 2 while keeping nowPlaying active.
    const scheduled: { fn: () => void; ms: number; cleared: boolean }[] = [];
    const origSetTimeout = globalThis.setTimeout;
    const origClearTimeout = globalThis.clearTimeout;
    globalThis.setTimeout = ((fn: () => void, ms?: number) => {
      const entry = { fn, ms: ms ?? 0, cleared: false };
      scheduled.push(entry);
      return entry as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout;
    globalThis.clearTimeout = ((id: ReturnType<typeof setTimeout>) => {
      const entry = id as unknown as { cleared: boolean } | undefined;
      if (entry) entry.cleared = true;
    }) as typeof clearTimeout;

    try {
      act(() => {
        audio?.dispatchEvent(new Event("ended"));
      });
      expect(scheduled).toHaveLength(1);
      expect(scheduled[0]?.ms).toBe(TRACK_GAP_MS);
      expect(scheduled[0]?.cleared).toBe(false);

      // Panic stop during the gap must cancel the timer, pause audio, reset UI, and clear nowPlaying.
      pauseCalls = 0;
      act(() => stopAllAudio());
      expect(scheduled[0]?.cleared).toBe(true);
      expect(pauseCalls).toBeGreaterThanOrEqual(1);
      expect(useShell.getState().nowPlaying).toBeNull();
      expect(box.querySelector('[data-testid="side-a-record"]')?.getAttribute("data-state")).toBe("stopped");
    } finally {
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearTimeout = origClearTimeout;
    }
  });
});

describe("PlayEverything audio lifecycle", () => {
  test("registers nowPlaying and cancels armed gap timer on stopAllAudio()", () => {
    const t1 = makeTrack("trk_a1", "C0", "A", 1, "Intro");
    const t2 = makeTrack("trk_b1", "JC1", "B", 1, "Blue");
    mockAlbumData = { tracks: [t1, t2], shelf: [] };
    qc.setQueryData(realQueries.apiKey("album.track", { params: { id: "trk_a1" } }), t1);
    qc.setQueryData(realQueries.apiKey("album.track", { params: { id: "trk_b1" } }), t2);

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <PlayEverything />
        </QueryClientProvider>,
      );
    });

    const audio = box.querySelector<HTMLAudioElement>('[data-testid="everything-player"]');
    expect(audio).not.toBeNull();
    let pauseCalls = 0;
    if (audio) {
      audio.play = () => Promise.resolve();
      audio.pause = () => {
        pauseCalls++;
      };
    }

    const playBtn = box.querySelector<HTMLButtonElement>('[data-testid="play-everything"]');
    act(() => playBtn?.click());

    expect(useShell.getState().nowPlaying?.label).toBe("Side A · Intro");
    expect(box.querySelector('[data-testid="play-everything-box"]')?.getAttribute("data-state")).toBe(
      "playing",
    );

    const scheduled: { cleared: boolean }[] = [];
    const origSetTimeout = globalThis.setTimeout;
    const origClearTimeout = globalThis.clearTimeout;
    globalThis.setTimeout = ((_fn: () => void) => {
      const entry = { cleared: false };
      scheduled.push(entry);
      return entry as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout;
    globalThis.clearTimeout = ((id: ReturnType<typeof setTimeout>) => {
      const entry = id as unknown as { cleared: boolean } | undefined;
      if (entry) entry.cleared = true;
    }) as typeof clearTimeout;

    try {
      act(() => {
        audio?.dispatchEvent(new Event("ended"));
      });
      expect(scheduled).toHaveLength(1);
      expect(scheduled[0]?.cleared).toBe(false);

      pauseCalls = 0;
      act(() => stopAllAudio());
      expect(scheduled[0]?.cleared).toBe(true);
      expect(pauseCalls).toBeGreaterThanOrEqual(1);
      expect(useShell.getState().nowPlaying).toBeNull();
      expect(box.querySelector('[data-testid="play-everything-box"]')?.getAttribute("data-state")).toBe(
        "stopped",
      );
    } finally {
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearTimeout = origClearTimeout;
    }
  });
});

describe("AlbumPage recorded audio lifecycle", () => {
  test("registers nowPlaying on play and stops cleanly on stopAllAudio()", () => {
    const t1 = makeTrack("trk_rec_1", "C0", "A", 1, "Morning Groove");
    mockAlbumData = { tracks: [t1], shelf: [] };
    qc.setQueryData(realQueries.apiKey("album.track", { params: { id: "trk_rec_1" } }), t1);

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <AlbumPage />
        </QueryClientProvider>,
      );
    });

    const audio = box.querySelector<HTMLAudioElement>('[data-testid="album-player"]');
    expect(audio).not.toBeNull();
    let pauseCalls = 0;
    if (audio) {
      audio.play = () => Promise.resolve();
      audio.pause = () => {
        pauseCalls++;
      };
    }

    const playAll = [...box.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
      b.textContent?.includes("Play all"),
    );
    expect(playAll).toBeDefined();
    act(() => playAll?.click());

    expect(useShell.getState().nowPlaying?.label).toBe("Morning Groove");
    expect(playAll?.textContent).toContain("Stop");

    pauseCalls = 0;
    act(() => stopAllAudio());
    expect(pauseCalls).toBeGreaterThanOrEqual(1);
    expect(useShell.getState().nowPlaying).toBeNull();
    expect(playAll?.textContent).toContain("Play all");
  });
});

describe("TrackPage track-audio & Compare coordination", () => {
  test("track-audio and Compare pause each other via pauseOtherAudio and both respect stopAllAudio()", async () => {
    mockTrackDetail = {
      id: "trk_pair",
      capstoneId: null,
      sketchId: "sk_pair",
      side: "B",
      trackNo: 1,
      title: "Two Takes",
      flavour: "flavour.pop",
      currentVersion: 2,
      coverSeed: "seed-pair",
      createdAt: "2026-11-05T10:00:00Z",
      versions: [
        {
          trackId: "trk_pair",
          version: 1,
          sketchId: "sk_pair",
          sketchVersion: 1,
          hasAudio: true,
          audioMime: "audio/webm",
          durationS: 18,
          linerNotesMd: "",
          theoryTags: [],
          review: null,
          tutorAssisted: false,
          attribution: null,
          band: null,
          flags: { lockedTools: [], previewTools: [] },
          createdAt: "2026-11-04T10:00:00Z",
        },
        {
          trackId: "trk_pair",
          version: 2,
          sketchId: "sk_pair",
          sketchVersion: 2,
          hasAudio: true,
          audioMime: "audio/webm",
          durationS: 18,
          linerNotesMd: "",
          theoryTags: [],
          review: null,
          tutorAssisted: false,
          attribution: null,
          band: null,
          flags: { lockedTools: [], previewTools: [] },
          createdAt: "2026-11-05T10:00:00Z",
        },
      ],
    };

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <TrackPage trackId="trk_pair" v={undefined} />
        </QueryClientProvider>,
      );
    });

    const trackAudio = box.querySelector<HTMLAudioElement>('[data-testid="track-audio"]');
    const compareAudios = [...box.querySelectorAll<HTMLAudioElement>("fieldset audio")];
    expect(trackAudio).not.toBeNull();
    expect(compareAudios).toHaveLength(2);

    let trackPaused = 0;
    if (trackAudio) {
      trackAudio.play = () => Promise.resolve();
      trackAudio.pause = () => {
        trackPaused++;
      };
    }
    let comparePaused = 0;
    for (const a of compareAudios) {
      a.play = () => Promise.resolve();
      a.pause = () => {
        comparePaused++;
      };
    }

    // Native play on track-audio registers nowPlaying.
    act(() => {
      trackAudio?.dispatchEvent(new Event("play"));
    });
    expect(useShell.getState().nowPlaying?.label).toBe("Two Takes");

    // Starting Compare pauses track-audio and takes over nowPlaying.
    trackPaused = 0;
    const comparePlay = [...box.querySelectorAll<HTMLButtonElement>("fieldset button")].find(
      (b) => b.textContent === "Play",
    );
    await act(async () => {
      comparePlay?.click();
      await Promise.resolve();
    });
    expect(trackPaused).toBeGreaterThanOrEqual(1);
    expect(useShell.getState().nowPlaying?.label).toBe("Two Takes · A (v2)");
    expect(comparePlay?.textContent).toBe("Pause");

    // Playing track-audio again stops Compare and resets Compare button to Play.
    comparePaused = 0;
    act(() => {
      trackAudio?.dispatchEvent(new Event("play"));
    });
    expect(comparePaused).toBeGreaterThanOrEqual(2);
    expect(comparePlay?.textContent).toBe("Play");
    expect(useShell.getState().nowPlaying?.label).toBe("Two Takes");

    // Panic stop pauses track-audio and clears nowPlaying.
    trackPaused = 0;
    act(() => stopAllAudio());
    expect(trackPaused).toBeGreaterThanOrEqual(1);
    expect(useShell.getState().nowPlaying).toBeNull();
  });

  test("SideRecord download reports skipped/failed tracks in the toast", async () => {
    const { useToasts } = await import("../ui/kit/Toast.tsx");
    useToasts.setState({ items: [] });
    const t1 = makeTrack("trk_ok", "C0", "A", 1, "Intro");
    const t2 = makeTrack("trk_bad", "C1", "A", 2, "Pulse");
    mockAlbumData = { tracks: [t1, t2], shelf: [] };
    qc.setQueryData(realQueries.apiKey("album.track", { params: { id: "trk_ok" } }), t1);
    qc.setQueryData(realQueries.apiKey("album.track", { params: { id: "trk_bad" } }), t2);

    const origFetch = globalThis.fetch;
    const origCreateUrl = URL.createObjectURL;
    const origRevokeUrl = URL.revokeObjectURL;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("trk_bad")) return new Response("missing", { status: 404 });
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }) as unknown as typeof fetch;
    URL.createObjectURL = () => "blob:mock";
    URL.revokeObjectURL = () => {};

    try {
      act(() => {
        root.render(
          <QueryClientProvider client={qc}>
            <SideRecord side="A" />
          </QueryClientProvider>,
        );
      });
      const dlBtn = box.querySelector<HTMLButtonElement>('[data-testid="download-side-a"]');
      expect(dlBtn).not.toBeNull();
      await act(async () => {
        dlBtn?.click();
        await new Promise((r) => setTimeout(r, 20));
      });
      expect(
        useToasts.getState().items.some((t) => t.title.includes("1 recording downloaded; 1 skipped.")),
      ).toBe(true);
    } finally {
      globalThis.fetch = origFetch;
      URL.createObjectURL = origCreateUrl;
      URL.revokeObjectURL = origRevokeUrl;
      useToasts.setState({ items: [] });
    }
  });
});
