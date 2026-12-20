// Standalone lesson controls with invented prompts and no grading, progress or learner information.
import "../../styles/app.css";
import type { IdentifyEx, RunInvestigateEx } from "@oak/content-kit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { type StepHost, StepHostContext, StepLayout } from "../../lesson/frame.tsx";
import { answeredQuestions, type InputRuntime, initialInput, PartInput } from "../../lesson/inputs.tsx";
import { NEUTRAL_PROFILE } from "../env.tsx";

const kind = location.search.slice(1);
const stimulus = { src: "code", code: 'note("f4 a4").s("sine")', bars: 1, showCode: false };
const options = [
  { id: "softer", label: "Softer" },
  { id: "louder", label: "Louder" },
  { id: "same", label: "Same volume" },
];
const prompts = ["How did the **volume** change?", "How does the final sound compare?"];
const investigate = {
  id: "qa-investigate",
  kind: "run-investigate",
  prompt: "Change the setting and listen.",
  code: { starter: stimulus.code },
  questions: prompts.slice(0, kind === "many" ? 2 : 1).map((prompt) => ({ q: "choice", prompt, options })),
} as RunInvestigateEx;
const ear = {
  id: "qa-ear",
  kind: "identify",
  prompt:
    kind === "compare"
      ? "How did the rhythm change?"
      : kind === "filters"
        ? "What changed in bar 2?"
        : "Pick the changes you hear.",
  stimulus,
  cue: { context: "none", click: false, countInBars: 0, replays: -1 },
  answer:
    kind === "filters"
      ? {
          ui: "choice",
          options: [
            { id: "brighter", label: "Brighter (filter opened)" },
            { id: "darker", label: "Darker (filter closed)" },
          ],
        }
      : kind === "compare"
        ? {
            ui: "choice",
            options: [
              { id: "busier", label: "Busier" },
              { id: "sparser", label: "Sparser" },
            ],
          }
        : { ui: "choice", multi: true, options },
} as IdentifyEx;
const exercise = kind === "many" || kind === "single" ? investigate : ear;
const host = {
  mode: "lesson",
  step: {
    id: "example",
    title: "A listening question",
    kind: exercise.kind === "identify" ? "ear" : "investigate",
    ui: { panels: {} },
  },
  exercise,
  lesson: { id: "QA" },
  env: { key: null, ownerId: "QA", profile: NEUTRAL_PROFILE, meter: "4/4", bpm: 115, unlocked: new Set() },
  voice: { quiet: false },
  index: 0,
  total: 1,
  rung: 0,
  result: null,
  renderFooter: () => null,
} as unknown as StepHost;

function Example() {
  const [value, setValue] = useState(() => initialInput(exercise));
  const [submitted, setSubmitted] = useState(0);
  const runtime = useRef<InputRuntime>({ tapStart: null, plays: 0 });
  const questions = exercise.kind === "run-investigate" ? answeredQuestions(exercise, value) : undefined;
  return (
    <StepLayout
      questions={questions}
      stage={questions ? <textarea aria-label="Code" defaultValue={stimulus.code} /> : undefined}
      answer={
        <>
          <PartInput
            ex={exercise}
            trial={null}
            value={value}
            onChange={setValue}
            wbId={exercise.id}
            feedback={{ state: "idle" }}
            disabled={false}
            onSubmit={() => setSubmitted((s) => s + 1)}
            slot="answer"
            runtime={runtime.current}
            result={null}
            rung={0}
          />
          <output data-testid="checks">{submitted}</output>
          <output data-testid="choice" hidden>
            {JSON.stringify(value)}
          </output>
        </>
      }
    />
  );
}

const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
createRoot(document.getElementById("root") as HTMLElement).render(
  <QueryClientProvider client={client}>
    <StepHostContext.Provider value={host}>
      <Example />
    </StepHostContext.Provider>
  </QueryClientProvider>,
);
