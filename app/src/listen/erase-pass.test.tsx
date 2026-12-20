// Oak 2.0 W4 F3: the erase pass as the learner meets it, over a fake editor handle. Each part is muted in turn on top
// of the learner's own mutes, which come back when the pass ends, is closed, or the card goes away; Oak's reading
// appears only after the pass, or on "Show Oak's reading now", which is offered only once the learner has answered
// "Do you miss it?" for a part (decision 127, PLAN §2 rule 3); "Leave it out in the code" writes `_<label>:` through
// `applyCode`. A DOM simulator (happy-dom) renders it.
import { afterAll, afterEach, beforeAll, describe, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { ErasePass } = await import("./ErasePass.tsx");

import type { EditorHandle, LiveHap, MuteMap } from "@oak/strudel";

const CODE = 'setcpm(90/4)\nbass: note("c3").s("triangle")\nchords: note("[c3,e3,g3]").s("piano")';
const HAPS: LiveHap[] = [
  { track: "bass", begin: 0, end: 1, value: { note: "c3" }, locations: [] },
  { track: "chords", begin: 0, end: 1, value: { note: "c3" }, locations: [] },
  { track: "chords", begin: 0, end: 1, value: { note: "e3" }, locations: [] },
];

function fakeEditor(initial: MuteMap, playing = true) {
  let mutes = initial;
  const state = { playing, starts: 0, stops: 0, code: CODE, ok: true, wait: Promise.resolve() };
  const log: string[][] = [];
  const handle = {
    disposed: false,
    get playing() {
      return state.playing;
    },
    getCode: () => state.code,
    async play() {
      state.starts++;
      await state.wait;
      state.playing = state.ok;
      return { ok: state.ok };
    },
    stop() {
      state.stops++;
      state.playing = false;
    },
    getMutes: () => ({ muted: new Set(mutes.muted), solo: mutes.solo }),
    setMutes: (m: MuteMap) => {
      mutes = { muted: new Set(m.muted), solo: m.solo };
      log.push([...m.muted].sort());
    },
    queryHaps: () => HAPS,
  } as unknown as EditorHandle;
  return { handle, state, log, now: () => [...mutes.muted].sort() };
}

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeAll(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});
afterEach(() => {
  act(() => root?.unmount());
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

const byTest = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const click = (id: string) => act(() => byTest(id)?.click());

function mount(ed: ReturnType<typeof fakeEditor>, applied: string[] = []) {
  root = createRoot(container);
  act(() =>
    root.render(
      <ErasePass code={CODE} editor={() => ed.handle} applyCode={(c) => applied.push(c)} bars={1} />,
    ),
  );
}

describe("ErasePass", () => {
  test("each part is muted in turn over the learner's own mutes; they come back after the pass", () => {
    const ed = fakeEditor({ muted: new Set(["kick"]), solo: null });
    mount(ed);
    expect(byTest("erase-reading")).toBeNull();
    click("erase-start");
    expect(byTest("erase-step")?.dataset.part).toBe("bass");
    expect(ed.now()).toEqual(["bass", "kick"]);
    expect(byTest("erase-reading")).toBeNull();
    click("erase-dont-miss");
    expect(byTest("erase-step")?.dataset.part).toBe("chords");
    expect(ed.now()).toEqual(["chords", "kick"]);
    click("erase-miss");
    expect(ed.now()).toEqual(["kick"]);
    expect(ed.state.starts).toBe(0);
    expect(ed.state.stops).toBe(0);
    expect(byTest("erase-after")).not.toBeNull();
    // Only now: Oak's reading.
    expect(byTest("erase-reading")?.textContent).toContain(
      "bass and chords play near C3 at the same time in bar 1.",
    );
  });

  test("from rest the learner hears the full mix, compares both ways and leaves the transport stopped", async () => {
    const ed = fakeEditor({ muted: new Set(["kick"]), solo: "bass" }, false);
    mount(ed);
    await act(async () => byTest("erase-start")?.click());
    expect(ed.state.playing).toBe(true);
    expect(ed.now()).toEqual(["kick"]);
    expect(ed.handle.getMutes().solo).toBeNull();
    expect(byTest("erase-step")?.textContent).toContain("Playing with bass");
    expect(byTest("erase-miss")?.hasAttribute("disabled")).toBe(true);
    click("erase-compare");
    expect(ed.now()).toEqual(["bass", "kick"]);
    click("erase-compare");
    expect(ed.now()).toEqual(["kick"]);
    click("erase-miss");
    expect(ed.now()).toEqual(["chords", "kick"]);
    click("erase-next");
    expect(ed.handle.getMutes().solo).toBe("bass");
    expect(ed.state.playing).toBe(false);
    expect(byTest("erase-after")?.textContent).toContain("You skipped chords");
    expect(byTest("erase-after")?.textContent).not.toContain("every part");
  });

  test("a failed start leaves the code and original mix intact, and can be retried", async () => {
    const ed = fakeEditor({ muted: new Set(["bass"]), solo: "chords" }, false);
    ed.state.ok = false;
    mount(ed);
    await act(async () => byTest("erase-start")?.click());
    expect(container.querySelector("[role=alert]")?.textContent).toContain("Playback didn’t start");
    expect(ed.now()).toEqual(["bass"]);
    expect(ed.handle.getMutes().solo).toBe("chords");
    ed.state.ok = true;
    await act(async () => byTest("erase-start")?.click());
    expect(byTest("erase-step")?.dataset.part).toBe("chords");
    click("erase-next");
    expect(byTest("erase-after")?.textContent).toContain("You skipped every part");
  });

  test("closing before playback resolves cannot leave a hidden preview sounding", async () => {
    let release!: () => void;
    const ed = fakeEditor({ muted: new Set(), solo: "bass" }, false);
    ed.state.wait = new Promise<void>((done) => {
      release = done;
    });
    mount(ed);
    click("erase-start");
    expect(ed.state.starts).toBe(1);
    click("erase-close");
    await act(async () => release());
    expect(ed.state.playing).toBe(false);
    expect(ed.handle.getMutes().solo).toBe("bass");
    expect(byTest("erase-step")).toBeNull();
  });

  test("a failed note query still ends the pass and preserves the learner’s advice to themselves", async () => {
    const ed = fakeEditor({ muted: new Set(["kick"]), solo: "bass" }, false);
    ed.handle.queryHaps = () => {
      throw new Error("Cannot read this pattern");
    };
    mount(ed);
    await act(async () => byTest("erase-start")?.click());
    click("erase-compare");
    click("erase-dont-miss");
    click("erase-next");
    expect(byTest("erase-reading")?.textContent).toContain("compare by ear");
    expect(byTest("erase-shorter")?.getAttribute("aria-label")).toContain("bass");
    expect(ed.state.playing).toBe(false);
    expect(ed.now()).toEqual(["kick"]);
    expect(ed.handle.getMutes().solo).toBe("bass");
  });

  test("a code edit since listening cannot be overwritten by a stale shortening choice", () => {
    const ed = fakeEditor({ muted: new Set(), solo: null });
    const applied: string[] = [];
    mount(ed, applied);
    click("erase-start");
    click("erase-dont-miss");
    click("erase-next");
    ed.state.code += "\n// New idea";
    click("erase-shorter");
    expect(applied).toEqual([]);
    expect(container.querySelector("[role=alert]")?.textContent).toContain("draft changed");
  });

  test("the parts not missed can be left out in the code, as one applyCode", () => {
    const ed = fakeEditor({ muted: new Set(), solo: null });
    const applied: string[] = [];
    mount(ed, applied);
    click("erase-start");
    click("erase-dont-miss");
    click("erase-miss");
    const rows = container.querySelectorAll('[data-testid="erase-part"]');
    expect([...rows].map((r) => (r as HTMLElement).dataset.part)).toEqual(["bass"]);
    click("erase-leave-out");
    expect(applied).toEqual([CODE.replace("\nbass:", "\n_bass:")]);
  });

  test("shorter notes is one optional change to the part identified by ear", () => {
    const ed = fakeEditor({ muted: new Set(), solo: null });
    const applied: string[] = [];
    mount(ed, applied);
    click("erase-start");
    click("erase-dont-miss");
    click("erase-miss");
    expect(applied).toEqual([]);
    click("erase-shorter");
    expect(applied).toEqual([CODE.replace('.s("triangle")', '.s("triangle").legato(0.5)')]);
    expect(byTest("erase-applied")?.textContent).toContain("Updated bass");
    expect(byTest("erase-shorter")).toBeNull();
  });

  test("parts already muted are excluded from the comparison and the reading", () => {
    const ed = fakeEditor({ muted: new Set(["bass"]), solo: null });
    mount(ed);
    click("erase-start");
    expect(ed.state.starts).toBe(0);
    expect(byTest("erase-step")?.dataset.part).toBe("chords");
    expect(byTest("erase-step")?.textContent).toContain("may leave silence");
    click("erase-compare");
    click("erase-miss");
    expect(byTest("erase-crowded")).toBeNull();
    expect(ed.now()).toEqual(["bass"]);
  });

  test("closing mid-pass, or the card going away, puts the mutes back", () => {
    const ed = fakeEditor({ muted: new Set(["kick"]), solo: null });
    mount(ed);
    click("erase-start");
    expect(ed.now()).toEqual(["bass", "kick"]);
    click("erase-close");
    expect(ed.now()).toEqual(["kick"]);
    click("erase-start");
    expect(ed.now()).toEqual(["bass", "kick"]);
    act(() => root.unmount());
    expect(ed.now()).toEqual(["kick"]);
    root = createRoot(container); // for afterEach
  });

  test("Show Oak's reading now is offered only after the learner has answered once (question first, then Oak)", () => {
    const ed = fakeEditor({ muted: new Set(), solo: null });
    mount(ed);
    // Idle: the learner has not listened yet.
    expect(byTest("erase-show-reading")).toBeNull();
    click("erase-start");
    // Listening, before any "Do you miss it?" answer.
    expect(byTest("erase-step")?.dataset.part).toBe("bass");
    expect(byTest("erase-show-reading")).toBeNull();
    // Skipping a part is not an answer.
    click("erase-next");
    expect(byTest("erase-step")?.dataset.part).toBe("chords");
    expect(byTest("erase-show-reading")).toBeNull();
    click("erase-close");
    click("erase-start");
    click("erase-dont-miss");
    // One answer given: the reading may come early, as a comparison.
    expect(byTest("erase-step")?.dataset.part).toBe("chords");
    expect(byTest("erase-reading")).toBeNull();
    click("erase-show-reading");
    expect(byTest("erase-reading")?.textContent).toContain("bass and chords");
    expect(document.activeElement).toBe(byTest("erase-reading")?.querySelector("h3"));
  });
});
