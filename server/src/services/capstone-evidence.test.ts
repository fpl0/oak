import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type CapstoneDef, type GradeResult, stripMarkers } from "@oak/content-kit";
import { gradeExercise, initRealm } from "@oak/grader";
import { capstoneById, capstones } from "../../../content/capstones.ts";
import { toolbox } from "../../../content/toolbox.ts";
import { unlockedFor } from "../../../content/validate/harness.ts";
import { realCourse } from "../testing/course.ts";
import { gradeResult, harness } from "../testing/harness.ts";
import { capstoneSource } from "./capstone-evidence.ts";

type Row = NonNullable<GradeResult["rubric"]>[number];

function briefOf(id: CapstoneDef["id"]) {
  const project = capstoneById.get(id);
  if (!project?.brief) throw Error(`No brief on ${id}`);
  return { project, brief: project.brief };
}

function checklist(project: CapstoneDef, missed: string[] = [], matches = "") {
  return gradeResult({
    exerciseId: `${project.id}/brief`,
    mode: "capstone",
    status: "fail",
    rubric: (project.brief?.rubric ?? []).map(
      (rule): Row => ({
        ruleId: rule.id,
        required: rule.required,
        ok: !missed.includes(rule.id),
        ...(matches ? { diag: { id: "rubric.met", severity: "praise", params: { matches } } } : {}),
      }),
    ),
  });
}

function signals(project: CapstoneDef, n: number, result: GradeResult, session: string | null = null) {
  const done = project.sessionDefs.slice(0, n - 1).map((s) => s.id);
  const mark = capstoneSource(project, done, session, "test:sk#v1", result, []);
  return (ruleId: string) => {
    const rule = project.brief?.rubric.find((r) => r.id === ruleId);
    const row = result.rubric?.find((r) => r.ruleId === ruleId);
    if (!rule || !row) throw Error(`Missing ${project.id}/${ruleId}`);
    return rule.skills.filter((skill) => mark(rule, row, skill, row.ok ? 1 : 0) !== null);
  };
}

