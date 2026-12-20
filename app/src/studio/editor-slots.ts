// Oak 2.0 W1: the places in the sketch editor that W1 tools fill (a registry, so no task edits SketchEditor for
// another). Wired in stage B; SketchEditor renders each slot in its place, in this order. W3 widened the props
// (`lastRunCode`, `meter`, `keySpec`, `saveVersion`); W4 added `compareWith`.
import type { KeySpec, MeterId, SketchDetail, SketchDimension, SketchVersion } from "@oak/api";
import type { EditorHandle } from "@oak/strudel";
import type { ComponentType, RefObject } from "react";
import type { WorkbenchListening } from "../workbench/Workbench.tsx";
import { CommitGuard } from "./CommitGuard.tsx";
import { CardsPanel } from "./cards/CardsPanel.tsx";
import { CatalogLines } from "./catalog/CatalogLines.tsx";
import { ErasePassSlot } from "./ErasePassSlot.tsx";
import { FinishAnywaySlot } from "./FinishAnyway.tsx";
import { SoundsLikeButton } from "./habits/SoundsLikeButton.tsx";
import { MakeBlankButton } from "./MakeBlankButton.tsx";
import { MatchedVersionCompare } from "./MatchedVersionCompare.tsx";
import { SoundTools } from "./SoundTools.tsx";
import { TempoTry } from "./TempoTry.tsx";
import { TransformMenu } from "./variation/TransformMenu.tsx";
import { VariationPanel } from "./variation/VariationPanel.tsx";

export interface EditorSlotProps {
  /** Keep a variation in progress visible even when the learner switches back to Follow course. */
  offerVariation?: boolean;
  sketch: SketchDetail;
  version: SketchVersion;
  /** The editor's code as it is now (may be ahead of `version.code`). */
  liveCode: string;
  /** The code of the last Run that evaluated (Oak 2.0 W3), or `null` before the first. */
  lastRunCode: string | null;
  /** The label of the line the cursor is on (`lineAt`), or `null`. */
  cursorLabel: string | null;
  /** The workbench's meter and key as they are now (W3; the key is `null` when none is chosen). */
  meter: MeterId;
  loopBars?: number;
  liveBand?: SketchVersion["band"];
  /** A sibling starts from the parent's music including settings. Each recording
   * uses its own playback context even if the current version changed meter. */
  startVariation?(version: SketchVersion): void;
  versionPreview?(
    version: SketchVersion,
  ): ReturnType<typeof import("../session/sketch-preview.ts").previewOfSketch>;
  livePreview?(): ReturnType<typeof import("../session/sketch-preview.ts").previewOfSketch>;
  changedSinceSave?: boolean;
  keySpec: KeySpec | null;
  /** Jam is on: a slot shows no hint, tip or compare (PLAN §2, W1 fidelity rule 2). */
  jam: boolean;
  editor: EditorHandle | null;
  listeningRef?: RefObject<WorkbenchListening | null>;
  /** Writes code into the editor as one undoable change (the tutor's Apply path). */
  applyCode(code: string): void;
  /** Check the live performance and save it through the editor queue before linking it to the album or Shelf. */
  savePerformance(code: string, note: string): Promise<{ version: number } | { error: string }>;
  /**
   * Oak 2.0 W3: saves the live draft as a child of `parentVersion` (a sibling or the next generation), through the
   * editor's own save queue: one version, the editor's saved state updated, so the next Run of the same code saves
   * nothing more. `null` when the save failed (the editor shows the error).
   */
  saveVersion(extra: {
    parentVersion: number;
    generation: number;
    dimension: SketchDimension;
    note: string | null;
  }): Promise<SketchVersion | null>;
  /** Oak 2.0 W4: the version the history's Compare picked, or `null` (the matched version compare reads it). */
  compareWith: SketchVersion | null;
}

export type EditorSlotPlace = "header" | "toolbar" | "aside" | "ideas";

export interface EditorSlot {
  id: string;
  place: EditorSlotPlace;
  Component: ComponentType<EditorSlotProps>;
}

export const EDITOR_SLOTS: readonly EditorSlot[] = [
  { id: "make-blank", place: "header", Component: MakeBlankButton },
  { id: "sound-tools", place: "toolbar", Component: SoundTools },
  { id: "commit-guard", place: "aside", Component: CommitGuard },
  // Oak 2.0 W3 (PLAN S5, S6), wired in stage B.
  { id: "sounds-like", place: "ideas", Component: SoundsLikeButton },
  { id: "transforms", place: "toolbar", Component: TransformMenu },
  { id: "tempo-try", place: "toolbar", Component: TempoTry },
  { id: "variation", place: "aside", Component: VariationPanel },
  { id: "cards", place: "aside", Component: CardsPanel },
  { id: "catalog-lines", place: "aside", Component: CatalogLines },
  // Oak 2.0 W4 (PLAN F6, F3, F5), wired in stage B. The matched compare is Studio's only version compare.
  { id: "finish-anyway", place: "ideas", Component: FinishAnywaySlot },
  { id: "erase-pass", place: "aside", Component: ErasePassSlot },
  { id: "matched-compare", place: "aside", Component: MatchedVersionCompare },
];
