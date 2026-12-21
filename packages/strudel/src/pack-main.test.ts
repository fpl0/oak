// The prebake's workarounds (pack.ts "Gotchas kept"), re-checked on the pinned Strudel main
// (scripts/strudel/pin.json). Each probe runs superdough's own code headless: no audio, no network (a stubbed
// fetch). If a probe stops showing its problem, drop the workaround and its comment in pack.ts.
import { afterAll, describe, expect, test } from "bun:test";
import * as soundfonts from "@strudel/soundfonts";
import gm from "@strudel/soundfonts/gm.mjs";
import * as webaudio from "@strudel/webaudio";

const soundMap = webaudio.soundMap as {
  get(): Record<string, unknown>;
  set(v: Record<string, unknown>): void;
};
const realFetch = globalThis.fetch;
afterAll(() => {
  globalThis.fetch = realFetch;
});

describe("pack.ts gotchas on Strudel main", () => {
  test("samples(url) still registers the map's `_base` as a sound (pack.ts deletes it before samples(object))", async () => {
    const map = { _base: "http://oak.invalid/s/", oakprobe: ["oakprobe/0.wav"] };
    globalThis.fetch = (async () => new Response(JSON.stringify(map))) as unknown as typeof fetch;
    await webaudio.samples("http://oak.invalid/s/strudel.json");
    const keys = Object.keys(soundMap.get());
    expect(keys).toContain("oakprobe");
    expect(keys).toContain("_base");
  });

  test("registerSoundfonts() still registers every gm_* name, 125 of them, mirrored or not", () => {
    soundfonts.registerSoundfonts();
    const registered = Object.keys(soundMap.get()).filter((k) => k.startsWith("gm_"));
    expect(registered.length).toBe(125);
    expect(new Set(registered)).toEqual(new Set(Object.keys(gm)));
  });

  test("aliasBank still copies the bank entries that exist when it is called, not later ones", async () => {
    webaudio.registerSound("oakkit_bd", () => undefined, { type: "synth" });
    await webaudio.aliasBank("oakkit", "oakalias");
    webaudio.registerSound("oakkit_sd", () => undefined, { type: "synth" });
    const keys = Object.keys(soundMap.get());
    expect(keys).toContain("oakalias_bd");
    expect(keys).not.toContain("oakalias_sd");
  });
});
