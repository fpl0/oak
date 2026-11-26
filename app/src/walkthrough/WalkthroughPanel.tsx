import type { WalkthroughStatus } from "@oak/api";
import type { WalkthroughDef } from "@oak/content-kit";
import { Link, useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import { syllabus } from "../../../content/syllabus.ts";
import { walkthroughAccess } from "../../../content/walkthroughs/derive.ts";
import { useApiMutation } from "../lib/queries.ts";
import { Button, IconButton } from "../ui/kit/Button.tsx";

const titles = new Map(syllabus.units.flatMap((u) => u.lessons.map((l) => [l.id, l.title] as const)));

export function WalkthroughPanel({
  def,
  status,
  unlocked,
  completedLessons,
  onClose,
}: {
  def: WalkthroughDef;
  status: WalkthroughStatus;
  unlocked: ReadonlySet<string>;
  completedLessons: ReadonlySet<string>;
  onClose: () => void;
}) {
  const access = walkthroughAccess(def, unlocked, completedLessons);
  const start = useApiMutation("walkthroughs.start", ["walkthroughs.list", "sketches.list"]);
  const navigate = useNavigate();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [def.id]);
  const reason = !access.open
    ? "This walkthrough opens when its tools are unlocked through the lessons."
    : !status.fetched
      ? "The local files are not ready yet."
      : null;
  const open = async () => {
    if (reason || start.isPending) return;
    if (!status.progress) {
      try {
        await start.mutateAsync({ params: { id: def.id } });
      } catch {
        return;
      }
    }
    await navigate({ to: `/walkthrough/${def.id}` });
  };
  return (
    <aside
      aria-labelledby="walkthrough-panel-title"
      className="flex h-full flex-col border-l border-border bg-surface shadow-overlay"
      data-testid="walkthrough-panel"
    >
      <div className="flex items-start gap-2 border-b border-border px-4 pt-4 pb-3">
        <div className="min-w-0 flex-1">
          <h2
            id="walkthrough-panel-title"
            ref={heading}
            tabIndex={-1}
            className="text-h3 leading-snug outline-none"
          >
            {def.title}
          </h2>
          <p className="mt-1 text-sm text-text-2">by {def.creator}</p>
          <a href={def.url} target="_blank" rel="noreferrer" className="text-sm text-accent underline">
            Watch on YouTube
          </a>
        </div>
        <IconButton
          label="Close panel"
          shortcut="Esc"
          onClick={onClose}
          icon={<X aria-hidden className="size-4" />}
        />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        {access.knowFirst.length > 0 && (
          <section aria-label="Know first">
            <p className="font-medium">Know first:</p>
            <ul className="mt-2 space-y-2">
              {access.knowFirst.map((id) => (
                <li key={id}>
                  <Link to="/learn/$lessonId" params={{ lessonId: id }} className="text-accent underline">
                    {titles.get(id)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="space-y-2 break-words">
          {status.fetched ? (
            <p>Files: ready</p>
          ) : (
            <>
              {status.missing.map((path) => (
                <p key={`missing:${path}`}>Not on this computer yet: {path}</p>
              ))}
              {status.corrupt.map((path) => (
                <p key={`corrupt:${path}`}>Changed since it was downloaded: {path}</p>
              ))}
              <p>
                Run <code>bun run walkthrough:fetch {def.id}</code> to get them again.
              </p>
            </>
          )}
        </div>
      </div>
      <div className="space-y-2 border-t border-border p-4">
        {reason && (
          <p id="walkthrough-action-reason" className="text-sm text-text-2">
            {reason}
          </p>
        )}
        {start.isError && (
          <p role="alert" className="text-sm text-text-2">
            The walkthrough did not start. Try again.
          </p>
        )}
        <Button
          variant="primary"
          loading={start.isPending}
          data-testid="walkthrough-action"
          className="w-full"
          disabled={reason !== null || start.isPending}
          aria-describedby={reason ? "walkthrough-action-reason" : undefined}
          onClick={() => void open()}
        >
          {status.progress ? "Continue" : "Start"}
        </Button>
      </div>
    </aside>
  );
}
