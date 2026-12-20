import { beforeAll, expect, test } from "bun:test";
import { GoalCreateSchema } from "@oak/api";
import { initRealm } from "@oak/grader";
import { evalHeadless } from "@oak/grader/testing";
import { lint } from "../../../content/validate/harness.ts";
import { project, records } from "./records.ts";

beforeAll(async () => {
  await initRealm({ toolbox: [], lockdown: false });
});
for (const record of records)
  test(record.name, async () => {
    expect(GoalCreateSchema.parse(project(record)).steps).toHaveLength(4);
    expect(record.code).toStartWith(`setcpm(${record.bpm}/4)`);
    const result = lint(record.code, {
      session: "U00.L01",
      meter: record.meter,
      key: record.key,
      profile: "content",
      allowPreview: true,
    });
    expect(result.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    const r = await evalHeadless(record.code, record.bars);
    const tracks = new Set(r.events.map((e) => e.track));
    for (const [, name] of record.code.matchAll(/^([a-z]+):/gm)) expect([...tracks]).toContain(name);
    expect(r.logs.filter((l) => /\[(mini|tonal|voicing|query|eval)\]|error|unknown chord/i.test(l))).toEqual(
      [],
    );
  });
