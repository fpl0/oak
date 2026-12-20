// Two synthetic parts of the same score. No course exercise, solution, progress or microphone input.
import type { SingEx, Trial } from "@oak/api";
import { DEFAULT_PROFILE } from "@oak/drills";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { type StepHost, StepHostContext } from "../../lesson/frame.tsx";
import { PartInput } from "../../lesson/inputs.tsx";
import { SingRenderer } from "../../lesson/sing.tsx";
import type { ExerciseRendererProps } from "../../lesson/types.ts";
import { graderHost } from "../../lib/grader-client.ts";

const key = { tonic: "C", mode: "major" };
const score = 'setcpm(30)\nmel: note("f4 a4").s("sine")\nbass: note("c3").s("sine")';
const host = {
  mode: "lesson",
  env: { key, ownerId: "QA", profile: DEFAULT_PROFILE, meter: "4/4", bpm: 120, unlocked: new Set() },
  step: { ui: { panels: { staff: false } } },
  lesson: { id: "QA" },
  exercise: { kind: "all", parts: [] },
  voice: { quiet: false },
  checking: false,
} as unknown as StepHost;
const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });

function Calls({ drawn, quietPitch }: { drawn: boolean; quietPitch: boolean }) {
  const [swapped, setSwapped] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setSwapped(!swapped)}>
        Swap lines
      </button>
      {["mel", "bass"].map((track, i) => {
        const ex = {
          id: `qa-${i}`,
          kind: "sing",
          mode: quietPitch ? "pitch" : "echo",
          prompt: "Echo the line.",
          cue: { context: "none", click: false, countInBars: 0, replays: -1 },
          key,
          stimulus: { src: "code", bars: 1, code: score, showCode: false, showStaff: false },
          target: { from: "stimulus", track: swapped ? (i === 0 ? "bass" : "mel") : track },
          showTrace: "live",
          fallback: quietPitch ? "identify" : "skip",
        } as SingEx;
        if (quietPitch) {
          if (i === 0) return null;
          const partHost = {
            ...host,
            voice: { ...host.voice, quiet: true },
            exercise: ex,
            step: { ...host.step, id: "qa", kind: "sing", title: "Pitch test" },
            index: 0,
            total: 1,
            setCheck() {},
            markDone() {},
            renderFooter: () => null,
          } as unknown as StepHost;
          return (
            <section key={ex.id} aria-label="Call 1">
              <StepHostContext.Provider value={partHost}>
                <SingRenderer {...({ exercise: ex } as ExerciseRendererProps)} />
              </StepHostContext.Provider>
            </section>
          );
        }
        const trial = drawn
          ? ({
              family: "fam.mel.echo",
              params: { singTargets: [{ midi: 60, on: 0, off: 1 }] },
              events: [],
            } as unknown as Trial)
          : null;
        const props = {
          ex,
          trial,
          value: [],
          onChange: () => {},
          wbId: ex.id,
          feedback: { state: "idle" } as const,
          disabled: false,
          onSubmit: () => {},
          runtime: { tapStart: null, plays: 0 },
          result: null,
          rung: 0 as const,
        };
        return (
          <section key={ex.id} aria-label={`Call ${i + 1}`}>
            <PartInput {...props} slot="stage" />
            <PartInput {...props} slot="answer" />
          </section>
        );
      })}
    </>
  );
}

export async function mount(scenario: string) {
  const grader = await graderHost();
  const original = grader.analyze.bind(grader);
  const flags = document.documentElement.dataset;
  flags.analyses = "0";
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  window.addEventListener("release-analysis", () => release?.(), { once: true });
  grader.analyze = async (code, opts, signal) => {
    if (code !== score) return original(code, opts, signal);
    const attempt = Number(flags.analyses) + 1;
    flags.analyses = String(attempt);
    await held;
    if (scenario === "partial") {
      if (attempt === 1) return original(score.replace('note("c3").s("sine")', 's("bd")'), opts, signal);
      if (attempt === 2) {
        await new Promise((resolve) => window.addEventListener("release-analysis", resolve, { once: true }));
        throw new Error("QA internal failure");
      }
    }
    if (attempt === 1) {
      if (scenario === "reject") throw new Error("QA internal failure");
      if (scenario === "failed" || scenario === "quiet-pitch") return original("note(", opts, signal);
      if (scenario === "empty") return original('setcpm(30)\nmel: note("~")', opts, signal);
    }
    return original(code, opts, signal);
  };
  const container = document.createElement("section");
  document.body.prepend(container);
  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <StepHostContext.Provider value={{ ...host, voice: { ...host.voice, quiet: scenario === "reject" } }}>
          <Calls drawn={scenario === "drawn"} quietPitch={scenario === "quiet-pitch"} />
        </StepHostContext.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
