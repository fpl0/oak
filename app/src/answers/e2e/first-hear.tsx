import type { SingEx } from "@oak/api";
import { DEFAULT_PROFILE } from "@oak/drills";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { type StepHost, StepHostContext } from "../../lesson/frame.tsx";
import { PartInput } from "../../lesson/inputs.tsx";
import { loadContent } from "../../lib/content.ts";
import { getOak } from "../../lib/oak.ts";

const key = { tonic: "C", mode: "major" };
const score = 'setcpm(30)\nmel: note("f4").s("piano").gain(.65)';
const ex = {
  id: "qa-1",
  kind: "sing",
  mode: "pitch",
  prompt: "Match the pitch.",
  cue: { context: "none", click: false, countInBars: 0, replays: -1 },
  key,
  stimulus: { src: "code", bars: 1, code: score, showCode: false, showStaff: false },
  target: { from: "stimulus", track: "mel" },
  showTrace: "live",
  fallback: "skip",
} as SingEx;
const host = {
  mode: "lesson",
  env: { key, ownerId: "QA", profile: DEFAULT_PROFILE, meter: "4/4", bpm: 120, unlocked: new Set() },
  step: { ui: { panels: { staff: false } } },
  lesson: { id: "QA" },
  exercise: ex,
  voice: { quiet: false },
  checking: false,
} as unknown as StepHost;
const client = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
const runtime = { tapStart: null, plays: 0 };

export async function playRoom() {
  const oak = await getOak();
  const content = await loadContent();
  const el = document.createElement("section");
  document.body.prepend(el);
  const ed = oak.createEditor(el, {
    id: "oak_room_",
    initialCode: 'setcpm(30)\nmel: note("a4").s("triangle").room(.6)',
    lessonCtx: { meter: "4/4", key: null, defaultBpm: 120, loopBars: 1 },
    lint: {
      profile: "studio",
      key: null,
      meter: "4/4",
      unlocked: new Set(content.toolbox.map((t) => t.id)),
      allowPreview: true,
    },
  });
  const result = await ed.play();
  if (!result.ok) throw Error("room play failed");
  await new Promise((resolve) => setTimeout(resolve, 400));
  const peak = oak.master.level().peak;
  ed.dispose();
  el.remove();
  return peak;
}
export async function mount() {
  const oak = await getOak();
  const container = document.createElement("section");
  document.body.prepend(container);
  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <StepHostContext.Provider value={host}>
          <PartInput
            ex={ex}
            trial={null}
            value={[]}
            onChange={() => {}}
            wbId="qa-1"
            feedback={{ state: "idle" }}
            disabled={false}
            onSubmit={() => {}}
            runtime={runtime}
            result={null}
            rung={0}
            slot="answer"
          />
        </StepHostContext.Provider>
      </QueryClientProvider>
    </StrictMode>,
  );
  const flags = document.documentElement.dataset;
  let peak = 0,
    skips = 0;
  oak.onLog((log) => {
    if (log.skippedSound || /skip|too long|late/.test(log.message)) flags.skipped = String(++skips);
  });
  setInterval(() => {
    peak = Math.max(peak, oak.master.level().peak);
    flags.heard = String(peak);
    flags.plays = String(runtime.plays);
  }, 15);
}
