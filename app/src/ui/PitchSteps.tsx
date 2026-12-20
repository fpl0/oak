import { Minus, Plus } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { Button } from "./kit/Button.tsx";

// A native select and the Strudel editor keep their usual arrow keys.
export function pitchKeys(nudge: (by: number) => void) {
  return (event: KeyboardEvent) => {
    if (!(event.target instanceof HTMLButtonElement) || event.altKey || event.metaKey || event.ctrlKey)
      return;
    const direction = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) nudge(direction * (event.shiftKey ? 12 : 1));
  };
}

export function PitchSteps({
  midi,
  min,
  max,
  nudge,
  children,
}: {
  midi: number;
  min: number;
  max: number;
  nudge(by: number): void;
  children: ReactNode;
}) {
  // Reaching a bound must not blur the focused button. Leave it available
  // for the opposite arrow key, while skipping it in the tab order.
  const step = (amount: number) => {
    const disabled = midi + amount < min || midi + amount > max;
    return {
      "aria-disabled": disabled,
      tabIndex: disabled ? -1 : 0,
      className: disabled ? "cursor-not-allowed opacity-50" : "",
      onClick: () => {
        if (!disabled) nudge(amount);
      },
    };
  };
  return (
    <>
      <Button size="sm" {...step(-12)} aria-label="Try an octave lower">
        − octave
      </Button>
      <Button size="sm" {...step(-1)} aria-label="Try a half step lower">
        <Minus size={14} aria-hidden />
      </Button>
      {children}
      <Button size="sm" {...step(1)} aria-label="Try a half step higher">
        <Plus size={14} aria-hidden />
      </Button>
      <Button size="sm" {...step(12)} aria-label="Try an octave higher">
        + octave
      </Button>
    </>
  );
}
