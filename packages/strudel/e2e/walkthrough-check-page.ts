// The page `bun run walkthrough:check` and walkthrough-check.pw.ts drive (scripts/walkthroughs/check-browser.ts): a
// walkthrough step rendered offline inside the walkthrough's scope for a number of cycles (the export's renderer,
// `extra` + `cycles`), and one sound of it at a time through the audibility harness (`soundAudible`, `extra`). Both
// render in throw-away frames; the walkthrough's files come from its files route, which the driver serves.
import type { SoundCheck, StepRender } from "../../../scripts/walkthroughs/check-lib.ts";
import { createHarness } from "../src/audibility/harness.ts";
import { PieceRenderError, renderPiece } from "../src/offline/index.ts";
import type { WalkthroughScopeSpec } from "../src/walkthrough-scope.ts";
import { SOUNDS_ROOT } from "./pack-root.ts";

/** A step renders at most 64 cycles, and a slow one is long: three minutes per render. */
const TIMEOUT_MS = 180_000;
const SAMPLE_RATE = 44100;

async function render(code: string, spec: WalkthroughScopeSpec, cycles: number): Promise<StepRender> {
  try {
    const pcm = await renderPiece({
      code,
      cycles,
      extra: spec,
      soundsRoot: SOUNDS_ROOT,
      sampleRate: SAMPLE_RATE,
      timeoutMs: TIMEOUT_MS,
    });
    return {
      ok: true,
      sounds: pcm.sounds ?? [],
      defaultSound: pcm.defaultSound ?? "triangle",
      cps: pcm.cps,
      cycles: pcm.bars,
    };
  } catch (error) {
    if (error instanceof PieceRenderError)
      return { ok: false, code: error.code, message: error.message, missing: [...error.missingSounds] };
    return { ok: false, code: "engine", message: String((error as Error)?.message ?? error), missing: [] };
  }
}

async function soundAudible(
  sound: string,
  code: string,
  spec: WalkthroughScopeSpec,
  at: { cycles: number; cps: number },
): Promise<SoundCheck> {
  // The render holds the cycles at the step's tempo, plus a second of tail.
  const harness = createHarness({
    frameUrl: "/render.html",
    sampleRate: SAMPLE_RATE,
    seconds: at.cycles / at.cps + 1,
    timeoutMs: TIMEOUT_MS,
    extra: spec,
  });
  const row = await harness.soundAudible(sound, code, undefined, at);
  return {
    audible: row.audible,
    levelDb: Number.isFinite(row.levelDb) ? row.levelDb : null,
    ...(row.error ? { error: row.error } : {}),
  };
}

(window as unknown as { oakWalkthroughCheck: unknown }).oakWalkthroughCheck = { render, soundAudible };
