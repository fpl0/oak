import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { WorkbenchClock } from "../workbench/clock.ts";
import type { WorkbenchMusic } from "../workbench/Workbench.tsx";
import { BeatGrid, drumGrid } from "./BeatGrid.tsx";

GlobalRegistrator.register();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
const { act } = await import("react");
const { createRoot } = await import("react-dom/client");
let box: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const hits = [
  { id: "first", drum: "kick", band: false, onset: 0, track: "beat" },
  { id: "later", drum: "clap", band: false, onset: 1 + 1 / 6, track: "beat" },
] as const;
const model = {
  events: hits,
  byId: new Map(hits.map((e) => [e.id, e])),
  bars: 2,
  meter: { unitsPerBar: 2 },
} as unknown as WorkbenchMusic["model"];

beforeEach(() => {
  box = document.createElement("div");
  document.body.appendChild(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});
afterAll(async () => {
  await GlobalRegistrator.unregister();
});

function showGrid(clock: WorkbenchClock, select = (_ids: string[]) => {}) {
  act(() =>
    root.render(<BeatGrid model={model} clock={clock} following silenced={() => false} select={select} />),
  );
}

test("a stopped pattern exposes later bars and keeps links to their own code", () => {
  const selections: string[][] = [];
  showGrid(new WorkbenchClock(), (ids) => {
    selections.push(ids);
  });
  const next = box.querySelector<HTMLButtonElement>('[aria-label="Next drum bar"]');
  expect(next).toBeTruthy();
  act(() => next?.click());
  const hit = box.querySelector<HTMLButtonElement>(".oak-hit");
  expect(hit?.getAttribute("aria-label")).toContain("Clap, bar 2, beat 1, subdivision 2 of 3");
  act(() => hit?.click());
  expect(selections).toEqual([["later"]]);
  expect(next?.disabled).toBe(true);
});

test("a view mounted mid-loop paints immediately and holds the focused hit while another bar sounds", () => {
  const clock = new WorkbenchClock();
  clock.tick(3.2);
  showGrid(clock);
  const hit = box.querySelector<HTMLButtonElement>(".oak-hit[data-playing]");
  expect(hit?.getAttribute("aria-label")).toContain("Clap, bar 2");
  hit?.focus();
  act(() => clock.tick(4));
  expect(document.activeElement).toBe(hit);
  expect(box.querySelector("[data-playing]")).toBeNull();
  hit?.blur();
  act(() => clock.tick(4.01));
  expect(box.querySelector(".oak-hit[data-playing]")?.getAttribute("aria-label")).toContain("Kick, bar 1");
  act(() => clock.stop());
  expect(box.querySelector("[data-playing]")).toBeNull();
});

test("a roll question identifies the picked hit and tells the learner it selects an answer", () => {
  const music = {
    model,
    clock: new WorkbenchClock(),
    following: true,
    silenced: () => false,
    select: () => {},
  };
  act(() => root.render(<BeatGrid {...music} pickedAnswer={null} />));
  const hit = box.querySelector<HTMLButtonElement>(".oak-hit");
  expect(hit?.getAttribute("aria-label")).toContain("Choose as answer");
  expect(hit?.getAttribute("aria-pressed")).toBe("false");
  act(() => root.render(<BeatGrid {...music} pickedAnswer="first" />));
  expect(hit?.getAttribute("aria-pressed")).toBe("true");
  act(() => root.render(<BeatGrid {...music} />));
  expect(hit?.hasAttribute("aria-pressed")).toBe(false);
  expect(hit?.getAttribute("aria-label")).toContain("Find in code");
});

test("the grid preserves triplets, odd-meter subdivisions and rejects ambiguous swing", () => {
  expect(drumGrid(hits, 2)?.size).toBe(6);
  expect(
    drumGrid([{ ...hits[0], onset: 11 / 14 }], 7)
      ?.hits.get(11)
      ?.get("kick"),
  ).toEqual(["first"]);
  expect(drumGrid([{ ...hits[0], onset: 0.163 }], 4)).toBeNull();
});

test("stopping during a count-in leaves no false downbeat or locked paging controls", () => {
  const clock = new WorkbenchClock();
  clock.tick(-0.2);
  showGrid(clock);
  expect(box.querySelector("[data-playing]")).toBeNull();
  act(() => clock.stop());
  expect(box.querySelector<HTMLButtonElement>('[aria-label="Next drum bar"]')?.disabled).toBe(false);
});
