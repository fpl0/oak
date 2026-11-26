// The map's shared pieces (ux §5.2, contracts §4): the props and commands the illustrated map takes
// (`illustrated/IllustratedOakMap.tsx`) and the width of its side panel.
import type { SkillState } from "@oak/api";
import type { NextPath } from "./guide.ts";
import type { MapLayout } from "./layout.ts";

export const PANEL_WIDTH = 336;

export interface MapCommand {
  kind: "zoom-in" | "zoom-out" | "fit" | "fit-width" | "focus";
  id?: string;
  /** Changes on every request so the same command can be sent twice. */
  seq: number;
}

export interface OakMapProps {
  layout: MapLayout;
  states: ReadonlyMap<string, SkillState>;
  next: NextPath;
  showNext: boolean;
  selectedId: string | null;
  panelOpen: boolean;
  onSelect: (id: string) => void;
  onClose: () => void;
  command: MapCommand | null;
  unitProgress: ReadonlyMap<string, { done: number; total: number; current: boolean }>;
  /** Starting tab stop: the first "what's next" leaf, else the first leaf. */
  initialId: string | null;
  /**
   * Wave 6: unit rows of an advanced track whose gate is met (`J1` → "Jazz Harmony" and its honest note). The row
   * reads "open" where a core row reads its lesson count; a track never shows a count of what is missing.
   */
  openUnits?: ReadonlyMap<string, { title: string; note: string }>;
}