describe("the assignment being checked determines the evidence", () => {
  test("before release, every composing project limits partial work to this session’s focus", () => {
    const projects = capstones.filter((c) => c.brief);
    expect(projects).toHaveLength(17);
    for (const project of projects) {
      for (const [i, session] of project.sessionDefs.entries()) {
        const skills = signals(
          project,
          i + 1,
          checklist(
            project,
            [],
            "distort,lpenv,roomsize,vib,secondary dominant,borrowed chord,modulation,suspension,syncopated bass,modal colour/flat-seven,modal colour/dorian,modal colour/lydian,tritone sub",
          ),
        );
        for (const rule of project.brief?.rubric ?? []) {
          const supplied = rule.rule === "custom" && rule.fn === "song-melody-kept";
          const active = !supplied && (session.release || session.focusRules?.includes(rule.id));
          expect([session.id, rule.id, skills(rule.id)]).toEqual([
            session.id,
            rule.id,
            active ? rule.skills : [],
          ]);
        }
      }
    }
  });
  test("a stale or future tab cannot pull the next assignment forward. A complete song counts early", () => {
    const { project } = briefOf("C3");
    const rows = checklist(project);
    expect(signals(project, 1, rows, "C3.S3")("parts")).toEqual([]);
    expect(signals(project, 3, rows, "C3.S1")("parts")).toEqual([]);
    expect(signals(project, 1, { ...rows, status: "pass" })("parts")).toEqual(["F02"]);
    expect(signals(project, 1, { ...checklist(project, ["duration"]), status: "pass" })("parts")).toEqual([]);
  });
  test("retain real partial work when a later row has no musical basis yet", () => {
    for (const [id, missing, waiting, retained] of [
      ["C3", "form", "duration", "contrast"],
      ["CF-A", "bridge", "duration", "motif"],
      ["JC4", "melody", "tensions", "top-voice"],
      ["AC1", "melody", "differ", "tempo"],
    ] as const) {
      const { project } = briefOf(id);
      const skills = signals(project, project.sessions, checklist(project, [missing]));
      expect(skills(waiting)).toEqual([]);
      expect(skills(retained).length).toBeGreaterThan(0);
    }
  });
  test("one version cannot earn again, including its legacy ID, and an independent revision can improve assisted work", () => {
    const { project, brief } = briefOf("C3");
    const result = checklist(project);
    const lock = brief.rubric.find((r) => r.id === "groove-lock");
    const row = result.rubric?.find((r) => r.ruleId === lock?.id);
    if (!lock || !row) throw Error("missing lock criterion");
    const from = (sourceId: string, score: number, credit: number) =>
      capstoneSource(project, [], null, "C3:sk#v2", result, [{ sourceId, skillId: "B04", score }])(
        lock,
        row,
        "B04",
        credit,
      );
    expect(from("C3:sk#v2", 0, 1)).toBeNull();
    expect(from("C3:sk#v2/C3.S1/groove-lock", 0, 1)).toBeNull();
    expect(from("C3:copy#v7/C3.S1/groove-lock", 1, 1)).toBeNull();
    expect(from("C3:sk#v1/C3.S1/groove-lock", 0.6, 0.6)).toBeNull();
    expect(from("C3:sk#v1/C3.S1/groove-lock", 0.6, 1)).toBe("C3:sk#v2/C3.S1/groove-lock");
  });
  test("count only the effects heard on AC1, including combinations, with no guesses for older results", () => {
    const { project } = briefOf("AC1");
    const heard = (names: string) => signals(project, 1, checklist(project, [], names))("sound");
    expect(heard("lpenv,crush")).toEqual(["D03", "D06"]);
    expect(heard("delaytime,phaserrate,vib")).toEqual(["D05", "D07"]);
    expect(heard("")).toEqual([]);
    expect(signals(project, 1, checklist(project, ["sound"]))("sound")).toEqual([]);
  });
  test("the supplied tune, backing and tempo alone do not demonstrate arranging or reharmonization", () => {
    const { project } = briefOf("AC1");
    const blank = signals(project, 1, checklist(project, ["sound", "differ"]));
    for (const id of ["bars", "tempo", "melody", "sound"]) expect(blank(id)).toEqual([]);
    const partner = checklist(project, ["differ"]);
    const comparison = partner.rubric?.find((r) => r.ruleId === "differ");
    if (!comparison) throw Error("missing arrangement comparison");
    comparison.value = 0;
    expect(signals(project, 2, partner)("differ")).toEqual([]);
    comparison.value = 0.5;
    expect(signals(project, 2, partner)("differ")).toEqual(["D09"]);
    const jazz = briefOf("JC4").project;
    const first = checklist(jazz, ["devices"]);
    expect(signals(jazz, 2, first)("tensions")).toEqual([]);
    const changed = first.rubric?.find((r) => r.ruleId === "devices");
    if (!changed) throw Error("missing device rule");
    changed.value = 1;
    expect(signals(jazz, 1, first)("devices")).toEqual([]);
    expect(signals(jazz, 2, first)("tensions")).toEqual(["J02"]);
  });
  test("devices may demonstrate bass and melody without a modulation or borrowed chord", () => {
    const { project } = briefOf("CF-A");
    expect(
      signals(
        project,
        2,
        checklist(project, [], "secondary dominant,suspension,syncopated bass,modal colour/dorian"),
      )("devices"),
    ).toEqual(["H12", "M05", "B04", "S12"]);
    const colour = (name: string) =>
      signals(
        project,
        2,
        checklist(project, [], `secondary dominant,suspension,syncopated bass,modal colour/${name}`),
      )("devices").slice(3);
    expect(colour("flat-seven")).toEqual(["H11"]);
    expect(colour("lydian")).toEqual(["S13"]);
    expect(colour("phrygian")).toEqual(["S13"]);
    expect(colour("mixolydian")).toEqual(["S12"]);
    expect(signals(project, 2, checklist(project, ["devices"]))("devices")).toEqual([]);
    const jazz = briefOf("JC4").project;
    expect(signals(jazz, 1, checklist(jazz))("devices")).toEqual(["J14", "J13"]);
    expect(signals(jazz, 2, checklist(jazz, ["devices"]))("devices")).toEqual(["J14"]);
    expect(signals(jazz, 1, checklist(jazz, ["melody"]))("devices")).toEqual([]);
  });
});

beforeAll(async () => {
  await initRealm({ toolbox: [...toolbox], lockdown: false });
});
afterAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});

async function grade(project: CapstoneDef, code: string) {
  return gradeExercise({
    exercise: briefOf(project.id).brief,
    response: { code },
    ctx: {
      exerciseGlobalId: `${project.id}/brief`,
      mode: "capstone",
      key: { tonic: "C", mode: "major" },
      meter: "4/4",
      bpm: 100,
      params: {},
      attemptNo: 1,
      firstAttempt: true,
      rung: 0,
      tutorHints: 0,
      extraReplays: 0,
      lint: {
        profile: "graded",
        unlocked: unlockedFor(project.id === "C3" ? "C3.S1" : "CF-A.S4"),
        allowPreview: false,
        meter: "4/4",
        key: null,
      },
    },
  });
}

