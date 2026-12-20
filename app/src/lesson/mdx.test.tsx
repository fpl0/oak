import { describe, expect, mock, test } from "bun:test";
import type { LessonDef, StepDef } from "@oak/api";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import u03l06 from "../../../content/core/U03/L06/lesson.ts";
import u07l09 from "../../../content/core/U07/L09/lesson.ts";
import u11l03 from "../../../content/core/U11/L03/lesson.ts";
import u11l07 from "../../../content/core/U11/L07/lesson.ts";
import u14l03 from "../../../content/core/U14/L03/lesson.ts";

// Vite `?worker`, `?worker&url`, and `import.meta.glob` modules need stubs under Bun.
mock.module(
  `${new URL("../../../packages/audio/src/worklets/pitch.worklet.ts", import.meta.url).pathname}?worker&url`,
  () => ({ default: "/pitch.worklet.js" }),
);
mock.module(`${new URL("../../../packages/grader/src/worker.ts", import.meta.url).pathname}?worker`, () => ({
  default: class {},
}));
mock.module(new URL("../lib/content.ts", import.meta.url).pathname, () => ({
  loadContent: async () => ({}),
  contentQuery: { queryKey: ["content"], queryFn: async () => ({}) },
  useContent: () => ({ data: undefined }),
}));

const { exampleContext, lessonMdxComponents, MdxStepProvider } = await import("./mdx.tsx");

const Example = lessonMdxComponents.Example as (props: Record<string, unknown>) => ReactElement | null;
const LeadSheet = lessonMdxComponents.LeadSheet as (props: Record<string, unknown>) => ReactElement | null;
const Degrees = lessonMdxComponents.Degrees as (props: Record<string, unknown>) => ReactElement | null;
const Keyboard = lessonMdxComponents.Keyboard as (props: Record<string, unknown>) => ReactElement | null;

function renderExample(lesson: LessonDef, step: StepDef, props: Record<string, unknown>, passed = false) {
  return renderToStaticMarkup(
    <MdxStepProvider value={{ lesson, step, passed, content: null, markDone() {} }}>
      <Example {...props} />
    </MdxStepProvider>,
  );
}

describe("Example in code-modify steps", () => {
  test("U11.L07 S5 renders the static staff page without printing code or a Hear it button while unpassed", () => {
    const lesson = u11l07 as unknown as LessonDef;
    const step = lesson.steps.find((s) => s.id === "S5") as StepDef;
    const html = renderExample(lesson, step, { id: "the-page", views: "staff" });
    expect(html).toContain('aria-label="Example the-page"');
    expect(html).not.toContain("Hear it");
    expect(html).not.toContain('data-testid="example-code"');
    // Once passed, the reading-question lock lifts and Hear it appears.
    const afterPass = renderExample(lesson, step, { id: "the-page", views: "staff" }, true);
    expect(afterPass).toContain('aria-label="Example the-page"');
    expect(afterPass).toContain("Hear it");
  });

  test("U14.L03 S5 does not double-render alongside ui.leadSheet", () => {
    const lesson = u14l03 as unknown as LessonDef;
    const step = lesson.steps.find((s) => s.id === "S5") as StepDef;
    expect(step.ui.leadSheet).toBeDefined();
    const html = renderExample(lesson, step, { id: "the-shanty", views: "staff" });
    expect(html).toBe("");
  });

  test("a code-modify step whose example matches its starter stays hidden", () => {
    const lesson = u11l07 as unknown as LessonDef;
    const s5 = lesson.steps.find((s) => s.id === "S5") as StepDef;
    const starter = s5.exercise?.kind === "code-modify" ? s5.exercise.code.starter : "";
    const same: StepDef = { ...s5, example: { id: "the-page", code: starter, bars: 2 } };
    expect(renderExample(lesson, same, { id: "the-page", views: "staff" })).toBe("");
  });

  test("U07.L09 S1 (listen), S2 (run-investigate), and see/concept steps with panels.staff='lead' suppress duplicate inline LeadSheet", () => {
    const lesson = u07l09 as unknown as LessonDef;
    const s1 = lesson.steps.find((s) => s.id === "S1") as StepDef;
    const s2 = lesson.steps.find((s) => s.id === "S2") as StepDef;
    expect(
      renderToStaticMarkup(
        <MdxStepProvider value={{ lesson, step: s1, passed: false, content: null, markDone() {} }}>
          <LeadSheet example="hook" />
        </MdxStepProvider>,
      ),
    ).toBe("");
    expect(
      renderToStaticMarkup(
        <MdxStepProvider value={{ lesson, step: s2, passed: false, content: null, markDone() {} }}>
          <LeadSheet example="read-the-page" />
        </MdxStepProvider>,
      ),
    ).toBe("");

    // A see step with panels.staff: "lead" also mounts a stage Workbench and suppresses inline LeadSheet.
    const seeStep: StepDef = { ...s1, kind: "see", exercise: undefined };
    expect(
      renderToStaticMarkup(
        <MdxStepProvider value={{ lesson, step: seeStep, passed: false, content: null, markDone() {} }}>
          <LeadSheet example="hook" />
        </MdxStepProvider>,
      ),
    ).toBe("");

    // Without panels.staff: "lead", the inline LeadSheet still renders.
    const noStageLead: StepDef = { ...s1, ui: { ...s1.ui, panels: { ...s1.ui.panels, staff: false } } };
    expect(
      renderToStaticMarkup(
        <MdxStepProvider value={{ lesson, step: noStageLead, passed: false, content: null, markDone() {} }}>
          <LeadSheet example="hook" />
        </MdxStepProvider>,
      ),
    ).toContain('data-testid="lead-sheet"');
  });
});

