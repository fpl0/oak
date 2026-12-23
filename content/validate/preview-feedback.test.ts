import { expect, test } from "bun:test";
import { isUnchangedStarter } from "../../packages/grader/src/grade/index.ts";
import loop from "../core/U00/L01/lesson.ts";
import home from "../core/U00/L02/lesson.ts";
import { grade, lint } from "./harness.ts";

for (const def of [loop, home]) {
  test(`${def.id} grades the change without listing all the preview tools in the band`, async () => {
    const ex = def.steps.at(-1)?.exercise;
    if (ex?.kind !== "code-make") throw Error("Missing Make");
    const pass = ex.tests.find((t) => t.expect === "pass");
    if (!pass || !("code" in pass.response)) throw Error("Missing performance");
    const { code } = pass.response;
    if (typeof code !== "string") throw Error("Missing code");
    const options = { session: def.id, meter: def.meter, profile: "graded" as const };
    expect(
      lint(code, { ...options, allowPreview: true }).diagnostics.some((d) => d.id === "code.preview-tool"),
    ).toBe(true);
    expect(lint(code, options).diagnostics.some((d) => d.severity === "error")).toBe(true);
    for (const trial of [pass, { ...pass, response: { code: `${code}\nmel: note("` } }]) {
      const result = await grade(ex, trial, def, def.id);
      expect(result.passed).toBe(trial === pass);
      expect(result.feedback.length).toBeGreaterThan(0);
      expect(result.feedback).not.toContain("code.preview-tool");
    }
  });
}

test("formatting the given band is distinct from changing a rhythm or muting a part", () => {
  const given = 'setcpm(96/4)\nmel: note("c4 ⟪d4⟫")\nbass: note("c2")';
  const formatted = "setcpm(96 / 4); // count\n\nmel: note('c4 d4')\nbass: note('c2')";
  expect(isUnchangedStarter(given, formatted)).toBe(true);
  for (const edited of [
    formatted.replace("c4 d4", "c4 ~ d4"),
    formatted.replace("bass:", "// bass:"),
    formatted.replace("d4", "e4"),
    formatted.slice(0, -1),
  ]) {
    expect(isUnchangedStarter(given, edited)).toBe(false);
  }
});

test("the grouped ride and closed hats distinguish a wrong beat from a wrong sound", async () => {
  const { default: ride } = await import("../advanced/J1/L01/lesson.ts");
  for (const [index, name, diagnosis] of [
    [3, "six evenly", "Make 4 groups first"],
    [5, "~ oh ~ oh", "an open hi-hat"],
  ] as const) {
    const ex = ride.steps[index]?.exercise;
    if (ex?.kind !== "code-modify") throw Error("Missing ride comparison");
    const trial = ex.tests.find((t) => t.name.includes(name));
    if (!trial) throw Error(name);
    const verdict = await grade(ex, trial, ride, ride.id);
    expect(verdict.passed).toBe(false);
    expect(verdict.messages?.join(" ")).toContain(diagnosis);
    expect(verdict.messages?.join(" ")).not.toContain("sit an equal distance apart");
  }
});

test("padding the starter's mini-notation makes no musical change", async () => {
  const ex = loop.steps.at(-1)?.exercise;
  if (ex?.kind !== "code-make") throw Error("Missing Make");
  const { stripMarkers } = await import("@oak/content-kit");
  const code = stripMarkers(ex.code.starter).code.replace(/\b(n|s)\("/, '$1("  ');
  const verdict = await grade(ex, { response: { code }, expect: "fail", name: "padding" }, loop, loop.id);
  expect(verdict.passed).toBe(false);
  expect(verdict.feedback).toContain("make.unchanged");
  expect(isUnchangedStarter('note("c4 d4")', 'note(" c4    d4 ")')).toBe(true);
  expect(isUnchangedStarter('note("c4 " + "d4")', 'note("c4" + "d4")')).toBe(false);
});

test("low-pass cutoff in hertz distinguishes a buried take from a dark sound", async () => {
  const { default: lesson } = await import("../advanced/A2/L05/lesson.ts");
  const ex = lesson.steps.at(-1)?.exercise;
  if (ex?.kind !== "code-make") throw Error("Missing Make");
  const pass = ex.tests.find((t) => t.expect === "pass");
  if (!pass || !("code" in pass.response) || typeof pass.response.code !== "string")
    throw Error("Missing code");
  for (const [effect, expected] of [
    [".lpf(0)", false],
    [".lpf(1)", false],
    [".lpf(1).lpenv(4)", false],
    [".lpf(800)", true],
    [".lpf(1).lpenv(10)", true],
    ['.lpf("<600 1200>")', true],
  ] as const) {
    const code = pass.response.code.replace(/^(\w+: .+)$/gm, `$1${effect}`);
    const verdict = await grade(ex, { ...pass, response: { code } }, lesson, lesson.id);
    expect([effect, verdict.passed]).toEqual([effect, expected]);
    if (!expected) expect(verdict.feedback).toContain("code.closed-lowpass");
  }
});

test("the first Make asks for a change that can be heard", async () => {
  const ex = loop.steps.at(-1)?.exercise;
  if (ex?.kind !== "code-make") throw Error("Missing Make");
  const { stripMarkers } = await import("@oak/content-kit");
  const starter = stripMarkers(ex.code.starter).code;
  for (const [name, code, expected] of [
    ["same speed", `${starter.trimEnd()}.fast(1)`, false],
    ["same pitch", starter.replace("[0 ~ ~ 2]", "[00 ~ ~ 2]"), false],
    ["rhythm", starter.replace("[0 ~ ~ 2]", "[0 ~ 2 ~]"), true],
  ] as const) {
    expect(code).not.toBe(starter);
    const verdict = await grade(
      ex,
      { name, expect: expected ? "pass" : "fail", response: { code } },
      loop,
      loop.id,
    );
    expect([name, verdict.passed]).toEqual([name, expected]);
    if (!expected) expect(verdict.feedback).toContain("make.unchanged");
  }
});
