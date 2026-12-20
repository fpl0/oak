// The grooves and label rotate together under a stationary reflection. The sleeve carries the meaning.
import { clsx } from "clsx";
import type { ReactNode } from "react";

export function Vinyl({ spinning, label }: { spinning: boolean; label: ReactNode }) {
  return (
    <div aria-hidden className="oak-vinyl absolute top-[3%] right-0 aspect-square w-[64%] rounded-full">
      <div className={clsx("oak-vinyl-grooves size-full rounded-full", spinning && "oak-vinyl-spin")}>
        <div className="oak-vinyl-label absolute inset-[33%] overflow-hidden rounded-full">{label}</div>
      </div>
    </div>
  );
}
