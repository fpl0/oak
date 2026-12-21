// A DOM simulator checks event wiring when no browser can launch. It does not prove browser layout or fps.
import { afterAll, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { isDescriptive } from "@oak/content-kit";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { OAK_WALKTHROUGH_UNITS } from "../../../../content/oak.layout.ts";
import { layoutOak } from "../layout.ts";
import type { MapCommand } from "../types.ts";
import { learnerFixture } from "./fixtures.ts";
import type { IllustratedOakMapProps } from "./IllustratedOakMap.tsx";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { IllustratedOakMap } = await import("./IllustratedOakMap.tsx");
const { WalkthroughBackupNote } = await import("../../routes/settings/data.tsx");
const { renderToStaticMarkup } = await import("react-dom/server");
const fixture = learnerFixture("mid");
let root: Root;
let container: HTMLDivElement;
let opened: string | null = null;
let focused: string | null = null;
let closes = 0;
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
let props: IllustratedOakMapProps;

async function frame() {
  await act(async () => {
    const pending = [...frames.values()];
    frames.clear();
    for (const cb of pending) cb(0);
  });
}
async function render(changes: Partial<IllustratedOakMapProps> = {}) {
  props = { ...props, ...changes } as IllustratedOakMapProps;
  await act(async () => root.render(createElement(IllustratedOakMap, props)));
  await frame();
}
function leaf(id: string) {
  const element = container.querySelector<SVGGElement>(`[data-node="${id}"]`);
  if (!element) throw new Error(`Missing leaf ${id}`);
  return element;
}
async function key(id: string, value: string) {
  await act(async () => {
    leaf(id).dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
  });
  await frame();
}

beforeAll(async () => {
  document.documentElement.dataset.theme = "paper";
  document.documentElement.dataset.motion = "reduced";
  globalThis.requestAnimationFrame = (cb) => {
    const id = ++frameId;
    frames.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    frames.delete(id);
  };
  SVGElement.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 1200, 650);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  props = {
    // Exercise the existing grid's prop shape, not just the new graph entry point.
    layout: layoutOak(fixture.graph),
    states: fixture.states,
    next: fixture.next,
    showNext: true,
    selectedId: null,
    panelOpen: false,
    command: null,
    unitProgress: new Map(),
    initialId: "D01",
    onSelect: (id) => {
      opened = id;
    },
    onClose: () => {
      closes++;
    },
    onLeafFocus: (id) => {
      focused = id;
    },
    releasedTracks: fixture.releasedTracks,
  };
  await render();
});
afterAll(async () => {
  await act(async () => root.unmount());
  container.remove();
  await GlobalRegistrator.unregister();
});

test("grid props render the full scene, one tab stop and released acorn links", () => {
  expect(container.querySelectorAll("[data-node]").length).toBe(143);
  expect(container.querySelectorAll('[data-node][tabindex="0"]').length).toBe(1);
  expect(container.querySelectorAll('a[href^="/album/"]').length).toBe(3);
  expect(leaf("R01").getAttribute("aria-label")).toContain("Pulse & beat");
});

test("arrows focus without opening; Enter and Escape emit the existing events", async () => {
  await key("D01", "ArrowRight");
  expect(focused).not.toBeNull();
  expect(opened).toBeNull();
  const id = focused;
  if (!id) throw new Error("No focused leaf");
  await key(id, "Enter");
  expect(opened).toBe(id);
  await render({ selectedId: id, panelOpen: true });
  expect(leaf(id).getAttribute("aria-pressed")).toBe("true");
  await key(id, "Escape");
  expect(closes).toBe(1);
  await render({ selectedId: null, panelOpen: false });
});

test("Home, End, N and repeated toolbar commands use tree coordinates", async () => {
  await key("D01", "End");
  expect(focused).toBe(fixture.graph.nodes.at(-1)?.id ?? null);
  await key(focused ?? "D01", "Home");
  expect(focused).toBe(fixture.graph.nodes[0]?.id ?? null);
  await key(focused ?? "D01", "n");
  expect(focused).toBe("B01");
  const scale = () => Number(container.querySelector("svg")?.getAttribute("data-scale"));
  const send = (kind: MapCommand["kind"], seq: number) => render({ command: { kind, seq } });
  await send("fit", 1);
  const before = scale();
  await send("zoom-in", 2);
  expect(scale()).toBeGreaterThan(before);
  const zoomed = scale();
  await send("zoom-in", 3);
  expect(scale()).toBeGreaterThan(zoomed);
  await key("B01", "0");
  expect(scale()).toBeCloseTo(before, 3);
  await key("B01", "w");
  expect(scale()).toBeGreaterThanOrEqual(0.85);
});

