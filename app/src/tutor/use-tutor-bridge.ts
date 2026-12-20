// Connects the tutor context store (context.ts) to the shell: health → availability, `openTutor()` → the
// docked panel (L) or the drawer (M), shown lenses → the "Labels" context chip, and the ask runner + turn
// side effects so streaming turns still settle when the tutor panel is collapsed or remounted. Mounted once by AppShell.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useLenses } from "../lib/lenses.ts";
import { useHealth } from "../lib/queries.ts";
import { useShell } from "../lib/shell-store.ts";
import { useIsLarge } from "../lib/use-media.ts";
import { toast } from "../ui/kit/Toast.tsx";
import { usePrefs } from "../ui/theme/prefs.ts";
import {
  isReviewKind,
  patchSubject,
  sameThread,
  setAvailability,
  setLensState,
  setReviewRequest,
  takeAsk,
  useTutorContext,
} from "./context.ts";
import { usePanelView } from "./hooks.ts";
import { onTurns, sendTurn, useTurns } from "./turns.ts";

/** Runs queued asks one at a time and keeps the server's facts (rung, timeline, notes, notices) in step. */
export function useTurnEffects(): void {
  const qc = useQueryClient();
  const queue = useTutorContext((s) => s.queue.length);
  const streaming = useTurns((s) => s.turns.some((t) => t.state.status === "streaming"));
  useEffect(() => {
    if (queue === 0 || streaming) return;
    const ask = takeAsk();
    if (!ask) return;
    // The thread the ask is about comes into view.
    const current = useTutorContext.getState().subject;
    const thread = ask.request.thread;
    if (thread.subjectKind === "general" && current?.thread.subjectKind !== "general")
      usePanelView.setState({ general: true, override: null });
    else if (current && sameThread(current.thread, thread))
      usePanelView.setState({ general: false, override: null });
    else
      usePanelView.setState({
        general: false,
        override: ask.subject ?? { thread, title: ask.label, tutorOpen: true },
      });
    void sendTurn(ask.request, ask.label);
  }, [queue, streaming]);

  useEffect(
    () =>
      onTurns({
        meta(turn, meta) {
          if (meta.rung !== null) {
            const subject = useTutorContext.getState().subject;
            if (subject && subject.stepId === turn.request.stepId && meta.rung > (subject.rung ?? 0))
              patchSubject(turn.thread, { rung: meta.rung });
            void qc.invalidateQueries({ queryKey: ["api", "steps.state"] });
          }
        },
        notice(notice) {
          if (notice.kind === "budget_soft_marker") {
            toast.replace("tutor-budget-soft-marker", "info", notice.message);
          }
        },
        finished(turn) {
          // c9: a review request that ended before reaching the server (no meta) has nothing on the timeline to
          // wait for: its "pending" clears at once, here and on the capstone Brief.
          if (isReviewKind(turn.kind)) {
            const st = turn.state;
            setReviewRequest(
              turn.thread,
              st.status === "done" ? "answered" : st.meta === null ? "failed-early" : "failed",
              st.error?.message,
            );
          }
          void qc.invalidateQueries({ queryKey: ["api", "tutor.timeline"] });
          void qc.invalidateQueries({ queryKey: ["api", "tutor.notes"] });
          // Every turn is counted in this month's usage (reviews included); a review lands on its version.
          void qc.invalidateQueries({ queryKey: ["api", "tutor.usage"] });
          void qc.invalidateQueries({ queryKey: ["api", "tutor.status"] });
          if (turn.state.review)
            for (const name of ["capstones.get", "tutor.reviews", "album.track", "transcriptions.get"])
              void qc.invalidateQueries({ queryKey: ["api", name] });
        },
      }),
    [qc],
  );
}

export function useTutorBridge(): void {
  useTurnEffects();

  const health = useHealth();
  const data = health.data ?? null;
  const failed = health.isError;
  useEffect(() => {
    // A failed refresh still carries the previous healthy result. Queued asks and Retry must pause too.
    if (failed) setAvailability({ tutor: "unreachable", tutorBackend: null });
    else if (data) setAvailability(data);
  }, [data, failed]);

  const lenses = useLenses();
  const { degrees, solfege, noteNames } = lenses.shown;
  const lensReady = lenses.ready;
  useEffect(() => {
    setLensState(lensReady ? { degrees, solfege, noteNames } : null);
  }, [lensReady, degrees, solfege, noteNames]);

  const large = useIsLarge();
  const requests = useTutorContext((s) => s.openRequests);
  const seen = useRef(requests);
  useEffect(() => {
    if (requests === seen.current) return;
    seen.current = requests;
    if (useTutorContext.getState().practiceOwner) return;
    if (large) usePrefs.getState().set({ tutorOpen: true });
    else useShell.getState().setTutorDrawerOpen(true);
  }, [requests, large]);
}
