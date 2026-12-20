import type { Session } from "@oak/api";
import { useBootstrap, useSessionDay } from "../lib/queries.ts";
import { ownOpenSession } from "../lib/tab-session.ts";
import { useSession } from "../session/store.ts";
import { Button } from "../ui/kit/Button.tsx";
import { toast } from "../ui/kit/Toast.tsx";
import { useStartCapstoneSession } from "./queries.ts";
import type { SessionView } from "./sessions.ts";

/** After a hand-in, continuing in the open editor is optional. Start a new
 * session only on request, preserving the existing draft and all earlier takes. */
export function ContinueProject({ current, total }: { current: SessionView; total: number }) {
  const day = useSessionDay();
  const boot = useBootstrap();
  const runner = useSession((s) => s.session);
  const start = useStartCapstoneSession();
  const targetMinutes = boot.data?.profile.targetMinutes;
  if (
    !targetMinutes ||
    !day.data ||
    runner ||
    ownOpenSession(day.data) ||
    current.status === "done" ||
    current.status === "locked"
  )
    return null;
  const begin = async () => {
    try {
      const session = await start.mutateAsync({
        body: {
          kind: "capstone",
          directCapstone: true,
          mapItemId: current.id as Session["mapItemId"],
          targetMinutes,
        },
      });
      if (session.mapItemId !== current.id) {
        toast.error("Another session is open", "Go to Today to resume it.");
        return;
      }
      toast.success(`Session ${current.index + 1} of ${total} started`, current.title);
    } catch (e) {
      toast.error("Couldn’t start the session", e instanceof Error ? e.message : undefined);
    }
  };
  return (
    <div className="mt-2 flex flex-col items-start gap-1">
      <Button size="sm" loading={start.isPending} onClick={() => void begin()} data-testid="continue-project">
        Start session {current.index + 1} of {total}
      </Button>
      <p className="text-xs text-text-3">
        Track your time and resume from Today, or keep working here at your own pace.
      </p>
    </div>
  );
}
