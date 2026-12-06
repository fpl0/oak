import type { SketchDetail } from "@oak/api";
import type { WalkthroughDef } from "@oak/content-kit";
import { walkthroughs } from "../../../content/walkthroughs/index.ts";
import { SketchEditor } from "../studio/SketchEditor.tsx";
import { Button } from "../ui/kit/Button.tsx";
import { fetchWords, WORDS } from "./compare.ts";
import { useWalkthroughs } from "./queries.ts";
import { getWalkthroughPrelude, useWalkthroughScope } from "./use-scope.ts";

/** Studio owns a scope only here; the walkthrough page already owns its own scope. */
export function WalkthroughSketchEditor({ sketch }: { sketch: SketchDetail }) {
  const list = useWalkthroughs();
  if (list.isPending) return <p role="status">{WORDS.loading}</p>;
  if (list.isError)
    return (
      <div role="alert">
        {WORDS.loadError}
        <Button onClick={() => void list.refetch()}>{WORDS.retry}</Button>
      </div>
    );
  const status = list.data?.find((w) => w.progress?.sketchId === sketch.id);
  if (!status) return <SketchEditor sketch={sketch} />;
  const def = walkthroughs.find((w) => w.id === status.id);
  if (!def) return <p role="alert">{WORDS.unavailable}</p>;
  if (!status.fetched) return <p role="alert">{fetchWords(def.id)}</p>;
  return <ScopedSketch key={`${sketch.id}:${def.id}`} sketch={sketch} def={def} />;
}

function ScopedSketch({ sketch, def }: { sketch: SketchDetail; def: WalkthroughDef }) {
  const state = useWalkthroughScope(def);
  if (state !== "ready") return <p role="status">{state === "loading" ? WORDS.readying : state.error}</p>;
  const prelude = getWalkthroughPrelude(def);
  return (
    <SketchEditor
      sketch={sketch}
      tutorSubject={{ subjectKind: "walkthrough", subjectId: def.id }}
      extraNames={def.helper?.names ?? []}
      {...(prelude === undefined ? {} : { prelude })}
    />
  );
}
