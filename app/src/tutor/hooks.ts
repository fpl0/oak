import { create } from "zustand";
import { useContent } from "../lib/content.ts";
import { useTermsIntroduced, useUnlocks } from "../lib/queries.ts";
import {
  GENERAL_SUBJECT,
  sameThread,
  subjectKey,
  subjectSections,
  type TutorSubject,
  useTutorContext,
} from "./context.ts";
import { chordMapFromCode, keyPlanFromCode } from "./harmony-chips.ts";
import type { TokenContext } from "./music-tokens.ts";

const EMPTY: TokenContext = { terms: [], introduced: null, tools: [], unlocked: null };

/**
 * What the chips of tutor text need: the glossary and tools, what the learner has met, and — Wave 3 — the key of
 * the subject on screen (degrees and numerals sound in it) and the labels the learner sees (a lesson step's own,
 * else the lenses).
 */
export function useTokenContext(): TokenContext {
  const content = useContent();
  const terms = useTermsIntroduced();
  const unlocks = useUnlocks();
  const subject = useShownSubject();
  const lenses = useTutorContext((s) => s.lenses);
  if (!content.data) return EMPTY;
  const labels = subject.labels ?? lenses;
  const key = subjectKey(subject);
  const sections = subjectSections(subject);
  // Wave 4: where chords sound, so chord and numeral chips light their bars. The surface's own analysis wins.
  const harmony =
    subject.harmony ??
    chordMapFromCode(
      subject.code ?? (subject.answer?.kind === "transcription" ? subject.answer.code : null),
      key,
    );
  // Wave 6: the key plan of a piece that changes key, so key and mode chips light their bars and numerals are read
  // in the key of their bar. The surface's own analysis wins; else a patterned `.scale()` in the code.
  const keyPlan = subject.keyPlan ?? keyPlanFromCode(subject.code ?? null);
  return {
    terms: content.data.terms,
    tools: content.data.toolbox,
    introduced: terms.data ? new Set(terms.data.items.map((t) => t.termId as string)) : null,
    unlocked: unlocks.data ? new Set(unlocks.data.items.map((u) => u.itemId as string)) : null,
    key,
    ...(labels ? { labels: { degrees: labels.degrees, solfege: labels.solfege } } : {}),
    ...(harmony.length > 0 ? { harmony } : {}),
    // Wave 5: section names in tutor text select the section in the form view.
    ...(sections.length > 0 ? { sections, pickup: subject.pickup === true } : {}),
    ...(keyPlan.length > 1 ? { keyPlan } : {}),
    // Wave 7: the Workbench's track lenses, so voicing, tension, clave and register chips light their bars.
    ...(subject.track ? { track: subject.track } : {}),
  };
}

export { useThemeName } from "../ui/theme/use-theme-name.ts";

/**
 * Which thread the panel shows: the current surface's subject, General (the learner pinned it), or the subject of
 * an ask that carries its own (a listening note asked from the Coda, a review). A new page's subject resets it.
 */
export interface PanelView {
  general: boolean;
  override: TutorSubject | null;
}
export const usePanelView = create<PanelView>(() => ({ general: false, override: null }));

useTutorContext.subscribe((s, prev) => {
  if (s.practiceOwner && s.practiceOwner !== prev.practiceOwner) {
    usePanelView.setState({ general: true, override: null });
    return;
  }
  if (s.focusRequests !== prev.focusRequests && s.subject) {
    usePanelView.setState({ general: false, override: null });
    return;
  }
  const a = s.subject?.thread;
  const b = prev.subject?.thread;
  if (a?.subjectKind === b?.subjectKind && a?.subjectId === b?.subjectId) return;
  if (a) usePanelView.setState({ general: false, override: null });
});

export function shownSubject(subject: TutorSubject | null, view: PanelView): TutorSubject {
  if (subject && !subject.tutorOpen) return subject;
  if (view.general) return GENERAL_SUBJECT;
  if (view.override && !(subject && sameThread(subject.thread, view.override.thread))) return view.override;
  return subject ?? GENERAL_SUBJECT;
}

export function useShownSubject(): TutorSubject {
  const subject = useTutorContext((s) => s.subject);
  const view = usePanelView();
  return shownSubject(subject, view);
}
