import { lazy, Suspense, useState } from "react";
import { Button } from "../../ui/kit/Button.tsx";
import { Drawer } from "../../ui/kit/Dialog.tsx";

const FollowLine = lazy(() => import("./FollowLine.tsx"));
export function MelodyLink({ onClose, warmup = false }: { onClose?: () => void; warmup?: boolean }) {
  const [open, show] = useState(false);
  return (
    <>
      <Button size="sm" variant="link" onClick={() => show(true)}>
        {warmup ? "Warm up with two notes" : "Follow a melody"}
      </Button>
      {open && (
        <Drawer
          open
          title="Follow a melody"
          width={560}
          onClose={() => {
            show(false);
            onClose?.();
          }}
        >
          <Suspense fallback={<p className="p-5">Loading music…</p>}>
            <FollowLine warmup={warmup} />
          </Suspense>
        </Drawer>
      )}
    </>
  );
}
