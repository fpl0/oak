import { Button } from "../ui/kit/Button.tsx";
import { audibleNotes, type ChordTry, chordNotes, moveVoice, releaseVoice } from "./pitch-pair.ts";

export function ChordMatch({
  chord,
  pitch,
  spelling,
  change,
  compare,
  copy,
  close,
  playing,
}: {
  chord: ChordTry;
  pitch: number;
  spelling: (n: number) => string;
  change: (next: ChordTry, midi?: number) => void;
  compare: () => void;
  copy: (s: string) => void;
  close: () => void;
  playing: boolean;
}) {
  const all = chordNotes(chord, pitch);
  const heard = audibleNotes(chord, pitch);
  const fixed = chord.held.includes(pitch);
  const names = heard.map(spelling);
  const line = names.length === 1 ? (names[0] as string) : `[${names.join(",")}]`;
  return (
    <fieldset className="min-w-0 space-y-2 border-t border-border pt-2" aria-label="Build a chord by ear">
      <legend className="pr-2 font-medium text-text">At this step</legend>
      <p>
        {all.length === 1
          ? "Keep a note you can follow. Try a second pitch above or below it. Use Middle notes if the bass or melody covers up your part."
          : "Choose Move to adjust one note with the pitch controls. The others stay put."}
      </p>
      <div className="flex flex-wrap gap-2">
        {all.map((n) => {
          const name = spelling(n);
          const held = chord.held.includes(n);
          const muted = !heard.includes(n);
          return (
            <div
              key={n}
              className="flex flex-wrap items-center gap-1 rounded-control border border-border px-2"
            >
              <strong className="font-mono text-text">{name}</strong>
              <Button
                size="sm"
                variant="link"
                aria-label={`${muted ? "Hear" : "Mute"} ${name} in chord`}
                disabled={!muted && heard.length === 1}
                onClick={() =>
                  change({
                    ...chord,
                    muted: muted ? chord.muted.filter((x) => x !== n) : [...chord.muted, n],
                  })
                }
              >
                {muted ? "Hear" : "Mute"}
              </Button>
              {held ? (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Move ${name}`}
                    onClick={() => change(moveVoice(chord, pitch, n), n)}
                  >
                    Move
                  </Button>
                  {all.length > 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Release ${name}`}
                      onClick={() => {
                        const next = releaseVoice(chord, pitch, n);
                        change(next.chord, next.pitch);
                      }}
                    >
                      Release
                    </Button>
                  )}
                </>
              ) : (
                <span className="text-xs">Moving note</span>
              )}
            </div>
          );
        })}
        {!fixed && chord.held.length < 3 && (
          <Button size="sm" onClick={() => change({ ...chord, held: [...chord.held, pitch] })}>
            Keep {spelling(pitch)} in chord
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" aria-pressed={playing} variant="primary" onClick={compare}>
          Compare chord
        </Button>
        <span>Recording → your notes → both</span>
        <PitchSpanControls span={chord} change={(span) => change({ ...chord, ...span })} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="break-all text-text">note("{line}")</code>
        <Button size="sm" onClick={() => copy(line)}>
          Copy {names.length > 1 ? "chord" : "sounding note"}
        </Button>
        <Button size="sm" variant="ghost" onClick={close}>
          Back to one note
        </Button>
      </div>
    </fieldset>
  );
}

export type PitchSpan = Pick<ChordTry, "skipAttack" | "beats">;
export function PitchSpanControls({ span, change }: { span: PitchSpan; change: (value: PitchSpan) => void }) {
  return (
    <>
      <label className="flex cursor-pointer items-center gap-1.5">
        <input
          type="checkbox"
          checked={span.skipAttack}
          onChange={() => change({ ...span, skipAttack: !span.skipAttack })}
        />
        Skip the attack
      </label>
      <label className="flex items-center gap-1">
        Recording length
        <select
          className="rounded-control border border-border bg-control px-2 py-1 text-text"
          value={span.beats ?? 0}
          onChange={(e) => change({ ...span, beats: Number(e.target.value) as 0 | 1 | 2 })}
        >
          <option value="0">One step</option>
          <option value="1">One beat</option>
          <option value="2">Two beats</option>
        </select>
      </label>
    </>
  );
}
