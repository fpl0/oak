import type { AlbumSource } from "@oak/api";
import { PieceRenderError, type RenderPieceRequest, renderPiece } from "@oak/strudel/offline";
import { bands as bandDefinitions } from "../../../content/bands/index.ts";
import { walkthroughs } from "../../../content/walkthroughs/index.ts";
import { WALKTHROUGH_MAX_CYCLES } from "../../../packages/strudel/src/offline/bounds.ts";
import { walkthroughPrelude } from "../../../packages/strudel/src/walkthrough-scope.ts";
import { pieceLength, renderRequestOf, statedBars } from "../capstone/export.ts";
import { callApi } from "../lib/api.ts";
import { analyzeCode } from "../lib/grader-client.ts";
import { bandReached } from "../studio/model.ts";
import { loadWalkthroughScope } from "./scope-spec.ts";

export const walkthroughFilesMessage = (id: string) =>
  `This track needs its walkthrough's files: run \`bun run walkthrough:fetch ${id}\`.`;

export class WalkthroughFilesError extends Error {
  constructor(id: string) {
    super(walkthroughFilesMessage(id));
    this.name = "WalkthroughFilesError";
  }
}

/** Both album playback and export read the frozen version and render in an isolated walkthrough scope. */
export async function renderWalkthroughTrack(
  id: string,
  source: AlbumSource,
  options: Pick<RenderPieceRequest, "signal" | "onProgress">,
) {
  const { signal } = options;
  signal?.throwIfAborted();
  const list = await callApi("walkthroughs.list", undefined, signal ? { signal } : undefined);
  signal?.throwIfAborted();
  const def = walkthroughs.find((w) => w.id === id);
  if (!def || !list.find((w) => w.id === id)?.fetched) throw new WalkthroughFilesError(id);
  let extra: Awaited<ReturnType<typeof loadWalkthroughScope>>;
  try {
    extra = await loadWalkthroughScope(def, signal);
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Error && error.name === "WalkthroughFileError") throw new WalkthroughFilesError(id);
    throw error;
  }
  signal?.throwIfAborted();
  const prelude = walkthroughPrelude(extra);
  const bars = await pieceLength(
    source.code,
    async (code, opts) => {
      const result = await analyzeCode(code, { ...opts, prelude }, signal);
      if (!result.ok) throw new PieceRenderError("evaluation", result.error.message);
      return result;
    },
    source.meter ?? "4/4",
  );
  signal?.throwIfAborted();
  if (statedBars(source.code) === null && bars > WALKTHROUGH_MAX_CYCLES)
    throw new PieceRenderError("too-long", `This loop exceeds ${WALKTHROUGH_MAX_CYCLES} bars.`);
  const progress = source.band
    ? await callApi("lessons.progress", undefined, signal ? { signal } : undefined)
    : undefined;
  signal?.throwIfAborted();
  const request = renderRequestOf(source, {
    bands: bandDefinitions,
    capstone: null,
    reached: bandReached(progress),
  });
  try {
    return await renderPiece({
      ...request,
      extra,
      ...(statedBars(source.code) === null ? { cycles: bars } : {}),
      ...options,
    });
  } catch (error) {
    if (error instanceof PieceRenderError && error.code === "missing-sound") {
      const current = await callApi("walkthroughs.list", undefined, signal ? { signal } : undefined);
      if (!current.find((w) => w.id === id)?.fetched) throw new WalkthroughFilesError(id);
    }
    throw error;
  }
}
