import { Play, Square } from "lucide-react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { jazzExamples } from "./jazz-examples.ts";

export function JazzReference() {
  const preview = usePreview();
  return (
    <section aria-label="Model tune" className="space-y-2 border-t border-border pt-2">
      <p>
        Listen to the eight bars from <em>Reading a Standard</em>. Then play the A chords alone and sing a
        different rhythm. You can invent the whole tune.
      </p>
      <div className="flex flex-wrap gap-2">
        {jazzExamples.map((clip) => {
          const active = preview.playing === clip.id;
          const Icon = active ? Square : Play;
          return (
            <Button
              key={clip.id}
              size="sm"
              icon={<Icon aria-hidden className="size-3" />}
              onClick={() => void preview.toggle(clip)}
            >
              {active ? (preview.loading ? "Cancel" : "Stop") : clip.name}
            </Button>
          );
        })}
      </div>
      {preview.error && (
        <p role="alert" className="text-danger">
          {preview.error}
        </p>
      )}
    </section>
  );
}