test("theme updates redraw glyphs; wheel pan changes only the scene transform", async () => {
  await act(async () => {
    document.documentElement.dataset.theme = "bark";
    await Promise.resolve();
  });
  expect(leaf("R01").innerHTML).toContain("#72d494");
  const svg = container.querySelector("svg");
  const scene = svg?.querySelector(":scope > g");
  if (!svg || !scene) throw new Error("Missing scene");
  const before = scene.getAttribute("transform");
  const sameLeaf = leaf("R01");
  await act(async () =>
    svg.dispatchEvent(new WheelEvent("wheel", { deltaX: 100, deltaY: 50, bubbles: true, cancelable: true })),
  );
  await frame();
  expect(scene.getAttribute("transform")).not.toBe(before);
  expect(leaf("R01")).toBe(sameLeaf);
});

test("newly learned leaves animate at most once; the motion preference suppresses growth", async () => {
  const original = Element.prototype.animate;
  const media = window.matchMedia;
  let starts = 0;
  let cancellations = 0;
  Element.prototype.animate = () => {
    starts++;
    return {
      cancel: () => {
        cancellations++;
      },
    } as Animation;
  };
  try {
    // The app has already resolved System / On / Off on <html>. Off takes precedence over this OS request.
    window.matchMedia = (query) => {
      const result = media.call(window, query);
      if (query === "(prefers-reduced-motion: reduce)")
        Object.defineProperty(result, "matches", { value: true });
      return result;
    };
    await act(async () => {
      document.documentElement.dataset.motion = "full";
      await Promise.resolve();
    });
    await render({ newlyLearned: new Set(["R01"]) });
    expect(starts).toBe(1);
    await render({ newlyLearned: new Set(["R01"]) });
    expect(starts).toBe(1);
    expect(cancellations).toBe(1);
    await act(async () => {
      document.documentElement.dataset.motion = "reduced";
      await Promise.resolve();
    });
    await render({ newlyLearned: new Set(["R02"]) });
    expect(starts).toBe(1);
  } finally {
    window.matchMedia = media;
    Element.prototype.animate = original;
  }
});

