import { afterAll, expect, mock, setDefaultTimeout, test } from "bun:test";
import { createBunGraderHost } from "@oak/grader/host/bun";
import { walkthroughPrelude } from "../../../packages/strudel/src/walkthrough-scope.ts";

setDefaultTimeout(60_000);
const host = createBunGraderHost({ backend: "bun-worker", toolbox: [], spare: false });
mock.module(new URL("../lib/grader-client.ts", import.meta.url).pathname, () => ({
  graderHost: async () => host,
}));
const { musicOf } = await import("./music.ts");
afterAll(() => host.dispose());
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
