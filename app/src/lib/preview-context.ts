import type { LintContext, MeterId } from "@oak/content-kit";
import type { BandSetup } from "@oak/strudel";
import { bpmToCps } from "@oak/theory";

export type AuthoredClip = {
  bpm: number;
  meter?: MeterId;
  key?: LintContext["key"];
  lint?: LintContext;
  code: string | ((sounds: readonly string[]) => string);
  /** Preview a lesson part over the same Band the learner can open in Studio. */
  backing?: () => Promise<BandSetup>;
};
// An authored clip has no editor to supply its musical context. The player
// uses this meter for both Strudel tempo checks and the playback clock.
export function previewContext(
  clip: Pick<AuthoredClip, "bpm" | "meter" | "lint" | "key"> & { bars: number },
) {
  const meter = clip.meter ?? clip.lint?.meter ?? "4/4";
  const key = clip.key !== undefined ? clip.key : (clip.lint?.key ?? null);
  const lint: LintContext = clip.lint
    ? { ...clip.lint, meter, key }
    : {
        profile: "content",
        unlocked: new Set(),
        allowPreview: true,
        meter,
        key,
      };
  return {
    cps: bpmToCps(clip.bpm, meter),
    lint,
    lessonCtx: { meter, key, defaultBpm: clip.bpm, loopBars: clip.bars },
  };
}
