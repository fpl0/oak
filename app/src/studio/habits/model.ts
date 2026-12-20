// Oak 2.0 W3 (PLAN §4 S6): the habits mirror. The server reads the learner's own sketches (`habits.get`, X16) and
// says, in plain sentences, what several of them share; Oak's starting lines and defaults are left out. "Not this
// time" turns one habit into an avoidance card on the sketch open now (`habit.<habit id>`, shown by the cards panel
// through `deck.habitCard`). Plain words only: no counts as goals, no charts. Pure: tested in model.test.ts.
import type { Sketch } from "@oak/api";
import { type DrawnCard, withCard } from "../cards/model.ts";

/** The drawn-card id of a habit's "Not this time" card. */
export const habitCardId = (habitId: string): string => `habit.${habitId}`;

/** The sketch's cards with the habit's avoidance card appended (drawn at `at`); unchanged when it is already there. */
export function notThisTime(cards: Sketch["cards"], habitId: string, at: string): DrawnCard[] {
  return withCard(cards, habitCardId(habitId), at);
}

/** Every string of the Habits tab and "Sounds like something you made before?" (descriptive: model.test.ts). */
export const HABIT_WORDS = {
  tab: "Habits",
  intro: "Oak looks for patterns in your free sketches and leaves out its own starting parts and defaults.",
  empty:
    "A pattern appears when it turns up in at least three sketches and at least half the sketches Oak can read.",
  listen: "Open a pattern to compare two sketches.",
  compare: "What do you hear in both? Which detail would you keep while changing something else?",
  soundsLike: "Sounds like something you made before?",
  sameAsk: "What sounds the same as before?",
  reveal: "Show what Oak reads across your sketches",
  soundsLikeIntro:
    "Which detail would you keep? For one you’d like to change, “Not this time” adds a card to this sketch.",
  notThisTime: "Not this time",
  onThisSketch: "On this sketch as a card",
  close: "Close",
  loadFailed: "Oak could not read your habits just now.",
  notYet: "The habits mirror arrives with this update.",
} as const;

/** The book's five categories (Avoidance List, p. 20), in this order; each is a prompt button. */
export const HABIT_CATEGORIES = ["Sound", "Harmony", "Melody", "Rhythm", "Form"] as const;

/** Appends a category prompt on its own line, preserving what the learner wrote. */
export function withCategory(text: string, category: (typeof HABIT_CATEGORIES)[number]): string {
  return `${text}${text !== "" && !text.endsWith("\n") ? "\n" : ""}${category}: `;
}
