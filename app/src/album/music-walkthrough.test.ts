import { afterAll, expect, mock, setDefaultTimeout, spyOn, test } from "bun:test";
import { createBunGraderHost } from "@oak/grader/host/bun";
import { walkthroughPrelude } from "../../../packages/strudel/src/walkthrough-scope.ts";

setDefaultTimeout(60_000);
const host = createBunGraderHost({ backend: "bun-worker", toolbox: [], spare: false });
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => host,
}));
const { musicOf } = await import("./music.ts");
afterAll(() => host.dispose());
test("a trusted cover recovers once from a failed worker start, never from a score timeout", async () => {
  const version = {
    code: 'note("<c4 d4>")',
    meter: "4/4" as const,
    key: null,
    flags: { lockedTools: [], previewTools: [], reviewBeforeRun: false },
  };
  const startup = {
    ok: false as const,
    error: { kind: "internal" as const, duringStartup: true, message: "worker failed to start" },
    logs: [],
    lint: null,
    ms: 0,
  };
  const analyze = spyOn(host, "analyze");
  try {
    analyze.mockResolvedValueOnce(startup);
    expect((await musicOf(version, null))?.bars).toBe(2);
    expect(analyze).toHaveBeenCalledTimes(2);
    analyze.mockResolvedValueOnce({ ...startup, error: { kind: "timeout", message: "too long" } });
    expect(await musicOf(version, null)).toBeNull();
    expect(analyze).toHaveBeenCalledTimes(3);
    analyze.mockResolvedValueOnce(startup).mockResolvedValueOnce(startup);
    expect(await musicOf(version, null)).toBeNull();
    expect(analyze).toHaveBeenCalledTimes(5);
    version.flags.reviewBeforeRun = true;
    expect(await musicOf(version, null)).toBeNull();
    expect(analyze).toHaveBeenCalledTimes(5);
  } finally {
    analyze.mockRestore();
  }
});

test("album live analysis reads the helper and the four-bar length only in its own prelude", async () => {
  const prelude = walkthroughPrelude({
    publicRoot: "/api/walkthroughs/wt.sample/files/",
    sampleMaps: [],
    helperStubs: [],
    helperSource: "register('acidenv', (x, pat) => pat.lpf(x * 2000));",
  });
  const version = {
    code: 'lead: note("<c4 e4 g4 a4>").s("sine").acidenv(0.5)',
    meter: "4/4" as const,
    key: null,
    flags: { lockedTools: [], previewTools: [] },
  };
  expect(await musicOf(version, null)).toBeNull();
  const music = await musicOf(version, null, undefined, prelude);
  expect(music?.bars).toBe(4);
  expect(music?.events).toHaveLength(4);
  expect(await musicOf(version, null)).toBeNull();
});
