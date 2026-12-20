import type { SubjectRef } from "@oak/api";
import { Button } from "../ui/kit/Button.tsx";
import { toggleChip, useReviewBlock } from "./context.ts";

/** Re-include one piece of context, without requesting a review. */
export function ReviewPrivacy({ thread, albumId }: { thread: SubjectRef; albumId?: string | undefined }) {
  const hidden = useReviewBlock(thread, albumId);
  if (!hidden) return null;
  const album = hidden === "trackCode" || hidden === "trackResult";
  const target = album && albumId ? { subjectKind: "track" as const, subjectId: albumId } : thread;
  const chip = hidden === "result" || hidden === "trackResult" ? "result" : "code";
  const where = album ? "the album thread" : albumId ? "the project thread" : "this thread";
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-xs">
      <span>Reviews are paused while your {chip === "code" ? "code" : "check"} is private.</span>
      <Button size="sm" variant="link" onClick={() => toggleChip(chip, target)}>
        Include {chip === "code" ? "code" : "checks"} in {where}
      </Button>
    </div>
  );
}
