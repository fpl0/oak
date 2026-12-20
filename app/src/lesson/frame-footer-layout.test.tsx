import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { StepHost } from "./frame.tsx";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

mock.module(
  `${new URL("../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({ toolbox: [] }),
  useContent: () => ({ data: null }),
}));
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => ({}),
  analyzeCode: async () => ({}),
  gradeInBrowser: async () => ({}),
  lintInBrowser: async () => ({ ok: true, locked: [], diagnostics: [] }),
  disposeGraderHost: async () => {},
}));

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { StepHostContext, StepLayout } = await import("./frame.tsx");
const { StepFooter } = await import("./StepFooter.tsx");
const { visualStageKind } = await import("./renderers.tsx");
const { hasSingVisualStage } = await import("./sing.tsx");
const { KeymapProvider } = await import("../ui/keys/KeymapProvider.tsx");

const container = document.createElement("div");
document.body.append(container);
const root = createRoot(container);

afterEach(async () => {
  await act(() => root.render(null));
});
afterAll(async () => {
  await act(() => root.unmount());
  container.remove();
  await GlobalRegistrator.unregister();
});

test("StepLayout constrains desktop grid/footer height and adds bottom scroll breathing room", async () => {
  const host = {
    mode: "lesson",
    step: { id: "S2", kind: "ear", title: "Hear the phrase", graded: true },
    index: 1,
    total: 6,
    env: { meter: "4/4" },
    voice: { quiet: false },
    renderFooter: (actions) => (
      <StepFooter
        step={{ id: "S2", kind: "ear", title: "Hear the phrase", graded: true } as never}
        exercise={undefined}
        ladder={
          [
            { text: "Listen to the first beat." },
            { text: "Count to four." },
            { text: "Start on 1." },
          ] as never
        }
        rung={3}
        revealAvailable={false}
        attempts={2}
        failed={true}
        passed={false}
        busy={false}
        hintBusy={false}
        notice="Try again after listening once more."
        canContinue={false}
        continueLabel="Continue"
        actions={actions}
        resultKey={null}
        onRetry={null}
        focusOnResult={false}
        line={null}
        reasonId="reason-S2"
        onHint={() => {}}
        onContinue={() => {}}
        onAsk={() => {}}
        onNudge={null}
        onReport={() => {}}
        onNewSeries={() => {}}
        onWrapUp={() => {}}
        onDismissNotice={() => {}}
        tutorAvailable={false}
      />
    ),
  } as unknown as StepHost;

  await act(() =>
    root.render(
      <KeymapProvider>
        <StepHostContext value={host}>
          <StepLayout
            answer={<button type="button">Answer control</button>}
            actions={
              <button type="button" data-testid="check">
                Check
              </button>
            }
            stage={<div>Stage</div>}
          />
        </StepHostContext>
      </KeymapProvider>,
    ),
  );

  const step = container.querySelector<HTMLElement>('[data-testid="lesson-step"]');
  expect(step).not.toBeNull();
  expect(step?.className).toContain("min-[760px]:overflow-hidden");
  expect(step?.className).toContain("min-[760px]:grid-rows-[minmax(0,1fr)_fit-content(42%)]");

  const scroller = container.querySelector<HTMLElement>('section[data-keyscope="lesson-prompt"] > div');
  expect(scroller).not.toBeNull();
  expect(scroller?.className).toContain("pb-10");
  expect(scroller?.className).toContain("scroll-pb-10");

  const footer = container.querySelector<HTMLElement>('[data-testid="step-footer"]');
  expect(footer).not.toBeNull();
  expect(footer?.className).toContain("min-h-0");
  expect(footer?.className).toContain("min-[760px]:max-h-full");
  expect(footer?.className).not.toContain("min-[760px]:overflow-y-auto");
  expect(footer?.className).toContain("py-2");

  const utilities = footer?.querySelector<HTMLElement>('[data-testid="footer-utilities"]');
  expect(utilities).not.toBeNull();
  expect(utilities?.querySelector('[data-testid="new-series"]')?.className).toContain("text-xs");
  expect(utilities?.querySelector('[data-testid="report-problem"]')?.className).toContain("text-xs");
  expect(utilities?.querySelector('[data-testid="wrap-up"]')?.className).toContain("text-xs");

  const continueNote = footer?.querySelector<HTMLElement>('[data-testid="continue-note"]');
  expect(continueNote?.parentElement?.className).toContain("text-xs");

  const hints = footer?.querySelector<HTMLElement>('[data-testid="hint-texts"]');
  const actions = footer?.querySelector<HTMLElement>('[data-testid="step-actions"]');
  expect(hints).not.toBeNull();
  expect(actions).not.toBeNull();
  // Upper chrome scrolls separately from the pinned primary action row when the footer hits its cap.
  expect(hints?.parentElement?.className).toContain("min-[760px]:overflow-y-auto");
  expect(actions?.parentElement?.className).toContain("shrink-0");
});

test("visualStageKind and hasSingVisualStage promote score/staff and interactive staff steps to split stage", () => {
  const plainStep = { id: "S5", kind: "quiz", title: "Step", ui: {} } as never;
  const leadStep = {
    id: "S4",
    kind: "sing",
    title: "Sing",
    ui: { leadSheet: { melody: "mel", chords: "chords" } },
  } as never;

  // U06.L11 S5: identify with showStaff: true -> visual-stimulus stage
  expect(
    visualStageKind(
      plainStep,
      {
        kind: "identify",
        stimulus: { src: "code", code: 'note("c4")', bars: 3, showStaff: true },
      } as never,
      null,
      { ui: "rn-palette", slots: 3 } as never,
    ),
  ).toBe("visual-stimulus");

  // U05.L06 S3: staff-read -> visual-stimulus stage
  expect(
    visualStageKind(
      plainStep,
      { kind: "staff-read", source: 'note("g2 b2 d3 f3")', bars: 1 } as never,
      null,
      { ui: "text" } as never,
    ),
  ).toBe("visual-stimulus");

  // U05.L06 S5: staff-write with staff-input -> interactive staff-input stage
  expect(
    visualStageKind(plainStep, { kind: "staff-write", answer: { ui: "staff-input" } } as never, null, {
      ui: "staff-input",
    } as never),
  ).toBe("staff-input");

  // Plain ear quiz with no visual staff stays single-column
  expect(
    visualStageKind(
      plainStep,
      { kind: "identify", stimulus: { src: "code", code: 'note("c4")', bars: 1 } } as never,
      null,
      { ui: "choice", options: [] } as never,
    ),
  ).toBe("none");

  // U07.L09 S4: sing with showLeadSheet / leadSheet -> split stage
  expect(
    hasSingVisualStage(
      leadStep,
      {
        kind: "sing",
        stimulus: { src: "code", code: 'mel: note("c4")', bars: 5, showLeadSheet: true },
      } as never,
      null,
    ),
  ).toBe(true);
  expect(
    hasSingVisualStage(
      plainStep,
      { kind: "sing", stimulus: { src: "code", code: 'mel: note("c4")', bars: 1 } } as never,
      null,
    ),
  ).toBe(false);
});