describe("Degrees component", () => {
  test("renders true scale degrees with Unicode accidentals for pentatonic, blues, and modal scales", () => {
    const pent = renderToStaticMarkup(<Degrees scale="C:minor pentatonic" show="1 b3 b7" />);
    expect(pent).toContain(">1<");
    expect(pent).toContain(">♭3<");
    expect(pent).toContain(">4<");
    expect(pent).toContain(">5<");
    expect(pent).toContain(">♭7<");
    expect(pent).not.toContain(">2<");
    expect(pent).toContain(">E♭<");
    expect(pent).toContain(">B♭<");
    expect(pent).not.toContain(">Eb<");
    expect(pent).not.toContain(">Bb<");

    const blues = renderToStaticMarkup(<Degrees scale="A:blues" show="♭5" />);
    expect(blues).toContain(">♭5<");
    expect(blues).toContain(">E♭<");
    expect(blues).toContain("border-accent bg-lane-in");

    const lydian = renderToStaticMarkup(<Degrees scale="F:lydian" show="#4" />);
    expect(lydian).toContain(">♯4<");
    expect(lydian).toContain(">B<");
    expect(lydian).toContain("border-accent bg-lane-in");
  });

  test("Degrees and Keyboard inherit step.exercise.key before lesson.key (U14.L03 S5 D dorian vs lesson D minor)", () => {
    const lesson = u14l03 as unknown as LessonDef;
    const step = lesson.steps.find((s) => s.id === "S5") as StepDef;
    expect(step.exercise?.key).toEqual({ tonic: "D", mode: "dorian" });

    const degHtml = renderToStaticMarkup(
      <MdxStepProvider value={{ lesson, step, passed: false, content: null, markDone() {} }}>
        <Degrees show="6" />
      </MdxStepProvider>,
    );
    expect(degHtml).toContain("Degrees of D dorian");
    expect(degHtml).toContain(">B<");
    expect(degHtml).not.toContain(">B♭<");

    const kbHtml = renderToStaticMarkup(
      <MdxStepProvider value={{ lesson, step, passed: false, content: null, markDone() {} }}>
        <Keyboard degrees="1 6" />
      </MdxStepProvider>,
    );
    expect(kbHtml).toContain("B4 (degree 6)");
    expect(kbHtml).not.toContain("B♭4 (degree 6)");
  });
});

describe("StepExample context overrides", () => {
  test("example key and meter override step.exercise and lesson defaults", () => {
    const l03 = u03l06 as unknown as LessonDef;
    const s3 = l03.steps.find((s) => s.id === "S3") as StepDef;
    expect(s3.example?.id).toBe("d-major");
    expect(exampleContext(s3.example as NonNullable<StepDef["example"]>, s3, l03)).toEqual({
      meter: "4/4",
      keySpec: { tonic: "D", mode: "major" },
    });

    const l14 = u14l03 as unknown as LessonDef;
    const s6 = l14.steps.find((s) => s.id === "S6") as StepDef;
    expect(s6.example?.id).toBe("the-minor-climb");
    expect(s6.exercise?.key).toEqual({ tonic: "D", mode: "dorian" });
    expect(exampleContext(s6.example as NonNullable<StepDef["example"]>, s6, l14)).toEqual({
      meter: "4/4",
      keySpec: { tonic: "D", mode: "minor" },
    });

    const l11 = u11l03 as unknown as LessonDef;
    const s6Altered = l11.steps.find((s) => s.id === "S6") as StepDef;
    expect(s6Altered.example?.id).toBe("altered-degrees");
    expect(exampleContext(s6Altered.example as NonNullable<StepDef["example"]>, s6Altered, l11)).toEqual({
      meter: "4/4",
      keySpec: { tonic: "C", mode: "major" },
    });

    const withMeter: NonNullable<StepDef["example"]> = {
      ...(s3.example as NonNullable<StepDef["example"]>),
      meter: "3/4",
    };
    expect(exampleContext(withMeter, s3, l03)).toEqual({
      meter: "3/4",
      keySpec: { tonic: "D", mode: "major" },
    });
  });
});
