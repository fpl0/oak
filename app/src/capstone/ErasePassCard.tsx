import { ErasePassControl } from "../listen/ErasePass.tsx";
import type { CapstoneSlotProps } from "./workspace-slots.ts";

export function ErasePassCard({ liveCode, editor, applyCode, bars, listeningRef }: CapstoneSlotProps) {
  return (
    <ErasePassControl
      code={liveCode}
      editor={editor}
      applyCode={applyCode}
      listeningRef={listeningRef}
      bars={bars}
    />
  );
}
