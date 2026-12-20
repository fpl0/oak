import type { QuickRecall } from "@oak/api";
import { GOVERNOR, QUICK_RECALL } from "@oak/srs";
import { useEffect, useRef, useState } from "react";
import { callApi } from "../lib/api.ts";
import type { ContentBundle } from "../lib/content-model.ts";
import { stopAllAudio } from "../lib/oak.ts";
import { Button } from "../ui/kit/Button.tsx";
import { Dialog } from "../ui/kit/Dialog.tsx";
import { FactSet, findFactCard } from "./FactSet.tsx";
import { useAfterSet } from "./use-drill-data.ts";

/** Check once on entry to Make. A card coming due while the learner writes
 * can wait for the next warm-up. Never interrupt playback or take focus. */
export function QuickRecallStrip({ sessionId, content }: { sessionId: string; content: ContentBundle }) {
  const [cards, setCards] = useState<QuickRecall["cards"]>([]);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const afterSet = useAfterSet();
  useEffect(() => {
    // While the modal is open Make is inert. Its opener disappears with the strip,
    // so return to the step heading only after React removes both.
    if (!done) return;
    const heading = returnTo.current;
    returnTo.current = null;
    if (heading?.isConnected && document.activeElement === document.body)
      heading.focus({ preventScroll: true });
  }, [done]);
  useEffect(() => {
    let live = true;
    void callApi("session.recall", { params: { id: sessionId } })
      .then(({ cards }) => {
        if (live) setCards(cards.filter((c) => findFactCard(content.decks, c.cardId) !== null));
      })
      .catch(() => {
        /* The lesson continues. Scheduled cards remain due. */
      });
    return () => {
      live = false;
    };
  }, [sessionId, content.decks]);
  if (!cards.length || done) return null;
  const n = cards.length;
  const seconds = Math.min(QUICK_RECALL.seconds, Math.ceil((n * GOVERNOR.factCardSec) / 10) * 10);
  const finish = () => {
    returnTo.current = trigger.current?.closest("section")?.querySelector<HTMLElement>("h2") ?? null;
    setOpen(false);
    setDone(true);
    afterSet();
  };
  return (
    <aside
      aria-label="Quick recall"
      data-testid="quick-recall"
      className="mt-3 rounded-card border border-border px-3 py-2"
    >
      <p className="text-sm">
        <strong>Quick recall</strong> · {n} {n === 1 ? "card" : "cards"} · about {seconds} s
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Button
          ref={trigger}
          size="sm"
          onClick={() => {
            stopAllAudio();
            setOpen(true);
          }}
        >
          Try from memory
        </Button>
        <Button size="sm" variant="link" onClick={finish}>
          Leave for later
        </Button>
      </div>
      <Dialog
        open={open}
        onClose={finish}
        title="Quick recall"
        description="Try these again from the warm-up. You can leave any unanswered cards for later."
      >
        <FactSet
          data={{ content }}
          cardIds={cards.map((c) => c.cardId)}
          sittingId={`recall_${sessionId}`}
          recalls={cards}
          lessonSession={sessionId}
          onDone={finish}
          doneLabel="Back to Make"
        />
      </Dialog>
    </aside>
  );
}