test("ResizeObserver after initial fit preserves user zoom/pan, and panelOpen marks drawer inset", async () => {
  const originalRO = globalThis.ResizeObserver;
  const callbacks: ResizeObserverCallback[] = [];
  globalThis.ResizeObserver = class MockResizeObserver {
    constructor(cb: ResizeObserverCallback) {
      callbacks.push(cb);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  const localHost = document.createElement("div");
  document.body.append(localHost);
  const localRoot = createRoot(localHost);
  try {
    let localProps: IllustratedOakMapProps = { ...props, command: null, panelOpen: false };
    await act(async () => localRoot.render(createElement(IllustratedOakMap, localProps)));
    await frame();
    const oakEl = localHost.querySelector<HTMLDivElement>(".illustrated-oak");
    const svgEl = localHost.querySelector<SVGSVGElement>("svg");
    if (!oakEl || !svgEl) throw new Error("Missing illustrated oak");
    const baseScale = Number(svgEl.getAttribute("data-scale"));
    // User zooms in.
    localProps = { ...localProps, command: { kind: "zoom-in", seq: 101 } };
    await act(async () => localRoot.render(createElement(IllustratedOakMap, localProps)));
    await frame();
    const zoomedScale = Number(svgEl.getAttribute("data-scale"));
    expect(zoomedScale).toBeGreaterThan(baseScale);
    // Subsequent ResizeObserver firing must NOT reset zoom back to fitAll.
    await act(async () => {
      for (const cb of callbacks) cb([], {} as ResizeObserver);
    });
    await frame();
    expect(Number(svgEl.getAttribute("data-scale"))).toBeCloseTo(zoomedScale, 3);
    // Opening the leaf drawer exposes data-panel-open="1" and --panel-inset for the strand/caption bars.
    localProps = { ...localProps, selectedId: "D01", panelOpen: true };
    await act(async () => localRoot.render(createElement(IllustratedOakMap, localProps)));
    await frame();
    expect(oakEl.getAttribute("data-panel-open")).toBe("1");
    expect(oakEl.style.getPropertyValue("--panel-inset")).toBe("336px");
  } finally {
    await act(async () => localRoot.unmount());
    localHost.remove();
    globalThis.ResizeObserver = originalRO;
  }
});

function viewport() {
  const svg = container.querySelector("svg");
  const scene = svg?.querySelector(":scope > g");
  if (!svg || !scene) throw new Error("Expected map scene");
  return { transform: scene.getAttribute("transform"), scale: svg.getAttribute("data-scale") };
}

async function pan() {
  const svg = container.querySelector("svg");
  if (!svg) throw new Error("Expected map canvas");
  await act(async () => {
    svg.dispatchEvent(new WheelEvent("wheel", { deltaX: 100, deltaY: 50, bubbles: true, cancelable: true }));
  });
  await frame();
}

test("the initial empty walkthrough result and later refetches preserve pan and zoom", async () => {
  await key("D01", "w");
  const beforePan = viewport();
  await pan();
  const moved = viewport();
  expect(moved).not.toEqual(beforePan);
  // The first request resolves after mount: absent prop -> newly allocated empty array.
  await render({ walkthroughs: [] });
  expect(viewport()).toEqual(moved);
  await render({ walkthroughs: [] });
  expect(viewport()).toEqual(moved);
});

test("a refetch preserves an early next-focus command and a selected leaf's view", async () => {
  await key("D01", "0");
  await key("D01", "-");
  expect(Number(viewport().scale)).toBeLessThan(0.55);
  await key("D01", "n");
  const nextView = viewport();
  expect(Number(nextView.scale)).toBeGreaterThanOrEqual(0.85);
  await render({ walkthroughs: [] });
  expect(viewport()).toEqual(nextView);
  await render({ selectedId: "D01", panelOpen: true });
  await key("D01", "w");
  await pan();
  const selectedView = viewport();
  await render({ walkthroughs: [] });
  expect(viewport()).toEqual(selectedView);
  await render({ selectedId: null, panelOpen: false });
});

test("adding, updating and removing visible walkthroughs preserve the viewport; map copy is descriptive", async () => {
  // Inject an authored attachment only in this isolated test, without changing the production table.
  const units = OAK_WALKTHROUGH_UNITS as Record<string, string>;
  const previous = units["wt.viewport-test"];
  units["wt.viewport-test"] = "U05";
  try {
    await render({ layout: layoutOak(fixture.graph), walkthroughs: [] });
    await key("D01", "w");
    await pan();
    const moved = viewport();
    await render({ walkthroughs: [{ id: "wt.viewport-test", title: "A four-bar loop" }] });
    expect(viewport()).toEqual(moved);
    const label = leaf("wt.viewport-test").getAttribute("aria-label");
    expect(label).toBe("Walkthrough: A four-bar loop");
    expect(isDescriptive(label ?? "")).toBe(true);
    const description = container.querySelector("svg > desc")?.textContent ?? "";
    expect(description).toBe(
      "Arrows move between nearby leaves and walkthroughs. Enter opens a panel. Plus and minus zoom, zero fits, W fits width, N finds what is next. Drag to explore.",
    );
    expect(isDescriptive(description)).toBe(true);
    await render({ walkthroughs: [{ id: "wt.viewport-test", title: "A renamed loop" }] });
    expect(viewport()).toEqual(moved);
    expect(leaf("wt.viewport-test").getAttribute("aria-label")).toBe("Walkthrough: A renamed loop");
    await render({ walkthroughs: [] });
    expect(viewport()).toEqual(moved);
    expect(container.querySelector('[data-node="wt.viewport-test"]')).toBeNull();
  } finally {
    if (previous === undefined) delete units["wt.viewport-test"];
    else units["wt.viewport-test"] = previous;
    await render({ layout: layoutOak(fixture.graph), walkthroughs: [] });
  }
});

test("the backup walkthrough explanation uses descriptive copy", () => {
  const note = document.createElement("div");
  note.innerHTML = renderToStaticMarkup(createElement(WalkthroughBackupNote));
  expect(note.textContent).toBe(
    "Walkthrough videos and sound packs are not in backups: bun run walkthrough:fetch gets them again.",
  );
  expect(note.querySelector("code")?.textContent).toBe("bun run walkthrough:fetch");
  expect(isDescriptive(note.textContent ?? "")).toBe(true);
});
