import { Play, Square } from "lucide-react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { jazzExamples } from "./jazz-examples.ts";

export function JazzReference({ refrain }: { refrain: string | null }) {
  const preview = usePreview();
  const clips = refrain
    ? [
        ...jazzExamples,
        {
          id: "refrain",
          name: "Hear I Got Rhythm",
          code: `setcpm(160/4)\n${refrain}.swingBy(1/3, 4)`,
          bars: 8,
          bpm: 160,
        },
      ]
    : jazzExamples;
  return (
    <section aria-label="Model tune" className="space-y-2 border-t border-border pt-2">
      <p>
        Compare the first eight bars of <em>Reading a Standard</em> and <em>I Got Rhythm</em>. Then play the A
        chords alone and sing a different rhythm.
      </p>
      <div className="flex flex-wrap gap-2">
        {clips.map((clip) => {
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
