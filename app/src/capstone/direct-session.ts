import type { Session } from "@oak/api";
import { useCallback, useEffect, useRef } from "react";
import { callApi } from "../lib/api.ts";
import { useSessionDay } from "../lib/queries.ts";
import { useShell } from "../lib/shell-store.ts";
import { ownOpenSession } from "../lib/tab-session.ts";
import { ActivityClock, HEARTBEAT_MS, listenForActivity } from "../lib/telemetry.ts";
import { useSession } from "../session/store.ts";

export function projectSession(id: string, session: Session | null): Session | null {
  return session?.kind === "capstone" && session.mapItemId?.startsWith(`${id}.`) && session.endedAt === null
    ? session
    : null;
}

// A direct project lives on its own route with no Today runner. Keep its saved
// minutes across returns to the editor. Reading the album itself never counts.
export function projectTime(savedMinutes: number, now: () => number, send: (ms: number) => Promise<unknown>) {
  const clock = new ActivityClock(now);
  clock.activity();
  const prior = Math.round(savedMinutes * 60_000);
  let last = prior;
  async function flush() {
    const total = prior + Math.round(clock.peek());
    if (total <= last) return;
    try {
      await send(total);
      last = Math.max(last, total);
    } catch {
      // A missed heartbeat is retried at the next tick. It never blocks a hand-in.
    }
  }
  return { clock, flush };
}

export function useCapstoneClock(capstoneId: string) {
  const day = useSessionDay();
  const runner = useSession((s) => projectSession(capstoneId, s.session));
  const open = runner ?? projectSession(capstoneId, ownOpenSession(day.data));
  const direct = open?.directCapstone ? open.id : null;
  const meter = useRef<ReturnType<typeof projectTime> | null>(null);
  const saved = useRef(0);
  saved.current = open?.activeMinutes ?? 0;
  const currentId = useRef(direct);
  currentId.current = direct;
  useEffect(() => {
    if (!direct) return;
    const time = projectTime(
      saved.current,
      () => performance.now(),
      (activeMs) =>
        callApi(
          "session.heartbeat",
          { params: { id: direct }, body: { stepId: null, activeMs, phase: "main" } },
          { signal: AbortSignal.timeout(1500) },
        ),
    );
    meter.current = time;
    const unlisten = listenForActivity(
      () => time.clock.activity(),
      (visible) => {
        time.clock.setVisible(visible);
        if (!visible) void time.flush();
      },
    );
    const checkPlaying = window.setInterval(() => {
      if (useShell.getState().nowPlaying !== null) time.clock.activity();
    }, 1000);
    const beat = window.setInterval(() => void time.flush(), HEARTBEAT_MS);
    return () => {
      unlisten();
      window.clearInterval(beat);
      window.clearInterval(checkPlaying);
      meter.current = null;
      if (currentId.current === direct) void time.flush();
    };
  }, [direct]);
  const flushTime = useCallback(async () => {
    await meter.current?.flush();
  }, []);
  return { sessionId: open?.id ?? null, inSession: runner !== null, flushTime };
}
