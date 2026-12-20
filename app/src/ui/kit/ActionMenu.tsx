import { ChevronDown, Ellipsis } from "lucide-react";
import { type ReactNode, useId, useRef } from "react";
import { Button, IconButton } from "./Button.tsx";

/** A native top-layer menu. Anchor to the trigger and flip at the window edge. */
export function ActionMenu({
  label,
  compact,
  disabled,
  items,
}: {
  label: string;
  compact?: boolean;
  disabled?: boolean;
  items: readonly { label: string; icon: ReactNode; danger?: boolean; run(): void }[];
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const last = useRef(false);

  const pick = (run: () => void) => {
    menu.current?.hidePopover();
    trigger.current?.focus();
    run();
  };

  const anchor = `--oak-menu-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const triggerProps = {
    ref: trigger,
    disabled: !!disabled,
    "aria-haspopup": "menu" as const,
    popoverTarget: id,
    style: { anchorName: anchor },
    "aria-controls": id,
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      last.current = e.key === "ArrowUp";
      e.currentTarget.click();
    },
  };
  return (
    <>
      {compact ? (
        <IconButton
          {...triggerProps}
          label={label}
          tooltipAlign="end"
          icon={<Ellipsis aria-hidden className="size-5" />}
        />
      ) : (
        <Button {...triggerProps} variant="ghost" size="sm">
          {label}
          <ChevronDown aria-hidden className="size-3.5" />
        </Button>
      )}
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className="fixed inset-auto mx-0 my-1 w-56 max-w-[calc(100vw-1rem)] rounded-card border border-border bg-surface p-1 text-text shadow-overlay"
        style={{
          positionAnchor: anchor,
          top: "anchor(bottom)",
          right: "anchor(right)",
          positionTryFallbacks: "flip-inline, flip-block, flip-block flip-inline",
          positionVisibility: "anchors-visible",
        }}
        onToggle={(e) => {
          if (e.newState !== "open") return;
          const items = e.currentTarget.querySelectorAll("button");
          items[last.current ? items.length - 1 : 0]?.focus({ preventScroll: true });
          last.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "Tab") {
            e.currentTarget.hidePopover();
            trigger.current?.focus();
            return;
          }
          if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
          e.preventDefault();
          const items = Array.from(e.currentTarget.querySelectorAll("button"));
          const index = e.target instanceof HTMLButtonElement ? items.indexOf(e.target) : -1;
          const step = e.key === "ArrowDown" ? 1 : -1;
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? items.length - 1
                : (index + step + items.length) % items.length;
          items[next]?.focus();
        }}
      >
        {items.map((item) => (
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            key={item.label}
            className={`flex w-full items-center gap-2.5 rounded-control px-3 py-2.5 text-left text-sm hover:bg-surface-2 focus-visible:bg-lane-in ${item.danger ? "text-danger" : ""}`}
            onClick={() => pick(item.run)}
          >
            {item.icon} {item.label}
          </button>
        ))}
      </div>
    </>
  );
}
