import { afterAll, expect, mock, setDefaultTimeout, test } from "bun:test";
import type { AlbumSource } from "@oak/api";
import type { EvalOptions } from "@oak/grader";
import { createBunGraderHost } from "@oak/grader/host/bun";
import type { RenderPieceRequest } from "@oak/strudel/offline";
import { SWITCH_ANGEL_TRANCE_AGAIN as pilot } from "../../../content/walkthroughs/switch-angel-trance-again/def.ts";
import { PieceRenderError } from "../../../packages/strudel/src/offline/errors.ts";

setDefaultTimeout(60_000);
const def = { ...pilot, sampleMaps: [{ json: "deps/pack/strudel.json", base: "deps/pack/" }] };
mock.module(new URL("../../../content/walkthroughs/index.ts", import.meta.url).pathname, () => ({
  walkthroughs: [def],
}));
const host = createBunGraderHost({ backend: "bun-worker", toolbox: [], spare: false });
afterAll(() => host.dispose());
let fetched = true;
const api = mock(async () => [{ id: def.id, fetched }]);
mock.module(new URL("../lib/api.ts", import.meta.url).pathname, () => ({
  callApi: api,
  apiUrl: () => "",
  callDestructive: mock(),
}));
const analyze = mock((code: string, opts: EvalOptions, signal?: AbortSignal) =>
  host.analyze(code, opts, signal),
);
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({ analyzeCode: analyze }));
const render = mock(async (req: RenderPieceRequest) => {
  if (!req.extra?.helperSource || !req.extra.sampleMaps.length) throw new Error("missing-sound");
  return { missingSounds: [], rms: 0.1 };
});
mock.module("@oak/strudel/offline", () => ({ renderPiece: render, PieceRenderError }));
let helperMissing = false;
const originalFetch = globalThis.fetch;
const helper = "register('acidenv', (x, pat) => pat.lpf(x * 2000));";
globalThis.fetch = mock(
  async () => new Response(helper, { status: helperMissing ? 404 : 200 }),
) as unknown as typeof fetch;
afterAll(() => {
  globalThis.fetch = originalFetch;
});
const { renderWalkthroughTrack, walkthroughFilesMessage } = await import("./album-render.ts");
const source: AlbumSource = {
  trackId: "trk_walk",
  version: 1,
  title: "Loop",
  code: 'lead: note("<c4 e4 g4 a4>").s("wtkick").acidenv(0.5)',
  band: null,
  key: null,
  mutes: {},
  fileName: "loop",
};

test("album render passes the creator scope, helper-aware analysis and unchanged loop to the offline renderer", async () => {
  const result = await renderWalkthroughTrack(def.id, source, {});
  expect(result.missingSounds).toEqual([]);
  const req = render.mock.calls.at(-1)?.[0];
  expect(req?.extra).toEqual({
    publicRoot: `/api/walkthroughs/${def.id}/files/`,
    sampleMaps: def.sampleMaps,
    helperSource: helper,
    helperStubs: ["samples", "midi"],
  });
  expect(req?.code).toBe(source.code);
  expect(await analyze.mock.results.at(-1)?.value).toMatchObject({ ok: true });
  expect(req?.cycles).toBe(4);
  expect(analyze.mock.calls.at(-1)?.[1]).toMatchObject({ prelude: expect.stringContaining("acidenv") });
});

test("missing files explain the fetch command and never invoke the renderer", async () => {
  fetched = false;
  render.mockClear();
  await expect(renderWalkthroughTrack(def.id, source, {})).rejects.toThrow(walkthroughFilesMessage(def.id));
  expect(walkthroughFilesMessage(def.id)).toBe(
    `This track needs its walkthrough's files: run \`bun run walkthrough:fetch ${def.id}\`.`,
  );
  expect(render).not.toHaveBeenCalled();
  fetched = true;
});

test("a cancelled render does not read dependencies or start audio", async () => {
  const abort = new AbortController();
  abort.abort();
  render.mockClear();
  await expect(renderWalkthroughTrack(def.id, source, { signal: abort.signal })).rejects.toThrow();
  expect(render).not.toHaveBeenCalled();
});

test("a helper deleted after the list check names the fetch command", async () => {
  helperMissing = true;
  render.mockClear();
  try {
    await expect(renderWalkthroughTrack(def.id, source, {})).rejects.toThrow(walkthroughFilesMessage(def.id));
  } finally {
    helperMissing = false;
  }
  expect(render).not.toHaveBeenCalled();
});

test("files disappearing during render name the walkthrough fetch command", async () => {
  render.mockImplementationOnce(async () => {
    fetched = false;
    throw new PieceRenderError("missing-sound", "absent", ["wtkick"]);
  });
  try {
    await expect(renderWalkthroughTrack(def.id, source, {})).rejects.toThrow(walkthroughFilesMessage(def.id));
  } finally {
    fetched = true;
  }
});

test("failed helper analysis refuses a silently truncated one-bar export", async () => {
  render.mockClear();
  await expect(
    renderWalkthroughTrack(def.id, { ...source, code: 'lead: note("c4").absentHelper()' }, {}),
  ).rejects.toThrow();
  expect(render).not.toHaveBeenCalled();
});
