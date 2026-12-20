import { clsx } from "clsx";
import { ArrowRight, Check, Play, Square, Turtle } from "lucide-react";
import { useRef, useState } from "react";
import { usePreview } from "../lib/use-preview.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Card } from "../ui/kit/basics.tsx";
import sleeve from "./pocket-rhythm.webp";

// Each phrase has a different rhythm but the snare is always a useful landmark, on 2 and 4.
// The kick is the only low voice, so the learner can pick it out under the keys.
const GROOVES = [
  {
    step: 5,
    why: "The second kick falls on the “and” of 3, just before the snare on 4.",
    keys: 'note("<[[d4,f4,a4] ~ ~ ~] [[e4,g4,b4] ~ ~ ~]>").s("rhodes").gain(.46)',
  },
  {
    step: 4,
    why: "The kicks land on 1 and 3. They take turns with the snare on 2 and 4.",
    keys: 'note("<[a4 ~ g4 ~] [f4 ~ e4 ~]>").s("vibes").gain(.74)',
  },
  {
    step: 3,
    why: "The kick comes in on the “and” of 2. That little push leads into beat 3.",
    keys: 'note("<[[e4,g4,b4] ~ ~ [d4,f4,a4]] [[c4,e4,g4] ~ ~ ~]>").s("rhodes").gain(.46)',
  },
] as const;
const EIGHTHS = ["1", "&", "2", "&", "3", "&", "4", "&"];
const kick = (step: number | null) =>
  `s("${EIGHTHS.map((_, i) => (i === 0 || step === i ? "bd" : "~")).join(" ")}")`;

/** One bar to transcribe. Repeat it under changing keys so the ear can separate the parts. */
export function FirstBar() {
  const play = useRef<HTMLButtonElement>(null);
  const [round, setRound] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const { toggle, playing, loading, error, stop } = usePreview(undefined, (bars) =>
    setCursor(Math.floor(bars * 8) % 8),
  );
  const groove = GROOVES[round] ?? GROOVES[0];
  const solved = checked && choice === groove.step;
  const hear = (id: "loop" | "slow" | "mine") => {
    setCursor(-1);
    // At practice speed, strip the keys away and keep the snare and hats for counting.
    const bpm = id === "slow" ? 66 : 96;
    const code = [
      `setcpm(${bpm}/4)`,
      `kick: ${kick(id === "mine" ? choice : groove.step)}.gain(.55)`,
      'snare: s("~ sd ~ sd").gain(.45)',
      'hats: s("hh*8").gain("[.35 .2]*4")',
      ...(id === "slow" ? [] : [`keys: ${groove.keys}`]),
    ].join("\n");
    void toggle({
      id,
      code,
      name: id === "mine" ? "My kick pattern" : "Find the second kick",
      bpm,
      bars: 2,
    });
  };
  const playButton = (id: "loop" | "slow" | "mine", label: string) => {
    const active = playing === id;
    const Icon = active ? Square : id === "slow" ? Turtle : Play;
    return (
      <Button
        ref={id === "loop" ? play : null}
        variant={id === "loop" ? "primary" : "secondary"}
        className="shrink-0"
        disabled={id === "mine" && choice === null}
        aria-pressed={active}
        aria-busy={active && loading}
        icon={<Icon aria-hidden className="size-4" />}
        onClick={() => hear(id)}
      >
        {active ? "Stop" : label}
      </Button>
    );
  };
  return (
    <Card data-testid="first-bar" className="@container">
      <div className="grid gap-4 p-4 @[43rem]:grid-cols-[12.5rem_1fr] @[43rem]:gap-6 @[53rem]:grid-cols-[14rem_1fr] @[53rem]:p-5">
        <img
          src={sleeve}
          alt=""
          className="hidden aspect-square w-full self-center rounded-control @[43rem]:block"
        />
        <div className="flex min-w-0 flex-col justify-center gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <header className="flex items-center gap-3">
              <img src={sleeve} alt="" className="size-14 rounded-control @[43rem]:hidden" />
              <div>
                <p className="text-sm font-medium text-accent">
                  Ear warm-up · {round + 1} of {GROOVES.length}
                </p>
                <h2 className="text-h2">Find the second kick</h2>
              </div>
            </header>
            <div className="flex flex-wrap gap-2">
              {playButton("loop", "Play loop")}
              {playButton("slow", "Slow drums")}
            </div>
          </div>
          <p className="text-sm text-text-2">
            Count “1 and 2 and 3 and 4 and”. The low kick starts on 1. Pick where it hits again.
          </p>
          <fieldset className="grid min-w-0 grid-cols-8 gap-1 @[32rem]:gap-2">
            <legend className="sr-only">Place the second kick</legend>
            {EIGHTHS.map((label, index) => {
              const beat = Math.floor(index / 2) + 1;
              const marked = index === 0 || choice === index;
              const here = !!playing && cursor === index;
              return (
                <button
                  type="button"
                  key={index}
                  aria-label={
                    index === 0 ? "Kick on beat 1" : label === "&" ? `And of ${beat}` : `Beat ${beat}`
                  }
                  aria-pressed={marked}
                  aria-current={here ? "step" : undefined}
                  disabled={index === 0}
                  className={clsx(
                    "flex h-12 flex-col items-center justify-center gap-0.5 rounded-control border text-sm font-medium tabular-nums",
                    marked
                      ? "border-accent bg-accent text-on-accent"
                      : label === "&"
                        ? "border-border bg-surface hover:border-accent"
                        : "border-border bg-surface-2 hover:border-accent",
                    here && "ring-2 ring-accent-2 ring-offset-2 ring-offset-surface",
                  )}
                  onClick={() => {
                    if (playing === "mine") stop();
                    setChoice(index);
                    setChecked(false);
                  }}
                >
                  {label}
                  <code className="leading-none" aria-hidden>
                    {marked ? "bd" : "~"}
                  </code>
                </button>
              );
            })}
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <code className="text-sm">{kick(choice)}</code>
            <div className="flex items-center gap-2">
              {playButton("mine", "Hear mine")}
              {solved ? (
                <Button
                  variant="primary"
                  icon={<ArrowRight aria-hidden className="size-4" />}
                  onClick={() => {
                    stop();
                    setChoice(null);
                    setChecked(false);
                    setRound((round + 1) % GROOVES.length);
                    play.current?.focus();
                  }}
                >
                  {round === GROOVES.length - 1 ? "Play again" : "Next loop"}
                </Button>
              ) : (
                <Button
                  disabled={choice === null}
                  icon={<Check aria-hidden className="size-4" />}
                  onClick={() => setChecked(true)}
                >
                  Check
                </Button>
              )}
            </div>
          </div>
          <p role="status" className={clsx("text-sm", solved ? "text-accent" : "text-text-2")}>
            {checked && choice !== null ? (
              solved ? (
                `You got it. ${groove.why}`
              ) : (
                `Your kick is ${choice < groove.step ? "early" : "late"}. Try Slow drums. The snare marks 2 and 4.`
              )
            ) : (
              <>
                Each slot lasts half a beat. <code>bd</code> plays the kick and <code>~</code> leaves a rest.
              </>
            )}
          </p>
          {error && (
            <p role="alert" className="text-sm text-issue">
              {error}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
