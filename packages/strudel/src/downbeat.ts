import * as core from "@strudel/core";

// The scheduler looks ahead. Its last query end, not the painted cursor,
// is the earliest instant a new event can still be scheduled.
export interface Downbeat {
  before: Strudel.Pattern;
  after: Strudel.Pattern;
  at: number;
  rate: () => number;
}

export function onDownbeat(change: Downbeat): Strudel.Pattern {
  return new core.Pattern((state: Strudel.State) => {
    const { before, after, at } = change;
    const lo = Number(state.span.begin),
      hi = Number(state.span.end);
    if (hi <= at) return before.query(state);
    const tempo = change.rate();
    const controls = { ...state.controls, _cps: tempo };
    const events = after.queryArc(Math.max(lo, at), hi, controls);
    if (lo > at) return events;
    // Cyclist handles a cps event before simultaneous notes and recomputes
    // the rest of the tick. Keep that control out of every non-audio query.
    if (state.controls.cyclist && state.controls._cps !== tempo) {
      const pulse = core.pure({ cps: tempo, oakTempo: true }) as Strudel.Pattern;
      events.unshift(...pulse.queryArc(at, hi).filter((h) => Number(h.part.begin) === at));
    }
    return lo < at ? [...before.queryArc(lo, at, state.controls), ...events] : events;
  }) as Strudel.Pattern;
}
