import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { WalkthroughDef } from "@oak/content-kit";
import { SAMPLE_WALKTHROUGH } from "../../../content/walkthroughs/_sample/def.ts";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const stop = mock(() => {});
mock.module(new URL("../lib/oak.ts", import.meta.url).pathname, () => ({
  getOak: async () => ({ stopAll: stop }),
}));
let resolveEntry: (leave: () => void) => void;
const enter = mock(
  (_spec: unknown) =>
    new Promise<() => void>((resolve) => {
      resolveEntry = resolve;
    }),
);
mock.module(new URL("../../../packages/strudel/src/walkthrough-scope.ts", import.meta.url).pathname, () => ({
  enterWalkthroughScope: enter,
  walkthroughPrelude: (spec: { helperSource: string | null }) => spec.helperSource ?? "\n",
  scopeFingerprint: () => "baseline",
}));
const { useWalkthroughScope, getWalkthroughPrelude } = await import("./use-scope.ts");
const states: unknown[] = [];
function Probe({ def }: { def: WalkthroughDef | null }) {
  states.push(useWalkthroughScope(def));
  return null;
}
let root: ReturnType<typeof createRoot> | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  states.length = 0;
  enter.mockClear();
});
afterAll(() => GlobalRegistrator.unregister());
async function mount(def: WalkthroughDef | null = SAMPLE_WALKTHROUGH) {
  root = createRoot(document.createElement("div"));
  await act(async () => root?.render(createElement(Probe, { def })));
}

test("late entry after unmount leaves exactly once and never reports ready", async () => {
  await mount();
  expect(enter).toHaveBeenCalledTimes(1);
  await act(async () => root?.unmount());
  root = null;
  const leave = mock(() => {});
  await act(async () => resolveEntry(leave));
  expect(leave).toHaveBeenCalledTimes(1);
  expect(states).not.toContain("ready");
  expect(getWalkthroughPrelude(SAMPLE_WALKTHROUGH)).toBeUndefined();
});

test("ready entry publishes prelude and leaves on definition change", async () => {
  await mount();
  const leave = mock(() => {});
  await act(async () => resolveEntry(leave));
  expect(states.at(-1)).toBe("ready");
  expect(getWalkthroughPrelude(SAMPLE_WALKTHROUGH)).toBe("\n");
  await act(async () => root?.render(createElement(Probe, { def: null })));
  expect(leave).toHaveBeenCalledTimes(1);
  expect(states.at(-1)).toBe("loading");
  expect(getWalkthroughPrelude(SAMPLE_WALKTHROUGH)).toBeUndefined();
});

test("reentering the same definition waits for a new entry, never reuses ready state", async () => {
  await mount();
  await act(async () => resolveEntry(() => {}));
  await act(async () => root?.render(createElement(Probe, { def: null })));
  states.length = 0;
  await act(async () => root?.render(createElement(Probe, { def: SAMPLE_WALKTHROUGH })));
  expect(states).not.toContain("ready");
  await act(async () => resolveEntry(() => {}));
  expect(states.at(-1)).toBe("ready");
});

test("a route change while entry is queued leaves the old entry without publishing its prelude", async () => {
  await mount();
  const oldResolve = resolveEntry;
  const next: WalkthroughDef = { ...SAMPLE_WALKTHROUGH, id: "wt.other" };
  await act(async () => root?.render(createElement(Probe, { def: next })));
  const oldLeave = mock(() => {});
  await act(async () => oldResolve(oldLeave));
  expect(oldLeave).toHaveBeenCalledTimes(1);
  expect(getWalkthroughPrelude(SAMPLE_WALKTHROUGH)).toBeUndefined();
  expect(states).not.toContain("ready");
  const nextLeave = mock(() => {});
  await act(async () => resolveEntry(nextLeave));
  expect(states.at(-1)).toBe("ready");
  await act(async () => root?.unmount());
  root = null;
  expect(nextLeave).toHaveBeenCalledTimes(1);
});

