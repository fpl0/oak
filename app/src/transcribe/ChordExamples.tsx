import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";

// The same root and register every time. These are independent examples,
// never a reading of the chart or the recording.
const examples = [
  { from: "C", to: "Cm", listen: "The middle note falls from E to E♭. Hear the move from major to minor." },
  {
    from: "C",
    to: "C7",
    listen: "Keep the major chord and add B♭ on top. A plain 7 means a dominant seventh.",
  },
  { from: "Cm", to: "Cm7", listen: "Keep the minor chord and add B♭. Write m7 for a minor seventh chord." },
  { from: "C7", to: "Cm7", listen: "The top note stays. Which note moves inside the chord?" },
] as const;
const notes = { C: "c4,e4,g4", Cm: "c4,eb4,g4", C7: "c4,e4,g4,bb4", Cm7: "c4,eb4,g4,bb4" };

export function ChordExamples() {
  const sound = usePreview();
  const playing = examples.find((pair) => sound.playing === `${pair.from}-${pair.to}`);
  return (
    <details
      className="mt-2 text-sm text-text-2"
      data-testid="chord-examples"
      onToggle={(e) => {
        if (!e.currentTarget.open) sound.stop();
      }}
    >
      <summary className="w-fit cursor-pointer font-medium text-link">
        Hear the difference between 7 and m7
      </summary>
      <div className="mt-2 space-y-2">
        <p>
          These examples all start on C. Listen for one change at a time, then try it on a root from your bass
          line.
        </p>
        {examples.map(({ from, to, listen }) => {
          const id = `${from}-${to}`;
          const name = `${from} then ${to}`;
          return (
            <div key={id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <Button
                size="sm"
                aria-pressed={id === sound.playing}
                onClick={() =>
                  void sound.toggle({
                    id,
                    name,
                    bars: 2,
                    bpm: 80,
                    meter: "2/4",
                    code: `setcpm(80/2)\nchords: note("<[[${notes[from]}]@3 ~] [[${notes[to]}]@3 ~]>").s("piano").gain(.45)`,
                  })
                }
              >
                {id === sound.playing ? "Stop · " : ""}
                {name}
              </Button>
              <span className="min-w-[10rem] flex-1">{listen}</span>
            </div>
          );
        })}
        {playing && (
          <p role="status">
            {sound.loading
              ? "Preparing the piano…"
              : `Playing ${sound.bar === 0 ? playing.from : playing.to}`}
          </p>
        )}
        {sound.error && <p role="alert">{sound.error}</p>}
        <p>
          Choose the quality above, then a root to fill the selected bar. In Strudel, write one symbol per
          bar, for example <code>chord("&lt;C7 Cm7&gt;").voicing()</code>.
        </p>
      </div>
    </details>
  );
}