test("the grader reports the actual CF-A devices. An earlier client’s analysis gives the same credit", async () => {
  const { project, brief } = briefOf("CF-A");
  const example = brief.tests.find((t) => t.expect === "pass")?.response;
  if (!example || !("code" in example)) throw Error("missing CF-A example");
  const result = await grade(project, example.code);
  expect(result.status).toBe("pass");
  const earned = signals(project, 2, result)("devices");
  expect(earned.length).toBeGreaterThanOrEqual(4);
  expect(earned.length).toBeLessThan(6);
  const row = result.rubric?.find((r) => r.ruleId === "devices");
  expect(row?.diag?.params.matches).toBeTruthy();
  if (row?.diag) delete row.diag.params.matches;
  expect(signals(project, 2, result)("devices")).toEqual(earned);
});

test("C3 through the HTTP API: keep every draft, count the groove correction once, wait for the tunes", async () => {
  const h = await harness({ dev: true, content: await realCourse(), now: "2026-11-11T12:00:00.000Z" });
  try {
    const { repos, services } = h.server.deps;
    repos.profile.patch({ timezone: "UTC" });
    expect((await h.json("POST", "/api/dev/seed", { point: "C3 open" })).status).toBe(200);
    const { project, brief } = briefOf("C3");
    const before = repos.mastery.evidenceOf("F05");
    const level = () => services.mastery.map().nodes.find((s) => s.skillId === "F05")?.level;
    const started = level();
    if (!brief.code.starter) throw Error("missing C3 starter");
    const base = stripMarkers(brief.code.starter).code;
    const dense = base.replace('hatsChorus = s("hh*8")', 'hatsChorus = s("hh*16")');
    const locked = dense.replaceAll('.struct("x*8")', '.struct("x ~ x ~")');
    const song =
      locked +
      '\nconst melVerse = note("c4 d4 e4 ~")\nconst melChorus = note("g4 a4 b4 ~")\nmel: arrange([8, melVerse], [8, melChorus]).s("piano")';
    const version = {
      sessionId: null,
      bpm: 100,
      meter: "4/4",
      key: null,
      analysis: null,
      note: null,
      tutorAssisted: false,
      band: null,
      flags: { lockedTools: [], previewTools: [] },
      ranOk: true,
    };
    const made = await h.json<{ sketch: { id: string } }>("POST", "/api/sketches", {
      ...version,
      code: base,
      title: "Demo",
      originKind: "capstone",
      originId: "C3",
    });
    const sketchId = made.body.sketch.id;
    let sketchVersion = 0;
    const check = async (code: string, tutorAssisted = false) => {
      if (++sketchVersion > 1)
        expect(
          (await h.json("POST", `/api/sketches/${sketchId}/versions`, { ...version, code, tutorAssisted }))
            .status,
        ).toBe(200);
      const result = await grade(project, code);
      expect(
        (
          await h.json("POST", "/api/capstones/C3/checks", {
            sessionId: null,
            sketchId,
            sketchVersion,
            result,
          })
        ).status,
      ).toBe(200);
      expect(repos.capstones.get("C3")?.lastResult?.rubric).toEqual(result.rubric);
    };
    const marks = () => repos.mastery.capstoneMarks("C3").map((m) => [m.skillId, m.score]);
    await check(base);
    await check(dense, true);
    expect(marks()).toEqual([]);
    await check(dense);
    await check(locked);
    await check(locked.replace(".gain(.4)", ".gain(.35)"));
    expect(marks()).toEqual([
      ["B04", 0],
      ["B04", 1],
    ]);
    expect(repos.mastery.evidenceOf("F05")).toEqual(before);
    expect(level()).toBe(started);
    services.course.capstoneCompleteSession("C3", { capstoneSessionId: "C3.S1", sketchId, flavour: null });
    await check(locked.replace(".gain(.4)", ".gain(.3)"));
    expect(repos.capstones.get("C3")?.lastResult?.rubric?.find((r) => r.ruleId === "contrast")?.ok).toBe(
      true,
    );
    expect(repos.mastery.evidenceOf("F05")).toEqual(before);
    await check(song);
    expect(repos.mastery.evidenceOf("F05").slice(before.length)).toMatchObject([
      { score: 1, sourceId: `C3:${sketchId}#v7/C3.S2/contrast` },
    ]);
    expect(marks().some(([skill]) => skill === "N07" || skill === "F06")).toBe(false);
  } finally {
    await h.close();
  }
}, 30_000);
