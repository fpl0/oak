// The response an answer widget's value becomes in a lesson or checkpoint step (pure: no React, no worker). Most
// kinds are the answers area's own `responseOf`; the lesson host adds what depends on the exercise kind.
import { type AttemptResponse, AttemptResponseSchema } from "@oak/api";
import { formMapOf } from "../answers/form-map.ts";
import { gridSteps, responseOf } from "../answers/response.ts";
import type { AnswerSpec, AnswerValue } from "../answers/types.ts";

/** The bar picked on the bar buttons as the answer to a question: `{ answer: { number } }`. */
export function barAnswer(bars: readonly number[]): AttemptResponse {
  const last = bars.at(-1);
  return last === undefined ? { skipped: true } : { answer: { number: last } };
}

/**
 * A widget's value as the step sends it. "Which bar?" asked as a question (an identify or a fact: U09.L01 S6,
 * U09.L05 S6, U11.L08 S5) is graded as `answer.number`; the widget's own `click` stays the error hunt's bar click.
 */
export function answerResponse(exerciseKind: string, spec: AnswerSpec, value: AnswerValue): AttemptResponse {
  if (spec.ui === "bar-buttons" && exerciseKind !== "error-hunt") return barAnswer(value as number[]);
  return responseOf(spec, value);
}

/** Multipart records contain individually typed responses on the wire. */
export function savedPart(response: AttemptResponse | undefined, index: number): AttemptResponse | undefined {
  if (!response || !("parts" in response)) return;
  return AttemptResponseSchema.safeParse(response.parts[index]).data;
}

/**
 * Put the learner's own saved picks back in the controls on a checkpoint revisit.
 * A replay cannot supply a new performance, so a voice or tap retry always starts empty.
 */
export function savedInput(spec: AnswerSpec | null, response: AttemptResponse): AnswerValue | null {
  if ("code" in response) return response.code;
  if ("staff" in response) return response.staff;
  if ("order" in response) return response.order;
  if ("blanks" in response) return response.blanks;
  if ("click" in response) return spec?.ui === "bar-buttons" ? [Number(response.click)] : response.click;
  if (!("answer" in response) || !spec) return null;
  const a = response.answer;
  switch (spec.ui) {
    case "choice":
    case "same-different":
    case "slot-choice":
      return a.choice ?? null;
    case "degree-pad":
      return a.degrees ?? null;
    case "quality-pad":
      return a.qualities ?? null;
    case "rn-palette":
      return a.rn ?? null;
    case "text":
    case "staff-input":
      return a.text?.join(" ") ?? null;
    case "number":
    case "slider":
      return a.number ?? null;
    case "keyboard":
      return a.midi ?? null;
    case "bar-buttons":
      return typeof a.number === "number" ? [a.number] : null;
    case "bar-grid":
      return a.rn ?? a.text ?? null;
    case "scale-builder":
      return a.midi ?? a.degrees ?? null;
    case "euclid":
      return a.euclid ?? null;
    case "grouping":
      return a.grouping ?? null;
    case "form":
      if (!a.sections) return null;
      return spec.input === "map" && a.bars ? formMapOf(a.sections, a.bars) : a.sections;
    case "grid": {
      if (!a.choice) return null;
      const selected = new Set(a.choice);
      return spec.rows.map((row) =>
        Array.from({ length: gridSteps(spec) }, (_, i) =>
          selected.has(spec.rows.length === 1 ? String(i) : `${row}:${i}`),
        ),
      );
    }
    default:
      return null;
  }
}
