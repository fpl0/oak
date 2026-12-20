import { afterAll, afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AlbumTrackDetail, UnitSongSummary } from "@oak/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let songPlayState: {
  id: string | null;
  phase: "idle" | "loading" | "playing";
  bar: number | null;
  lengthBars: number;
  loop: null;
  tracks: readonly string[];
  endedId: string | null;
  error: { id: string; message: string } | null;
} = {
  id: null,
  phase: "idle",
  bar: null,
  lengthBars: 0,
  loop: null,
  tracks: [],
  endedId: null,
  error: null,
};
const songListeners = new Set<() => void>();
const setSongState = (next: Partial<typeof songPlayState>) => {
  songPlayState = { ...songPlayState, ...next };
  for (const fn of songListeners) fn();
};

const requestSongCalls: string[] = [];
const stopSongCalls: (string | undefined)[] = [];
const pauseOtherCalls: (HTMLAudioElement | null)[] = [];
let renderedStopCalls = 0;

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
const realCapstoneContent = await import("../capstone/content.ts");
mock.module(new URL("../capstone/content.ts", import.meta.url).pathname, () => ({
  ...realCapstoneContent,
  useCapstoneContent: () => ({ isPending: false, data: { capstones: [], bands: [] } }),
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
    stop: () => {
      renderedStopCalls++;
    },
    clearError: () => {},
  }),
}));
mock.module(new URL("../song/player.ts", import.meta.url).pathname, () => ({
  useSongPlayState: () => {
    const { useSyncExternalStore } = require("react") as typeof import("react");
    return useSyncExternalStore(
      (cb: () => void) => {
        songListeners.add(cb);
        return () => songListeners.delete(cb);
      },
      () => songPlayState,
    );
  },
  requestSong: (id: string) => {
    requestSongCalls.push(id);
    return () => {};
  },
  stopSong: (id?: string) => {
    stopSongCalls.push(id);
  },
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
mock.module(new URL("./SideARecord.tsx", import.meta.url).pathname, () => ({
  pauseOtherAudio: (el: HTMLAudioElement | null) => {
    pauseOtherCalls.push(el);
  },
  SideARecord: () => null,
  SideRecord: () => null,
  useSideRecord: () => ({ record: null, isError: false, retry: () => {}, detailsPending: new Set() }),
}));
mock.module(new URL("./WholeRecord.tsx", import.meta.url).pathname, () => ({
  CourseCompleteHeading: () => null,
  PlayEverything: () => null,
  useWholeRecord: () => ({ record: null, sideTotals: { A: 12, B: 8 }, detailsPending: false }),
}));
mock.module(new URL("./music.ts", import.meta.url).pathname, () => ({
  useCoverMusic: () => ({
    music: { events: [], bars: 4, key: null, bpm: 100, flavour: "flavour.pop" },
    pending: false,
    version: {
      version: 2,
      code: 'setcpm(100/4)\ndrums: s("bd sd")',
      meter: "4/4",
      bpm: 100,
      key: null,
      band: null,
      analysis: null,
      flags: { lockedTools: [], previewTools: [] },
    },
    sketch: {
      data: {
        id: "sk_1",
        archived: false,
        versions: [
          {
            version: 2,
            code: 'setcpm(100/4)\ndrums: s("bd sd")',
            meter: "4/4",
            bpm: 100,
            key: null,
            band: null,
            analysis: null,
            flags: { lockedTools: [], previewTools: [] },
          },
        ],
      },
    },
  }),
}));

let mockAlbumData: { tracks: AlbumTrackDetail[]; shelf: [] } = { tracks: [], shelf: [] };
let mockSongsData: UnitSongSummary[] = [];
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
  useUnitSongs: () => ({
    isError: false,
    isPending: false,
    data: { items: mockSongsData },
    refetch: async () => {},
  }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { AlbumPage } = await import("./AlbumPage.tsx");
const { TrackPage } = await import("./TrackPage.tsx");

let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let qc: QueryClient;

beforeEach(() => {
  songPlayState = {
    id: null,
    phase: "idle",
    bar: null,
    lengthBars: 0,
    loop: null,
    tracks: [],
    endedId: null,
    error: null,
  };
  requestSongCalls.length = 0;
  stopSongCalls.length = 0;
  pauseOtherCalls.length = 0;
  renderedStopCalls = 0;
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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

describe("AlbumPage unit-song playback & unmount cleanup", () => {
  test("Play all on a unit-song release does not self-cancel before songPlay.id starts, pauses other audio, and cleans up on unmount", () => {
    const trackDetail: AlbumTrackDetail = {
      id: "trk_song_1",
      capstoneId: null,
      sketchId: null,
      side: "Bside",
      trackNo: 1,
      title: "Home in three keys",
      flavour: "flavour.pop",
      currentVersion: 1,
      coverSeed: "s1",
      createdAt: "2026-11-01T10:00:00Z",
      versions: [
        {
          trackId: "trk_song_1",
          version: 1,
          sketchId: "sk_1",
          sketchVersion: 1,
          hasAudio: false,
          audioMime: null,
          durationS: null,
          linerNotesMd: "",
          theoryTags: [],
          review: null,
          tutorAssisted: false,
          attribution: null,
          band: null,
          flags: { lockedTools: [], previewTools: [] },
          createdAt: "2026-11-01T10:00:00Z",
        },
      ],
    };
    mockAlbumData = { tracks: [trackDetail], shelf: [] };
    mockSongsData = [
      {
        unitId: "U03",
        title: "Home in three keys",
        flavour: "flavour.pop",
        status: "released",
        lessonsCount: 4,
        releasable: true,
        changedSinceRelease: false,
        releases: [
          {
            id: 7,
            albumTrackId: "trk_song_1",
            albumVersion: 1,
            title: "Home in three keys",
            flavour: "flavour.pop",
            createdAt: "2026-11-01T10:00:00Z",
          },
        ],
      } as unknown as UnitSongSummary,
    ];
    qc.setQueryData(["api", "album.track", { id: "trk_song_1" }, undefined], trackDetail);

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <AlbumPage />
        </QueryClientProvider>,
      );
    });

    const playAll = Array.from(box.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("Play all"),
    );
    expect(playAll).toBeDefined();
    expect(playAll?.disabled).toBe(false);

    // Click Play all while songPlay.id is still null (requestSong hasn't updated store yet).
    act(() => playAll?.click());

    expect(requestSongCalls).toEqual(["song:U03:release:7"]);
    expect(pauseOtherCalls).toEqual([null]);
    // Must stay in "Stop" (playing) state rather than immediately cancelling itself!
    expect(playAll?.textContent).toContain("Stop");

    // Once the song starts playing and then ends naturally, button returns to Play all.
    act(() => setSongState({ id: "song:U03:release:7", phase: "playing", bar: 3, lengthBars: 4 }));
    expect(playAll?.textContent).toContain("Stop");

    // Unmount while playing must stop the song, stop rendered preview, and pause audio.
    const audioEl = box.querySelector<HTMLAudioElement>('[data-testid="album-player"]');
    let pausedOnUnmount = false;
    if (audioEl) {
      audioEl.pause = () => {
        pausedOnUnmount = true;
      };
    }
    const stopsBeforeUnmount = renderedStopCalls;
    act(() => root.unmount());
    expect(stopSongCalls).toContain("song:U03:release:7");
    expect(renderedStopCalls).toBeGreaterThan(stopsBeforeUnmount);
    expect(pausedOnUnmount).toBe(true);
  });

  test("Play all advances to the next unit song on endedId even if bar stayed at 0 (backgrounded tab), and stops on manual stop", () => {
    const makeSongTrack = (id: string, title: string, trackNo: number): AlbumTrackDetail => ({
      id,
      capstoneId: null,
      sketchId: null,
      side: "Bside",
      trackNo,
      title,
      flavour: "flavour.pop",
      currentVersion: 1,
      coverSeed: `s${trackNo}`,
      createdAt: `2026-11-0${trackNo}T10:00:00Z`,
      versions: [
        {
          trackId: id,
          version: 1,
          sketchId: `sk_${trackNo}`,
          sketchVersion: 1,
          hasAudio: false,
          audioMime: null,
          durationS: null,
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
    });
    const t1 = makeSongTrack("trk_song_1", "Song One", 1);
    const t2 = makeSongTrack("trk_song_2", "Song Two", 2);
    mockAlbumData = { tracks: [t1, t2], shelf: [] };
    mockSongsData = [
      {
        unitId: "U03",
        title: "Song One",
        flavour: "flavour.pop",
        status: "released",
        lessonsCount: 4,
        releasable: true,
        changedSinceRelease: false,
        releases: [
          {
            id: 7,
            albumTrackId: "trk_song_1",
            albumVersion: 1,
            title: "Song One",
            flavour: "flavour.pop",
            createdAt: "2026-11-01T10:00:00Z",
          },
        ],
      } as unknown as UnitSongSummary,
      {
        unitId: "U04",
        title: "Song Two",
        flavour: "flavour.pop",
        status: "released",
        lessonsCount: 4,
        releasable: true,
        changedSinceRelease: false,
        releases: [
          {
            id: 9,
            albumTrackId: "trk_song_2",
            albumVersion: 1,
            title: "Song Two",
            flavour: "flavour.pop",
            createdAt: "2026-11-02T10:00:00Z",
          },
        ],
      } as unknown as UnitSongSummary,
    ];
    qc.setQueryData(["api", "album.track", { id: "trk_song_1" }, undefined], t1);
    qc.setQueryData(["api", "album.track", { id: "trk_song_2" }, undefined], t2);

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <AlbumPage />
        </QueryClientProvider>,
      );
    });

    const playAll = Array.from(box.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
      b.textContent?.includes("Play all"),
    );
    act(() => playAll?.click());
    expect(requestSongCalls).toEqual(["song:U03:release:7"]);

    // Song 1 starts at bar 0 of 16, tab is backgrounded (bar never advances), then finishes naturally.
    act(() =>
      setSongState({ id: "song:U03:release:7", phase: "playing", bar: 0, lengthBars: 16, endedId: null }),
    );
    act(() => setSongState({ id: null, phase: "idle", bar: null, endedId: "song:U03:release:7" }));
    expect(requestSongCalls).toEqual(["song:U03:release:7", "song:U04:release:9"]);

    // Song 2 starts and is manually stopped (endedId: null) -> queue stops cleanly.
    act(() =>
      setSongState({ id: "song:U04:release:9", phase: "playing", bar: 2, lengthBars: 16, endedId: null }),
    );
    act(() => setSongState({ id: null, phase: "idle", bar: null, endedId: null }));
    expect(playAll?.textContent).toContain("Play all");
  });
});

describe("TrackPage visual & behavioral fixes", () => {
  test("shows saved code preview before opening live Workbench, clean AC1 version chip, and floored duration", () => {
    mockTrackDetail = {
      id: "trk_ac1",
      capstoneId: "AC1" as never,
      sketchId: "sk_1",
      side: "B",
      trackNo: 1,
      title: "Two Takes",
      flavour: "flavour.electronic",
      currentVersion: 2,
      coverSeed: "seed-ac1",
      createdAt: "2026-11-05T10:00:00Z",
      versions: [
        {
          trackId: "trk_ac1",
          version: 1,
          sketchId: "sk_1",
          sketchVersion: 1,
          hasAudio: true,
          audioMime: "audio/webm",
          durationS: 18.6,
          linerNotesMd: "First mix.",
          theoryTags: [],
          review: null,
          tutorAssisted: false,
          attribution: null,
          band: null,
          flags: { lockedTools: [], previewTools: [] },
          createdAt: "2026-11-04T10:00:00Z",
        },
        {
          trackId: "trk_ac1",
          version: 2,
          sketchId: "sk_1",
          sketchVersion: 2,
          hasAudio: true,
          audioMime: "audio/webm",
          durationS: 18.6,
          linerNotesMd: "8 bars at 104 BPM in C major (0:19).\nSecond mix.",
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
          <TrackPage trackId="trk_ac1" v={undefined} />
        </QueryClientProvider>,
      );
    });

    // (a) "The code" section renders the saved code snippet before opening live Workbench.
    const preview = box.querySelector('[data-testid="track-code-preview"]');
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain('drums: s("bd sd")');

    // (b) Clean version chip without redundant "Version two (album version 2)".
    expect(box.textContent).toContain("Version 2 · current");
    expect(box.textContent).not.toContain("Version two (album version 2)");

    // (c) Floored duration matches <audio controls> (18.6s → 0:18, not 0:19).
    expect(box.textContent).toContain("0:18");
    expect(box.textContent).not.toContain("0:19");
  });

  test("renders a clean empty fallback with link back to /album when track.versions is empty", () => {
    mockTrackDetail = {
      id: "trk_empty",
      capstoneId: null,
      sketchId: null,
      side: "Bside",
      trackNo: 1,
      title: "Unfinished Cut",
      flavour: "flavour.pop",
      currentVersion: 1,
      coverSeed: "s-empty",
      createdAt: "2026-11-04T10:00:00Z",
      versions: [],
    };
    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <TrackPage trackId="trk_empty" v={undefined} />
        </QueryClientProvider>,
      );
    });
    const empty = box.querySelector('[data-testid="track-empty"]');
    expect(empty).not.toBeNull();
    expect(empty?.textContent).toContain("Unfinished Cut");
    expect(empty?.textContent).toContain("Back to the album");
  });

  test("AlbumPage surfaces an error toast when el.play() rejects", async () => {
    const { useToasts } = await import("../ui/kit/Toast.tsx");
    useToasts.setState({ items: [] });
    const trackDetail: AlbumTrackDetail = {
      id: "trk_fail",
      capstoneId: null,
      sketchId: "sk_1",
      side: "Bside",
      trackNo: 1,
      title: "Broken Take",
      flavour: "flavour.pop",
      currentVersion: 1,
      coverSeed: "s-fail",
      createdAt: "2026-11-01T10:00:00Z",
      versions: [
        {
          trackId: "trk_fail",
          version: 1,
          sketchId: "sk_1",
          sketchVersion: 1,
          hasAudio: true,
          audioMime: "audio/webm",
          durationS: 12,
          linerNotesMd: "",
          theoryTags: [],
          review: null,
          tutorAssisted: false,
          attribution: null,
          band: null,
          flags: { lockedTools: [], previewTools: [] },
          createdAt: "2026-11-01T10:00:00Z",
        },
      ],
    };
    mockAlbumData = { tracks: [trackDetail], shelf: [] };
    qc.setQueryData(realQueries.apiKey("album.track", { params: { id: "trk_fail" } }), trackDetail);

    act(() => {
      root.render(
        <QueryClientProvider client={qc}>
          <AlbumPage />
        </QueryClientProvider>,
      );
    });
    const audio = box.querySelector<HTMLAudioElement>('[data-testid="album-player"]');
    expect(audio).not.toBeNull();
    if (audio) {
      audio.play = () => Promise.reject(new Error("decode error"));
      audio.pause = () => {};
    }
    const playBtn = box.querySelector<HTMLButtonElement>('button[aria-label="Play Broken Take"]');
    expect(playBtn).not.toBeNull();
    await act(async () => {
      playBtn?.click();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(useToasts.getState().items.some((t) => t.title === "Sound did not start")).toBe(true);
    useToasts.setState({ items: [] });
  });
});
