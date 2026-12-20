import { create } from "zustand";
import { focusTutor, type TutorSubject, useTutorContext } from "./context.ts";

// Nothing typed into the composer is persisted or attached to a request automatically.
// One lesson thread spans multiple steps. An unfinished question or an Up-arrow recall
// belongs to the step where it was written, even when the drawer unmounts and reopens.
export function draftKey(s: TutorSubject): string {
  return JSON.stringify([s.thread.subjectKind, s.thread.subjectId, s.lessonId, s.stepId, s.albumVersion]);
}

interface Draft {
  readonly text: string;
  readonly last: string;
}

const empty: Draft = { text: "", last: "" };
const useDrafts = create<{ entries: ReadonlyMap<string, Draft> }>(() => ({ entries: new Map() }));

function update(key: string, value: (previous: Draft) => Draft): void {
  useDrafts.setState((state) => {
    const next = value(state.entries.get(key) ?? empty);
    const entries = new Map(state.entries);
    entries.delete(key);
    if (next.text || next.last) entries.set(key, next);
    if (entries.size > 32) entries.delete(entries.keys().next().value as string);
    return { entries };
  });
}

/** Leave the question in this activity's composer. The learner chooses what to share and when to send. */
export function prepareQuestion(question: string): boolean {
  const { subject, availability } = useTutorContext.getState();
  if (!subject?.tutorOpen || availability === "off" || !question.trim()) return false;
  appendQuestion(subject, question);
  focusTutor();
  return true;
}

/** Practice in a standalone drawer has no tutor subject of its own.
 * Use General only when there is no lesson, project or checkpoint open. */
export function preparePracticeQuestion(owner: string, question: string) {
  const { subject, availability, queue } = useTutorContext.getState();
  if (subject || availability !== "ready" || !question.trim() || queue.length) return false;
  // An unrelated unsent General question stays in its own composer. A
  // learner returning from their line gets their wording exactly as left.
  update(`practice:${owner}`, (prev) => (prev.text.trim() ? prev : { ...prev, text: question }));
  useTutorContext.setState({ practiceOwner: owner });
  focusTutor();
  return true;
}

export function closePracticeQuestion(owner: string) {
  if (useTutorContext.getState().practiceOwner === owner) useTutorContext.setState({ practiceOwner: null });
}

function appendQuestion(subject: TutorSubject, question: string) {
  update(draftKey(subject), (prev) => ({
    ...prev,
    text: prev.text.split("\n").some((line) => line.trim() === question.trim())
      ? prev.text
      : prev.text.trim()
        ? `${prev.text.trimEnd()}\n${question}`
        : question,
  }));
}

export function useTutorDraft(s: TutorSubject) {
  const practice = useTutorContext((state) => state.practiceOwner);
  const key = practice && s.thread.subjectKind === "general" ? `practice:${practice}` : draftKey(s);
  const draft = useDrafts((state) => state.entries.get(key) ?? empty);
  return {
    ...draft,
    edit(text: string | ((previous: string) => string)) {
      update(key, (prev) => ({ ...prev, text: typeof text === "string" ? text : text(prev.text) }));
    },
    sent(text: string) {
      update(key, () => ({ text: "", last: text }));
    },
  };
}
