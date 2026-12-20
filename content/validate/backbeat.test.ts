import { expect, test } from "bun:test";
import { schemas } from "@oak/content-kit";
import { runRubric } from "@oak/grader";
import lesson from "../core/U01/L03/lesson.ts";
import { grade, normalizedCode } from "./harness.ts";

const brief = lesson.steps.find((step) => step.id === "S8")?.exercise;
if (brief?.kind !== "code-make") throw new Error("Missing backbeat Make");
const make = brief;
const low = 'thump: s("bd ~ ~ bd")';
const high = 'crackle: s("~ ~ sd sd ~ ~ sd ~")';
const hats = 'glint: s("hh oh hh hh")';

async function check(expectation: "pass" | "fail", ...parts: string[]) {
  const result = await grade(
    make,
    {
      name: "independent drum lines",
      response: { code: ["setcpm(106/4)", ...parts].join("\n") },
      expect: expectation,
    },
    lesson,
    lesson.id,
  );
  expect(result.rubric?.find((r) => r.ruleId === "backbeat")?.ok).toBe(expectation === "pass");
  expect(result.passed).toBe(expectation === "pass");
  return result;
}

test("the published backbeat has one required item and keeps extra parts and kit optional", async () => {
  for (const rule of make.rubric) expect(schemas.RubricRuleSchema.safeParse(rule).success).toBe(true);
  expect(make.rubric.filter((r) => r.required).map((r) => r.id)).toEqual(["backbeat"]);
  const result = await check("pass", low, high);
  expect(result.rubric?.filter((r) => !r.required && r.ok)).toHaveLength(0);
});

test("a single mixed line has the right timing but still needs to be split", async () => {
  const result = await check("fail", 'drums: s("bd sd ~ sd").bank("RolandTR909")');
  expect(result.messages?.join(" ")).toContain("separate named lines");
});

test("an extra drum line cannot hide a mixed part or an off-beat snare on another line", async () => {
  await check("fail", 'drums: s("bd sd ~ sd")', hats);
  await check("fail", low, high, 'extra: s("hh bd hh oh")');
  await check("fail", low, high, 'extra: s("~ ~ sd ~")');
  await check("fail", low, 'early: s("~ sd ~ ~")', 'late: s("~ ~ ~ sd")');
});

test("a silent line or a doubled drum cannot supply another drum", async () => {
  await check("fail", `${low}.gain(0)`, high);
  await check("fail", high, 'double: s("~ sd ~ ~")');
});

test("a melody does not count as a second drum or as the optional third part", async () => {
  // Pitched tools are not yet unlocked in this lesson. Test the rubric independently of that gate.
  for (const withLow of [false, true]) {
    const code = [high, 'mel: note("e4")', withLow ? low : ""].join("\n");
    const result = await normalizedCode(code, { meter: "4/4", bars: 2 });
    if (!result.ok) throw new Error(result.error);
    const rows = runRubric(make.rubric, result.n, { code, meter: "4/4", params: {} });
    expect(rows.find((r) => r.ruleId === "backbeat")?.ok).toBe(withLow);
    expect(rows.find((r) => r.ruleId === "three-lines")?.ok).toBe(false);
  }
});

test("independent named parts allow custom labels, hat changes, fills and a chosen kit", async () => {
  const pair = await check("pass", hats, high);
  expect(pair.rubric?.find((r) => r.ruleId === "three-lines")?.ok).toBe(false);
  const result = await check("pass", low, high, `${hats}.bank("RolandTR909")`);
  expect(result.rubric?.find((r) => r.ruleId === "three-lines")?.ok).toBe(true);
  expect(result.rubric?.find((r) => r.ruleId === "machine")?.ok).toBe(true);
});

test("the drum-line option preserves any other required track roles", async () => {
  const code = [low, high].join("\n");
  const result = await normalizedCode(code, { meter: "4/4", bars: 2 });
  if (!result.ok) throw new Error(result.error);
  const tracks = make.rubric.find((r) => r.rule === "tracks");
  if (tracks?.rule !== "tracks") throw new Error("Missing optional drum parts");
  const rows = runRubric([{ ...tracks, min: 2, roles: ["melody"] }], result.n, {
    code,
    meter: "4/4",
    params: {},
  });
  expect(rows[0]?.ok).toBe(false);
});

test("the snare must be named and land in the right places in each bar", async () => {
  await check("fail", low, '$: s("~ sd ~ sd")');
  await check("fail", low, 'crackle: s("~ sd ~ ~")');
});
