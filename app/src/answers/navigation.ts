import { createContext, type KeyboardEvent } from "react";

/** A host can offer a focused heading or listening button as the first place to try an answer key.
 * Register every frame, including text inputs, so two questions are never mistaken for one. */
export type StartAnswer = (event: KeyboardEvent<HTMLElement>) => void;

export const AnswerNavigation = createContext<{
  starts: Set<StartAnswer>;
  startAnswer?: StartAnswer;
  next: { number: number; focus(): void } | null;
} | null>(null);

/** The current question, so its shortcut hint never tells learners to jump to themselves. */
export const QuestionNumber = createContext<number | null>(null);
