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
export type FeltOffContext = Omit<CaptureInput, "note">;

/** What the page held when the dialog opened (captured synchronously, before the dialog takes focus). */
function captureNow(): FeltOffContext {
  const editors = [...(peekOak()?.editors.values() ?? [])].filter(
    (editor) => !editor.disposed && editor.view.dom.isConnected,
  );
  const editor = editors.find((editor) => editor.view.hasFocus) ?? editors.at(-1);
  return {
    location: { pathname: window.location.pathname, search: window.location.search },
    pageTitle: document.title,
    subject: snapshot(useTutorContext.getState().subject),
    editorCode: editor?.getCode() ?? null,
    theme: document.documentElement.dataset.theme ?? usePrefs.getState().theme,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    errors: recentErrors(),
  };
}

/**
 * The context lives in the store's state, read through the hook: a plain getter called during render is memoised by
 * the React Compiler, which kept the dialog on the first (empty) context.
 */
export const useFeltOff = create<{
  open: boolean;
  context: FeltOffContext | null;
  setOpen(open: boolean): void;
}>((set, get) => ({
  open: false,
  context: null,
  setOpen(open) {
    if (open === get().open) return;
    set(open ? { open, context: captureNow() } : { open, context: null });
  },
}));

/** The context of the open dialog, outside React (tests). */
export const feltOffContext = (): FeltOffContext | null => useFeltOff.getState().context;
