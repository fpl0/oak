import { create } from "zustand";
import { peekOak } from "../lib/oak.ts";
import { useTutorContext } from "../tutor/context.ts";
import { usePrefs } from "../ui/theme/prefs.ts";
import type { CaptureInput } from "./capture.ts";
import { recentErrors } from "./errors.ts";

export const FELT_OFF_KEYS = "Mod+Shift+O";

/** A copy of the subject as it is now; a shallow one if something in it cannot be cloned (the dialog must open). */
function snapshot<T>(value: T): T {
  try {
    return structuredClone(value);
  } catch {
    return value && typeof value === "object" ? ({ ...value } as T) : value;
  }
}
let captured: Omit<CaptureInput, "note"> | null = null;
export const feltOffContext = () => captured;

export const useFeltOff = create<{ open: boolean; setOpen(open: boolean): void }>((set, get) => ({
  open: false,
  setOpen(open) {
    if (open === get().open) return;
    // Capture synchronously, before the dialog takes focus or React renders a different page.
    if (open) {
      const editors = [...(peekOak()?.editors.values() ?? [])].filter(
        (editor) => !editor.disposed && editor.view.dom.isConnected,
      );
      const editor = editors.find((editor) => editor.view.hasFocus) ?? editors.at(-1);
      captured = {
        location: { pathname: window.location.pathname, search: window.location.search },
        pageTitle: document.title,
        subject: snapshot(useTutorContext.getState().subject),
        editorCode: editor?.getCode() ?? null,
        theme: document.documentElement.dataset.theme ?? usePrefs.getState().theme,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        errors: recentErrors(),
      };
    } else captured = null;
    set({ open });
  },
}));
