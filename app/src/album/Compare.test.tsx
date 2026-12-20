import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { AlbumTrackDetail } from "@oak/api";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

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

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { stopAllAudio } = await import("../lib/oak.ts");
const { useShell } = await import("../lib/shell-store.ts");
const { Compare } = await import("./TrackPage.tsx");

let container: HTMLDivElement;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function makeTrack(id: string): AlbumTrackDetail {
  const mkVersion = (version: number) => ({
    version,
    sketchId: `sk_${version}`,
    sketchVersion: version,
    releasedAt: "2026-11-11T10:00:00Z",
    linerNotes: "",
    theoryTags: [],
    hasAudio: true,
    band: null,
    takes: [],
    activeTake: null,
  });
  return {
    id,
    title: "Test Track",
    capstoneId: null,
    flavour: "flavour.pop",
    coverSeed: "seed",
    releasedAt: "2026-11-11T10:00:00Z",
    currentVersion: 3,
    versions: [mkVersion(1), mkVersion(2), mkVersion(3)],
    notes: [],
  } as unknown as AlbumTrackDetail;
}

describe("TrackPage Compare A/B reset", () => {
  test("pauses audio and resets playing state when switching selected version", async () => {
    const track = makeTrack("trk_1");
    const root = createRoot(container);
    act(() => root.render(<Compare track={track} selected={3} />));

    const audios = [...container.querySelectorAll("audio")];
    expect(audios).toHaveLength(2);
    let pauseCalls = 0;
    for (const audio of audios) {
      audio.play = () => Promise.resolve();
      audio.pause = () => {
        pauseCalls++;
      };
    }

    const playBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Play");
    expect(playBtn).toBeDefined();

    await act(async () => {
      playBtn?.click();
      await Promise.resolve();
    });
    expect(playBtn?.textContent).toBe("Pause");

    // Switching selected version changes a?.version and must pause both audio elements and reset playing to false.
    pauseCalls = 0;
    act(() => root.render(<Compare track={track} selected={2} />));

    expect(pauseCalls).toBe(2);
    const afterBtn = [...container.querySelectorAll("button")].find(
      (b) => b.textContent === "Play" || b.textContent === "Pause",
    );
    expect(afterBtn?.textContent).toBe("Play");

    act(() => root.unmount());
  });

  test("pauses both audio elements and clears nowPlaying on unmount", async () => {
    useShell.getState().setNowPlaying(null);
    const track = makeTrack("trk_unmount");
    const root = createRoot(container);
    act(() => root.render(<Compare track={track} selected={3} />));

    const audios = [...container.querySelectorAll("audio")];
    expect(audios).toHaveLength(2);
    const paused: HTMLAudioElement[] = [];
    for (const audio of audios) {
      audio.play = () => Promise.resolve();
      audio.pause = () => {
        paused.push(audio);
      };
    }

    const playBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Play");
    await act(async () => {
      playBtn?.click();
      await Promise.resolve();
    });
    expect(useShell.getState().nowPlaying?.label).toBe("Test Track · A (v3)");

    paused.length = 0;
    act(() => root.unmount());

    expect(paused).toEqual(audios);
    expect(useShell.getState().nowPlaying).toBeNull();
  });

  test("pauses other audio on play/switch and stops on stopAllAudio()", async () => {
    useShell.getState().setNowPlaying(null);
    const track = makeTrack("trk_panic");
    const other = document.createElement("audio");
    let otherPaused = false;
    Object.defineProperty(other, "paused", { value: false, configurable: true });
    other.pause = () => {
      otherPaused = true;
    };
    document.body.appendChild(other);

    let prevStopped = false;
    useShell.getState().setNowPlaying({
      label: "Other source",
      stop: () => {
        prevStopped = true;
      },
    });

    const root = createRoot(container);
    act(() => root.render(<Compare track={track} selected={3} />));

    const audios = [...container.querySelectorAll("audio")];
    let pauseCalls = 0;
    for (const audio of audios) {
      audio.play = () => Promise.resolve();
      audio.pause = () => {
        pauseCalls++;
      };
    }

    const playBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Play");
    await act(async () => {
      playBtn?.click();
      await Promise.resolve();
    });

    expect(prevStopped).toBe(true);
    expect(otherPaused).toBe(true);
    expect(playBtn?.textContent).toBe("Pause");
    expect(useShell.getState().nowPlaying?.label).toBe("Test Track · A (v3)");

    // Panic stop pauses Compare audio, clears nowPlaying, and resets button to Play.
    pauseCalls = 0;
    act(() => stopAllAudio());
    expect(pauseCalls).toBe(2);
    expect(useShell.getState().nowPlaying).toBeNull();
    expect(playBtn?.textContent).toBe("Play");

    act(() => root.unmount());
    other.remove();
  });

  test("resets playing cleanly when switching to an unloaded audio element that emits error", async () => {
    useShell.getState().setNowPlaying(null);
    const track = makeTrack("trk_err");
    const root = createRoot(container);
    act(() => root.render(<Compare track={track} selected={3} />));

    const audios = [...container.querySelectorAll("audio")];
    const [audioA, audioB] = audios;
    expect(audioA).toBeDefined();
    expect(audioB).toBeDefined();
    if (!audioA || !audioB) return;

    audioA.play = () => Promise.resolve();
    audioA.pause = () => {};
    audioB.play = () => Promise.resolve();
    audioB.pause = () => {};
    audioB.load = () => {};
    Object.defineProperty(audioB, "readyState", { value: 0, configurable: true });

    const playBtn = () =>
      [...container.querySelectorAll("button")].find(
        (b) => b.textContent === "Play" || b.textContent === "Pause",
      );
    const sideBBtn = [...container.querySelectorAll("button")].find((b) => b.textContent?.includes("B ·"));

    await act(async () => {
      playBtn()?.click();
      await Promise.resolve();
    });
    expect(playBtn()?.textContent).toBe("Pause");

    // Switch to B while B is unloaded (readyState === 0), then B errors.
    act(() => sideBBtn?.click());
    act(() => {
      audioB.dispatchEvent(new Event("error"));
    });
    expect(playBtn()?.textContent).toBe("Play");
    expect(useShell.getState().nowPlaying).toBeNull();

    act(() => root.unmount());
  });
});
