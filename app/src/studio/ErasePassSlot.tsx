import { ErasePassControl } from "../listen/ErasePass.tsx";
import type { EditorSlotProps } from "./editor-slots.ts";

/** Jam hides Studio prompts. Unmounting the comparison also restores the learner's mix. */
export function ErasePassSlot({ liveCode, jam, editor, applyCode, version, listeningRef }: EditorSlotProps) {
  if (jam) return null;
  return (
    <ErasePassControl
      code={liveCode}
      editor={() => editor}
      applyCode={applyCode}
      listeningRef={listeningRef}
      bars={version.analysis?.bars ?? null}
    />
  );
}
