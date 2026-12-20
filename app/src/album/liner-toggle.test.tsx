import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AlbumTrackDetail, AlbumTrackVersion, CapstoneReview } from "@oak/api";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const patchCalls: { params: { id: string; v: string }; body: Record<string, unknown> }[] = [];
let mockDetailsPending = false;
let mockSideARecord = {
  tracks: [],
  playable: [
    {
      capstoneId: "C0",
      no: 1,
      title: "Intro",
      trackId: "trk_1",
      version: 1,
      coverSeed: "s1",
      flavour: null,
      sketch: null,
      hasAudio: true,
      durationS: 30,
      audioMime: "audio/webm",
    },
  ],
  released: 12,
  total: 12,
  complete: true,
  seconds: 30,
};
const mockSideBRecord = {
  tracks: [],
  playable: [],
  released: 6,
  total: 8,
  complete: false,
  seconds: 0,
};

mock.module(
  `${new URL("../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  useContent: () => ({ data: undefined }),
  loadContent: async () => ({}),
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  analyzeCode: async () => ({ ok: true, events: [] }),
  graderHost: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, diagnostics: [] }),
  disposeGraderHost: async () => {},
}));
mock.module(new URL("../capstone/WorkbenchServicesLoader.tsx", import.meta.url).pathname, () => ({
  WorkbenchServicesLoader: ({ children }: { children?: unknown }) => children,
}));
const realQueries = await import("../lib/queries.ts");
mock.module(new URL("../lib/queries.ts", import.meta.url).pathname, () => ({
  ...realQueries,
  useAlbumPatchVersion: () => ({
    isPending: false,
    mutateAsync: async (args: { params: { id: string; v: string }; body: Record<string, unknown> }) => {
      patchCalls.push(args);
      return {};
    },
  }),
}));
mock.module(new URL("./SideARecord.tsx", import.meta.url).pathname, () => ({
  pauseOtherAudio: () => {},
  SideARecord: () => null,
  SideRecord: () => null,
  useSideRecord: (side: "A" | "B") => ({
    record: side === "A" ? mockSideARecord : mockSideBRecord,
    isError: false,
    retry: () => {},
    detailsPending: side === "B" && mockDetailsPending ? new Set(["trk_b1"]) : new Set<string>(),
  }),
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { LinerCard } = await import("./TrackPage.tsx");
const { PlayEverything } = await import("./WholeRecord.tsx");

let container: HTMLDivElement;
beforeEach(() => {
  patchCalls.length = 0;
  mockDetailsPending = false;
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const review: CapstoneReview = {
  strengths: [{ text: "Four bars in C.", bars: [1, 4] }],
  revisions: [],
  listeningQuestion: "Does bar 4 return cleanly?",
  linerNote: "Warm groove in C major.",
};

const track = {
  id: "trk_1",
  title: "First Groove",
  capstoneId: "C0",
  flavour: null,
  coverSeed: "seed",
  currentVersion: 1,
  versions: [],
} as unknown as AlbumTrackDetail;

function makeVersion(over: Partial<AlbumTrackVersion>): AlbumTrackVersion {
  return {
    trackId: "trk_1",
    version: 1,
    sketchId: "sk_1",
    sketchVersion: 1,
    linerNotesMd: "My own notes.",
    theoryTags: [],
    review,
    tutorAssisted: false,
    attribution: null,
    band: null,
    flags: {},
    hasAudio: true,
    durationS: 30,
    audioMime: "audio/webm",
    createdAt: "2027-06-15T12:00:00Z",
    includeReviewNote: true,
    ...over,
  } as unknown as AlbumTrackVersion;
}

describe("TrackPage LinerCard tutor liner-note toggle", () => {
  test("legacy version with baked review note shows Switch, strips note from linerNotesMd on toggle off, and never re-appends when editing", async () => {
    const legacy = makeVersion({
      linerNotesMd: `My own notes.\n\n${review.linerNote}`,
      includeReviewNote: true,
    });
    const root = createRoot(container);
    act(() => root.render(<LinerCard track={track} version={legacy} review={review} />));

    const sw = container.querySelector<HTMLButtonElement>("#liner-claude");
    expect(sw).not.toBeNull();
    expect(sw?.getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector('[data-testid="claude-liner-note"]')?.textContent).toContain(
      review.linerNote,
    );

    // Toggling off strips note from linerNotesMd AND sets includeReviewNote: false.
    await act(async () => {
      sw?.click();
      await Promise.resolve();
    });
    expect(patchCalls).toEqual([
      {
        params: { id: "trk_1", v: "1" },
        body: { includeReviewNote: false, linerNotesMd: "My own notes." },
      },
    ]);
    expect(container.querySelector('[data-testid="claude-liner-note"]')).toBeNull();

    // Editing own notes while include is false must not re-append review.linerNote.
    const editBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Edit"));
    act(() => editBtn?.click());
    const form = container.querySelector("form");
    await act(async () => {
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await Promise.resolve();
    });
    expect(patchCalls[1]).toEqual({
      params: { id: "trk_1", v: "1" },
      body: { linerNotesMd: "My own notes.", includeReviewNote: false },
    });
    expect(String(patchCalls[1]?.body.linerNotesMd)).not.toContain(review.linerNote);
    act(() => root.unmount());
  });

  test("toggling the tutor liner-note switch while editing preserves unsaved textarea edits", async () => {
    const v = makeVersion({ linerNotesMd: "Initial notes.", includeReviewNote: true });
    const root = createRoot(container);
    act(() => root.render(<LinerCard track={track} version={v} review={review} />));

    const editBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("Edit"));
    act(() => editBtn?.click());
    const ta = container.querySelector<HTMLTextAreaElement>('[data-testid="liner-edit"]');
    expect(ta).not.toBeNull();
    // Simulate typing unsaved edits via React's controlled value setter.
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    act(() => {
      setter?.call(ta, "Unsaved draft in progress");
      ta?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(ta?.value).toBe("Unsaved draft in progress");

    // Toggle tutor note switch while editing and re-render with updated includeReviewNote.
    const sw = container.querySelector<HTMLButtonElement>("#liner-claude");
    await act(async () => {
      sw?.click();
      await Promise.resolve();
    });
    act(() =>
      root.render(<LinerCard track={track} version={{ ...v, includeReviewNote: false }} review={review} />),
    );
    const stillTa = container.querySelector<HTMLTextAreaElement>('[data-testid="liner-edit"]');
    expect(stillTa).not.toBeNull();
    expect(stillTa?.value).toBe("Unsaved draft in progress");
    act(() => root.unmount());
  });
});

describe("PlayEverything cold-load Side B banner guard", () => {
  test("hides missing-recording summary while Side B track details are still pending, and shows it once settled", () => {
    mockDetailsPending = true;
    const root = createRoot(container);
    act(() => root.render(<PlayEverything />));
    expect(container.querySelector('[data-testid="everything-now"]')?.textContent).toBe("");

    mockDetailsPending = false;
    act(() => root.render(<PlayEverything />));
    expect(container.querySelector('[data-testid="everything-now"]')?.textContent).toContain(
      "no recording yet; they are skipped.",
    );
    act(() => root.unmount());
  });

  test("tracks current song by trackId so loading an earlier track mid-playback does not shift or replay it", () => {
    const t1 = {
      capstoneId: "C0",
      no: 1,
      title: "First",
      trackId: "trk_first",
      version: 1,
      coverSeed: "s1",
      flavour: null,
      sketch: null,
      hasAudio: true,
      durationS: 20,
      audioMime: "audio/webm",
    };
    const t2 = { ...t1, capstoneId: "C1", no: 2, title: "Second", trackId: "trk_second" };
    const t3 = { ...t1, capstoneId: "C2", no: 3, title: "Third", trackId: "trk_third" };
    mockSideARecord = { ...mockSideARecord, playable: [t2, t3] };

    const root = createRoot(container);
    act(() => root.render(<PlayEverything />));
    const audio = container.querySelector<HTMLAudioElement>('[data-testid="everything-player"]');
    const srcs: string[] = [];
    if (audio) {
      audio.play = () => {
        srcs.push(audio.src);
        return Promise.resolve();
      };
      audio.pause = () => {};
    }

    const playBtn = container.querySelector<HTMLButtonElement>('[data-testid="play-everything"]');
    act(() => playBtn?.click());
    expect(srcs.at(-1)).toContain("trk_second");

    // Prepend t1 as if its detail finished loading mid-playback.
    mockSideARecord = { ...mockSideARecord, playable: [t1, t2, t3] };
    act(() => root.render(<PlayEverything />));
    expect(container.querySelector('[data-testid="everything-now"]')?.textContent).toContain("Second");

    // Ending t2 advances to t3, NOT replaying t2.
    const scheduled: (() => void)[] = [];
    const origSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: () => void) => {
      scheduled.push(fn);
      return scheduled.length as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout;
    try {
      act(() => {
        audio?.dispatchEvent(new Event("ended"));
      });
      expect(scheduled).toHaveLength(1);
      act(() => scheduled[0]?.());
      expect(srcs.at(-1)).toContain("trk_third");
    } finally {
      globalThis.setTimeout = origSetTimeout;
      act(() => root.unmount());
    }
  });
});
