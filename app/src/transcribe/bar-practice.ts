import { type BarGrid, type Loop, loopOfBars } from "./grid.ts";
import { sameLoop } from "./recording.ts";
import { cycleOfBar } from "./song.ts";
import type { Side, TranscribeTransport } from "./transport.ts";

/** Audition a correction or a checked passage on the project's player.
 * A passage brings back the full mix even after a bass-only check. */
export function barPractice(transport: TranscribeTransport, grid: BarGrid, pickup: boolean) {
  type Scope = "bar" | "passage";
  let trial: {
    bar: number;
    end: number;
    scope: Scope;
    loop: Loop;
    restore: { loop: Loop | null; side: Side; muted: readonly string[] };
  } | null = null;
  let generation = 0;
  const loopAt = (bar: number, end = bar) => {
    if (!Number.isInteger(end) || end < bar) return null;
    const cycle = cycleOfBar(bar, pickup);
    const loop = loopOfBars(grid, cycle, end - bar + 1);
    return Number.isInteger(cycle) && cycle >= 0 && loop.endS <= transport.state.durationS + 1e-3
      ? loop
      : null;
  };
  const current = () => (trial && sameLoop(transport.state.loop, trial.loop) ? trial : null);
  const finish = (scope?: Scope) => {
    if (scope && trial?.scope !== scope) return;
    ++generation;
    const was = current();
    trial = null;
    if (!was) return;
    transport.pause();
    transport.setLoop(was.restore.loop);
    if (was.scope === "passage") transport.setSourceMutes(was.restore.muted);
    transport.setSide(was.restore.side);
  };
  return {
    active: current,
    subscribe(listener: () => void) {
      return transport.subscribe(() => {
        if (trial && !current()) {
          // A manual loop change ends the audition, even if they later
          // navigate back to the same bar.
          const was = trial;
          trial = null;
          ++generation;
          if (was.scope === "passage") transport.setSourceMutes(was.restore.muted);
        }
        listener();
      });
    },
    available: (bar: number) => !!loopAt(bar),
    finish,
    async hear(bar: number, side: "source" | "mine", code: string, through?: number) {
      const end = through ?? bar;
      const scope = through === undefined ? "bar" : "passage";
      const loop = loopAt(bar, end);
      if (!loop) return null;
      const request = ++generation;
      const was = current();
      const restore = was?.restore ?? {
        side: transport.state.side,
        loop: transport.state.loop,
        muted: transport.state.sourceMuted ?? [],
      };
      transport.pause();
      trial = { bar, end, scope, loop, restore };
      transport.setLoop(loop);
      if (scope === "passage") transport.setSourceMutes([]);
      else if (was?.scope === "passage") transport.setSourceMutes(restore.muted);
      try {
        if (side === "mine") {
          await transport.setMineCode(code);
          if (request !== generation || !current()) return null;
          if (transport.state.mineBlocked) {
            const reason = transport.state.mineBlocked;
            finish();
            return reason;
          }
        }
        transport.setSide(side);
        await transport.play();
        return null;
      } catch (error) {
        if (request !== generation) return null;
        finish();
        return error instanceof Error ? error.message : "The bar could not play.";
      }
    },
  };
}
export type BarPractice = ReturnType<typeof barPractice>;