const { readWalkthroughFile, walkthroughFileUrl } = await import("./queries.ts");
test("helper file is fetched through one encoded path segment; prelude and scope share its source and stubs", async () => {
  const realFetch = globalThis.fetch;
  const helper = "register('helper', (x, pat) => pat.fast(x));";
  const fetcher = mock(async (_url: string) => new Response(helper));
  globalThis.fetch = fetcher as unknown as typeof fetch;
  try {
    const def: WalkthroughDef = {
      ...SAMPLE_WALKTHROUGH,
      helper: {
        file: "deps/helper script.strudel",
        repo: "fixture",
        commit: "fixture",
        names: ["helper"],
        stubs: [{ call: "midi", why: "local playback" }],
      },
      sampleMaps: [{ json: "deps/pack/strudel.json", base: "deps/pack/" }],
    };
    await mount(def);
    expect(fetcher.mock.calls[0]?.[0]).toBe(
      "/api/walkthroughs/wt.sample/files/deps%2Fhelper%20script.strudel",
    );
    expect(enter.mock.calls[0]?.[0]).toEqual({
      publicRoot: "/api/walkthroughs/wt.sample/files/",
      sampleMaps: def.sampleMaps,
      helperSource: helper,
      helperStubs: ["midi"],
    });
    await act(async () => resolveEntry(() => {}));
    expect(getWalkthroughPrelude(def)).toBe(helper);
    expect(walkthroughFileUrl("wt.sample", "deps/pack/kick 1.wav")).toBe(
      "/api/walkthroughs/wt.sample/files/deps%2Fpack%2Fkick%201.wav",
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("an absent helper names its path without entering the scope", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response("", { status: 404 })) as unknown as typeof fetch;
  try {
    const def: WalkthroughDef = {
      ...SAMPLE_WALKTHROUGH,
      helper: { file: "deps/helper.strudel", repo: "fixture", commit: "fixture", names: [], stubs: [] },
    };
    await mount(def);
    expect(enter).not.toHaveBeenCalled();
    expect(states.at(-1)).toEqual({ error: "Not on this computer yet: deps/helper.strudel" });
    await expect(readWalkthroughFile(def.id, def.helper?.file ?? "")).rejects.toThrow(
      "Not on this computer yet: deps/helper.strudel",
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});

const { StepPlayer } = await import("./StepPlayer.tsx");
test("StepPlayer clamps both bounds, replays, names decode errors, and pauses on unmount", async () => {
  const container = document.createElement("div");
  root = createRoot(container);
  await act(async () =>
    root?.render(createElement(StepPlayer, { src: "/video.mp4", path: "video.mp4", fromSec: 3, toSec: 6 })),
  );
  const el = container.querySelector("video") as HTMLVideoElement;
  const pause = mock(() => {});
  el.pause = pause;
  const play = mock(async () => {});
  el.play = play;
  el.currentTime = 7;
  await act(async () => el.dispatchEvent(new Event("timeupdate")));
  expect(pause).toHaveBeenCalled();
  expect(el.currentTime).toBe(6);
  el.currentTime = 1;
  await act(async () => el.dispatchEvent(new Event("seeking")));
  expect(el.currentTime).toBe(3);
  el.currentTime = 6;
  await act(async () => container.querySelector("button")?.click());
  expect(el.currentTime).toBe(3);
  expect(play).toHaveBeenCalledTimes(1);
  await act(async () => el.dispatchEvent(new Event("error")));
  expect(container.textContent).toContain("This video won't play here: video.mp4.");
  await act(async () =>
    root?.render(createElement(StepPlayer, { src: "/video.mp4", path: "video.mp4", fromSec: 6, toSec: 9 })),
  );
  await act(async () => el.dispatchEvent(new Event("loadedmetadata")));
  expect(el.currentTime).toBe(6);
  el.currentTime = 10;
  await act(async () => el.dispatchEvent(new Event("timeupdate")));
  expect(el.currentTime).toBe(9);
  expect(container.textContent).not.toContain("won't play");
  pause.mockClear();
  await act(async () => root?.unmount());
  root = null;
  expect(pause).toHaveBeenCalledTimes(1);
});

test("entry rejection gives descriptive copy and never publishes a prelude", async () => {
  enter.mockImplementationOnce(() => Promise.reject(new Error("internal error")));
  await mount();
  expect(states.at(-1)).toEqual({ error: "The walkthrough's sounds did not load. Try again." });
  expect(getWalkthroughPrelude(SAMPLE_WALKTHROUGH)).toBeUndefined();
  expect(states).not.toContain("ready");
});
