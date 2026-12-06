import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");
const source = { trackId: "trk_walk", version: 2, code: 's("sine")' };
const api = mock(async () => source);
mock.module(new URL("../lib/api.ts", import.meta.url).pathname, () => ({ callApi: api }));
class WalkthroughFilesError extends Error {}
const piece = { wavBlob: () => new Blob(["wav"]) };
const render = mock(async (_id: string, _source: unknown, _opts: { signal: AbortSignal }) => piece);
mock.module(new URL("../walkthrough/album-render.ts", import.meta.url).pathname, () => ({
  renderWalkthroughTrack: render,
  WalkthroughFilesError,
}));
mock.module(new URL("../capstone/export.ts", import.meta.url).pathname, () => ({
  exportErrorText: () => "render failed",
}));
const pauseOthers = mock(() => {});
mock.module(new URL("./SideARecord.tsx", import.meta.url).pathname, () => ({ pauseOtherAudio: pauseOthers }));
const { WalkthroughTrackPlayer } = await import("./WalkthroughTrackPlayer.tsx");
let root: ReturnType<typeof createRoot> | null = null;
const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
const createUrl = mock(() => "blob:walkthrough");
const revoke = mock(() => {});
URL.createObjectURL = createUrl;
URL.revokeObjectURL = revoke;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  render.mockClear();
  createUrl.mockClear();
  revoke.mockClear();
});
afterAll(() => {
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
  return GlobalRegistrator.unregister();
});
async function mount() {
  const container = document.createElement("div");
  root = createRoot(container);
  await act(async () =>
    root?.render(
      createElement(WalkthroughTrackPlayer, { trackId: "trk_walk", version: 2, walkthroughId: "wt.sample" }),
    ),
  );
  const audio = container.querySelector("audio") as HTMLAudioElement;
  const play = mock(async () => {});
  const pause = mock(() => {});
  audio.play = play;
  audio.pause = pause;
  return { container, play, pause };
}

test("plays the requested frozen version and revokes its WAV on leaving", async () => {
  const { container, play, pause } = await mount();
  await act(async () => container.querySelector("button")?.click());
  expect(api.mock.calls.at(-1)).toEqual(["album.source", { params: { id: "trk_walk", v: "2" } }]);
  expect(render.mock.calls.at(-1)?.slice(0, 2)).toEqual(["wt.sample", source]);
  expect(play).toHaveBeenCalledTimes(1);
  const signal = render.mock.calls.at(-1)?.[2].signal;
  pause.mockClear();
  await act(async () => root?.unmount());
  root = null;
  expect(signal?.aborted).toBe(true);
  expect(pause).toHaveBeenCalled();
  expect(revoke).toHaveBeenCalledWith("blob:walkthrough");
});

test("missing files are visible, with the exact fetch command", async () => {
  const message = "This track needs its walkthrough's files: run `bun run walkthrough:fetch wt.sample`.";
  render.mockImplementationOnce(async () => {
    throw new WalkthroughFilesError(message);
  });
  const { container, play } = await mount();
  await act(async () => container.querySelector("button")?.click());
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(message);
  expect(play).not.toHaveBeenCalled();
});

test("a render completing after unmount never creates a URL or starts playback", async () => {
  let finish: (value: typeof piece) => void = () => {};
  render.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { container, play } = await mount();
  await act(async () => container.querySelector("button")?.click());
  await act(async () => root?.unmount());
  root = null;
  await act(async () => finish(piece));
  expect(createUrl).not.toHaveBeenCalled();
  expect(play).not.toHaveBeenCalled();
});
