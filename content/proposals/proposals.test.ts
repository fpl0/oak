// Every proposal lands on today's code, plays, and changes what is heard (schema.ts, resolve.ts).
import { beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import type { LintContext, UnlockableId } from "@oak/content-kit";
import * as grader from "@oak/grader";
import type { HeadlessEvent } from "@oak/grader/testing";
import { loadLessons } from "../lib/load.bun.ts";
import { toolbox } from "../toolbox.ts";
import { BAD_LOG, evaluate } from "../validate/harness.ts";
import { defineProposal, type ExampleCode, proposals, resolveProposal } from "./index.ts";

setDefaultTimeout(120_000);

const examples = new Map<string, ExampleCode>();
beforeAll(async () => {
  const { lessons } = await loadLessons();
  for (const { def } of lessons)
    for (const step of def.steps)
      if (step.example)
        examples.set(`${def.id}@${step.example.id}`, {
          code: step.example.code,
          bars: step.example.bars,
          key: def.key,
          meter: def.meter,
        });
});
const lookup = (ref: string) => examples.get(ref) ?? null;

const ALL_UNLOCKED: ReadonlySet<UnlockableId> = new Set(toolbox.map((t) => t.id as UnlockableId));

/** What is heard: each event's track, start, end and values (code locations left out: they move with any edit). */
function heard(events: readonly HeadlessEvent[]): string {
  return JSON.stringify(events.map((e) => [e.track, e.begin, e.end, e.value]));
}

describe("proposals registry", () => {
  test("ids are unique", () => {
    const ids = proposals.map((p) => p.id);
    expect(ids.length).toBe(new Set(ids).size);
  });

  test("defineProposal refuses an edit that changes nothing and a bad id", () => {
    const ok = proposals[0];
    if (!ok) throw new Error("no proposals");
    expect(() => defineProposal({ ...ok, id: "u03.x" })).toThrow();
    expect(() => defineProposal({ ...ok, edits: [{ find: "a", replace: "a" }] })).toThrow();
  });

  test("resolve: ready, applied once its edits are in, broken when the text is gone", () => {
    const def = defineProposal({
      id: "Drills.sample",
      area: "Drills",
      title: "t",
      listenFor: "l",
      source: "s",
      base: { kind: "code", code: 's("bd sd")', bpm: 96, key: null, meter: "4/4", bars: 1 },
      edits: [{ find: "sd", replace: "cp" }],
      loop: null,
    });
    const r = resolveProposal(def);
    expect(r).toMatchObject({ status: "ready", before: 's("bd sd")', after: 's("bd cp")' });
    const applied = { ...def, base: { ...def.base, code: 's("bd cp")' } } as typeof def;
    expect(resolveProposal(applied).status).toBe("applied");
    const gone = { ...def, base: { ...def.base, code: 's("bd hh")' } } as typeof def;
    expect(resolveProposal(gone).status).toBe("broken");
    const twice = { ...def, base: { ...def.base, code: 's("sd sd")' } } as typeof def;
    expect(resolveProposal(twice).status).toBe("broken");
  });
});

describe("every proposal", () => {
  for (const def of proposals) {
    test(`${def.id} lands, plays and changes what is heard`, async () => {
      const r = resolveProposal(def, lookup);
      if (r.status === "applied") return;
      expect(r.status === "broken" ? r.reason : "ready").toBe("ready");
      if (r.status !== "ready") return;
      const playableBars = Math.min(64, r.bars);
      if (def.loop) expect(def.loop.fromBar + def.loop.bars).toBeLessThanOrEqual(playableBars);
      const profile = def.base.kind === "song" || def.base.kind === "band" ? "band" : "content";
      const ctx: LintContext = {
        profile,
        unlocked: ALL_UNLOCKED,
        allowPreview: true,
        meter: r.meter,
        key: r.key,
      };
      // Settings plays only the selected bars. An edit confined to another chorus
      // would pass a whole-song comparison while the two buttons sound identical.
      const { fromBar, bars } = def.loop ?? { fromBar: 0, bars: playableBars };
      const toBar = fromBar + bars;
      const out: string[] = [];
      for (const code of [r.before, r.after]) {
        const l = grader.lintOak(code, ctx, toolbox);
        expect(l.diagnostics.filter((d) => d.severity === "error").map((d) => d.id)).toEqual([]);
        const ev = await evaluate(code, playableBars);
        expect(ev.ok ? "ok" : ev.error).toBe("ok");
        expect(ev.logs.filter((x) => BAD_LOG.test(String(x)))).toEqual([]);
        out.push(heard(ev.events.filter((e) => e.onset >= fromBar && e.onset < toBar)));
      }
      expect(out[1] !== out[0], `No change in bars ${fromBar + 1}–${toBar}`).toBe(true);
    });
  }
});
