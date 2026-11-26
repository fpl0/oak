import { MessageSquare } from "lucide-react";
import { IS_MAC } from "../ui/keys/KeymapProvider.tsx";
import { formatKeys } from "../ui/keys/keymap.ts";
import { IconButton } from "../ui/kit/Button.tsx";
import { FELT_OFF_KEYS, useFeltOff } from "./store.ts";

export function FeltOffButton() {
  return (
    <IconButton
      label={`Felt off? Save a note (${formatKeys(FELT_OFF_KEYS, IS_MAC)})`}
      icon={<MessageSquare aria-hidden className="size-4" />}
      onClick={() => useFeltOff.getState().setOpen(true)}
    />
  );
}
