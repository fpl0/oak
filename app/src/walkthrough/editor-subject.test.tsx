// Exercise the real editor's tutor lifecycle. Only the workbench and unrelated UI/data dependencies are stubs.
import { afterAll, afterEach, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import type { SketchDetail } from "@oak/api";
import type { LintContext } from "@oak/content-kit";
import type { ReactNode } from "react";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const stub = (path: string, exports: Record<string, unknown>) =>
  mock.module(new URL(path, import.meta.url).pathname, () => exports);
const empty = () => null;
const wrapper = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
mock.module("@tanstack/react-router", () => ({
  Link: wrapper,
  useBlocker: () => {},
  useNavigate: () => () => {},
}));
stub("../lib/content.ts", { useContent: () => ({ data: { toolbox: [], syllabus: null } }) });
stub("../lib/nav.ts", { usePageTitle: () => {} });
stub("../studio/studio-lenses.ts", {
  useStudioLenses: () => ({ track: { available: {} } }),
});
stub("../lib/lenses.ts", { useLenses: () => ({ track: { available: {} } }), TRACK_LENS_GATES: {} });
stub("../lib/queries.ts", {
  useBootstrap: () => ({ data: undefined }),
  useCourseProgress: () => ({ data: undefined }),
  useSketchAddVersion: () => ({}),
  useSketchDelete: () => ({}),
  useSketchPatch: () => ({}),
  useTranscriptions: () => ({ data: undefined }),
});
stub("../studio/queries.ts", { useUnlockedSet: () => ({ unlocked: new Set() }) });
stub("../lib/grader-client.ts", {
  lintInBrowser: async () => ({ diagnostics: [], used: [], lockedTools: [], locked: [], ok: true }),
});
stub("../lib/workbench-services.ts", { appWorkbenchServices: async () => ({}) });
stub("../workbench/index.ts", {});
stub("../workbench/ServicesGate.tsx", { ServicesGate: wrapper });
stub("../ui/keys/KeymapProvider.tsx", { IS_MAC: false, keyScope: () => ({}), useHotkeys: () => {} });
stub("../ui/kit/Controls.tsx", { Callout: wrapper, SegmentedControl: empty });
stub("../ui/kit/Button.tsx", { Button: wrapper, IconButton: wrapper });
stub("../studio/editor-slots.ts", { EDITOR_SLOTS: [] });
for (const [file, names] of Object.entries({
  BandOptions: ["BandOptions"],
  FinishAnyway: ["FinishAnywayDialog"],
  FocusPart: ["FocusPanel", "FocusToggle"],
  JamBar: ["JamBar", "JamToggle"],
  ReviewPanel: ["ReviewPanel"],
  SketchCover: ["SketchCover"],
  StudioDialogs: ["ExportDialog", "NameVersionDialog"],
  TakesPanel: ["TakesPanel"],
  VersionHistory: ["VersionHistory"],
}))
  stub(`../studio/${file}.tsx`, Object.fromEntries(names.map((name) => [name, empty])));
let workbench: { onChange(code: string): void; lint: LintContext & { extraNames?: string[] } };
stub("../workbench/Workbench.tsx", {
  Workbench: (props: typeof workbench) => {
    workbench = props;
    return null;
  },
});
const apply = mock((_id: string, code: string) => {
  workbench.onChange(code);
  return true;
});
stub("../session/use-sketch-source.ts", {
  useSketchSong: () => ({ ctx: null, song: null, title: null }),
});
stub("../tutor/use-subject-harmony.ts", { useSubjectHarmony: () => {} });
stub("../studio/use-blank-reading.ts", { useBlankReading: () => null });
stub("../goals/GoalGlance.tsx", { SketchGoal: empty });
stub("../goals/ProjectPrompt.tsx", { ProjectPrompt: empty });
stub("../listen/StudyRoom.tsx", { EarPracticeLink: empty });
stub("../lib/editors.ts", { applyToEditor: apply });
const { SketchEditor } = await import("../studio/SketchEditor.tsx");
const { useTutorContext, tutorHostFor } = await import("../tutor/context.ts");
const sketch = {
  id: "sk-test",
  title: "Loop",
  currentVersion: 1,
  originKind: "free",
  originId: null,
  archived: false,
  versions: [
    {
      version: 1,
      code: 's("bd")',
      createdAt: "2026-11-26T10:00:00Z",
      meter: "4/4",
      key: null,
      bpm: 90,
      band: null,
      flags: { lockedTools: [], previewTools: [] },
      note: null,
      ranOk: true,
      takeState: null,
    },
  ],
} as unknown as SketchDetail;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  localStorage.clear();
});
afterAll(() => GlobalRegistrator.unregister());

test("without props, the sketch subject, live edits, Apply and cleanup retain their existing behavior", async () => {
  root = createRoot(document.createElement("div"));
  await act(async () => root?.render(<SketchEditor sketch={sketch} />));
  const thread = { subjectKind: "sketch" as const, subjectId: sketch.id };
  expect(useTutorContext.getState().subject).toMatchObject({
    thread,
    sketchId: sketch.id,
    code: 's("bd")',
    tutorOpen: true,
  });
  expect(workbench.lint).not.toHaveProperty("extraNames");
  await act(async () => workbench.onChange('s("sd")'));
  expect(useTutorContext.getState().subject?.code).toBe('s("sd")');
  await act(async () => tutorHostFor(thread)?.applyCode?.('s("hh")', { cardId: "test", title: "Loop" }));
  expect(apply).toHaveBeenCalledTimes(1);
  expect(useTutorContext.getState().subject?.code).toBe('s("hh")');
  await act(async () => root?.unmount());
  root = null;
  expect(tutorHostFor(thread)).toBeNull();
  expect(useTutorContext.getState().subject).toBeNull();
});

test("walkthrough override keeps live code and Apply on its thread, and changing it unregisters the old host", async () => {
  root = createRoot(document.createElement("div"));
  const first = { subjectKind: "walkthrough" as const, subjectId: "wt.sample" };
  const next = { ...first, subjectId: "wt.other" };
  await act(async () =>
    root?.render(<SketchEditor sketch={sketch} tutorSubject={first} extraNames={["acidenv"]} />),
  );
  expect(workbench.lint.extraNames).toEqual(["acidenv"]);
  await act(async () => workbench.onChange('s("sawtooth").acidenv(.5)'));
  expect(useTutorContext.getState().subject).toMatchObject({
    thread: first,
    sketchId: sketch.id,
    code: 's("sawtooth").acidenv(.5)',
  });
  expect(tutorHostFor(first)?.applyCode).toBeFunction();
  await act(async () => root?.render(<SketchEditor sketch={sketch} tutorSubject={next} />));
  expect(tutorHostFor(first)).toBeNull();
  expect(tutorHostFor(next)?.applyCode).toBeFunction();
  expect(useTutorContext.getState().subject?.thread).toEqual(next);
});
